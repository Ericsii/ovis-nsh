// The sidecars run as separate processes. The pinned Ovis distribution supplies only
// x64 Windows binaries, also runnable by Windows 11 on ARM64.
export function runtimeTarget(platform = process.platform, arch = process.arch): string {
  return `${platform}-${platform === "win32" && arch === "arm64" ? "x64" : arch}`;
}
