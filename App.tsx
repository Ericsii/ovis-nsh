import "./lib/runtime.ts";
import { cleanup, computed, effect, keymap, LayoutAnimation, mount, openUrl, reduceMotion, signal, Storage, Text, token, View } from "nsh";
import { Dialog, Input, Terminal, type TerminalRef } from "nsh/base";
import { Application, Tray, Window, type WindowRef } from "nsh/desktop";
import appIcon from "./fixtures/assets/icon.png";
import type { HerdrPane, Machine, PendingMessage, SessionSnapshot } from "./vendor/ovis/shared/protocol.ts";
import type { RelayDevice } from "./vendor/ovis/shared/relay-device.ts";
import { devices, directConnection, fetchSnapshot, machinePath, messageOf, paneInSnapshot, PaneSession, relayConnection, type Connection } from "./lib/client.ts";
import { PaneTools } from "./lib/PaneTools.tsx";
import { isOnBattery, LocalManager, readHostInfo, setKeepAwake, type HostInfo } from "./lib/local.ts";
import { restoreLanguage, show, t, type Copy } from "./lib/i18n.ts";
import { Action, FieldLabel, Notice, Reveal, shift, ui } from "./lib/Atlas.tsx";
import { restoreAppearance } from "./lib/theme.ts";
import { appSettings, restoreAppSettings, SHORTCUT_DEFINITIONS, shortcutFor, updateAppSettings } from "./lib/settings.ts";
import { paneSessionTitle, Sidebar } from "./lib/Sidebar.tsx";
import { TopBar } from "./lib/TopBar.tsx";
import { SplitCanvas } from "./lib/SplitCanvas.tsx";
import { InactiveTerminalView } from "./lib/InactivePanePreview.tsx";
import { ChatPane } from "./lib/ChatPane.tsx";
import { ComposerBar } from "./lib/ComposerBar.tsx";
import { FilesPanel } from "./lib/FilesPanel.tsx";
import { ConnectionsView } from "./lib/ConnectionsView.tsx";
import { SettingsModal, type SettingsPageId } from "./lib/SettingsModal.tsx";
import { NewSessionModal, type NewSessionModalProps } from "./lib/NewSessionModal.tsx";
import { CommandPaletteModal } from "./lib/CommandPaletteModal.tsx";
import { Icon } from "./lib/Icons.tsx";
import { DesktopStatus } from "./lib/DesktopStatus.tsx";
import { terminalFont } from "./lib/terminalFont.ts";
import type { AgentKind } from "./vendor/ovis/shared/agents.ts";
import type { SlashCommand } from "./vendor/ovis/shared/protocol.ts";
import type { PaneModelState } from "./vendor/ovis/shared/pane-model.ts";
import type { WorkspaceCreated } from "./vendor/ovis/shared/workspace-lifecycle.ts";
import { submitNotTyped } from "./vendor/ovis/shared/submit-outcome.ts";

const paneLabel = (pane: SessionSnapshot["panes"][number]): string => pane.label || pane.terminal_title_stripped || pane.title || pane.agent || pane.pane_id;
const hasPaneAgent = (pane: SessionSnapshot["panes"][number] | undefined): boolean => Boolean(pane?.agent || pane?.display_agent || pane?.agent_kind || pane?.agent_session?.agent);
const paneAgentKey = (pane: SessionSnapshot["panes"][number] | undefined): string => [pane?.agent ?? "", pane?.display_agent ?? "", pane?.agent_kind ?? "", pane?.agent_session?.agent ?? "", pane?.agent_session?.value ?? ""].join("\0");

function App() {
  const connection = signal<Connection | null>(null);
  const machines = signal<Machine[]>([]);
  const machine = signal("local");
  const snapshot = signal<SessionSnapshot | null>(null);
  const selected = signal<string | null>(null);
  const status = signal<Copy>(() => t("shell.offline"));
  const error = signal<Copy>("");
  const working = signal(false);
  const submittingPanes = signal<Readonly<Record<string, number>>>({});
  const canQueue = signal(false);
  const relayWorking = signal(false);
  const connecting = signal(true);
  const settings = signal(false);
  const address = signal("http://127.0.0.1:7317");
  const relay = signal("wss://relay.ovis.sh");
  const code = signal("");
  const paired = signal<RelayDevice[]>([]);
  const verification = signal<{ heading: Copy; detail: Copy } | null>(null);
  const inputReady = signal(false);
  const host = signal<HostInfo | null>(null);
  const fontSize = computed(() => appSettings().terminalFontSize);
  const newTabWorkspace = signal<string | null>(null);
  const paletteOpen = signal(false);
  const settingsPage = signal<SettingsPageId>("appearance");
  const filesOpen = signal(false);
  const model = signal<PaneModelState | null>(null);
  const commands = signal<SlashCommand[]>([]);
  const agents = signal<AgentKind[]>([]);
  const paneTitles = signal<Readonly<Record<string, string>>>({});
  const showNew = signal(false);
  const watching = signal(true);
  const consentOpen = signal(false);
  const tool = signal<"chat" | "files" | "prompt" | null>(null);
  const contentRevision = signal(0);
  const draft = signal("");
  const pending = signal<PendingMessage[]>([]);
  const rename = signal<"workspace" | "tab" | "pane" | null>(null);
  const label = signal("");
  const closing = signal<"workspace" | "tab" | "pane" | null>(null);
  const drafts = new Map<string, string>();
  const compact = signal(false);
  const laneWidth = signal(0);
  const updateBanner = computed(() => {
    const pc = machines().find(item => item.updating);
    if (!pc?.updating) return "";
    const {step,progress} = pc.updating;
    return [t("bridge.updating", {pc:pc.name}), step, progress?.total ? Math.round(progress.done * 100 / progress.total)+"%" : ""].filter(Boolean).join(" · ");
  });
  const source = signal<"private" | "direct" | "relay">("private");
  const connectionIssue = signal<{ kind: "relay" | "direct"; message: Copy } | null>(null);
  let terminal: TerminalRef | undefined;
  let mainWindow: WindowRef | undefined;
  let session: PaneSession | undefined;
  let measuredGrid: { cols: number; rows: number } | undefined;
  let rememberedPane: string | null = null;
  let attempt: AbortController | undefined;
  let consent: { promise: Promise<void>; resolve(): void; reject(reason: unknown): void } | undefined;
  let generation = 0;
  let refreshEpoch = 0, pushVersion = 0;
  let refreshing: Promise<void> | undefined, refreshAgain = false;
  const resetRefresh = (): void => { ++refreshEpoch; refreshing = undefined; refreshAgain = false; };
  const chosen = computed(() => snapshot()?.panes.find((pane) => pane.pane_id === selected()));
  const tabs = computed(() => snapshot()?.tabs.filter((tab) => tab.workspace_id === chosen()?.workspace_id) ?? []);
  const machineName = computed(() => machines().find(pc => pc.id === machine())?.name || host()?.hostname || t("shell.computer"));
  const connectedEmpty = computed(() => !connecting() && connection() !== null && snapshot() !== null && chosen() === undefined);
  const connectionsOpen = computed(() => connecting() || !connection());
  const workspaceName = computed(() => snapshot()?.workspaces.find(w => w.workspace_id === chosen()?.workspace_id)?.label || chosen()?.workspace_id || "");
  const rememberPaneTitle = (paneId: string, title: string): void => {
    const clean = title.trim();
    if (!clean || paneTitles()[paneId] === clean) return;
    paneTitles.update(current => ({ ...current, [paneId]: clean }));
  };
  const tabTitles = computed<Readonly<Record<string, string>>>(() => {
    const titles = paneTitles();
    const result: Record<string, string> = {};
    for (const pane of snapshot()?.panes ?? []) {
      const value = paneSessionTitle(pane, titles[pane.pane_id]);
      if (value && (!result[pane.tab_id] || pane.pane_id === selected())) result[pane.tab_id] = value;
    }
    return result;
  });
  const windowTitle = computed(() => {
    const active = chosen();
    const sessionTitle = paneSessionTitle(active, active ? paneTitles()[active.pane_id] : undefined);
    const ws = workspaceName();
    if (sessionTitle && ws && sessionTitle !== ws) return `${sessionTitle} · ${ws} · Ovis`;
    if (sessionTitle) return `${sessionTitle} · Ovis`;
    return ws ? `${ws} · Ovis` : "Ovis";
  });
  const canManage = computed(() => connection() !== null && !watching() && !working() && !machines().find(pc => pc.id === machine())?.view_only);
  const submitting = computed(() => { const id = selected(); return id !== null && (submittingPanes()[id] ?? 0) > 0; });
  const editingSurface = computed(() => !connectionsOpen() && !settings() && !showNew());
  const report = (cause: unknown): void => { error.set(() => messageOf(cause)); };

  void restoreLanguage().catch(report);
  void restoreAppearance().catch(report);
  void readHostInfo().then(host.set).catch(report);
  const savePaired = async (): Promise<void> => { paired.set(await devices.list()); };
  const cancel = (): void => {
    attempt?.abort(); attempt = undefined;
    consent?.reject(new Error(t("pair.cancelled"))); consent = undefined;
    consentOpen.set(false);
    verification.set(null); working.set(false); relayWorking.set(false);
  };
  const disconnect = (): void => {
    ++generation; cancel();
    resetRefresh();
    session?.close(); session = undefined;
    const previous = connection();
    if (previous && selected()) {
      const key = `${previous.id}\0${machine()}\0${selected()}`;
      const value = draft(); drafts.set(key, value);
      void Storage.setItem(`ovis:draft:${JSON.stringify([previous.id, machine(), selected()])}`, value).catch(report);
    }
    connection.set(null); previous?.close();
    status.set(() => t("shell.offline")); selected.set(null); pending.set([]); rename.set(null); closing.set(null);
    machines.set([]); snapshot.set(null); inputReady.set(false); submittingPanes.set({}); canQueue.set(false);
  };
  const choose = (pane: string | null): void => {
    if (pane !== selected()) {
      rename.set(null); closing.set(null); filesOpen.set(false);
      const target = snapshot()?.panes.find(p => p.pane_id === pane);
      const view = appSettings().defaultView;
      tool.set(view === "chat" || (view === "auto" && hasPaneAgent(target)) ? "chat" : null);
    }
    const active = connection();
    if (active) {
      const current = selected();
      if (current !== null) drafts.set(`${active.id}\0${machine()}\0${current}`, draft());
      draft.set(pane !== null ? drafts.get(`${active.id}\0${machine()}\0${pane}`) ?? "" : "");
    }
    selected.set(pane); session?.select(pane);
  };
  const takeSnapshot = (value: SessionSnapshot): void => {
    const previous = chosen();
    snapshot.set(value);
    const pane = paneInSnapshot(value, selected() ?? rememberedPane);
    rememberedPane = null;
    if (pane !== selected()) choose(pane);
    else if (pane !== null) {
      const next = value.panes.find((item) => item.pane_id === pane);
      if (paneAgentKey(previous) !== paneAgentKey(next)) contentRevision.update(v => v + 1);
    }
    if (pane === null) {
      inputReady.set(false);
      status.set(() => t("state.noWorkspace"));
    }
  };
  const refresh = (): Promise<void> => {
    const active = connection(), target = machine(), epoch = refreshEpoch;
    if (!active) return Promise.resolve();
    refreshAgain = true;
    if (refreshing) return refreshing;
    refreshing = (async () => {
      try {
        while (epoch === refreshEpoch && refreshAgain) {
          refreshAgain = false;
          const version = pushVersion;
          try {
            const [roster, value] = await Promise.all([active.request<{machines:Machine[]}>("/api/machines"), fetchSnapshot(active,target)]);
            if (epoch !== refreshEpoch) return;
            machines.set(roster.machines);
            if (version === pushVersion) takeSnapshot(value);
          } catch (cause) { if (epoch === refreshEpoch) report(cause); }
        }
      } finally { if (epoch === refreshEpoch) refreshing = undefined; }
    })();
    return refreshing;
  };
  effect(() => {
    if (!connection()) return;
    const timer = setInterval(() => { void refresh(); }, 3000);
    cleanup(() => clearInterval(timer));
  });
  const visibleTool = computed(() => { const view = tool(); return editingSurface() && (view === "chat" || view === "prompt") ? view : null; });
  effect(() => { const view = visibleTool(); session?.showTool(view); });
  const useMachine = (id: string, targetPane?: string): void => {
    if (!connection()) return;
    resetRefresh(); session?.close(); machine.set(id); snapshot.set(null); terminal?.reset();
    const savedKey = [...drafts.keys()].find((key) => key.startsWith(`${connection()!.id}\0${id}\0`));
    rememberedPane = targetPane ?? savedKey?.split("\0")[2] ?? null;
    selected.set(null); draft.set("");
    status.set(() => t("state.connecting")); inputReady.set(false); submittingPanes.set({}); canQueue.set(false);
    session = new PaneSession(connection()!, {
      snapshot: value => { ++pushVersion; takeSnapshot(value); }, output: (data) => terminal?.write(data), reset: () => terminal?.reset(),
      state: (value, ready) => { status.set(value); inputReady.set(ready); },
      features: value => canQueue.set(value.has("pending-input")),
      changed: kind => { if (kind === "session") void refresh(); else if (kind === visibleTool()) contentRevision.update(value => value + 1); },
      paneStatus: message => {
        const current = snapshot();
        if (!current) return;
        const target = current.panes.find(p => p.pane_id === message.pane_id);
        if (!target || !hasPaneAgent(target)) { void refresh(); return; }
        if (target.agent_status !== message.agent_status) {
          snapshot.set({
            ...current,
            panes: current.panes.map(p => p.pane_id === message.pane_id ? { ...p, agent_status: message.agent_status } : p),
            agents: current.agents.map(a => a.pane_id === message.pane_id ? { ...a, agent_status: message.agent_status } : a),
          });
        }
      },
      role: watching.set, pending: pending.set,
    });
    session.showTool(visibleTool()); session.connect(id);
    if (measuredGrid) session.resize(measuredGrid.cols, measuredGrid.rows);
    session.select(selected()); void refresh();
  };
  const useConnection = async (active: Connection, kind: "private" | "direct" | "relay"): Promise<void> => {
    session?.close(); session = undefined;
    const previous = connection();
    if (previous && previous !== active) {
      if (selected()) {
        const key = `${previous.id}\0${machine()}\0${selected()}`, value = draft();
        drafts.set(key, value);
        await Storage.setItem(`ovis:draft:${JSON.stringify([previous.id, machine(), selected()])}`, value);
      }
      previous.close();
    }
    source.set(kind); showNew.set(false); closing.set(null); rename.set(null); settings.set(false);
    connectionIssue.set(null);
    watching.set(active.role === "watch"); connection.set(active); connecting.set(false); verification.set(null); error.set("");
    rememberedPane = null;
    status.set(() => t("state.loading")); useMachine("local"); await savePaired();
  };
  const ask = (heading: Copy, detail: Copy): Promise<void> => {
    consent = Promise.withResolvers<void>(); verification.set({ heading, detail }); consentOpen.set(true);
    return consent.promise.finally(() => { consent = undefined; consentOpen.set(false); verification.set(null); });
  };
  const connect = async (kind: "direct" | "relay", saved?: RelayDevice): Promise<void> => {
    cancel(); error.set(""); working.set(true); relayWorking.set(kind === "relay");
    connectionIssue.set(null);
    const ticket = ++generation; const controller = new AbortController(); attempt = controller;
    try {
      const active = kind === "direct" ? directConnection(address().trim()) : await relayConnection(saved ?? code().trim(), {
        signal: controller.signal, relay: relay().trim(),
        compare: (digits) => ask(() => t("pair.compare"), () => t("pair.compareDetail", {digits: digits.replace(/(.{3})/, "$1 ")})),
        approveOffer: (offer) => ask(() => t("pair.identity"), () => t("pair.identityDetail", {name:offer.name ?? t("pair.pc"), id:offer.server_id})),
        fingerprint: (fingerprint) => verification.set({ heading: () => t("pair.approve"), detail: () => t("pair.fingerprint", {fingerprint}) }),
        closed: (reason) => { if (generation === ticket) { inputReady.set(false); status.set(reason); } },
      });
      if (kind === "direct") {
        const roster = await active.request<{machines:Machine[]}>("/api/machines");
        if (!Array.isArray(roster.machines)) throw new Error(t("error.connection"));
      }
      if (generation !== ticket || controller.signal.aborted) { active.close(); return; }
      await useConnection(active, kind);
      code.set("");
      if (kind === "direct") {
        await updateAppSettings({ connectionMode: "direct", directAddress: address().trim() });
      }
    } catch (cause) { if (generation === ticket && !controller.signal.aborted) connectionIssue.set({kind, message:() => messageOf(cause)}); }
    finally { if (generation === ticket) { working.set(false); relayWorking.set(false); attempt = undefined; } }
  };
  const action = async (path: string, body: unknown): Promise<boolean> => {
    const active = connection(); if (!active || !canManage()) return false;
    const ticket = generation; working.set(true); error.set("");
    try { await active.request(machinePath(machine(), path), "POST", body); if (ticket !== generation) return false; await refresh(); return ticket === generation; }
    catch (cause) { if (ticket === generation) report(cause); return false; }
    finally { if (ticket === generation) working.set(false); }
  };
  const adjustSubmitting = (paneId: string, delta: 1 | -1): void => {
    submittingPanes.update((current) => {
      const next = (current[paneId] ?? 0) + delta;
      if (next <= 0) {
        if (!(paneId in current)) return current;
        const copy = { ...current };
        delete copy[paneId];
        return copy;
      }
      return { ...current, [paneId]: next };
    });
  };
  const submit = async (delivery: "immediate" | "queue" | "hold"): Promise<void> => {
    const paneId = selected(), active = connection(), target = machine();
    if (!session || !paneId || !active || !draft().trim()) return;
    const sent = draft();
    const inFlight = (submittingPanes()[paneId] ?? 0) > 0;
    const effectiveDelivery = delivery === "immediate" && session.supportsPendingInput() && (inFlight || chosen()?.agent_status === "working")
      ? "queue"
      : delivery;
    error.set("");
    draft.set("");
    drafts.set(`${active.id}\0${target}\0${paneId}`, "");
    adjustSubmitting(paneId, 1);
    try {
      const receipt = await session.submit(sent, effectiveDelivery);
      if (!receipt.ok) {
        error.set(receipt.message ?? receipt.code ?? (() => t("message.rejected")));
        if (receipt.code && submitNotTyped(receipt.code) && selected() === paneId && connection() === active && machine() === target && draft() === "") {
          draft.set(sent);
          drafts.set(`${active.id}\0${target}\0${paneId}`, sent);
        }
      }
    } catch (cause) { report(cause); }
    finally { adjustSubmitting(paneId, -1); }
  };
  const changePending = async (id: string, change: "steer" | "discard"): Promise<void> => {
    try { const receipt = await session?.pendingAction(id, change); if (receipt && !receipt.ok) error.set(receipt.message ?? receipt.code ?? (() => t("message.unchanged"))); }
    catch (cause) { report(cause); }
  };
  const interrupt = (): void => {
    if (!session?.stop()) error.set(() => t("error.notReady"));
  };
  const lifecycle = async (kind: "workspace" | "tab" | "pane", operation: "rename" | "close"): Promise<void> => {
    const pane = chosen(); if (!pane) return;
    const id = kind === "workspace" ? pane.workspace_id : kind === "tab" ? pane.tab_id : pane.pane_id;
    if (await action(`${kind}/${operation}`, { [`${kind}_id`]: id, ...(operation === "rename" ? { label: label() } : {}) })) { rename.set(null); closing.set(null); }
  };

  const localStatus = signal<Copy>(() => t("local.starting"));
  const local = new LocalManager(localStatus.set, (text) => { localStatus.set(text); error.set(text); });
  const openLocal = async (restart = false): Promise<void> => {
    disconnect(); settings.set(false); working.set(true); error.set("");
    const ticket = ++generation;
    try {
      if (restart) await local.stop();
      const active = await local.start();
      if (generation !== ticket) { active.close(); return; }
      await useConnection(active, "private");
      void updateAppSettings({ connectionMode: "private" }).catch(report);
    } catch (cause) { if (generation === ticket) report(cause); }
    finally { if (generation === ticket) working.set(false); }
  };
  void restoreAppSettings().then(() => {
    const prefs = appSettings();
    address.set(prefs.directAddress);
    relay.set(prefs.relayUrl);
    if (prefs.connectionMode === "direct") {
      void connect("direct");
    } else {
      void openLocal();
    }
  }).catch((cause) => {
    report(cause);
    void openLocal();
  });
  cleanup(() => { void setKeepAwake(false); Tray.set(null); void local.stop(); });
  const showMainWindow = (): void => { mainWindow?.show(); mainWindow?.focus(); };
  const hideToTray = (): void => { if (mainWindow) mainWindow.hide(); };
  const quit = async (): Promise<void> => {
    void setKeepAwake(false);
    Tray.set(null);
    disconnect();
    try { await local.stop(); Application.quit(); }
    catch (cause) { report(cause); Application.cancelQuitRequest(); }
  };
  cleanup(Application.on("quitRequest", quit));
  cleanup(Application.on("reopen", showMainWindow));
  cleanup(Application.on("secondInstance", showMainWindow));
  Application.setQuitMode("explicit");
  Application.setQuitRequestOptions({ system: true });
  const onBattery = signal(false);
  const workingAgents = computed(() => snapshot()?.panes.filter(p => p.agent_status === "working").length ?? 0);
  const keepingAwake = computed(() => {
    const prefs = appSettings();
    return Boolean(connection()) && prefs.keepAwakeWhileWorking && workingAgents() > 0 && (!onBattery() || prefs.keepAwakeOnBattery);
  });
  effect(() => {
    if (workingAgents() <= 0) return;
    let active = true;
    const poll = () => { void isOnBattery().then(v => { if (active) onBattery.set(v); }); };
    poll();
    const timer = setInterval(poll, 30_000);
    cleanup(() => { active = false; clearInterval(timer); });
  });
  effect(() => { void setKeepAwake(keepingAwake()); });
  const browserUrl = computed(() => {
    const active = connection();
    if (active && (active.id.startsWith("http://") || active.id.startsWith("https://"))) return active.id;
    return host()?.activeOrigin ?? null;
  });
  effect(() => {
    const prefs = appSettings();
    const count = workingAgents();
    const holding = keepingAwake();
    const awakeText = holding ? (count === 1 ? t("tray.keepingAwakeOne") : t("tray.keepingAwakeMany", { count })) : null;
    const url = browserUrl();
    const busy = working();
    Tray.set({
      icon: appIcon,
      tooltip: awakeText ? `Ovis NSH: ${awakeText}` : "Ovis NSH",
      onClick: showMainWindow,
      menu: [
        ...(awakeText ? [{ label: awakeText, disabled: true }, { type: "separator" as const }] : []),
        { label: t("tray.open"), onSelect: showMainWindow },
        { label: t("tray.openBrowser"), disabled: !url, onSelect: () => { if (url) void openUrl(url); } },
        { type: "separator" },
        {
          label: t("tray.keepAwake"),
          submenu: [
            { label: t("tray.whileWorking"), checked: prefs.keepAwakeWhileWorking, onSelect: () => { void updateAppSettings({ keepAwakeWhileWorking: !prefs.keepAwakeWhileWorking }).catch(report); } },
            { label: t("tray.alsoOnBattery"), checked: prefs.keepAwakeOnBattery, disabled: !prefs.keepAwakeWhileWorking, onSelect: () => { void updateAppSettings({ keepAwakeOnBattery: !prefs.keepAwakeOnBattery }).catch(report); } },
          ],
        },
        { type: "separator" },
        { label: t("tray.restartServer"), disabled: busy, onSelect: () => { showMainWindow(); void openLocal(true); } },
        { type: "separator" },
        { label: t("tray.quit"), onSelect: () => { void quit(); } },
      ],
    });
  });
  void savePaired().catch(report);
  const forget = (id: string) => { void devices.remove(id).then(savePaired).catch(report); };
  cleanup(disconnect);
  const selectedLabel = (kind: "workspace" | "tab" | "pane"): string => kind === "workspace" ? workspaceName() : kind === "tab" ? (tabs().find(tab => tab.tab_id === chosen()?.tab_id)?.label || t("workspace.tabNumber", {number:tabs().find(tab => tab.tab_id === chosen()?.tab_id)?.number ?? ""})) : chosen() ? paneLabel(chosen()!) : "";
  const kindLabel = (kind: "pane" | "tab" | "workspace"): string => t(`workspace.${kind}`);
  const showConnections = (): void => { settings.set(false); connecting.set(true); };
  const back = (): void => { settings.set(false); connecting.set(!connection()); showNew.set(false); };
  // The composer disappears with the files/prompt tools: animate the frames that move, once.
  const chooseTool = (value: "chat" | "files" | "prompt" | null): void => {
    if (!reduceMotion() && value !== tool()) LayoutAnimation.configureNext(LayoutAnimation.create(160, "easeInEaseOut"));
    tool.set(value);
  };

  const updateBridge = async (pc: Machine, cancel: boolean) => {
    const active = connection();
    if (!active || active.role !== "drive" || working() || pc.view_only) return;
    working.set(true);
    try {
      const path = "/api/machines/" + encodeURIComponent(pc.id);
      await active.request(path + (cancel ? "/update" : "/update-bridge"), cancel ? "DELETE" : "POST", !cancel && pc.ovis_update?.revision ? {revision:pc.ovis_update.revision} : undefined);
      if (active === connection()) await refresh();
    } catch (cause) { if (active === connection()) report(cause); } finally { if (active === connection()) working.set(false); }
  };
  effect(() => {
    if (!machines().some(pc => pc.updating)) return;
    const timer = setTimeout(() => void refresh(), 1500);
    return () => clearTimeout(timer);
  });
  const toggleSidebar = () => { void updateAppSettings({sidebarCollapsed: !appSettings().sidebarCollapsed}).catch(report); };
  const openSettings = (page: SettingsPageId = "appearance") => { settingsPage.set(page); showNew.set(false); settings.set(true); };
  const selectPane = (id: string) => { back(); if (selected() !== id) choose(id); };
  const selectWorkspace = (id: string) => {
    const snap = snapshot();
    const tab = snap?.workspaces.find(w => w.workspace_id === id)?.active_tab_id;
    const pane = snap?.panes.find(p => p.workspace_id === id && p.tab_id === tab) ?? snap?.panes.find(p => p.workspace_id === id);
    if (pane) selectPane(pane.pane_id);
  };
  const selectTab = (id: string) => { const pane = snapshot()?.panes.find(p => p.tab_id === id); if (pane) selectPane(pane.pane_id); };
  const beginCreate = (workspaceId: string | null = null) => {
    if (!canManage()) return;
    back(); error.set(""); newTabWorkspace.set(workspaceId); showNew.set(true);
  };
  const createSession: NewSessionModalProps["onSubmit"] = async payload => {
    const active = connection(), target = machine();
    if (!active || !canManage()) return false;
    working.set(true); error.set("");
    try {
      const created = await active.request<WorkspaceCreated>(machinePath(target, payload.mode + "/create"), "POST", {
        ...(payload.label && {label:payload.label}), ...(payload.cwd && {cwd:payload.cwd}),
        ...(payload.workspaceId && {workspace_id:payload.workspaceId}),
        ...(payload.agentKind && {agent:{kind:payload.agentKind, ...(payload.agentArgs?.length && {args:payload.agentArgs})}}),
        ...(payload.firstMessage && {first_message:payload.firstMessage}),
      });
      if (connection() !== active || machine() !== target) return false;
      await refresh();
      if (connection() !== active || machine() !== target) return false;
      if (created.pane_id) choose(created.pane_id);
      if (created.error) error.set(created.error.message);
      if (payload.firstMessage && (created.error || !created.first_message || "error" in created.first_message)) draft.set(payload.firstMessage);
      return true;
    } catch (cause) { report(cause); return false; }
    finally { if (connection() === active) working.set(false); }
  };
  const requestRename = (kind: "workspace" | "tab" | "pane") => { if (canManage()) { label.set(selectedLabel(kind)); rename.set(kind); } };
  const requestClose = (kind: "workspace" | "tab" | "pane") => { if (canManage()) closing.set(kind); };
  const split = (direction: "right" | "down") => { if (chosen() && canManage()) void action("pane/split", {pane_id:selected(), direction}); };
  const toggleFiles = () => { if (chosen()) filesOpen.set(!filesOpen()); };
  const toggleLens = () => { if (chosen()) chooseTool(tool() === "chat" ? null : "chat"); };
  const runCommand = (id: string) => {
    switch (id) {
      case "command-palette": paletteOpen.set(true); break;
      case "settings": case "settings-appearance": openSettings(); break;
      case "settings-shortcuts": openSettings("shortcuts"); break;
      case "new-workspace": beginCreate(); break;
      case "new-tab": if (chosen()) beginCreate(chosen()!.workspace_id); break;
      case "split-right": split("right"); break;
      case "split-down": split("down"); break;
      case "toggle-sidebar": toggleSidebar(); break;
      case "toggle-lens": toggleLens(); break;
      case "toggle-files": toggleFiles(); break;
      case "connections": showConnections(); break;
    }
  };
  effect(() => {
    if (settings() || showNew() || paletteOpen() || rename() || closing() || verification()) return;
    const unbind = SHORTCUT_DEFINITIONS.map(({id}) => keymap.bind(shortcutFor(id), () => runCommand(id)));
    return () => unbind.forEach(remove => remove());
  });
  effect(() => {
    const active = connection(), target = machine(); let current = true;
    agents.set([]);
    if (active) void active.request<{agents:AgentKind[]}>(machinePath(target,"agents")).then(v => {if (current) agents.set(v.agents ?? []);}).catch(() => {});
    return () => { current = false; };
  });
  const agentId = computed(() => hasPaneAgent(chosen()) ? selected() : null);
  effect(() => {
    const active = connection(), target = machine(), id = agentId(); let current = true;
    commands.set([]); model.set(null);
    if (active && id) {
      const query = "?pane_id=" + encodeURIComponent(id);
      void active.request<{commands:SlashCommand[]}>(machinePath(target,"pane/commands"+query)).then(v => { if (current) commands.set(v.commands ?? []); }).catch(() => {});
      void active.request<PaneModelState>(machinePath(target,"pane/model"+query)).then(v => { if (current) model.set(v); }).catch(() => {});
    }
    return () => { current = false; };
  });
  const selectModel = async (change: {model?: string; effort?: string}) => {
    const active = connection(), target = machine(), id = selected();
    if (!active || !id || !canManage()) return;
    working.set(true);
    try { const result = await active.request<PaneModelState>(machinePath(target,"pane/model"),"POST",{pane_id:id,...change});
      if (active === connection() && target === machine() && id === selected()) model.set(result);
    } catch (cause) { report(cause); } finally { working.set(false); }
  };
  const docked = computed(() => !compact() && appSettings().fileOpen === "panel");
  const tabPanes = computed(() => snapshot()?.panes.filter(p => p.tab_id === chosen()?.tab_id) ?? []);
  const terminalVisible = computed(() => editingSurface() && Boolean(chosen()) && tool() === null && !(filesOpen() && !docked()));
  const focusTerminal = (): void => {
    if (!terminalVisible()) return;
    terminal?.focus();
    setTimeout(() => { if (terminalVisible()) terminal?.focus(); }, 0);
  };
  effect(() => {
    selected();
    if (terminalVisible()) focusTerminal();
  });
  const renderPane = (pane: () => HerdrPane | undefined, isSelected: () => boolean) => {
    const showChat = computed(() => {
      const current = pane();
      if (!current) return false;
      if (isSelected()) return tool() === "chat";
      const view = appSettings().defaultView;
      return hasPaneAgent(current) && (view === "chat" || view === "auto");
    });
    return <View class="flex-1 min-w-0 min-h-0"
      onLayout={({bounds}) => { if (isSelected()) laneWidth.set(bounds.size.width); }}
      onPress={() => { const current = pane(); if (current && !isSelected()) selectPane(current.pane_id); }}>
      <View class="flex-1 min-w-0 min-h-0 relative" style={{pointerEvents:isSelected() ? "auto" : "none"}}>
        <If when={isSelected()}>
          <View class="absolute inset-0" style={{visibility:tool() === null ? "visible" : "hidden", pointerEvents:terminalVisible() ? "auto" : "none"}}>
            <Terminal ref={ref => { terminal = ref; if (ref && terminalVisible()) focusTerminal(); }} class="flex-1 px-3 py-2" style={{backgroundColor:token("terminal")}} scrollback={10000}
              fontFamily={terminalFont(appSettings().terminalLigatures)}
              fontSize={fontSize()} lineHeight={fontSize()+5} cursorClass="bg-foreground/70" accessibilityLabel={t("tool.terminalLabel")}
              onData={({data}) => { if (!session?.input(data)) { draft.update(text => text+data); error.set(() => t("message.terminalPaused")); } }}
              onResize={({cols,rows}) => { if (cols <= 1 || rows <= 1) return; measuredGrid={cols,rows}; if (terminalVisible() || !inputReady()) session?.resize(cols,rows); }}/>
          </View>
        </If>
        <If when={!isSelected() && !showChat() && Boolean(pane())}>
          <InactiveTerminalView connection={connection()} machine={machine()} pane={pane()!} visible={editingSurface()} />
        </If>
        <If when={showChat() && Boolean(pane())}>
          <ChatPane connection={connection()} machine={machine()} pane={pane()} visible={editingSurface()} revision={contentRevision()} onTitle={rememberPaneTitle} onOpenTerminal={() => { const current = pane(); if (current) { if (!isSelected()) selectPane(current.pane_id); chooseTool(null); } }}/>
        </If>
        <If when={isSelected() && tool() === "prompt"}>
          <PaneTools connection={connection()} machine={machine()} pane={chosen()} readOnly={watching()} active="prompt" visible={editingSurface()} revision={contentRevision()} report={report} clearError={() => error.set("")} close={() => chooseTool("chat")}/>
        </If>
      </View>
      <If when={isSelected() && tool() === "chat" && hasPaneAgent(pane())}><ComposerBar paneWidth={laneWidth()} pane={pane()!} draft={draft()} lens="chat" inputReady={inputReady()} canManage={canManage()} working={working()} submitting={submitting()} canQueue={canQueue()} pending={pending()} commands={commands()}
        modelState={model()} activePrompt={null} promptBusy={false} onDraftChange={draft.set} onSubmit={delivery => void submit(delivery)} onInterrupt={interrupt} onPendingAction={(id,change) => void changePending(id,change)}
        onSelectModel={change => void selectModel(change)} onQuickReply={value => { draft.set(value); void submit("immediate"); }}/></If>
    </View>;
  };
  return (
    <Window id="main" ref={ref => { mainWindow = ref; }} title={windowTitle()} defaultSize={{width:1280,height:840}} minSize={{width:800,height:560}} restoreBounds closeOnPress={false} onClosePress={hideToTray}>
      <View class="flex-1 flex-row bg-background" onLayout={({bounds}) => compact.set(bounds.size.width < 1000)}>
        <If when={!appSettings().sidebarCollapsed}><View style={{width:compact() ? 240 : appSettings().sidebarWidth}}>
          <Sidebar connected={Boolean(connection())} working={working()} canManage={canManage()} source={source()} pcDisplayName={host()?.hostname ?? machineName()} homeDir={host()?.home ?? null}
            discoveredOrigins={host()?.discovered ?? []} pairedDevices={paired()} machines={machines()} activeMachine={machine()} snapshot={snapshot()} selectedPaneId={selected()}
            activeView={settings() ? "settings" : connectionsOpen() ? "connections" : "workspace"} onCollapseToggle={toggleSidebar} onOpenSettings={() => openSettings()}
            onOpenConnections={showConnections} onOpenCommandPalette={() => paletteOpen.set(true)} onOpenNewWorkspace={() => beginCreate()} onOpenNewTab={beginCreate}
            onBridgeUpdate={connection()?.role === "drive" && !watching() ? updateBridge : undefined} onSelectMachine={id => { back(); if (machine() !== id) useMachine(id); }} onSelectWorkspace={selectWorkspace} onSelectPane={selectPane}
            onOpenMachinePane={(id,pane) => { back(); useMachine(id,pane); }} onOpenMachineWorkspace={(id,workspace) => {

              const remote = machines().find(pc => pc.id === id)?.snapshot;
              const tab = remote?.workspaces.find(w => w.workspace_id === workspace)?.active_tab_id;
              const pane = remote?.panes.find(p => p.workspace_id === workspace && p.tab_id === tab) ?? remote?.panes.find(p => p.workspace_id === workspace);
              if (pane) { back(); useMachine(id,pane.pane_id); }
            }}
            onSwitchPrivateLocal={() => { if (connection() && source() === "private") back(); else void openLocal(); }}
            onSwitchDirectOrigin={value => { showConnections(); address.set(value); void connect("direct"); }} onSwitchPairedRelay={device => { showConnections(); void connect("relay",device); }}
            onRequestRenameWorkspace={w => { selectWorkspace(w.workspace_id); requestRename("workspace"); }} onRequestCloseWorkspace={w => { selectWorkspace(w.workspace_id); requestClose("workspace"); }}/>
        </View></If>
        <View class="flex-1 min-w-0">
          <TopBar sidebarCollapsed={appSettings().sidebarCollapsed} connected={Boolean(connection())} canManage={canManage()} compact={compact()} statusText={status()} snapshot={snapshot()} tabs={tabs()} activeTabId={chosen()?.tab_id ?? null}
            chosenPane={chosen()} lens={tool() === "chat" ? "chat" : "terminal"} filesOpen={filesOpen()} hasPrompt={hasPaneAgent(chosen())} tabTitles={tabTitles()}
            onExpandSidebar={toggleSidebar} onSelectTab={selectTab} onNewTab={() => { if (chosen()) beginCreate(chosen()!.workspace_id); }}
            onCloseTab={tab => { selectTab(tab.tab_id); requestClose("tab"); }} onRenameTab={tab => { selectTab(tab.tab_id); requestRename("tab"); }} onSplitRight={() => split("right")} onSplitDown={() => split("down")}
            onChangeLens={lens => { back(); chooseTool(lens === "chat" ? "chat" : null); }} onToggleFiles={toggleFiles} onTogglePrompt={() => chooseTool(tool() === "prompt" ? "chat" : "prompt")}
            onRefresh={() => void refresh()} onDisconnect={disconnect} onRequestRenameKind={requestRename} onRequestCloseKind={requestClose}/>
          <If when={Boolean(updateBanner())}><View class="bg-card border-b border-border px-4 py-2"><Text class="text-xs text-foreground">{updateBanner()}</Text></View></If>
          <If when={error() !== "" && !showNew()}><Notice error text={show(error())} onDismiss={() => error.set("")}/></If>
          <View class="flex-1 min-h-0 relative">
            <If when={connectionsOpen()}><ConnectionsView compact={compact()} connected={Boolean(connection())} working={working()} discovered={host()?.discovered} address={address()}
              localStatus={localStatus()} connectionIssue={connectionIssue()?.kind === "direct" ? { kind: "direct", message: connectionIssue()!.message } : null}
              onAddressChange={value => {address.set(value);connectionIssue.set(null);}} onConnectDirect={() => void connect("direct")}
              onOpenLocal={restart => void openLocal(restart)} onBack={back}/></If>
            <If when={connectedEmpty()}><View class="flex-1 items-center justify-center p-5 gap-3"><Icon name="folder" size={24} tone="muted"/><Text class={ui.title}>{t("workspace.empty")}</Text>
              <Text class={ui.note}>{source() === "private" ? t("workspace.emptyLocal") : t("workspace.emptyRemote")}</Text><View><Action label={t("workspace.create")} tone="primary" disabled={!canManage()} press={() => beginCreate()}/></View></View></If>
            <If when={!connectionsOpen() && Boolean(chosen())}><View class="flex-1 min-h-0 flex-row">
              <View class="flex-1 min-w-0 min-h-0">
                <SplitCanvas layout={snapshot()?.layouts.find(l => l.tab_id === chosen()?.tab_id)} tabPanes={tabPanes()} selectedPaneId={selected()} canManage={canManage()} onSelectPane={selectPane}
                  onSplitPane={(id,direction) => void action("pane/split",{pane_id:id,direction})} onZoomPane={(id,zoomed) => void action("pane/zoom",{pane_id:id,mode:zoomed ? "off" : "on"})}
                  onClosePane={pane => { selectPane(pane.pane_id); requestClose("pane"); }} onRatioChange={(id,path,ratio) => { if (canManage()) void action("layout/ratio",{tab_id:id,path,ratio}); }} paneTitles={paneTitles()} renderPane={renderPane}/>
              </View>
              <If when={filesOpen()}><Reveal class={docked() ? "w-[370px] border-l border-border bg-background" : "absolute inset-0 bg-background"}><FilesPanel connection={connection()} machine={machine()} pane={chosen()} readOnly={watching()} docked={docked()} report={report} clearError={() => error.set("")} onClose={() => filesOpen.set(false)}/></Reveal></If>
            </View></If>
          </View>
          <DesktopStatus connection={connection()} machine={machines().find(pc => pc.id === machine())} name={machineName()} workspace={workspaceName()} compact={compact()} status={show(status())} ready={inputReady()}/>
        </View>
        <If when={settings() && host() !== null}><SettingsModal initialPage={settingsPage()} compact={compact()} connection={connection()} hostInfo={host()!} localStatus={localStatus()} agents={agents()} pairedDevices={paired()} working={working()} report={report}
          onOpenLocal={restart => void openLocal(restart)} onConnectDirect={url => { settings.set(false); address.set(url); void connect("direct"); }} onOpenConnections={showConnections} onOpenPaired={device => {showConnections();void connect("relay",device);}} onForgetPaired={forget} onClose={() => settings.set(false)}/></If>
        <If when={showNew()}><NewSessionModal mode={newTabWorkspace() ? "tab" : "workspace"} workspaceId={newTabWorkspace()} workspaceLabel={snapshot()?.workspaces.find(w => w.workspace_id === newTabWorkspace())?.label} defaultFolder={newTabWorkspace() ? snapshot()?.panes.find(p => p.workspace_id === newTabWorkspace())?.cwd ?? undefined : undefined} machineName={machineName()} machineId={machine()} connection={connection()} agents={agents()} canManage={canManage()} working={working()} error={show(error())} report={report} onSubmit={createSession} onCancel={() => showNew.set(false)}/></If>
        <If when={paletteOpen()}><CommandPaletteModal open snapshot={snapshot()} selectedPaneId={selected()} canManage={canManage()} onClose={() => paletteOpen.set(false)} onSelectPane={selectPane} onRunAction={runCommand}/></If>
        <If when={rename() !== null || closing() !== null}><Dialog open animation={reduceMotion() ? "none" : "fade"} class="w-96 max-w-[90%] self-center bg-card rounded-xl border border-border p-4 gap-3" backdropClass="bg-black/50" onOpenChange={({open}) => {if (!open) {rename.set(null);closing.set(null);}}}>
          <FieldLabel text={rename() ? t("workspace.renameTitle",{kind:kindLabel(rename()!),label:selectedLabel(rename()!)}) : t("workspace.closeTitle",{kind:kindLabel(closing()!),label:selectedLabel(closing()!)})}/>
          <If when={rename() !== null}><Input class={ui.field} accessibilityLabel={t("workspace.newLabel")} value={label()} onChange={({value}) => label.set(value)}/></If>
          <If when={closing() !== null}><Text class={ui.note}>{t("workspace.closeHelp",{kind:kindLabel(closing()!),machine:machineName()})}</Text></If>
          <View class="flex-row justify-end gap-2"><Action label={t("shell.cancel")} press={() => {rename.set(null);closing.set(null);}}/><Action tone={rename() ? "primary" : "danger"} label={rename() ? t("workspace.saveName") : t("workspace.close",{kind:kindLabel(closing()!)})} disabled={!canManage() || Boolean(rename() && !label().trim())} press={() => void lifecycle((rename() ?? closing())!,rename() ? "rename" : "close")}/></View>
        </Dialog></If>
      </View>
    </Window>
  );
}

mount(App);
