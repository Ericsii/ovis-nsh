import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const project = resolve(import.meta.dir, "..");
const args = process.argv.slice(2);
const upstream = resolve(args.find((arg) => !arg.startsWith("--")) ?? join(project, "..", "ovis"));
// Build-time source selection is intentionally dynamic; no sibling source is used by the app.
const pins = await import(pathToFileURL(join(upstream, "app/electron/scripts/runtimes.ts")).href);
const { stageServerArtifact } = await import(pathToFileURL(join(upstream, "scripts/server-artifact.ts")).href);
const { installedHelpers, releaseHelpers } = await import(pathToFileURL(join(upstream, "app/electron/scripts/native.ts")).href);
const sourceVersion = JSON.parse(readFileSync(join(upstream, "package.json"), "utf8")).version;
const target = args.find((arg) => arg.startsWith("--target="))?.slice(9) ?? pins.hostTarget();
if (!pins.TARGETS.includes(target)) throw new Error(`Unsupported runtime target ${target}`);
const windows = target === "win32-x64";
const exe = windows ? ".exe" : "";
const destination = join(project, ".ovis-nsh", "runtime", target);
const runtime = destination + ".new";
const cache = join(project, ".ovis-nsh", "cache", target);
mkdirSync(cache, { recursive: true });
async function command(argv: string[], cwd = project) {
  const child = Bun.spawn(argv, { cwd, stdin: "ignore", stdout: "inherit", stderr: "inherit" });
  if (await child.exited !== 0) throw new Error(`Failed: ${argv.join(" ")}`);
}
async function cached(name: string, pin: { url: string; sha256: string }) {
  const file = join(cache, name);
  if (!existsSync(file) || pins.sha256(readFileSync(file)) !== pin.sha256) {
    console.log(`Downloading ${pin.url}`);
    writeFileSync(file, await pins.download(pin));
  }
  return file;
}
async function unzip(archive: string, out: string) {
  if (process.platform === "win32") {
    await command(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", "Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::ExtractToDirectory($args[0], $args[1])", archive, out]);
  } else await command(["unzip", "-q", archive, "-d", out]);
}
rmSync(runtime, { recursive: true, force: true });
mkdirSync(join(runtime, "bin"), { recursive: true });
mkdirSync(join(runtime, "licenses"), { recursive: true });
let installedRuntime: string | undefined;
if (args.includes("--installed-runtime")) {
  if (target !== pins.hostTarget()) throw new Error("Installed runtimes can be reused only for the build host.");
  const installed = process.platform === "linux" ? "/opt/Ovis/resources/ovis" : args.find((arg) => arg.startsWith("--installed-path="))?.slice(17);
  if (!installed) throw new Error("Name --installed-path=… for an installed desktop runtime on this platform.");
  const versions = JSON.parse(readFileSync(join(installed, "versions.json"), "utf8"));
  if (versions.hc !== pins.HC_VERSION || versions.bun !== pins.BUN_VERSION) throw new Error("Installed runtime versions do not match upstream pins.");
  installedRuntime = installed;
  cpSync(join(installed, "bin"), join(runtime, "bin"), { recursive: true });
  cpSync(join(installed, "licenses"), join(runtime, "licenses"), { recursive: true });
} else {
  const hcArchive = await cached(windows ? "hc.zip" : "hc.tar.gz", pins.HC[target]);
  const bunArchive = await cached("bun.zip", pins.BUN[target]);
  const license = await cached("bun-LICENSE.md", pins.BUN_LICENSE);
  const extracted = join(cache, "extracted");
  rmSync(extracted, { recursive: true, force: true });
  mkdirSync(join(extracted, "hc"), { recursive: true });
  if (windows) await unzip(hcArchive, join(extracted, "hc"));
  else await command(["tar", "-xzf", hcArchive, "-C", join(extracted, "hc")]);
  await unzip(bunArchive, join(extracted, "bun"));
  cpSync(join(extracted, "hc", `herdr-core${exe}`), join(runtime, "bin", `herdr-core${exe}`));
  if (windows) cpSync(join(extracted, "hc", "conpty"), join(runtime, "bin", "conpty"), { recursive: true });
  cpSync(join(extracted, "bun", pins.BUN[target].folder, `bun${exe}`), join(runtime, "bin", `bun${exe}`));
  for (const name of ["LICENSE", "THIRD-PARTY-NOTICES"]) cpSync(join(extracted, "hc", name), join(runtime, "licenses", `hc-${name}`), { recursive: true });
  cpSync(license, join(runtime, "licenses", "bun-LICENSE.md"));
}
if (!windows) for (const binary of ["herdr-core", "bun"]) chmodSync(join(runtime, "bin", binary), 0o755);
await command([process.execPath, "run", "build"], upstream);
const serverPlatform = windows ? "windows-x64" : target;
// installedHelpers expects a source-style package.json beside bin; compiled desktop artifacts
// carry the version in each helper record instead, so validate against this selected server version.
const installedHelperRoot = join(cache, "installed-helpers");
if (!windows && installedRuntime) {
  mkdirSync(installedHelperRoot, { recursive: true });
  cpSync(join(installedRuntime, "server", "bin"), join(installedHelperRoot, "bin"), { recursive: true });
  writeFileSync(join(installedHelperRoot, "package.json"), JSON.stringify({ version: sourceVersion }));
}
const helpers = windows ? {} : installedRuntime
  ? installedHelpers(join(installedHelperRoot, "bin"))
  : await releaseHelpers(cache, serverPlatform, { version: sourceVersion, at: `https://github.com/devswha/ovis/releases/download/v${sourceVersion}` });
if (!windows && (!helpers.ptySidecar || !helpers.acpKeeper)) throw new Error("This Unix local runtime requires verified PTY and ACP helpers matching the selected Ovis server version.");
await stageServerArtifact({ platform: serverPlatform, dir: join(runtime, "server"), ...helpers });
const source = join(project, "scripts", ".runtime-source");
for (const file of ["app/electron/src/children.ts", "shared/desktop-process.ts", "server/legacy-env.ts"]) {
  const path = join(source, file); mkdirSync(resolve(path, ".."), { recursive: true }); cpSync(join(upstream, file), path);
}
await command([process.execPath, "build", "--compile", `--target=bun-${windows ? "windows-x64" : target}`, "--no-compile-autoload-bunfig", "--no-compile-autoload-dotenv", join(project, "scripts/host/main.ts"), "--outfile", join(runtime, `ovis-nsh-host${exe}`)]);
for (const file of ["LICENSE", "THIRD_PARTY_NOTICES.md"]) cpSync(join(upstream, file), join(runtime, file));
const revision = Bun.spawnSync(["git", "-C", upstream, "rev-parse", "HEAD"]).stdout.toString().trim();
writeFileSync(join(runtime, "versions.json"), JSON.stringify({ schema: 1, target, revision, hc: pins.HC_VERSION, bun: pins.BUN_VERSION, server: sourceVersion, provenance: args.includes("--installed-runtime") ? "installed Ovis versions checked" : "SHA-256 pinned upstream archives", helpers: windows ? "Windows core mirror" : { pty: helpers.ptySidecar.sha256, acp: helpers.acpKeeper.sha256 }, binaries: { hc: pins.sha256(readFileSync(join(runtime, "bin", `herdr-core${exe}`))), bun: pins.sha256(readFileSync(join(runtime, "bin", `bun${exe}`))) }, archives: { hc: pins.HC[target], bun: pins.BUN[target] } }, null, 2));
rmSync(destination + ".old", { recursive: true, force: true });
if (existsSync(destination)) renameSync(destination, destination + ".old");
renameSync(runtime, destination);
rmSync(destination + ".old", { recursive: true, force: true });
console.log(`Prepared ${target} runtime in ${destination}`);
