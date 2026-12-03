# Product

<!-- impeccable:product-schema 1 -->

## Platform

adaptive

## Users

Ovis NSH is for developers who use Ovis Desktop to manage terminal workspaces and coding agents. They may be starting a new task on their own computer, returning to a running shell, or working on another PC.

## Product Purpose

Provide a native alternative to the Electron desktop client on Linux, macOS and Windows. A developer should be able to change clients without restarting their work, or start a separate workspace without disturbing it. A smaller resource footprint is a goal, not a measured result.

## Operating Context

| Where the work lives | What the developer should be able to do | Current status |
| --- | --- | --- |
| Private local session | Create work in Ovis NSH, close the window, and return to the same terminals. No Relay or pairing is needed. | Implemented with a dedicated `ovis-nsh` herdr-core session. |
| Existing local session | Explicitly select a local session, including one used by Ovis Desktop, and resume its running panes. No copying, migration or remote pairing is needed. | Confirmed product requirement; not implemented yet. |
| Remote PC | Pair with a PC through its configured relay, including a self-hosted relay, and manage its workspaces. | The native client reuses Ovis's Relay pairing and transport protocols. |

## Capabilities and Constraints

- Use native NSH controls, including the terminal, rather than Electron or a WebView. Rust can handle platform-specific resources and process lifecycle.
- herdr owns sessions and terminals; NSH is a client. Switching sessions or closing a window must not terminate the work being left. Selecting an existing session does not transfer ownership of its processes to NSH.
- Ovis Desktop feature parity is the target, not a claim about the current build. `README.md` distinguishes implemented workflows from gaps, including split layout and advanced terminal features.
- Open decision: whether later launches remember the last selected local session. The confirmed requirement is explicit choice, not automatic attachment to an existing session.

## Product Principles

1. Local work needs no network setup. Offer Relay when the work is on another PC.
2. Show which session owns the work before the user types or closes a pane. An empty private session does not mean existing Desktop workspaces are gone.
3. Preserve running work and user intent: reconnecting must not replay input whose delivery is uncertain.

## Evidence on Hand

`App.tsx` contains the native workspace and terminal workflows. `ext/local-runtime/` manages the local bridge. `vendor/ovis/shared/` carries the upstream protocol sources. The Linux native workflow has been exercised with real terminal input; target provisioning alone does not establish macOS or Windows runtime parity.
