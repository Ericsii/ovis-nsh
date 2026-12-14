import { expect, open, test } from "nsh/test";

test("starts with the local manager and keeps Relay out of Connections", async () => {
  const app = await open("./App.tsx");
  expect(app.texts()).toContain("Local Ovis");
  expect(app.texts()).toContain("Direct Ovis server");
  expect(app.texts()).toContain("Restart local bridge");
  expect(app.texts()).not.toContain("Remote PCs (optional)");
  expect(app.texts()).not.toContain("Pair PC");
  expect(app.texts()).not.toContain("Connecting…");
});
test("an empty connected PC offers workspace creation and selects its new pane", async () => {
  let created = false;
  const app = await open("./fixtures/EmptyAppFixture.tsx", {
    platform: "linux", width: 1280, height: 840,
    network: {
      "GET http://127.0.0.1:7317/api/machines": { body: { machines: [{ id: "local", kind:"local", name: "Test PC", state: "connected" }] } },
      "GET http://127.0.0.1:7317/api/session": () => ({ body: { snapshot: {
        protocol: 1, version: "test", agents: [], layouts: [],
        workspaces: created ? [{ workspace_id: "w", label: "Created workspace" }] : [],
        tabs: created ? [{ tab_id: "t", workspace_id: "w", number: 1, label: "" }] : [],
        panes: created ? [{ pane_id: "p", terminal_id: "p", workspace_id: "w", tab_id: "t", label: "Created terminal", revision: 1, agent_status: "idle" }] : [],
      } } }),
      "POST http://127.0.0.1:7317/api/workspace/create": () => { created = true; return { body: {} }; },
    },
  });
  await app.press("Connect directly");
  await app.waitFor("No workspaces yet");
  await app.waitUntil(() => app.enabled("Create workspace"));
  expect(app.texts()).toContain("Connected — create or select a workspace");
  expect(app.shows("label:Message draft")).toBe(false);
  expect(app.shows("Chat")).toBe(false);
  await app.press("Create workspace");
  await app.type("label:Workspace name", "Created workspace");
  await app.press("id:new-session-modal >> Create workspace");
  await app.waitFor("Created terminal");
  expect(app.shows("No workspaces yet")).toBe(false);
  expect(app.shows("label:Message draft")).toBe(false);
  expect(app.enabled("Chat")).toBe(true);
});

test("a malformed direct address reports a recovery message", async () => {
  const app = await open("./App.tsx", { storage: { "ovis:last-address": "file:///etc/passwd" } });
  await app.press("Connect directly");
  expect(app.texts().join(" ")).toContain("Use a PC origin");
});
