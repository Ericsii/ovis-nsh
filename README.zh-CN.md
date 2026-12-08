<div align="center">

<img src="fixtures/assets/icon.png" alt="Ovis NSH Logo" width="128" height="128" />

# Ovis NSH

**基于 [NSH](https://github.com/longbridge/nsh) 与 Rust 构建的 [Ovis](https://github.com/devswha/ovis) 原生轻量桌面客户端。**

[![CI](https://github.com/Ericsii/ovis-nsh/actions/workflows/ci.yml/badge.svg)](https://github.com/Ericsii/ovis-nsh/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Platform](https://img.shields.io/badge/Platform-Linux%20%7C%20macOS%20%7C%20Windows-lightgrey.svg)](#安装与构建)
[![Built with NSH](https://img.shields.io/badge/Built%20with-NSH%20%2B%20Rust-de5d36.svg)](https://github.com/longbridge/nsh)

[English](README.md) · **简体中文**

</div>

---

## 项目简介

**Ovis NSH** 是 **[Ovis](https://github.com/devswha/ovis)** 的实验性原生桌面客户端，支持 Linux、macOS 和 Windows。项目使用 **[NSH](https://github.com/longbridge/nsh)** 与 Rust 原生构建，不依赖 Electron 或 WebView，拥有更轻量的资源占用，同时可在同一工作区内流畅管理 **[Herdr](https://herdr.dev)**（`herdr-core`）终端、AI 编程智能体对话与项目文件。

由于终端会话由 `herdr-core` 独立托管，关闭窗口或切换客户端均不会中断正在运行的终端与智能体任务。

<p align="center">
  <img src="docs/media/workspace.png" alt="Ovis NSH 实机截图：工作区侧栏、Agent 对话和消息输入框" width="900" />
</p>

<p align="center">
  <a href="docs/media/workspace.gif">观看桌面操作演示（GIF）</a>
</p>

---

## 核心特性

- **纯原生 UI 与终端** — 基于 NSH 与 Rust 原生渲染，无需 Electron 或内嵌浏览器内核。
- **统一工作区体验** — 在同一工作区无缝切换实时终端、结构化 Agent 对话、交互式审批/提问卡片与项目文件浏览。
- **自动识别终端 Agent** — 跨 Linux、macOS 和 Windows 自动识别直接启动或在已有 Shell 窗格中拉起的编程智能体。
- **内置 Nerd Font** — 预装 FiraCode Nerd Font（`Ovis Terminal Mono`），支持在设置中自由开关编程连字。
- **灵活的连接方式** — 开箱即用的独立本机 `ovis-nsh` 会话、发现并连接已有本机会话，以及通过端到端加密 Ovis Relay 配对远程电脑。
- **任务栏常驻与防休眠** — 关闭窗口自动隐藏至系统托盘，支持托盘一键恢复、重启本地服务，以及在智能体工作时自动保持电脑唤醒（支持电池供电选项）。
- **多主题与多语言** — 内置多套明暗外观预设，支持简体中文与英文界面。

---

## 架构概览

```text
Ovis NSH（NSH 原生 UI + Rust ext/local-runtime）
   ├── 本地桥接（通过 ovis-server 运行 ovis-nsh-host.js）
   │      ├── herdr-core   （持久化终端与会话托管引擎）
   │      └── ovis-server  （HTTP/WS 接口、对话解析与进程识别）
   └── 远程电脑（直连 HTTP/WS 或端到端加密 Ovis Relay）
```

---

## 安装与构建

### 下载预构建产物

前往 [GitHub Actions](https://github.com/Ericsii/ovis-nsh/actions/workflows/ci.yml) 下载对应平台（`Linux x64/ARM64`、`macOS ARM64`、`Windows x64/ARM64`）的最新构建压缩包。

### 从源码运行与构建

#### 环境要求

- [Bun](https://bun.sh) `1.4.4`
- [Rust](https://www.rust-lang.org/tools/install)（stable 工具链）
- [NSH](https://github.com/longbridge/nsh) `0.8.1` 及当前平台的原生构建依赖：
  - **Linux**：`clang`、`libclang-dev`、`libgtk-4-dev`、`libwebkitgtk-6.0-dev`、`pkg-config`
  - **macOS**：Xcode Command Line Tools
  - **Windows**：Visual Studio Build Tools（C++ 桌面开发组件）

#### 本地运行

```sh
bun install --frozen-lockfile
bun start
```

首次启动会自动下载并校验已签名的本地运行时（`herdr-core` 与 `ovis-server`），无需克隆原版 `ovis` 仓库，随后自动打开独立的 `ovis-nsh` 会话。

#### 打包桌面应用

```sh
bun run package
```

打包产物输出在 `.nsh/out/` 目录。

#### 检查与测试

```sh
bun run check   # TypeScript + Rust 静态检查（nsh check App.tsx）
bun run test    # 单元测试与无头 UI 测试（nsh test）
```

---

## 目录结构

| 路径 | 说明 |
| --- | --- |
| `App.tsx` | 主应用入口、窗口生命周期与系统托盘管理 |
| `lib/` | UI 组件（侧栏、分屏画布、对话视图、输入框、文件面板、设置、主题、国际化等） |
| `ext/local-runtime/` | Rust 原生扩展模块，负责本地桥接生命周期、主机发现与系统防休眠 |
| `scripts/` | 运行时准备（`prepare-runtime.ts`）、打包脚本（`package.ts`）与托管脚本（`host/`） |
| `vendor/ovis/` | 同步自上游 Ovis 的共享协议定义与开源许可 |
| `fixtures/` | 应用图标、内置 Nerd Font 字体与测试/预览资源 |

---

## 参与贡献

欢迎提交 Issue 和 Pull Request。提交前请确保以下检查全部通过：

```sh
bun run check
bun run test
```

---

## 致谢

本项目的实现离不开以下优秀开源项目：

- **[Ovis](https://github.com/devswha/ovis)** — 提供上游后端服务、通信协议、Agent 集成与原始设计灵感。
- **[Herdr](https://herdr.dev)**（`herdr-core`）— 持久化终端与工作区会话运行引擎。
- **[NSH](https://github.com/longbridge/nsh)** — 基于 Rust 的跨平台原生 UI 运行时。
- **[Bun](https://bun.sh)** — 高性能 JS/TS 工具链，驱动构建脚本与内置服务端运行环境。
- **[Nerd Fonts (FiraCode)](https://www.nerdfonts.com/)** — 内置等宽终端字体，提供图标字形与编程连字支持。

---

## 开源协议

本项目基于 [MIT License](LICENSE) 开源。
