import { chmodSync, lstatSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { choosePort, coreEnv, endLeftover, installCore, layout, openLog, processCommand, serverEnv, startCore, startServer, stopServer, writeSaved, type RunningServer } from "./children.ts";
import { processStartSync } from "../../vendor/ovis/shared/desktop-process.ts";
import type { ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";

// Clear BUN_BE_BUN immediately so child processes (herdr-core and ovis-server serve) never inherit it.
delete process.env.BUN_BE_BUN;
// are embedded; this executable never imports the sibling Ovis source tree at runtime.
const root = import.meta.dir;
const data = process.argv[2];
if (!data) throw new Error("The native app did not provide its private data directory.");
mkdirSync(data, { recursive: true, mode: 0o700 });
const privateInfo = lstatSync(data);
if (!privateInfo.isDirectory() || (process.platform !== "win32" && privateInfo.uid !== process.getuid!())) throw new Error("The app data directory is not owned by this user.");
if (process.platform !== "win32") chmodSync(data, 0o700);
const programs = layout(root);
const log = openLog(join(data, "logs", "ovis.log"));
const env = { ...coreEnv(process.env), HC_SESSION: "ovis-nsh" };
for (const name of Object.keys(env)) {
  if (/^(HERDR_|HC_SOCKET$|HC_SESSION$|OVIS_|checkout_)/.test(name)) delete env[name];
}
env.HC_SESSION = "ovis-nsh";
// On Windows, keep the user's real APPDATA/LOCALAPPDATA so terminals and agents (agy, omp, etc.)
// find their real config and conversation stores; HC_SESSION already isolates this app's core session.
if (process.platform !== "win32") {
  env.XDG_CONFIG_HOME = join(data, "config");
  env.XDG_STATE_HOME = join(data, "state");
  // Unix sockets need a short path even when the app-data path is long. This per-user, per-profile
  // folder holds sockets only; persistent core config/state stay in this app's private data.
  env.XDG_RUNTIME_DIR = join("/tmp", `ovis-nsh-${process.getuid!()}-${createHash("sha256").update(data).digest("hex").slice(0, 12)}`);
  for (const folder of [env.XDG_CONFIG_HOME, env.XDG_STATE_HOME, env.XDG_RUNTIME_DIR]) {
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    const info = lstatSync(folder);
    if (!info.isDirectory() || info.uid !== process.getuid!()) throw new Error("The private core directory is not owned by this user.");
    chmodSync(folder, 0o700);
  }
}
const record = join(data, "desktop.json");
let spawning: ChildProcess | undefined;
let running: RunningServer | undefined;
let starting = true;
let stopping = false;
let startCoreFinished: (() => void) | undefined;
const emit = (value: unknown) => console.log(JSON.stringify(value));
const stop = async () => {
  if (stopping) return;
  stopping = true;
  spawning?.kill("SIGTERM");
  if (starting && !running) await new Promise<void>((resolve) => { startCoreFinished = resolve; });
  if (running) await stopServer(running);
  log.end();
  process.exit(0);
};
process.on("SIGTERM", () => void stop());
process.on("SIGINT", () => void stop());
const input = createInterface({ input: process.stdin });
input.on("line", (line) => { if (line === "stop") void stop(); });
input.on("close", () => void stop());
try {
  emit({ kind: "status", text: "Starting local terminal runtime…" });
  const hc = await installCore(programs.hc, join(data, "bin"), env, log);
  await startCore(hc, env, log);
  starting = false;
  startCoreFinished?.();
  if (stopping) process.exit(0);
  let saved: { port: number | null; server: { pid: number; bun: string; started: string | null; ready?: boolean } | null } = { port: null, server: null };
  try { saved = JSON.parse(readFileSync(record, "utf8")); } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  if (await endLeftover(saved.server)) {
    const deadline = Date.now() + 10_000;
    while (await processCommand(saved.server!.pid) !== null) {
      if (Date.now() >= deadline) throw new Error("The previous local bridge did not stop. Check the local Ovis logs before restarting.");
      await Bun.sleep(100);
    }
  }
  const port = await choosePort(saved.port);
  if (stopping) process.exit(0);
  emit({ kind: "status", text: "Starting local Ovis bridge…" });
  running = await startServer(programs, { ...serverEnv(env, { hc, stateDir: join(data, "server"), port }), OVIS_ACCOUNT_SERVICE_URL: "off" }, log, 60_000, (child) => {
    spawning = child;
    if (child.pid) writeSaved(record, { port, server: { pid: child.pid, bun: programs.serverBinary, started: processStartSync(child.pid), ready: false } });
  });
  spawning = undefined;
  if (stopping) { await stopServer(running); process.exit(0); }
  writeSaved(record, { port, server: { pid: running.child.pid!, bun: programs.serverBinary, started: processStartSync(running.child.pid!), ready: true } });
  emit({ kind: "ready", url: running.url });
  const code = await running.exited;
  if (!stopping) { emit({ kind: "error", text: `The local Ovis bridge stopped (${code ?? "signal"}). Restart it to reconnect. Its terminals are still running.` }); process.exitCode = 1; input.close(); }
  starting = false;
  if (stopping) process.exit(0);
} catch (error) {
  emit({ kind: "error", text: error instanceof Error ? error.message : String(error) });
  log.end(); process.exit(1);
}
