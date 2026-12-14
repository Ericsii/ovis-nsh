import "./lib/runtime.ts";
import { show } from "./lib/i18n.ts";
import { expect, test } from "nsh/test";
import { messageOf, paneInSnapshot, PaneSession, type Connection, type Socket } from "./lib/client.ts";
import { TypedCodeError } from "./vendor/ovis/shared/relay-code-offer.ts";
import { pairingOffer } from "./lib/relayInput.ts";
import type { ClientMessage, ServerMessage, SessionSnapshot } from "./vendor/ovis/shared/protocol.ts";

function harness(measured = true) {
  const sent: ClientMessage[] = [];
  const states: { text: string; ready: boolean }[] = [];
  const socket: Socket = { send: (message) => sent.push(message), close: () => {} };
  const connection: Connection = { id: "isolated", name: "Isolated PC", role: "drive", request: async <T,>() => ({} as T), socket: () => socket, close: () => {} };
  const session = new PaneSession(connection, {
    snapshot: () => {}, output: () => {}, reset: () => {}, changed: () => {}, role: () => {}, pending: () => {},
    state: (text, ready) => states.push({ text:show(text), ready }),
  });
  session.connect("local");
  socket.onOpen?.();
  const receive = (message: ServerMessage) => socket.onMessage?.(message);
  receive({ type: "features", connection: "test", features: ["input-ready", "submit", "pending-input", "pending-hold"] });
  session.select("pane-one");
  if (measured) session.resize(117, 25);
  return { sent, states, socket, session, receive };
}


test("Relay code failures are explained in user-facing terms", () => {
  expect(messageOf(new TypedCodeError("not-a-code"))).toContain("10-character Relay rendezvous code");
  expect(messageOf(new TypedCodeError("not-a-code"))).toContain("six-digit pairing code alone");
  expect(messageOf(new TypedCodeError("no-pc"))).toContain("No PC is showing");
});

test("Relay input trims whitespace and distinguishes six-digit codes from custom Relay settings", async () => {
  let message = "";
  try { await pairingOffer(" 123456 ", { relay: "wss://ovis.ericsic.dev" }); }
  catch (error) { message = messageOf(error); }
  expect(message).toContain("six-digit pairing code alone");
  try { await pairingOffer("AB3DE-FGHJK", { relay: "wss://custom.example/path" }); }
  catch (error) { message = messageOf(error); }
  expect(message).toContain("Invalid wss: relay origin");
  let destination = "";
  try { await pairingOffer(" ab3de fghjk ", { relay: " wss://ovis.ericsic.dev ", connect: (url) => { destination = url; throw new Error("isolated socket refusal"); } }); }
  catch (error) { message = messageOf(error); }
  expect(message).toContain("could not be reached");
  expect(destination).toBe("wss://ovis.ericsic.dev/v1/pair?nameplate=AB3&role=guest&v=1");
});

test("terminal keys wait for readiness and are not replayed", () => {
  const { sent, session, receive } = harness();
  expect(session.input("held")).toBe(false);
  receive({ type: "input-ready", pane_id: "pane-one" });
  expect(session.input("chosen")).toBe(true);
  expect(sent.filter((message) => message.type === "input")).toEqual([{ type: "input", pane_id: "pane-one", text: "chosen" }]);
  session.close();
  expect(session.input("after-close")).toBe(false);
});
test("an empty connected snapshot can attach a newly created pane using its measured grid", () => {
  const { states, session, sent, receive } = harness();
  session.select(null);
  sent.length = 0;
  const snapshot: SessionSnapshot = { protocol: 1, version: "test", agents: [], layouts: [], tabs: [], workspaces: [], panes: [] };
  receive({ type: "snapshot", snapshot });
  expect(states[states.length - 1]).toEqual({ text: "Connected — create or select a workspace", ready: false });
  expect(session.input("not-for-any-pane")).toBe(false);
  session.select("created-pane");
  expect(sent.filter((message) => message.type === "attach")).toEqual([{ type: "attach", pane_id: "created-pane", cols: 117, rows: 25 }]);
  receive({ type: "input-ready", pane_id: "created-pane" });
  expect(session.input("chosen input")).toBe(true);
});

test("changing panes revokes input readiness before another key", () => {
  const { states, session, receive } = harness();
  receive({ type: "input-ready", pane_id: "pane-one" });
  session.select("pane-two");
  expect(states[states.length - 1]?.ready).toBe(false);
  expect(session.input("not-for-two")).toBe(false);
  receive({ type: "input-ready", pane_id: "pane-one" });
  expect(session.input("still-not-for-two")).toBe(false);
});

test("watch role cannot send terminal input or compose messages", async () => {
  const { session, receive } = harness();
  receive({ type: "input-ready", pane_id: "pane-one" });
  receive({ type: "role-ack", mode: "observe" });
  expect(session.input("write")).toBe(false);
  let rejected = false;
  try { await session.submit("draft", "queue"); } catch { rejected = true; }
  expect(rejected).toBe(true);
});

test("closed connections leave message delivery unconfirmed without retry", async () => {
  const { sent, socket, session, receive } = harness();
  receive({ type: "input-ready", pane_id: "pane-one" });
  const submitted = session.submit("one message", "queue");
  const message = sent.find((entry) => entry.type === "submit");
  expect(message?.type).toBe("submit");
  socket.onClose?.("lost");
  let reason = "";
  try { await submitted; } catch (error) { reason = String(error); }
  expect(reason).toContain("unconfirmed");
  expect(sent.filter((entry) => entry.type === "submit").length).toBe(1);
});

test("terminal attachment waits for a measured native grid", () => {
  const { session, sent } = harness(false);
  expect(sent.some((message) => message.type === "attach")).toBe(false);
  session.resize(117, 25);
  expect(sent.filter((message) => message.type === "attach")).toEqual([{ type: "attach", pane_id: "pane-one", cols: 117, rows: 25 }]);
});

test("reconnect attaches only a pane confirmed by the new snapshot", () => {
  const { session, sent, socket } = harness(false);
  session.close(); sent.length = 0;
  session.connect("local"); socket.onOpen?.(); session.resize(117, 25);
  expect(sent.some((message) => message.type === "attach")).toBe(false);
  const snapshot: SessionSnapshot = {
    protocol: 1, version: "test", agents: [], layouts: [], tabs: [], workspaces: [], focused_pane_id: "stale-focus",
    panes: [{ pane_id: "p-fixture-a", workspace_id: "w", tab_id: "t", terminal_id: "term", revision: 1, focused: true, agent_status: "idle" }],
  };
  session.select(paneInSnapshot(snapshot, "null"));
  expect(sent.filter((message) => message.type === "attach")).toEqual([{ type: "attach", pane_id: "p-fixture-a", cols: 117, rows: 25 }]);
  expect(sent.some((message) => message.type === "detach")).toBe(false);
});

test("pending-input feature allows concurrent queued submits and client timeout rejects unconfirmed delivery", async () => {
  const { sent, session, receive } = harness();
  expect(session.supportsPendingInput()).toBe(true);
  receive({ type: "input-ready", pane_id: "pane-one" });

  const first = session.submit("first message", "immediate");
  const second = session.submit("follow-up", "queue");
  const submits = sent.filter((entry): entry is Extract<ClientMessage, { type: "submit" }> => entry.type === "submit");
  expect(submits.length).toBe(2);
  expect(submits[0]?.delivery).toBe("immediate");
  expect(submits[1]?.delivery).toBe("queue");

  receive({ type: "submit-result", id: submits[1]!.id, pane_id: "pane-one", ok: true });
  receive({ type: "submit-result", id: submits[0]!.id, pane_id: "pane-one", ok: true });
  expect((await second).ok).toBe(true);
  expect((await first).ok).toBe(true);

  let timedOut = "";
  try { await session.submit("stalled", "immediate", 20); }
  catch (error) { timedOut = String(error); }
  expect(timedOut).toContain("unconfirmed");

  session.close();
  expect(session.supportsPendingInput()).toBe(false);
});

test("stop sends an ESC input with stop flag when ready", () => {
  const { sent, session, receive } = harness();
  expect(session.stop()).toBe(false);
  receive({ type: "input-ready", pane_id: "pane-one" });
  expect(session.stop()).toBe(true);
  expect(sent.filter((message) => message.type === "input")).toEqual([{ type: "input", pane_id: "pane-one", text: "\x1b", stop: true }]);
});
