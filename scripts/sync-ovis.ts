import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const upstream = resolve(process.argv[2] ?? join(root, ".ovis-nsh", "cache", "ovis"));
if (!existsSync(join(upstream, "shared", "relay-channel.ts"))) throw new Error(`Not an Ovis checkout: ${upstream}`);
const destination = join(root, "vendor", "ovis");
const shared = join(destination, "shared");
rmSync(shared, { recursive: true, force: true });
mkdirSync(shared, { recursive: true });
function copy(source: string, target: string): void {
  mkdirSync(target, { recursive: true });
  for (const name of readdirSync(source)) {
    const from = join(source, name), to = join(target, name);
    if (statSync(from).isDirectory()) copy(from, to);
    else if (!/\.(test|spec)\./.test(name) && /\.(ts|json)$/.test(name)) cpSync(from, to);
  }
}
copy(join(upstream, "shared"), shared);
for (const name of ["LICENSE", "THIRD_PARTY_NOTICES.md"]) cpSync(join(upstream, name), join(destination, name));
const revision = Bun.spawnSync(["git", "-C", upstream, "rev-parse", "HEAD"]);
writeFileSync(join(destination, "source.json"), JSON.stringify({ repository: "https://github.com/devswha/ovis", revision: revision.exitCode === 0 ? revision.stdout.toString().trim() : null, source: "shared/", sync: "bun run sync:ovis [checkout]", modifications: [] }, null, 2) + "\n");
console.log(`Synced unchanged shared Ovis contracts from ${upstream} to ${shared}`);
