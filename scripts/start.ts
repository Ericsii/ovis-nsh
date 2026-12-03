import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
const root = resolve(import.meta.dir, "..");
const target = `${process.platform}-${process.arch}`;
if (!existsSync(join(root, ".ovis-nsh/runtime", target, "versions.json"))) {
  const prepare = Bun.spawn([process.execPath, join(root, "scripts/prepare-runtime.ts")], { cwd: root, stdin: "inherit", stdout: "inherit", stderr: "inherit" });
  if (await prepare.exited !== 0) process.exit(1);
}
const child = Bun.spawn(["nsh", "run", "App.tsx"], { cwd: root, stdin: "inherit", stdout: "inherit", stderr: "inherit" });
process.exit(await child.exited);
