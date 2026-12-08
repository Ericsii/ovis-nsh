<div align="center">

<img src="fixtures/assets/icon.png" alt="Ovis NSH Logo" width="128" height="128" />

# Ovis NSH

**A native, lightweight desktop client for [Ovis](https://github.com/devswha/ovis) — built with [NSH](https://github.com/longbridge/nsh) and Rust.**

[![CI](https://github.com/Ericsii/ovis-nsh/actions/workflows/ci.yml/badge.svg)](https://github.com/Ericsii/ovis-nsh/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/Platform-Linux%20%7C%20macOS%20%7C%20Windows-lightgrey.svg)](#installation)
[![Built with NSH](https://img.shields.io/badge/Built%20with-NSH%20%2B%20Rust-de5d36.svg)](https://github.com/longbridge/nsh)

**English** · [简体中文](README.zh-CN.md)

</div>

---

## Overview

**Ovis NSH** is an experimental native desktop client for **[Ovis](https://github.com/devswha/ovis)** on Linux, macOS, and Windows. Built on **[NSH](https://github.com/longbridge/nsh)** and Rust instead of Electron or a WebView, it delivers a smaller footprint while letting you manage **[Herdr](https://herdr.dev)** (`herdr-core`) terminal workspaces, AI coding agents, and project files side by side.

Because `herdr-core` owns your terminal sessions independently, closing or switching clients never interrupts running shells or agents.

<p align="center">
  <img src="docs/media/workspace.png" alt="Ovis NSH workspace screenshot showing sidebar, agent conversation, and composer" width="900" />
</p>

<p align="center">
  <a href="docs/media/workspace.gif">Watch desktop walkthrough (GIF)</a>
</p>

---

## Features

- **100% Native UI & Terminal** — Rendered natively via NSH and Rust with no Electron or embedded browser engine.
- **Unified Workspace Management** — Switch seamlessly between live terminals, structured AI agent conversations, interactive prompts, and project files within the same workspace.
- **Automatic Agent Detection** — Recognizes coding agents launched directly or started inside an existing shell pane across Linux, macOS, and Windows.
- **Built-in Nerd Font** — Ships with a bundled FiraCode Nerd Font (`Ovis Terminal Mono`) with toggleable programming ligatures in Settings.
- **Flexible Connectivity** — Start an isolated local `ovis-nsh` session out of the box, attach to existing local sessions, or pair with remote PCs over end-to-end encrypted Ovis Relay.
- **System Tray Residency & Keep-Awake** — Minimize to the system tray on window close, quickly reopen or restart the local bridge, and automatically prevent idle sleep while agents are working (with battery-power control).
- **Themes & Localization** — Multiple light/dark appearance presets and built-in English / Simplified Chinese UI.

---

## How It Works

```text
Ovis NSH (NSH Native UI + Rust ext/local-runtime)
   ├── Local Bridge (ovis-nsh-host.js via ovis-server)
   │      ├── herdr-core   (persistent terminal & session owner)
   │      └── ovis-server  (HTTP/WS API, agent transcript & process detection)
   └── Remote PCs (Direct HTTP/WS or E2EE Ovis Relay)
```

---

## Installation

### Prebuilt Artifacts

Download the latest desktop build for your platform (`Linux x64/ARM64`, `macOS ARM64`, `Windows x64/ARM64`) from [GitHub Actions](https://github.com/Ericsii/ovis-nsh/actions/workflows/ci.yml) artifacts.

### Build & Run from Source

#### Prerequisites

- [Bun](https://bun.sh) `1.4.4`
- [Rust](https://www.rust-lang.org/tools/install) (stable toolchain)
- [NSH](https://github.com/longbridge/nsh) `0.8.1` and platform native build dependencies:
  - **Linux**: `clang`, `libclang-dev`, `libgtk-4-dev`, `libwebkitgtk-6.0-dev`, `pkg-config`
  - **macOS**: Xcode Command Line Tools
  - **Windows**: Visual Studio Build Tools (C++ workload)

#### Run Locally

```sh
bun install --frozen-lockfile
bun start
```

On first launch, `prepare:runtime` automatically downloads and verifies the signed local runtime (`herdr-core` and `ovis-server`) — no sibling `ovis` repository checkout is required.

#### Package Desktop App

```sh
bun run package
```

Packaged outputs are written to `.nsh/out/`.

#### Check & Test

```sh
bun run check   # TypeScript + Rust check (nsh check App.tsx)
bun run test    # Unit & headless UI tests (nsh test)
```

---

## Project Structure

| Path | Description |
| --- | --- |
| `App.tsx` | Main desktop application entry, window lifecycle, and system tray |
| `lib/` | UI components (Sidebar, SplitCanvas, ChatPane, ComposerBar, FilesPanel, Settings, Themes, i18n) |
| `ext/local-runtime/` | Rust native module managing local bridge lifecycle, host discovery, and OS keep-awake |
| `scripts/` | Runtime staging (`prepare-runtime.ts`), packaging (`package.ts`), and host supervisor (`host/`) |
| `vendor/ovis/` | Vendored upstream Ovis shared protocol contracts and licenses |
| `fixtures/` | App icons, bundled Nerd Fonts, and test/web-preview fixtures |

---

## Contributing

Issues and pull requests are welcome! Before submitting a PR, please run:

```sh
bun run check
bun run test
```

---

## Acknowledgments

This project builds on the shoulders of these awesome projects:

- **[Ovis](https://github.com/devswha/ovis)** — Upstream server, protocol, agent integrations, and original design inspiration.
- **[Herdr](https://herdr.dev)** (`herdr-core`) — Persistent terminal and workspace session runtime.
- **[NSH](https://github.com/longbridge/nsh)** — Native cross-platform UI runtime powered by Rust.
- **[Bun](https://bun.sh)** — Fast JavaScript/TypeScript toolkit powering the build scripts and embedded server runtime.
- **[Nerd Fonts (FiraCode)](https://www.nerdfonts.com/)** — Bundled terminal monospace font with icon glyphs and ligatures.

---

## License

Licensed under the [MIT License](LICENSE).
