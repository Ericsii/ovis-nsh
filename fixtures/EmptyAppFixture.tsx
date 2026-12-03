class FixtureSocket {
  readyState = 1;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() { queueMicrotask(() => this.onopen?.()); }
  send(data: string): void {
    const message = JSON.parse(data);
    if (message.type === "role") queueMicrotask(() => this.onmessage?.({ data: JSON.stringify({ type: "role-ack", mode: message.mode }) }));
  }
  close(): void { this.readyState = 3; }
}
Object.defineProperty(globalThis, "WebSocket", { value: FixtureSocket, configurable: true });
// Load the app only after the isolated test transport replaces the global constructor.
await import("../App.tsx");
