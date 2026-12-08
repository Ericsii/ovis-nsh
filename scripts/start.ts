import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { runtimeTarget } from "./runtime-target.ts";
const root = resolve(import.meta.dir, "..");
const target = runtimeTarget();
if (!existsSync(join(root, ".ovis-nsh/runtime", target, "versions.json"))) {
  const prepare = Bun.spawn([process.execPath, join(root, "scripts/prepare-runtime.ts")], { cwd: root, stdin: "inherit", stdout: "inherit", stderr: "inherit" });
  if (await prepare.exited !== 0) process.exit(1);
}
const child = Bun.spawn(["nsh", "run", "App.tsx"], { cwd: root, stdin: "inherit", stdout: "inherit", stderr: "inherit" });
process.exit(await child.exited);
