# Ovis NSH

An experimental native desktop client built with Native Shell (NSH). It uses native NSH views and the native `nsh/base` Terminal; it does not create a WebView. The terminal uses NSH's built-in `vte` emulator, not Ovis's libghostty frontend.

This is not yet a complete Ovis recreation. It reuses the unchanged Ovis `shared/` protocol, pairing, Relay Noise and Mux sources copied to `vendor/ovis/shared/`.

## Run

Requirements: NSH 0.8, Bun 1.4.4, Rust/Cargo and the native NSH build prerequisites for the desktop OS.

```sh
bun install
nsh check App.tsx
nsh test
nsh build App.tsx
bun start
```

By default, the native app starts a local Ovis server and a dedicated `herdr-core` session (`ovis-nsh`) on loopback. It works without Relay; **Remote PCs** is an optional route to other machines. The first run from source stages the local runtime from the sibling Ovis checkout and checks upstream-pinned herdr-core/Bun archives:

The Local session is separate from Ovis Desktop’s existing workspaces. When it has no panes, **No workspaces yet** offers **Create workspace** to open the name/folder form and start the first terminal. The connection remains connected while there is no selected terminal.

```sh
bun install
bun run prepare:runtime
bun start
```

Preparation requires an Ovis source checkout (the sibling directory by default, or pass its path). It stages the official Ovis server artifact and upstream SHA-256-pinned herdr-core 0.1.17/Bun 1.4.4 for `linux-x64`, `linux-arm64`, `darwin-x64`, `darwin-arm64` or `win32-x64`; select a build target with `--target=…`. `--installed-runtime` can reuse the build host’s installed Ovis runtime after matching its versions, recording binary hashes and provenance. Nothing is installed globally. Runtime files are ignored build outputs under `.ovis-nsh/runtime/<target>`.

The native Rust module owns sidecar startup and shutdown; TSX never runs a shell or needs PATH configuration. Unix packages include Ovis’s verified Rust PTY host and ACP keeper alongside the server, so terminal panes attach and stream directly rather than falling back to mirror mode. Core config/state are private to this app profile, with a short private Unix socket directory when needed. Closing the app gracefully stops the Ovis bridge, leaving its core and terminals for the next start. Windows retains Ovis’s upstream mirror behavior.

`bun run package` packages for the build machine’s desktop OS and CPU: Linux directory/archive, a macOS app/zip, or Windows directory/zip. The matching runtime is carried beside the runner (inside `Contents/Resources/ovis` on macOS). macOS runtime binaries and the final app are signed after resources are added; set `OVIS_NSH_SIGN_IDENTITY` for a distribution identity, otherwise the app is ad-hoc signed. Packages have no Ovis-source dependency. Build per-architecture packages on their OS; this project does not create a universal macOS binary.

For remote pairing, use the 10-character Relay rendezvous code from **Show a code to type** or the PC’s full pairing link. A six-digit pairing code alone does not identify or locate a PC; use the complete offer link instead. Offer links carry their Relay endpoint, including custom Relay deployments.

The first Relay pairing stores an exportable P-256 private JWK in NSH's app-private storage. This allows device-key restoration after restart; it is less protected than Ovis's browser IndexedDB non-extractable `CryptoKey` storage. The local storage is private to this app, but the private key is exportable to the native application runtime.

## Implemented native areas

- Relay offer lookup and Ovis Noise/Mux pairing/sign-in source integration; P-256 key persistence and signature verification are covered by a native-runtime fixture.
- Existing PC, workspace and pane roster navigation; terminal attach, input readiness, resize and native terminal display.
- Relay `/api/session` and `/ws` adapters, terminal-safe `submit` / queue / hold, pending-message Send now / Discard, and prompt answers through `/api/pane/prompt/answer`.
- Workspace/tab/pane create, rename and confirmed close requests; split creation is sent to the server, but the client does not yet render recursive side-by-side layouts.
- Chat transcript display and a text-file browser/editor. File saves use the server's revision check; unsaved file drafts persist per PC/machine/file path, and stale revisions do not overwrite the PC's version.
- Terminal text size and a persistent System / English / 简体中文 interface language.

## Known parity gaps

- Split panes are selectable in a list, not displayed in a recursive split layout. There is no tab/workspace reorder or worktree UI.
- The terminal does not use libghostty and lacks Ovis's advanced terminal capabilities, selection/copy/scrollback synchronization, geometry/layout handling, key bindings, terminal history, and full attach ACK/flow-control integration.
- Chat is a read-only transcript plus the basic server submit/queue/hold and pending actions. It does not implement agent-specific chat rendering, streaming details, tools/cards, approvals, drafts reconciliation, images, attachments, or the full disconnect UX.
- Prompt UI handles basic single/multi-choice and custom answers, not every multi-step/agent-specific prompt workflow.
- Files are limited to directory listing and revision-checked text editing. There is no binary/media/PDF viewing, download/upload, Git diff, repository operations, or file mutation workflow.
- No local server settings/accounts integration, direct/Tailscale/SSH PC management, machine setup/install, browser integration, notifications, tray or app updates.
- Isolated native-runtime Relay verification passed for Noise/PAIR admission, restored-device AUTH, a streamed Mux HTTP response, and a Mux WebSocket ping/pong. It used a disposable loopback Ovis Relay/server with no live herdr session and a socket-factory seam mapping the fixture's advertised `wss://127.0.0.1` to plain loopback `ws://`. Production TLS, public/account Relay enrollment, and real remote PCs are not verified by that test.

## Language and live Chat

Choose **Settings → Language** to follow the system or use English or 简体中文. The choice applies immediately and is saved on this device. The first supported system language wins; otherwise the interface uses English. Pane names, prompts, conversation content, file contents and server-provided diagnostics are not translated.

To add a language, add a catalog alongside `lib/locales/en.ts` using the same semantic keys and named `%{parameters}`. Declare it with `satisfies Catalog` and register its BCP 47 tag, native language name and catalog in `lib/i18n.ts`. The Settings choices come from that registry. Run `nsh test Locale.test.tsx` for catalog, parameter and language-switch coverage.

Chat follows the newest recorded message while you are at the bottom. Scroll up to read without losing your place; **Jump to latest** resumes following.

## Syncing the Ovis protocol sources

`vendor/ovis/shared/` is an intentional source copy so this project builds independently of the Ovis checkout. Its upstream repository/revision and license are in `vendor/ovis/source.json` and `vendor/ovis/`. To refresh it from the sibling checkout, run:

```sh
bun run sync:ovis
```

Or give another checkout path: `bun run sync:ovis /path/to/ovis`. The sync copies upstream `shared/` TypeScript/JSON sources without editing them; review and run the focused native checks after syncing.

This project is not affiliated with the Native Shell maintainers. Ovis protocol and product sources retain their upstream license and notices.