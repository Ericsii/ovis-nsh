import { createHash, createPublicKey, verify } from "node:crypto";
import { chmodSync, copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { runtimeTarget } from "./runtime-target.ts";

type Target = "linux-x64" | "linux-arm64" | "darwin-x64" | "darwin-arm64" | "win32-x64";
type ServerPlatform = "linux-x64" | "linux-arm64" | "darwin-x64" | "darwin-arm64" | "windows-x64";
type PtyAsset = "linux-x64" | "linux-arm64" | "darwin-universal";
interface Pinned { url: string; sha256: string }
interface ReleaseAsset { file: string; sha256: string; size: number }

const OVIS_VERSION = "0.5.13";
const OVIS_RELEASE_BASE = `https://github.com/devswha/ovis/releases/download/v${OVIS_VERSION}`;
// Upstream Ed25519 public key for devswha/ovis release manifests (ovis-server.json.sig, ovis-acp-keeper-server.json.sig).
const OVIS_RELEASE_PUBLIC_KEY = "C8+dOD0gpFHoy008ZqHO89vXutaLqlt5uWyIh250OiY=";
const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");

const HC_VERSION = "0.1.17";
const BUN_VERSION = "1.4.4";
const TARGETS: readonly Target[] = ["linux-x64", "linux-arm64", "darwin-x64", "darwin-arm64", "win32-x64"];

const hcFile = (name: string, ext = "tar.gz") => `https://releases.herdr.dev/core/${HC_VERSION}/herdr-core-${name}.${ext}`;
const HC: Record<Target, Pinned> = {
  "linux-x64": { url: hcFile("linux-x86_64"), sha256: "82ec44043f6894bfdb716b979b87cda43fd7fa46b0104e7b7bd93e64d1a9b877" },
  "linux-arm64": { url: hcFile("linux-aarch64"), sha256: "3a37a454ec63494cf4306db26481fe9db96673d888723701d24f8a992ae8ab8c" },
  "darwin-x64": { url: hcFile("macos-x86_64"), sha256: "e2dc3211edb1f1c77d0e73dd76c1426636d71050f34a5303916a56d363d7062b" },
  "darwin-arm64": { url: hcFile("macos-aarch64"), sha256: "cedbd4d4d9ba1385588198dd4d3c67d2654478f33add5b6445d4d0eb9da5fcf3" },
  "win32-x64": { url: hcFile("windows-x86_64", "zip"), sha256: "a212b69db0efb808882683f15e5da45ab9606da7bcc54b97b29ed4fa540f5491" },
};
const BUN_LICENSE: Pinned = {
  url: `https://raw.githubusercontent.com/oven-sh/bun/bun-v${BUN_VERSION}/LICENSE.md`,
  sha256: "362fe32c954ec829240bd7429c53d705eef08c6bfa45ffc2d02005f857cba4dd",
};

const project = resolve(import.meta.dir, "..");
const args = process.argv.slice(2);
const targetArg = args.find((arg) => arg.startsWith("--target="))?.slice(9) ?? runtimeTarget();
if (!(TARGETS as readonly string[]).includes(targetArg)) throw new Error(`Unsupported runtime target ${targetArg}`);
const target = targetArg as Target;
const windows = target === "win32-x64";
const exe = windows ? ".exe" : "";
const serverPlatform: ServerPlatform = windows ? "windows-x64" : target;
const ptyAsset: PtyAsset | null = windows ? null : target.startsWith("darwin-") ? "darwin-universal" : target as PtyAsset;

const destination = join(project, ".ovis-nsh", "runtime", target);
const runtime = destination + ".new";
const cache = join(project, ".ovis-nsh", "cache", target);
mkdirSync(cache, { recursive: true });

const sha256 = (bytes: Uint8Array): string => createHash("sha256").update(bytes).digest("hex");

async function command(argv: string[], cwd = project) {
  const child = Bun.spawn(argv, { cwd, stdin: "ignore", stdout: "inherit", stderr: "inherit" });
  if (await child.exited !== 0) throw new Error(`Failed: ${argv.join(" ")}`);
}

async function fetchBytes(url: string, maxBytes?: number): Promise<Uint8Array> {
  const response = await fetch(url, { signal: AbortSignal.timeout(300_000) });
  if (!response.ok) throw new Error(`Download failed (HTTP ${response.status}): ${url}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (maxBytes !== undefined && bytes.length > maxBytes) throw new Error(`${url} exceeded ${maxBytes} byte limit`);
  return bytes;
}

async function cached(name: string, pin: Pinned): Promise<string> {
  const file = join(cache, name);
  if (!existsSync(file) || sha256(readFileSync(file)) !== pin.sha256) {
    console.log(`Downloading ${pin.url}`);
    const bytes = await fetchBytes(pin.url);
    const got = sha256(bytes);
    if (got !== pin.sha256) throw new Error(`Checksum mismatch for ${pin.url}: expected ${pin.sha256}, got ${got}`);
    writeFileSync(file, bytes);
  }
  return file;
}

async function cachedReleaseAsset(asset: ReleaseAsset): Promise<string> {
  const file = join(cache, asset.file);
  if (!existsSync(file) || sha256(readFileSync(file)) !== asset.sha256) {
    const url = `${OVIS_RELEASE_BASE}/${asset.file}`;
    console.log(`Downloading ${url}`);
    const bytes = await fetchBytes(url, asset.size);
    if (bytes.length !== asset.size) throw new Error(`${asset.file} size mismatch: expected ${asset.size}, got ${bytes.length}`);
    const got = sha256(bytes);
    if (got !== asset.sha256) throw new Error(`${asset.file} SHA-256 mismatch: expected ${asset.sha256}, got ${got}`);
    writeFileSync(file, bytes);
  }
  return file;
}

const releaseKey = createPublicKey({
  key: Buffer.concat([ED25519_SPKI_PREFIX, Buffer.from(OVIS_RELEASE_PUBLIC_KEY, "base64")]),
  format: "der",
  type: "spki",
});

async function verifiedManifest<T>(name: string): Promise<{ bytes: Buffer; data: T }> {
  const bytes = Buffer.from(await fetchBytes(`${OVIS_RELEASE_BASE}/${name}`, 65_536));
  const sigText = Buffer.from(await fetchBytes(`${OVIS_RELEASE_BASE}/${name}.sig`, 1024)).toString("utf8").trim();
  const sig = Buffer.from(sigText, "base64");
  if (sig.length !== 64 || !verify(null, bytes, releaseKey, sig)) {
    throw new Error(`Signature verification failed for ${name}`);
  }
  return { bytes, data: JSON.parse(bytes.toString("utf8")) as T };
}

async function unzip(archive: string, out: string) {
  if (process.platform === "win32") {
    mkdirSync(out, { recursive: true });
    await command(["tar.exe", "-xf", archive, "-C", out]);
  } else {
    await command(["unzip", "-q", archive, "-d", out]);
  }
}

rmSync(runtime, { recursive: true, force: true });
mkdirSync(join(runtime, "bin"), { recursive: true });
mkdirSync(join(runtime, "licenses"), { recursive: true });
mkdirSync(join(runtime, "server", "dist"), { recursive: true });

if (args.includes("--installed-runtime")) {
  if (target !== runtimeTarget()) throw new Error("Installed runtimes can be reused only for the build host.");
  const installed = process.platform === "linux" ? "/opt/Ovis/resources/ovis" : args.find((arg) => arg.startsWith("--installed-path="))?.slice(17);
  if (!installed) throw new Error("Name --installed-path=… for an installed desktop runtime on this platform.");
  const versions = JSON.parse(readFileSync(join(installed, "versions.json"), "utf8"));
  if (versions.hc !== HC_VERSION) throw new Error("Installed runtime versions do not match pinned herdr-core version.");
  cpSync(join(installed, "bin", `herdr-core${exe}`), join(runtime, "bin", `herdr-core${exe}`));
  if (windows) cpSync(join(installed, "bin", "conpty"), join(runtime, "bin", "conpty"), { recursive: true });
  cpSync(join(installed, "licenses"), join(runtime, "licenses"), { recursive: true });
} else {
  const hcArchive = await cached(windows ? "hc.zip" : "hc.tar.gz", HC[target]);
  const license = await cached("bun-LICENSE.md", BUN_LICENSE);
  const extracted = join(cache, "extracted");
  rmSync(extracted, { recursive: true, force: true });
  mkdirSync(join(extracted, "hc"), { recursive: true });
  if (windows) await unzip(hcArchive, join(extracted, "hc"));
  else await command(["tar", "-xzf", hcArchive, "-C", join(extracted, "hc")]);
  cpSync(join(extracted, "hc", `herdr-core${exe}`), join(runtime, "bin", `herdr-core${exe}`));
  if (windows) cpSync(join(extracted, "hc", "conpty"), join(runtime, "bin", "conpty"), { recursive: true });
  for (const name of ["LICENSE", "THIRD-PARTY-NOTICES"]) {
    cpSync(join(extracted, "hc", name), join(runtime, "licenses", `hc-${name}`), { recursive: true });
  }
  cpSync(license, join(runtime, "licenses", "bun-LICENSE.md"));
}
if (!windows) chmodSync(join(runtime, "bin", "herdr-core"), 0o755);

// Fetch and verify the signed Ovis server binary (and Unix native helpers) directly from GitHub Releases.
interface ServerManifest {
  schema: number;
  version: string;
  assets: Record<ServerPlatform, ReleaseAsset>;
  pty: Record<PtyAsset, ReleaseAsset>;
}
interface KeeperManifest {
  schema: number;
  version: string;
  serverSha256: string;
  assets: Record<PtyAsset, ReleaseAsset>;
}

const serverManifest = await verifiedManifest<ServerManifest>("ovis-server.json");
if (serverManifest.data.version !== OVIS_VERSION) {
  throw new Error(`Signed ovis-server.json version mismatch: expected ${OVIS_VERSION}, got ${serverManifest.data.version}`);
}
const serverAsset = serverManifest.data.assets[serverPlatform];
const serverCached = await cachedReleaseAsset(serverAsset);
const serverBin = join(runtime, "server", `ovis-server${exe}`);
copyFileSync(serverCached, serverBin);
if (!windows) chmodSync(serverBin, 0o755);

let helperHashes: string | { pty: string; acp: string } = "Windows core mirror";
if (ptyAsset) {
  const keeperManifest = await verifiedManifest<KeeperManifest>("ovis-acp-keeper-server.json");
  if (keeperManifest.data.version !== OVIS_VERSION || keeperManifest.data.serverSha256 !== sha256(serverManifest.bytes)) {
    throw new Error("Signed ovis-acp-keeper-server.json does not match ovis-server.json");
  }
  const ptyCached = await cachedReleaseAsset(serverManifest.data.pty[ptyAsset]);
  const acpCached = await cachedReleaseAsset(keeperManifest.data.assets[ptyAsset]);
  mkdirSync(join(runtime, "server", "bin"), { recursive: true });
  for (const [name, src, asset] of [
    ["ovis-pty-sidecar", ptyCached, serverManifest.data.pty[ptyAsset]],
    ["ovis-acp-keeper", acpCached, keeperManifest.data.assets[ptyAsset]],
  ] as const) {
    const dest = join(runtime, "server", "bin", name);
    copyFileSync(src, dest);
    chmodSync(dest, 0o755);
    writeFileSync(`${dest}.json`, `${JSON.stringify({ crate: null, sha256: asset.sha256, version: OVIS_VERSION })}\n`);
  }
  helperHashes = { pty: serverManifest.data.pty[ptyAsset].sha256, acp: keeperManifest.data.assets[ptyAsset].sha256 };
}

const vendorSource = JSON.parse(readFileSync(join(project, "vendor", "ovis", "source.json"), "utf8")) as { revision?: string };
const revision = vendorSource.revision ?? "";
// Ovis NSH renders its own native UI and talks to the local bridge over HTTP/WS only,
// so keep only dist/build.json for server version metadata.
writeFileSync(join(runtime, "server", "dist", "build.json"), JSON.stringify({ revision, dirty: false, version: OVIS_VERSION }));

// Bundle the host supervisor as JS and run it through the single embedded Bun inside ovis-server (BUN_BE_BUN=1).
await command([process.execPath, "build", "--target=bun", "--minify", join(project, "scripts/host/main.ts"), "--outfile", join(runtime, "ovis-nsh-host.js")]);
for (const file of ["LICENSE", "THIRD_PARTY_NOTICES.md"]) {
  cpSync(join(project, "vendor", "ovis", file), join(runtime, file));
}

writeFileSync(join(runtime, "versions.json"), JSON.stringify({
  schema: 1,
  target,
  revision,
  hc: HC_VERSION,
  bun: BUN_VERSION,
  server: OVIS_VERSION,
  provenance: args.includes("--installed-runtime") ? "installed Ovis herdr-core + signed Ovis server release" : "SHA-256 pinned herdr-core + Ed25519-signed Ovis server release",
  helpers: helperHashes,
  binaries: {
    hc: sha256(readFileSync(join(runtime, "bin", `herdr-core${exe}`))),
    server: serverAsset.sha256,
  },
  archives: {
    hc: HC[target],
    bunLicense: BUN_LICENSE,
    server: `${OVIS_RELEASE_BASE}/${serverAsset.file}`,
  },
}, null, 2));

rmSync(destination + ".old", { recursive: true, force: true });
if (existsSync(destination)) renameSync(destination, destination + ".old");
renameSync(runtime, destination);
rmSync(destination + ".old", { recursive: true, force: true });
console.log(`Prepared ${target} runtime in ${destination}`);
