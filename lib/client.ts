import { AppError, t, type Copy } from "./i18n.ts";
import { openRelayChannel, type RelayChannel } from "../vendor/ovis/shared/relay-channel.ts";
import { type RelayOffer } from "../vendor/ovis/shared/relay-offer.ts";
import { TypedCodeError } from "../vendor/ovis/shared/relay-code-offer.ts";
import { pairingOffer } from "./relayInput.ts";
import type { ClientMessage, PendingMessage, ServerMessage, SessionSnapshot } from "../vendor/ovis/shared/protocol.ts";
import type { RelayDevice } from "../vendor/ovis/shared/relay-device.ts";
import { NativeDeviceStore } from "./deviceStore.ts";

export interface Socket {
  send(message: ClientMessage): void;
  close(): void;
  onMessage?: (message: ServerMessage) => void;
  onClose?: (reason: Copy) => void;
  onOpen?: () => void;
}
/** One validator is kept per active transcript; never share it across connections. */
export interface PageCache<T> { hit?: {path: string; tag: string; value: T} }
export interface Connection {
  readonly name: string;
  readonly role: "drive" | "watch";
  readonly id: string;
  request<T>(path: string, method?: string, body?: unknown, cache?: PageCache<T>): Promise<T>;
  socket(machine: string): Socket;
  close(): void;
}
export const devices = new NativeDeviceStore();
export const messageOf = (error: unknown): string => {
  if (error instanceof AppError) return error.copy();
  if (error instanceof TypedCodeError) {
    switch (error.failure) {
      case "not-a-code": return t("error.codeInvalid");
      case "no-pc": return t("error.codeNotFound");
      case "wrong": return t("error.codeWrong");
      case "expired": return t("error.codeExpired");
      case "busy": return t("error.codeBusy");
      case "forged": return t("error.codeForged");
      default: return t("error.relayUnreachable");
    }
  }
  return error instanceof Error ? error.message : String(error);
};
const watchingCopy = () => t("state.watching"), connectedCopy = () => t("shell.connected"), waitingCopy = () => t("state.waiting");
const encoder = new TextEncoder();

export function machinePath(machine: string, path: string): string {
  return machine === "local" ? `/api/${path}` : `/api/machines/${encodeURIComponent(machine)}/${path}`;
}
export async function fetchSnapshot(connection: Connection, machine: string): Promise<SessionSnapshot> {
  const answer = await connection.request<{ snapshot: SessionSnapshot }>(machinePath(machine, "session"));
  return answer.snapshot;
}

/** A remembered or focused pane is selectable only while the current PC lists it. */
export function paneInSnapshot(snapshot: SessionSnapshot, remembered: string | null): string | null {
  for (const candidate of [remembered, snapshot.focused_pane_id]) {
    if (candidate != null && snapshot.panes.some((pane) => pane.pane_id === candidate)) return candidate;
  }
  return snapshot.panes[0]?.pane_id ?? null;
}
/** The editor must not retry a save against a revision the PC has rejected. */
export class StaleRevisionError extends Error {}
export class HistoryChanged extends Error {}

async function answer<T>(response: Response, path: string, cache?: PageCache<T>): Promise<T> {
  if (response.status === 304 && cache?.hit?.path === path) return cache.hit.value;
  const text = await response.text();
  let body: unknown;
  try { body = text === "" ? {} : JSON.parse(text); } catch { throw new AppError(() => t("error.response", {status:response.status})); }
  if (!response.ok) {
    const outer = typeof body === "object" && body !== null ? body : {};
    const detail = "error" in outer && typeof outer.error === "object" && outer.error !== null ? outer.error : outer;
    const error = "error" in detail && typeof detail.error === "string" ? detail.error : undefined;
    const code = "code" in detail && typeof detail.code === "string" ? detail.code : error;
    const message = "message" in detail && typeof detail.message === "string" ? detail.message : error ?? code;
    if (response.status === 409 && code === "history_changed") throw new HistoryChanged(message);
    if (response.status === 409 && code === "stale_revision") throw new StaleRevisionError(message);
    if (!message) throw new AppError(() => t("error.request", {status:response.status}));
    throw new Error(message);
  }
  const value = body as T;
  if (cache) { const tag = response.headers.get("etag"); cache.hit = tag ? {path, tag, value} : undefined; }
  return value;
}
function parse(data: unknown, socket: Socket): void {
  try { socket.onMessage?.(JSON.parse(String(data)) as ServerMessage); }
  catch (error) { socket.onClose?.(() => t("error.invalidMessage", {reason:messageOf(error)})); socket.close(); }
}

/** Direct API access keeps native UI and terminal data out of a browser engine. */
export function directConnection(address: string): Connection {
  let url: URL;
  try { url = new URL(address); } catch { throw new AppError(() => t("error.origin")); }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash || url.pathname !== "/") throw new AppError(() => t("error.origin"));
  const origin = url.origin;
  const sockets = new Set<WebSocket>();
  return {
    id: origin,
    name: url.hostname, role: "drive",
    request: async <T,>(path: string, method = "GET", body?: unknown, cache?: PageCache<T>) => answer<T>(await fetch(origin + path, {
      method, headers: { ...(cache?.hit?.path === path ? {"if-none-match":cache.hit.tag} : {}), origin, "content-type": "application/json", "x-herdr-machine": "1", "x-herdr-update": "1" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(30_000),
    }), path, cache),
    socket(machine) {
      const ws = new WebSocket(origin.replace(/^http/, "ws") + `/ws?machine_id=${encodeURIComponent(machine)}`);
      sockets.add(ws);
      const socket: Socket = {
        send: (message) => { if (ws.readyState !== 1) throw new AppError(() => t("error.notSent")); ws.send(JSON.stringify(message)); },
        close: () => { sockets.delete(ws); ws.close(); },
      };
      ws.onopen = () => socket.onOpen?.();
      ws.onmessage = (event) => parse(event.data, socket);
      ws.onclose = (event) => { sockets.delete(ws); socket.onClose?.(() => t("error.closed", {code:event.code})); };
      ws.onerror = () => socket.onClose?.(() => t("error.connection"));
      return socket;
    },
    close() { for (const socket of sockets) socket.close(); sockets.clear(); },
  };
}

/** Uses Ovis's unchanged Noise NK, identity pinning, pairing and Mux admission. */
export async function relayConnection(
  input: string | RelayDevice,
  options: { signal: AbortSignal; relay?: string; compare(digits: string): Promise<void>; fingerprint(value: string): void; approveOffer(offer: RelayOffer): Promise<void>; closed(reason: Copy): void },
): Promise<Connection> {
  let offer: RelayOffer;
  if (typeof input !== "string") {
    offer = { v: 1, server_id: input.server_id, server_public_key: input.server_public_key, relay: input.relay, name: input.name };
  } else {
    const parsed = await pairingOffer(input, { signal: options.signal, relay: options.relay });
    offer = parsed.offer;
    if (parsed.typed) await options.approveOffer(offer);
    options.signal.throwIfAborted();
  }
  const accountKey = await devices.pairingKey(offer);
  const channel = await openRelayChannel(offer, {
    store: devices, signal: options.signal, label: "Ovis NSH", accountKey,
    compare: options.compare, keyProof: options.fingerprint,
    onClose: (error) => options.closed(() => messageOf(error)),
  });
  return channelConnection(channel, offer.name ?? offer.server_id);
}

function channelConnection(channel: RelayChannel, name: string): Connection {
  return {
    id: channel.device.server_id,
    name, role: channel.role,
    request<T>(path: string, method = "GET", body?: unknown, cache?: PageCache<T>): Promise<T> {
      if (!channel.carrierOpen) return Promise.reject(new AppError(() => t("error.notSent")));
      const stream = channel.mux.openHttp({ target: path, method: method as "GET" | "POST" | "PATCH" | "PUT" | "DELETE", headers: body === undefined ? (cache?.hit?.path === path ? [["if-none-match",cache.hit.tag]] : []) : [["content-type", "application/json"]], body: body === undefined ? "none" : "stream" });
      const { promise, resolve, reject } = Promise.withResolvers<T>();
      stream.onDispose = (error) => { if (error) reject(error); };
      stream.onHeaders = ({ status, headers }) => {
        if (status < 200) return;
        void answer<T>(new Response(stream.noBody ? null : stream.body, { status, headers: headers.map(([key, value]) => [key, value]) }), path, cache).then(resolve, reject);
      };
      if (body !== undefined) void stream.write(encoder.encode(JSON.stringify(body))).then(() => stream.end(), reject);
      return promise;
    },
    socket(machine) {
      const stream = channel.mux.openWs({ target: `/ws?machine_id=${encodeURIComponent(machine)}`, headers: [], protocols: [] });
      const socket: Socket = {
        send(message) { if (!channel.carrierOpen || !stream.accepted || !stream.live) throw new AppError(() => t("error.notSent")); stream.send(JSON.stringify(message)); },
        close: () => stream.close(),
      };
      stream.onAccept = () => socket.onOpen?.();
      stream.onMessage = (message) => parse(typeof message === "string" ? message : new TextDecoder().decode(message), socket);
      stream.onClose = (event) => socket.onClose?.(() => t("error.streamClosed", {code:event.code}));
      return socket;
    },
    close: () => channel.close(),
  };
}

/** No queued keys or automatic reconnect: a new connection needs an explicit user action. */
export class PaneSession {
  private socket?: Socket;
  private attached: string | null = null;
  private ready = false;
  private open = false;
  private visibleTool: "chat" | "prompt" | null = null;
  private interest?: { type: "conversation-watch" | "prompt-watch"; pane: string; detached: boolean };
  private attachSent = false;
  private signature?: string;
  private readOnly: boolean;
  private features = new Set<string>();
  private grid: { cols: number; rows: number } | undefined;
  private nextRequest = 1;
  private readonly requests = new Map<number, { resolve(message: Extract<ServerMessage, { type: "submit-result" | "pending-result" }>): void; reject(error: Error): void; timer: ReturnType<typeof setTimeout> }>();
  constructor(private readonly connection: Connection, private readonly callbacks: {
    snapshot(value: SessionSnapshot): void;
    output(data: string): void;
    reset(): void;
    state(message: Copy, ready: boolean): void;
    changed(kind: "session" | "chat" | "prompt"): void;
    paneStatus?(message: Extract<ServerMessage, { type: "pane-status" }>): void;
    features?(features: ReadonlySet<string>): void;
    role(watching: boolean): void;
    pending(messages: PendingMessage[]): void;
  }) { this.readOnly = connection.role === "watch"; }
  connect(machine: string): void {
    this.close();
    const socket = this.connection.socket(machine);
    this.socket = socket;
    this.callbacks.role(this.readOnly);
    socket.onOpen = () => {
      if (this.socket !== socket) return;
      this.open = true;
      socket.send({ type: "role", mode: this.readOnly ? "observe" : "interact" });
      this.reattach(); this.syncInterest();
    };
    socket.onMessage = (message) => {
      if (this.socket !== socket) return;
      if ((message.type === "features" || message.type === "snapshot") && message.features) { this.features = new Set(message.features); this.callbacks.features?.(this.features); this.syncInterest(); }
      if (message.type === "snapshot") {
        this.callbacks.snapshot(message.snapshot);
        if (this.attached === null) this.callbacks.state(() => t("state.noWorkspace"), false);
      }
      if (message.type === "role-ack") { this.readOnly = message.mode === "observe"; this.callbacks.role(this.readOnly); }
      if (message.type === "session-changed" || message.type === "pane-exited") this.callbacks.changed("session");
      if ((message.type === "conversation-changed" || message.type === "prompt-changed") && message.pane_id === this.interest?.pane && this.signature !== message.signature && this.interest.type === (message.type === "conversation-changed" ? "conversation-watch" : "prompt-watch")) {
        this.signature = message.signature; this.callbacks.changed(message.type === "conversation-changed" ? "chat" : "prompt");
      }
      if (message.type === "pane-status") {
        this.callbacks.paneStatus?.(message);
        if (message.pane_id === this.attached && this.visibleTool && !this.interest) this.callbacks.changed(this.visibleTool);
      }
      if (message.type === "pending-messages" && message.pane_id === this.attached) this.callbacks.pending(message.messages);
      if (message.type === "submit-result" || message.type === "pending-result") {
        const waiting = this.requests.get(message.id);
        this.requests.delete(message.id);
        if (waiting) { clearTimeout(waiting.timer); waiting.resolve(message); }
      }
      if (message.type === "pty-data" && message.pane_id === this.attached) {
        this.callbacks.output(message.data);
        if (!this.features.has("input-ready")) this.ready = true;
        this.callbacks.state(this.readOnly ? watchingCopy : this.ready ? connectedCopy : waitingCopy, this.ready && !this.readOnly);
      }
      if (message.type === "input-ready" && message.pane_id === this.attached) {
        this.ready = message.ready !== false;
        this.callbacks.state(this.readOnly ? watchingCopy : this.ready ? connectedCopy : waitingCopy, this.ready && !this.readOnly);
      }
      if (message.type === "pty-exit" && message.pane_id === this.attached) { this.ready = false; this.callbacks.state(() => t("state.exited"), false); }
      if (message.type === "error") { this.ready = false; this.callbacks.state(message.message, false); }
    };
    socket.onClose = (reason) => {
      if (this.socket !== socket) return;
      this.open = false; this.ready = false; this.callbacks.role(true);
      for (const request of this.requests.values()) { clearTimeout(request.timer); request.reject(new AppError(() => t("error.dropped"))); }
      this.requests.clear(); this.callbacks.features?.(new Set()); this.callbacks.state(reason, false);
    };
  }
  select(pane: string | null): void {
    if (this.attached === pane) return;
    this.dropInterest(); this.attachSent = false;
    if (this.open && this.attached) this.socket?.send({ type: "detach", pane_id: this.attached });
    this.attached = pane;
    this.ready = false;
    this.callbacks.state(pane === null ? this.open ? () => t("state.noWorkspace") : () => t("shell.offline") : () => t("state.attaching"), false);
    this.callbacks.pending([]);
    this.callbacks.reset();
    this.reattach(); this.syncInterest();
  }
  showTool(tool: "chat" | "prompt" | null): void { this.visibleTool = tool; this.syncInterest(); }
  private dropInterest(): void {
    const old = this.interest;
    if (this.open && old) this.socket?.send({type:old.type, pane_id:old.pane, enabled:false, ...(old.detached ? {detached:true} : {})});
    this.interest = undefined; this.signature = undefined;
  }
  private syncInterest(): void {
    const pane = this.attached, type = this.visibleTool === "chat" ? "conversation-watch" : "prompt-watch";
    const detached = type === "conversation-watch" && this.features.has("conversation-watch-detached");
    const wanted = this.open && this.visibleTool && pane && (detached || this.features.has(type) && (type === "prompt-watch" || this.attachSent));
    if (wanted && this.interest?.pane === pane && this.interest.type === type && this.interest.detached === detached) return;
    this.dropInterest();
    if (wanted && pane) {
      this.socket?.send({type, pane_id:pane, enabled:true, ...(detached ? {detached:true} : {})});
      this.interest = {type, pane, detached};
    }
  }
  private reattach(): void {
    if (!this.open || !this.attached || !this.grid) return;
    // Terminal.write is synchronous, without a presentation callback; do not claim output-ACK support.
    this.socket?.send({ type: "attach", pane_id: this.attached, ...this.grid, ...(this.readOnly ? { keep_size: true } : {}) });
    this.attachSent = true; this.syncInterest();
  }
  resize(cols: number, rows: number): void {
    const first = this.grid === undefined;
    this.grid = { cols, rows };
    if (first) this.reattach();
    else if (this.open && this.attached && !this.readOnly) this.socket?.send({ type: "resize", pane_id: this.attached, cols, rows });
  }
  input(text: string): boolean {
    if (!this.open || !this.ready || this.readOnly || !this.attached) return false;
    this.socket?.send({ type: "input", pane_id: this.attached, text });
    return true;
  }
  stop(): boolean {
    if (!this.open || !this.ready || this.readOnly || !this.attached) return false;
    this.socket?.send({ type: "input", pane_id: this.attached, text: "\x1b", stop: true });
    return true;
  }
  supportsPendingInput(): boolean { return this.features.has("pending-input"); }
  submit(text: string, delivery: "immediate" | "queue" | "hold", timeoutMs = 20_000): Promise<Extract<ServerMessage, { type: "submit-result" | "pending-result" }>> {
    if (!this.open || !this.ready || this.readOnly || !this.attached || !this.features.has("submit")) return Promise.reject(new AppError(() => t("error.notReady")));
    if (delivery !== "immediate" && !this.features.has(delivery === "hold" ? "pending-hold" : "pending-input")) return Promise.reject(new AppError(() => t("error.unsupported")));
    const id = this.nextRequest++;
    const { promise, resolve, reject } = Promise.withResolvers<Extract<ServerMessage, { type: "submit-result" | "pending-result" }>>();
    const timer = setTimeout(() => {
      if (!this.requests.delete(id)) return;
      reject(new AppError(() => t("error.dropped")));
    }, timeoutMs);
    this.requests.set(id, { resolve, reject, timer });
    this.socket!.send({ type: "submit", id, pane_id: this.attached, text, payload: text, delivery });
    return promise;
  }
  pendingAction(pendingId: string, action: "steer" | "discard", timeoutMs = 20_000): Promise<Extract<ServerMessage, { type: "submit-result" | "pending-result" }>> {
    if (!this.open || !this.ready || this.readOnly || !this.attached) return Promise.reject(new AppError(() => t("error.unchanged")));
    const id = this.nextRequest++;
    const { promise, resolve, reject } = Promise.withResolvers<Extract<ServerMessage, { type: "submit-result" | "pending-result" }>>();
    const timer = setTimeout(() => {
      if (!this.requests.delete(id)) return;
      reject(new AppError(() => t("error.unchanged")));
    }, timeoutMs);
    this.requests.set(id, { resolve, reject, timer });
    this.socket!.send({ type: "pending-action", id, pane_id: this.attached, pending_id: pendingId, action });
    return promise;
  }
  close(): void {
    const socket = this.socket;
    this.dropInterest(); this.attachSent = false;
    this.socket = undefined;
    this.open = false;
    this.ready = false;
    this.attached = null;
    this.features.clear();
    this.callbacks.features?.(this.features);
    this.callbacks.state(() => t("shell.offline"), false); this.callbacks.role(true); this.callbacks.pending([]);
    for (const request of this.requests.values()) { clearTimeout(request.timer); request.reject(new AppError(() => t("error.left"))); }
    this.requests.clear();
    socket?.close();
  }
}
