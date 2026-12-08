# Ovis NSH

Ovis 的实验性原生桌面客户端，支持 Linux、macOS 和 Windows。可以在同一工作区切换终端、Agent 对话和文件。终端内置 Nerd Font，编程连字可在设置中开关。

![Linux GTK 实机截图：工作区侧栏、Agent 对话和消息输入框](docs/media/workspace.png)

[观看桌面操作演示（GIF）](docs/media/workspace.gif)

## 从源码运行

安装 Bun 1.4.4、Rust 和 NSH 0.8.1，以及当前系统所需的 NSH 原生构建依赖。在项目根目录执行：

```sh
git clone https://github.com/devswha/ovis.git ../ovis
git -C ../ovis checkout 7d0244ef050e5d989e9e3fcd43f54b83e2d7263a
bun install --cwd ../ovis --frozen-lockfile
bun install --frozen-lockfile
bun start
```

首次启动会准备本地运行时，随后打开独立的 `ovis-nsh` 会话。需要连接另一台电脑时，可在应用中通过 Relay 配对。
