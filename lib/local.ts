import { AppError, t, type Copy } from "./i18n.ts";
import { LocalRuntime } from "ovis/local-runtime";
import { directConnection, type Connection } from "./client.ts";

export interface DiscoveredOrigin {
  readonly kind: "private" | "ovis-desktop";
  readonly origin: string;
  readonly port: number;
  readonly ready: boolean;
}

export interface HostInfo {
  readonly hostname: string;
  readonly home: string | null;
  readonly os: string;
  readonly arch: string;
  readonly target: string;
  readonly bundled: boolean;
  readonly activeOrigin: string | null;
  readonly discovered: readonly DiscoveredOrigin[];
}

const DEFAULT_HOST_INFO: HostInfo = {
  hostname: "This PC",
  home: null,
  os: "unknown",
  arch: "unknown",
  target: "unknown",
  bundled: false,
  activeOrigin: null,
  discovered: [],
};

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
  return new AppError(() => t(stopping ? "error.localStop" : "error.localStart", { reason }));
}

export async function readHostInfo(): Promise<HostInfo> {
  try {
    if (typeof LocalRuntime.hostInfo !== "function") return DEFAULT_HOST_INFO;
    const raw = await LocalRuntime.hostInfo();
    const parsed = JSON.parse(raw) as Partial<HostInfo>;
    return {
      hostname: typeof parsed.hostname === "string" && parsed.hostname.trim() ? parsed.hostname.trim() : DEFAULT_HOST_INFO.hostname,
      home: typeof parsed.home === "string" && parsed.home.trim() ? parsed.home.trim() : null,
      os: typeof parsed.os === "string" ? parsed.os : DEFAULT_HOST_INFO.os,
      arch: typeof parsed.arch === "string" ? parsed.arch : DEFAULT_HOST_INFO.arch,
      target: typeof parsed.target === "string" ? parsed.target : DEFAULT_HOST_INFO.target,
      bundled: parsed.bundled === true,
      activeOrigin: typeof parsed.activeOrigin === "string" ? parsed.activeOrigin : null,
      discovered: Array.isArray(parsed.discovered) ? parsed.discovered.filter((entry): entry is DiscoveredOrigin =>
        typeof entry === "object" && entry !== null
        && (entry.kind === "private" || entry.kind === "ovis-desktop")
        && typeof entry.origin === "string"
        && typeof entry.port === "number"
        && typeof entry.ready === "boolean",
      ) : [],
    };
  } catch {
    return DEFAULT_HOST_INFO;
  }
}

export function formatHomePath(path: string | null | undefined, home: string | null): string {
  if (!path) return "";
  const clean = path.trim();
  if (!home) return clean;
  const normHome = home.replace(/[\\/]+$/, "");
  if (clean === normHome) return "~";
  if (clean.startsWith(`${normHome}/`) || clean.startsWith(`${normHome}\\`)) {
    return `~${clean.slice(normHome.length).replace(/\\/g, "/")}`;
  }
  return clean;
}

export async function setKeepAwake(enabled: boolean): Promise<void> {
  try {
    if (typeof LocalRuntime.setKeepAwake === "function") await LocalRuntime.setKeepAwake(enabled);
  } catch { /* ignore on unsupported platforms */ }
}

export async function isOnBattery(): Promise<boolean> {
  try {
    if (typeof LocalRuntime.onBattery === "function") return await LocalRuntime.onBattery();
  } catch { /* ignore */ }
  return false;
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
