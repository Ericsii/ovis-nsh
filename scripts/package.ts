import { chmodSync, cpSync, existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { runtimeTarget } from "./runtime-target.ts";
const root = resolve(import.meta.dir, "..");
const platform = process.platform === "darwin" ? "macos" : process.platform === "win32" ? "windows" : "linux";
const target = runtimeTarget();
const runtime = join(root, ".ovis-nsh/runtime", target);
const metadata = JSON.parse(readFileSync(join(root, "nsh.json"), "utf8"));
async function command(argv: string[], env?: Record<string, string | undefined>) {
  const child = Bun.spawn(argv, { cwd: root, env: env ? { ...process.env, ...env } : undefined, stdin: "inherit", stdout: "inherit", stderr: "inherit" });
  if (await child.exited !== 0) throw new Error(`Failed: ${argv.join(" ")}`);
}
if (!existsSync(join(runtime, "versions.json"))) await command([process.execPath, "scripts/prepare-runtime.ts"]);
await command(["nsh", "package", "App.tsx", "--target", platform]);
const output = join(root, ".nsh/out", platform === "macos" ? `${metadata.name}.app` : metadata.name);
const carried = platform === "macos" ? join(output, "Contents/Resources/ovis") : join(output, "runtime");
cpSync(runtime, carried, { recursive: true });
cpSync(join(root, "fixtures/assets/fonts/LICENSE.txt"), join(carried, "TERMINAL-FONT-LICENSE.txt"));
if (platform === "macos") {
  // Runtime files are added after NSH's first signing pass. Sign every added executable inside-out,
  // then seal and verify the final app; never distribute an app changed after its last signature.
  const identity = process.env.OVIS_NSH_SIGN_IDENTITY ?? "-";
  const signing = identity === "-" ? [] : ["--options", "runtime", "--timestamp"];
  for (const binary of ["bin/herdr-core", "server/ovis-server", "server/bin/ovis-pty-sidecar", "server/bin/ovis-acp-keeper"]) {
    const file = join(carried, binary);
    if (existsSync(file)) await command(["codesign", "--force", "--sign", identity, ...signing, file]);
  }
  await command(["codesign", "--force", "--deep", "--sign", identity, ...signing, output]);
  await command(["codesign", "--verify", "--deep", "--strict", output]);
  await command(["ditto", "-c", "-k", "--keepParent", output, output + ".zip"]);
} else if (platform === "windows") {
  await command(["tar.exe", "-acf", output + ".zip", "-C", join(root, ".nsh/out"), metadata.name]);
} else {
  const desktop = join(output, `${metadata.id}.desktop`);
  const executable = readdirSync(output).find((file) => !file.includes(".") && file.replaceAll(" ", "") === metadata.name.replaceAll(" ", ""));
  if (!executable) throw new Error("The packaged native runner was not found.");
  writeFileSync(join(output, "install-desktop"), `#!/bin/sh\nset -eu\nROOT=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)\nmkdir -p "$HOME/.local/share/applications"\nsed "s|^Exec=.*|Exec=\\\"$ROOT/${executable}\\\"|" "$ROOT/${metadata.id}.desktop" > "$HOME/.local/share/applications/${metadata.id}.desktop"\n`);
  chmodSync(join(output, "install-desktop"), 0o755);
  await command(["tar", "-czf", output + ".tar.gz", "-C", join(root, ".nsh/out"), metadata.name], { GZIP: "-9" });
}
console.log(`Packaged ${target} native app with local runtime: ${output}`);
