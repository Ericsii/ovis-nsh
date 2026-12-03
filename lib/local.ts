import { AppError, t, type Copy } from "./i18n.ts";
import { LocalRuntime } from "ovis/local-runtime";
import { directConnection, type Connection } from "./client.ts";

const diagnostics = {
  "ovis.local/resourceDirectory": "runtime.resourceDirectory",
  "ovis.local/wrongTarget": "runtime.wrongTarget",
  "ovis.local/missing": "runtime.missing",
  "ovis.local/unsafeOrigin": "runtime.unsafeOrigin",
  "ovis.local/profileBusy": "runtime.profileBusy",
  "ovis.local/busy": "runtime.busy",
  "ovis.local/output": "runtime.output",
  "ovis.local/failed": "runtime.failed",
  "ovis.local/cancelled": "runtime.cancelled",
  "ovis.local/exited": "runtime.exited",
  "ovis.local/timeout": "runtime.timeout",
  "ovis.local/stopTimeout": "runtime.stopTimeout",
  "ovis.local/dataDirectory": "runtime.dataDirectory",
} as const;
function runtimeError(cause: unknown, stopping = false): AppError {
  const reason = cause instanceof Error ? cause.message : String(cause);
  // NSH may prefix native errors with their module name. Only interpret our own opaque codes.
  const code = reason.match(/(?:^|: )(ovis\.local\/\w+)$/)?.[1];
  if (code && Object.hasOwn(diagnostics, code)) return new AppError(() => t(diagnostics[code as keyof typeof diagnostics]));
  return new AppError(() => t(stopping ? "error.localStop" : "error.localStart", {reason}));
}

export class LocalManager {
  private opening?: Promise<Connection>;

  constructor(private readonly report: (text: Copy) => void, private readonly failed: (text: Copy) => void) {}

  start(): Promise<Connection> {
    if (this.opening) return this.opening;
    this.report(() => t("local.starting"));
    this.opening = LocalRuntime.start().then((origin) => {
      this.report(() => t("local.ready"));
      return directConnection(origin);
    }, (error) => {
      const failure = runtimeError(error);
      this.failed(failure.copy); throw failure;
    }).finally(() => { this.opening = undefined; });
    return this.opening;
  }

  async stop(): Promise<void> {
    // The native owner serializes startup and shutdown; a close never kills a process group.
    try { await LocalRuntime.stop(); } catch (cause) { throw runtimeError(cause, true); }
  }
}
