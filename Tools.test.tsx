import "./lib/runtime.ts";
import { expect, open, test } from "nsh/test";

const file = { path: "/fixture/test.txt", text: "original", revision: "old-revision", line_endings: "lf", size: 8, modified: "2026-01-01T00:00:00Z" };
const network = {
  "GET http://fixture.test/api/workspace/directories?*": { body: { path: "/fixture", parent: "/", home: "/fixture", directories: [], files: [{ name: "test.txt", size: 8 }], truncated: false } },
  "GET http://fixture.test/api/fs/text?*": { body: file },
  "PUT http://fixture.test/api/fs/text": { status: 409, body: { code: "stale_revision", message: "The file changed; edits were not written." } },
  "GET http://fixture.test/api/pane/prompt?*": { body: { prompt: { id: "prompt-one", agent: "test", kind: "approval", title: "Test permission", question: "Allow this action?", body: null, options: [{ label: "Allow once", description: null }, { label: "Other", description: null }], multi_select: false, custom_option_index: 1 } } },
  "POST http://fixture.test/api/pane/prompt/answer": { body: { ok: true } },
};

test("a conflicting draft survives reopening and cancellation; explicit replacement fetches the latest revision without writing", async () => {
  let pc = file;
  const app = await open("./fixtures/ToolsFixture.tsx", { network: { ...network,
    "GET http://fixture.test/api/fs/text?*": () => ({body: pc}),
    "PUT http://fixture.test/api/fs/text": () => { pc = {...file, text:"external text", revision:"second"}; return {status:409, body:{error:"stale_revision", message:"Changed"}}; },
  }, width:800, height:560 });
  await app.press("test.txt");
  await app.type("File editor", " changed");
  await app.press("Save file");
  expect(app.texts()).toContain("The PC version changed. Your draft is kept.");
  expect(app.value("File editor")).toBe("original changed");
  expect(app.enabled("Save file")).toBe(false);
  const write = app.requests().find((request) => request.method === "PUT");
  expect(JSON.parse(write?.body ?? "{}")).toEqual({ pane_id: "pane-one", path: "/fixture/test.txt", revision: "old-revision", text: "original changed" });
  await app.press("Switch fixture pane");
  await app.press("Switch fixture pane");
  await app.press("test.txt");
  expect(app.texts()).toContain("The PC version changed. Your draft is kept.");
  expect(app.enabled("Save file")).toBe(false);
  await app.press("Replace draft…");
  await app.press("Keep editing");
  expect(app.value("File editor")).toBe("original changed");
  await app.type("File editor", " again");
  pc = {...pc, text:"newest PC text", revision:"third"};
  await app.press("Replace draft…");
  await app.press("Discard draft and reload PC version");
  expect(app.value("File editor")).toBe("newest PC text");
  expect(app.enabled("Save file")).toBe(false);
  expect(app.requests().filter(r => r.method === "PUT").length).toBe(1);
  await app.press("Switch fixture pane");
  await app.press("Switch fixture pane");
  await app.press("test.txt");
  expect(app.value("File editor")).toBe("newest PC text");
  expect(app.shows("Replace draft…")).toBe(false);
});

test("unsaved text survives pane navigation and restores on the same file", async () => {
  const app = await open("./fixtures/ToolsFixture.tsx", { network, width: 1100, height: 800 });
  await app.press("test.txt");
  await app.type("File editor", " kept");
  await app.press("Switch fixture pane");
  await app.press("test.txt");
  expect(app.texts().join(" ")).toContain("Restored unsaved file edits.");
});

test("an approval posts prompt identity rather than terminal keys", async () => {
  const app = await open("./fixtures/ToolsFixture.tsx", { network, width: 1100, height: 800 });
  await app.press("Show prompt");
  await app.press("Allow once");
  const answer = app.requests().find((request) => request.method === "POST");
  expect(answer?.url).toBe("http://fixture.test/api/pane/prompt/answer");
  expect(JSON.parse(answer?.body ?? "{}")).toEqual({ pane_id: "pane-one", prompt_id: "prompt-one", option_index: 0 });
});

test("a compact prompt sends its custom text with the active prompt identity", async () => {
  const app = await open("./fixtures/ToolsFixture.tsx", {network, width:800, height:560});
  await app.press("Show prompt");
  await app.type("Custom prompt answer", "Limit this operation to the test folder.");
  await app.press("Submit custom answer");
  const sent = app.requests().find(r => r.method === "POST");
  expect(JSON.parse(sent?.body ?? "{}")).toEqual({pane_id:"pane-one",prompt_id:"prompt-one",custom_text:"Limit this operation to the test folder."});
});

test("an immutable snapshot preserves the chat viewport; live edits follow only at the bottom", async () => {
  let suffix = "initial reply";
  const calls: string[] = []; let conditional = false;
  const app = await open("./fixtures/ToolsFixture.tsx", {width:1100, height:640, network:{...network,
    "GET http://fixture.test/api/pane/conversation?*": (request) => {
      calls.push(request.url);
      const tag = `W/"${suffix.length}"`;
      if (request.headers["if-none-match"] === tag) { conditional = true; return {status:304}; }
      const turns = Array.from({length:36}, (_,i) => ({role:i%2 ? "assistant" : "user", ts:String(i), parts:[{kind:"text",text:i === 35 ? suffix : "Entry " + i}]}));
      return {headers:{etag:tag},body:{source:"omp-transcript", history_id:"fixture",cursor:"first",turns}};
    },
  }});
  await app.press("Show chat");
  await app.waitFor("initial reply");
  expect(app.layout("initial reply")?.clipped).toBe(false);
  await app.scroll("chat-scroll", -600);
  expect(app.shows("Jump to latest")).toBe(true);
  const at = app.layout("Entry 23")?.y;
  expect(typeof at).toBe("number");
  await app.press("Snapshot");
  expect(calls.length).toBe(1);
  suffix = "while reading\nsecond line";
  await app.press("Invalidate fixture");
  expect(app.layout("Entry 23")?.y).toBe(at);
  expect(app.shows("Jump to latest")).toBe(true);
  expect(calls[1]).toContain("from=first");
  await app.press("Invalidate fixture");
  expect(conditional).toBe(true);
  expect(app.layout("Entry 23")?.y).toBe(at);
  await app.press("Jump to latest");
  suffix = "latest reply";
  await app.press("Invalidate fixture");
  expect(app.layout("latest reply")?.clipped).toBe(false);
  expect(app.shows("Jump to latest")).toBe(false);
});
