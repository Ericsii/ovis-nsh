import "./lib/runtime.ts";
import { cleanup, computed, effect, LayoutAnimation, mount, reduceMotion, Scroll, signal, Storage, Text, token, View } from "nsh";
import { Input, Menu, MenuItem, MenuSeparator, Terminal, type TerminalRef } from "nsh/base";
import { Application, Window } from "nsh/desktop";
import type { Machine, PendingMessage, SessionSnapshot } from "./vendor/ovis/shared/protocol.ts";
import type { RelayDevice } from "./vendor/ovis/shared/relay-device.ts";
import { devices, directConnection, fetchSnapshot, machinePath, messageOf, paneInSnapshot, PaneSession, relayConnection, type Connection } from "./lib/client.ts";
import { PaneTools } from "./lib/PaneTools.tsx";
import { LocalManager } from "./lib/local.ts";
import { chooseLanguage, languageOptions, languages, preference, restoreLanguage, show, t, type Copy, type Key } from "./lib/i18n.ts";
import { Action, FieldLabel, IndexRow, Notice, Reveal, ThemeTile, shift, ui } from "./lib/Atlas.tsx";
import { appearance, chooseAppearance, darkPresets, lightPresets, restoreAppearance } from "./lib/theme.ts";

const paneLabel = (pane: SessionSnapshot["panes"][number]): string => pane.label || pane.terminal_title_stripped || pane.title || pane.agent || pane.pane_id;

function App() {
  const connection = signal<Connection | null>(null);
  const machines = signal<Machine[]>([]);
  const machine = signal("local");
  const snapshot = signal<SessionSnapshot | null>(null);
  const selected = signal<string | null>(null);
  const status = signal<Copy>(() => t("shell.offline"));
  const error = signal<Copy>("");
  const working = signal(false);
  const relayWorking = signal(false);
  const connecting = signal(true);
  const settings = signal(false);
  const address = signal("http://127.0.0.1:7317");
  const relay = signal("wss://relay.ovis.sh");
  const code = signal("");
  const paired = signal<RelayDevice[]>([]);
  const verification = signal<{ heading: Copy; detail: Copy } | null>(null);
  const inputReady = signal(false);
  const fontSize = signal(14);
  const newWorkspace = signal("");
  const newFolder = signal("");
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
  const source = signal<"private" | "direct" | "relay">("private");
  const connectionIssue = signal<{ kind: "relay" | "direct"; message: Copy } | null>(null);
  const origin = computed(() => !connection() ? t("shell.computer") : source() === "private" ? t("shell.private") : source() === "relay" ? t("shell.remote") : t("shell.direct"));
  let terminal: TerminalRef | undefined;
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
  const panes = computed(() => snapshot()?.panes.filter((pane) => pane.tab_id === chosen()?.tab_id) ?? []);
  const stateKeys = {blocked:"state.blocked",done:"state.done",idle:"state.idle",unknown:"state.unknown",working:"state.working",connecting:"state.connectingPC",connected:"state.connectedPC",reconnecting:"state.reconnecting",disconnected:"state.disconnected",error:"state.error"} as const satisfies Record<string, Key>;
  const stateLabel = (value:string): string => { return Object.hasOwn(stateKeys, value) ? t(stateKeys[value as keyof typeof stateKeys]) : value; };
  const machineName = computed(() => machines().find((pc) => pc.id === machine())?.name ?? connection()?.name ?? "Ovis");
  const terminalVisible = computed(() => !connecting() && connection() !== null && !settings() && !showNew() && tool() === null);
  const connectedEmpty = computed(() => !connecting() && connection() !== null && snapshot() !== null && chosen() === undefined);
  const connectionsOpen = computed(() => !settings() && (connecting() || !connection()));
  const context = computed(() => connection() ? `${origin()}  /  ${machineName()}` : t("shell.offline"));
  const workspaceName = computed(() => snapshot()?.workspaces.find(w => w.workspace_id === chosen()?.workspace_id)?.label || chosen()?.workspace_id || "");
  const heading = computed(() => connectionsOpen() ? t("shell.connections") : settings() ? t("shell.settings") : showNew() ? t("shell.newWorkspace") : chosen() ? paneLabel(chosen()!) : origin());
  const canManage = computed(() => connection() !== null && !watching() && !working());
  const editingSurface = computed(() => !connectionsOpen() && !settings() && !showNew());
  const deliveryVisible = computed(() => editingSurface() && Boolean(chosen()) && (tool() === null || tool() === "chat"));
  const machinesListed = computed(() => machines().length > 1 || source() !== "private");

  const report = (cause: unknown): void => { error.set(() => messageOf(cause)); };
  void restoreLanguage().catch(report);
  void restoreAppearance().catch(report);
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
    machines.set([]); snapshot.set(null); inputReady.set(false);
  };
  const choose = (pane: string | null): void => {
    const active = connection();
    if (pane !== selected()) { rename.set(null); closing.set(null); }
    if (active) {
      const current = selected();
      if (current !== null) drafts.set(`${active.id}\0${machine()}\0${current}`, draft());
      draft.set(pane !== null ? drafts.get(`${active.id}\0${machine()}\0${pane}`) ?? "" : "");
    }
    selected.set(pane); session?.select(pane);
  };
  const takeSnapshot = (value: SessionSnapshot): void => {
    snapshot.set(value);
    const pane = paneInSnapshot(value, selected() ?? rememberedPane);
    rememberedPane = null;
    if (pane !== selected()) choose(pane);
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
  const visibleTool = computed(() => { const view = tool(); return editingSurface() && (view === "chat" || view === "prompt") ? view : null; });
  effect(() => { const view = visibleTool(); session?.showTool(view); });
  const useMachine = (id: string): void => {
    if (!connection()) return;
    resetRefresh(); session?.close(); machine.set(id); snapshot.set(null); terminal?.reset();
    const savedKey = [...drafts.keys()].find((key) => key.startsWith(`${connection()!.id}\0${id}\0`));
    rememberedPane = savedKey?.split("\0")[2] ?? null;
    selected.set(null); draft.set("");
    status.set(() => t("state.connecting")); inputReady.set(false);
    session = new PaneSession(connection()!, {
      snapshot: value => { ++pushVersion; takeSnapshot(value); }, output: (data) => terminal?.write(data), reset: () => terminal?.reset(),
      state: (value, ready) => { status.set(value); inputReady.set(ready); },
      changed: kind => { if (kind === "session") void refresh(); else if (kind === visibleTool()) contentRevision.update(value => value + 1); },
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
      if (generation !== ticket || controller.signal.aborted) { active.close(); return; }
      await useConnection(active, kind);
      code.set("");
      await Storage.setItem("ovis:last-address", address());
    } catch (cause) { if (generation === ticket && !controller.signal.aborted) connectionIssue.set({kind, message:() => messageOf(cause)}); }
    finally { if (generation === ticket) { working.set(false); relayWorking.set(false); attempt = undefined; } }
  };
  const action = async (path: string, body: unknown): Promise<boolean> => {
    const active = connection(); if (!active || watching()) return false;
    const ticket = generation; working.set(true); error.set("");
    try { await active.request(machinePath(machine(), path), "POST", body); if (ticket !== generation) return false; await refresh(); return ticket === generation; }
    catch (cause) { if (ticket === generation) report(cause); return false; }
    finally { if (ticket === generation) working.set(false); }
  };
  const submit = async (delivery: "immediate" | "queue" | "hold"): Promise<void> => {
    if (!session || !draft().trim()) return;
    const sent = draft(), pane = selected(), active = connection(); working.set(true); error.set("");
    try {
      const receipt = await session.submit(sent, delivery);
      if (!receipt.ok) { error.set(receipt.message ?? receipt.code ?? (() => t("message.rejected"))); return; }
      if (selected() === pane && connection() === active && draft() === sent) draft.set("");
    } catch (cause) { report(cause); }
    finally { working.set(false); }
  };
  const changePending = async (id: string, change: "steer" | "discard"): Promise<void> => {
    try { const receipt = await session?.pendingAction(id, change); if (receipt && !receipt.ok) error.set(receipt.message ?? receipt.code ?? (() => t("message.unchanged"))); }
    catch (cause) { report(cause); }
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
    } catch (cause) { if (generation === ticket) report(cause); }
    finally { if (generation === ticket) working.set(false); }
  };
  void openLocal();
  cleanup(() => { void local.stop(); });
  const quit = async (): Promise<void> => {
    disconnect();
    try { await local.stop(); Application.quit(); }
    catch (cause) { report(cause); Application.cancelQuitRequest(); }
  };
  cleanup(Application.on("quitRequest", quit));
  Application.setQuitRequestOptions({ system: true });
  void savePaired().catch(report);
  void Storage.getItem("ovis:last-address").then((saved) => { if (saved) address.set(saved); }).catch(report);
  void Storage.getItem("ovis:font-size").then((saved) => { if (saved && Number(saved) >= 10 && Number(saved) <= 24) fontSize.set(Number(saved)); }).catch(report);
  cleanup(disconnect);
  const create = (): void => { void action("workspace/create", { label: newWorkspace().trim(), ...(newFolder().trim() ? { cwd: newFolder().trim() } : {}) }).then(ok => { if (ok) { showNew.set(false); newWorkspace.set(""); newFolder.set(""); } }); };
  const selectedLabel = (kind: "workspace" | "tab" | "pane"): string => kind === "workspace" ? workspaceName() : kind === "tab" ? (tabs().find(tab => tab.tab_id === chosen()?.tab_id)?.label || t("workspace.tabNumber", {number:tabs().find(tab => tab.tab_id === chosen()?.tab_id)?.number ?? ""})) : chosen() ? paneLabel(chosen()!) : "";
  const kindLabel = (kind: "pane" | "tab" | "workspace"): string => t(`workspace.${kind}`);
  const managedKinds = ["pane", "tab", "workspace"] as const;
  const { menuSurface, menuRow, menuTrigger } = ui;
  const showConnections = (): void => { settings.set(false); connecting.set(true); };
  const back = (): void => { settings.set(false); connecting.set(!connection()); showNew.set(false); };
  // The composer disappears with the files/prompt tools: animate the frames that move, once.
  const chooseTool = (value: "chat" | "files" | "prompt" | null): void => {
    if (!reduceMotion() && value !== tool()) LayoutAnimation.configureNext(LayoutAnimation.create(160, "easeInEaseOut"));
    tool.set(value);
  };

  return (
    <Window id="main" title="Ovis NSH" defaultSize={{ width: 1280, height: 840 }} minSize={{ width: 800, height: 560 }} restoreBounds closeOnPress={false} onClosePress={() => void quit()}>
      <View class="flex-1 flex-row bg-background" style={shift()} onLayout={({bounds}) => compact.set(bounds.size.width < 1000 || bounds.size.height < 650)}>
        <View testID="shell-sidebar" style={{ ...shift(), width: compact() ? 178 : 270 }} class="bg-sidebar border-r border-border">
          <View class={compact() ? "px-4 pt-5 pb-4 flex-row items-center gap-2" : "px-6 pt-7 pb-5 flex-row items-center gap-2"}><Text class="text-2xl font-bold text-sidebar-foreground">Ovis</Text><Text class={ui.badge}>NSH</Text></View>
          <View class="px-3">
            <Text class={ui.railLabel}>{t("shell.railComputer")}</Text>
            <IndexRow label={t("shell.private")} selected={!connectionsOpen() && !settings() && source() === "private"} disabled={working()} press={() => { if (connection() && source() === "private") back(); else void openLocal(); }} />
          </View>
          <Scroll class="flex-1 min-h-0" contentClass="px-3 pb-3">
            <If when={connection() !== null}><If when={machinesListed() || Boolean(snapshot()?.workspaces.length)}><Text class={ui.railLabel}>{machinesListed() ? t("shell.railMachines") : t("shell.railWorkspaces")}</Text></If>
              <Each of={machines()} key={item => item.id}>{(pc) => <View><If when={machinesListed()}><IndexRow label={pc().name} detail={stateLabel(pc().state)} selected={machine() === pc().id && !connectionsOpen() && !settings()} press={() => { back(); if (machine() !== pc().id) useMachine(pc().id); }} /></If>
                <If when={machine() === pc().id}><Each of={snapshot()?.workspaces ?? []} key={item => item.workspace_id}>{(workspace) => <View class="mb-2"><Text class="px-3 py-1 text-xs font-semibold text-sidebar-muted" style={{numberOfLines:1}}>{workspace().label || workspace().workspace_id}</Text>
                  <Each of={snapshot()?.panes.filter(pane => pane.workspace_id === workspace().workspace_id) ?? []} key={item => item.pane_id}>{(pane) => <IndexRow inset label={paneLabel(pane())} detail={stateLabel(pane().agent_status)} selected={selected() === pane().pane_id && editingSurface()} press={() => { back(); if (selected() !== pane().pane_id) choose(pane().pane_id); }} />}</Each>
                </View>}</Each></If>
              </View>}</Each>
              <If when={Boolean(snapshot()?.workspaces.length)}><IndexRow label={t("shell.newWorkspace")} disabled={!canManage()} press={() => { back(); showNew.set(true); }} /></If>
            </If>
          </Scroll>
          <View class="mx-3 pb-3 border-t border-border"><Text class={ui.railLabel}>{t("shell.railConnections")}</Text><IndexRow label={t("shell.remotePCs")} selected={connectionsOpen()} press={showConnections} /><IndexRow label={t("shell.settings")} selected={settings()} press={() => { showNew.set(false); settings.set(!settings()); }} /></View>
        </View>
        <View class="flex-1 min-w-0">
          <View class={`flex-row items-stretch bg-card border-b border-border ${compact() ? "min-h-14" : connectedEmpty() ? "min-h-28" : "min-h-20"}`} style={shift()}>
            <View class={`flex-1 min-w-0 justify-center ${compact() ? "px-4 py-2" : "px-6 py-3"}`}>
              <View class="flex-row items-center gap-2"><View class="w-1 h-5 rounded-sm bg-marker"/><Text style={{numberOfLines:1}} class={compact() ? "flex-1 text-lg font-semibold text-foreground" : "flex-1 text-2xl font-semibold text-foreground"}>{heading()}</Text>
                <If when={connection() !== null}><Menu align="end" accessibilityLabel={t("shell.actions")} popupClass={menuSurface} trigger={<View class={menuTrigger}><Text class="text-sm font-medium text-foreground">{show(status()) === t("state.noWorkspace") || show(status()) === t("state.loading") ? t("shell.connected") : show(status())} …</Text></View>}><MenuItem class={menuRow} accessibilityLabel={t("shell.refresh")} onSelect={() => void refresh()}><Text class={ui.body}>{t("shell.refresh")}</Text></MenuItem><MenuItem class={menuRow} accessibilityLabel={t("shell.disconnect")} onSelect={disconnect}><Text class={ui.body}>{t("shell.disconnect")}</Text></MenuItem></Menu></If>
              </View><Text style={{numberOfLines:compact() ? 2 : 1}} class="text-sm text-muted-foreground">{context()}{workspaceName() && !connectionsOpen() && !settings() ? `  /  ${workspaceName()}` : ""}</Text>
            </View>
          </View>
          <If when={error() !== ""}><Notice error text={show(error())} /></If>
          <View class="flex-1 min-h-0 relative">
            <If when={connectionsOpen()}><Scroll class="absolute inset-0 z-10 bg-background" contentClass={compact() ? "p-4 gap-5" : "p-7 gap-6"}>
              <If when={!verification()}><View class={ui.group}><Text class={ui.title}>{t("pair.optional")}</Text>
                <Each of={paired()} key={item => item.server_id}>{(pc) => <View class="flex-row flex-wrap items-center gap-2 border-b border-border py-2"><View class="flex-1 min-w-0"><Text class={ui.label}>{pc().name ?? pc().server_id}</Text><Text class={ui.note}>{pc().relay}</Text></View><Action label={t("pair.open")} disabled={working()} press={() => void connect("relay", pc())}/><Action tone="quiet" label={t("pair.forget")} disabled={working()} press={() => { void devices.remove(pc().server_id).then(savePaired).catch(report); }}/></View>}</Each>
                <Text class={ui.note}>{t("pair.help")}</Text>
                <FieldLabel text={t("pair.code")}/><Input class={ui.field} value={code()} onChange={({value}) => {code.set(value); if (connectionIssue()?.kind === "relay") connectionIssue.set(null);}} accessibilityLabel={t("pair.code")} placeholder={t("pair.placeholder")}/>
                <If when={connectionIssue()?.kind === "relay"}><Notice error text={show(connectionIssue()?.message ?? "")}/></If>
                <FieldLabel text={t("pair.relay")}/><Input class={ui.field} value={relay()} onChange={({value}) => relay.set(value)} accessibilityLabel={t("pair.relay")} placeholder="wss://relay.ovis.sh"/>
                <View class={ui.row}><Action tone="primary" label={relayWorking() ? t("pair.connecting") : t("pair.start")} disabled={working() || !code().trim()} press={() => void connect("relay")}/><If when={relayWorking()}><Action label={t("shell.cancel")} press={cancel}/></If></View>
              </View><View class={ui.group}><Text class={ui.title}>{t("pair.direct")}</Text><Text class={ui.note}>{t("pair.directHelp")}</Text><FieldLabel text={t("pair.address")}/><Input class={ui.field} value={address()} onChange={({value}) => {address.set(value); if (connectionIssue()?.kind === "direct") connectionIssue.set(null);}} accessibilityLabel={t("pair.address")}/><If when={connectionIssue()?.kind === "direct"}><Notice error text={show(connectionIssue()?.message ?? "")}/></If><Action label={t("pair.connect")} disabled={working()} press={() => void connect("direct")}/></View>
              <View class={ui.group}><Text class={ui.title}>{t("local.name")}</Text><Text class={ui.note}>{show(localStatus())}</Text><Text class={ui.body}>{t("local.help")}</Text><View class={ui.row}><Action label={t("local.open")} disabled={working()} press={() => void openLocal()}/><Action tone="quiet" label={t("local.restart")} disabled={working()} press={() => void openLocal(true)}/></View></View></If>
              <If when={verification() !== null}><View class={ui.group}><Text class={ui.title}>{show(verification()?.heading ?? "")}</Text><Text class="rounded-md p-4 bg-card border border-border text-foreground font-mono">{show(verification()?.detail ?? "")}</Text><View class={ui.row}><If when={consentOpen()}><Action tone="primary" label={t("pair.matches")} press={() => consent?.resolve()}/></If><Action label={t("pair.cancel")} press={cancel}/></View></View></If>
              <If when={connection() && !working()}><Action tone="quiet" label={t("shell.back")} press={back}/></If>
            </Scroll></If>
            <If when={!connectionsOpen() && settings()}><Scroll class="absolute inset-0 z-10 bg-background" contentClass={compact() ? "p-5 gap-4" : "p-8 gap-5"} style={shift()}><View class={ui.group}><Text class={ui.title}>{t("settings.appearance")}</Text><Text class={ui.note}>{t("appearance.help")}</Text><Text class={ui.sectionLabel}>{t("appearance.lightGroup")}</Text><View class={ui.row}><Each of={lightPresets}>{preset => <ThemeTile label={t(preset().label)} detail={t(preset().detail)} colors={Object.values(preset().light).slice(0, 5)} selected={appearance() === preset().id} press={() => void chooseAppearance(preset().id).catch(report)}/>}</Each></View><Text class={ui.sectionLabel}>{t("appearance.darkGroup")}</Text><View class={ui.row}><Each of={darkPresets}>{preset => <ThemeTile label={t(preset().label)} detail={t(preset().detail)} colors={Object.values(preset().dark).slice(0, 5)} selected={appearance() === preset().id} press={() => void chooseAppearance(preset().id).catch(report)}/>}</Each></View></View><View class={ui.rule}/><View class={ui.group}><Text class={ui.title}>{t("settings.language")}</Text><View class={ui.row}><Each of={languageOptions}>{option => <Action label={option() === "system" ? t("settings.system") : languages[option() as keyof typeof languages].name} tone={preference() === option() ? "chosen" : "secondary"} selected={preference() === option()} press={() => { void chooseLanguage(option()).catch(report); }}/>}</Each></View></View><View class={ui.rule}/><Text class={ui.title}>{t("settings.size")}</Text><View class={ui.row}><Action label={t("settings.smaller")} disabled={fontSize() <= 10} press={() => { fontSize.set(fontSize()-1); void Storage.setItem("ovis:font-size", String(fontSize())).catch(report); }}/><Text class="px-3 text-lg font-semibold text-foreground">{t("settings.points", {size:fontSize()})}</Text><Action label={t("settings.larger")} disabled={fontSize() >= 24} press={() => { fontSize.set(fontSize()+1); void Storage.setItem("ovis:font-size", String(fontSize())).catch(report); }}/></View><Text class={ui.note}>{t("settings.terminalHelp")}</Text><View class={ui.rule}/><Text class={ui.title}>{t("settings.security")}</Text><Text class={ui.body}>{t("settings.securityHelp")}</Text><Action label={connection() ? t("shell.toTerminal") : t("shell.connections")} press={back}/></Scroll></If>
            <If when={!connectionsOpen() && !settings() && showNew()}><Scroll class="absolute inset-0 z-10 bg-background" contentClass={compact() ? "p-5 gap-3" : "p-8 gap-4"}><Text class={ui.body}>{t("workspace.start", {machine:machineName()})}</Text><FieldLabel text={t("workspace.name")}/><Input class={ui.field} value={newWorkspace()} onChange={({value}) => newWorkspace.set(value)} placeholder={t("workspace.name")} accessibilityLabel={t("workspace.name")}/><FieldLabel text={t("workspace.folder")}/><Input class={ui.field} value={newFolder()} onChange={({value}) => newFolder.set(value)} placeholder={t("workspace.defaultFolder")} accessibilityLabel={t("workspace.folderLabel")}/><View class={ui.row}><Action tone="primary" label={t("workspace.create")} disabled={!canManage() || !newWorkspace().trim()} press={create}/><Action label={t("shell.cancel")} press={back}/></View></Scroll></If>
            <If when={editingSurface() && connectedEmpty()}><View class={compact() ? "absolute inset-0 justify-center px-8 gap-3" : "absolute inset-0 justify-center px-20 gap-4"}><Text class="text-2xl font-semibold text-foreground">{t("workspace.empty")}</Text><Text class="max-w-xl text-base text-muted-foreground">{source() === "private" ? t("workspace.emptyLocal") : t("workspace.emptyRemote")}</Text><Action tone="primary" label={t("workspace.create")} disabled={!canManage()} press={() => showNew.set(true)}/></View></If>
            <View class="flex-1 min-h-0" style={{visibility:editingSurface() && !connectedEmpty() ? "visible" : "hidden", pointerEvents:editingSurface() && !connectedEmpty() ? "auto" : "none"}}>
              <If when={!compact() || tool() === null}>
              <View class={ui.toolRow}>
                <Scroll horizontal class="flex-1" contentClass="flex-row gap-1"><Each of={tabs()} key={item => item.tab_id}>{(tab) => <Action tone={tab().tab_id === chosen()?.tab_id ? "chosen" : "quiet"} selected={tab().tab_id === chosen()?.tab_id} label={tab().label || t("workspace.tabNumber", {number:tab().number})} press={() => choose(snapshot()?.panes.find(p => p.tab_id === tab().tab_id)?.pane_id ?? null)}/>}</Each></Scroll>
                <Action label={t("workspace.newTab")} tone="quiet" disabled={!chosen() || !canManage()} press={() => void action("tab/create", {workspace_id:chosen()?.workspace_id})}/>
                <Action label={t("workspace.split")} tone="quiet" disabled={!chosen() || !canManage()} press={() => void action("pane/split", {pane_id:selected(), direction:"right"})}/>
                <If when={chosen() && canManage()}><Menu align="end" accessibilityLabel={t("workspace.manage")} popupClass={menuSurface} trigger={<View class={menuTrigger}><Text class="text-sm font-medium text-foreground">{t("workspace.manage")}</Text></View>}>
                  <Each of={managedKinds}>{kind => <MenuItem class={menuRow} accessibilityLabel={t("workspace.renameMenu", {kind:kindLabel(kind())})} onSelect={() => {closing.set(null); rename.set(kind()); label.set(selectedLabel(kind()));}}><Text class={ui.body}>{t("workspace.renameMenu", {kind:kindLabel(kind())})}</Text></MenuItem>}</Each>
                  <MenuSeparator class="h-px bg-border"/>
                  <Each of={managedKinds}>{kind => <MenuItem class={menuRow} destructive accessibilityLabel={t("workspace.closeMenu", {kind:kindLabel(kind())})} onSelect={() => {rename.set(null); closing.set(kind());}}><Text class="text-base text-destructive">{t("workspace.closeMenu", {kind:kindLabel(kind())})}</Text></MenuItem>}</Each>
                </Menu></If>
              </View>
              <If when={panes().length > 1}><Scroll horizontal class="shrink-0" contentClass="flex-row gap-1 px-3"><Each of={panes()} key={item => item.pane_id}>{(pane) => <Action tone={selected() === pane().pane_id ? "chosen" : "quiet"} selected={selected() === pane().pane_id} label={paneLabel(pane())} press={() => choose(pane().pane_id)}/>}</Each></Scroll></If>
              </If>
              <View class={ui.toolRow}><Action label={t("tool.terminal")} selected={!tool()} tone={!tool() ? "chosen" : "quiet"} press={() => chooseTool(null)}/><Action label={t("tool.chat")} selected={tool() === "chat"} tone={tool() === "chat" ? "chosen" : "quiet"} disabled={!chosen()} press={() => chooseTool(tool() === "chat" ? null : "chat")}/><Action label={t("tool.prompt")} selected={tool() === "prompt"} tone={tool() === "prompt" ? "chosen" : "quiet"} disabled={!chosen()} press={() => chooseTool(tool() === "prompt" ? null : "prompt")}/><Action label={t("tool.files")} selected={tool() === "files"} tone={tool() === "files" ? "chosen" : "quiet"} disabled={!chosen()} press={() => chooseTool(tool() === "files" ? null : "files")}/></View>
              <If when={rename() !== null}><View class="m-2 rounded-md bg-accent p-3 gap-2"><FieldLabel text={t("workspace.renameTitle", {kind:kindLabel(rename()!),label:selectedLabel(rename()!)})}/><View class={ui.row}><Input class={`${ui.field} flex-1`} value={label()} onChange={({value}) => label.set(value)} accessibilityLabel={t("workspace.newLabel")}/><Action tone="primary" label={t("workspace.saveName")} disabled={working() || !label().trim()} press={() => void lifecycle(rename()!, "rename")}/><Action label={t("workspace.cancelRename")} press={() => rename.set(null)}/></View></View></If>
              <If when={closing() !== null}><View class="m-2 rounded-md p-3 bg-destructive/10 gap-2"><Text class="font-semibold text-destructive">{t("workspace.closeTitle", {kind:kindLabel(closing()!),label:selectedLabel(closing()!)})}</Text><Text class={ui.note}>{t("workspace.closeHelp", {kind:kindLabel(closing()!),machine:machineName()})}</Text><View class={ui.row}><Action tone="danger" label={t("workspace.close", {kind:kindLabel(closing()!)})} disabled={working()} press={() => void lifecycle(closing()!, "close")}/><Action label={t("workspace.keep")} press={() => closing.set(null)}/></View></View></If>
              <View class="flex-1 min-h-0 relative"><View class="flex-1" style={{ visibility: terminalVisible() && chosen() !== undefined ? "visible" : "hidden", pointerEvents: terminalVisible() && chosen() !== undefined ? "auto" : "none" }}>
                <Terminal ref={(ref) => {terminal=ref;}} class="flex-1 px-4 py-3" style={{ backgroundColor: token("terminal") }} scrollback={10000} fontSize={fontSize()} lineHeight={fontSize()+5} cursorClass="bg-foreground/70" accessibilityLabel={t("tool.terminalLabel")} onData={({data}) => { if (!session?.input(data)) { draft.update(value => value+data); error.set(() => t("message.terminalPaused")); } }} onResize={({cols, rows}) => { if (cols<=1 || rows<=1) return; measuredGrid={cols,rows}; if (terminalVisible()) session?.resize(cols,rows); }}/>
              </View><If when={tool() !== null}><Reveal class="absolute inset-0 bg-background"><PaneTools connection={connection()} machine={machine()} pane={chosen()} readOnly={watching()} active={tool()} visible={editingSurface() && !connectedEmpty()} revision={contentRevision()} report={report} clearError={() => error.set("")} close={() => chooseTool(null)}/></Reveal></If></View>
              <If when={tool() === null || tool() === "chat"}><If when={pending().length > 0}><Scroll class="max-h-24 border-t border-border" contentClass="px-3 py-1 gap-1"><Each of={pending()} key={item => item.id}>{message => <View class={`${ui.row} rounded-md border border-border bg-card px-2 py-1`}><Text class="text-sm font-semibold text-accent-foreground">{t(`message.${message().state}`)}</Text><Text class="flex-1 text-sm text-foreground" style={{numberOfLines:2}}>{message().text}</Text><Action label={t("message.sendNow")} disabled={!inputReady() || watching() || message().state === "sending" || message().state === "uncertain"} press={() => void changePending(message().id,"steer")}/><Action tone="quiet" label={t("message.discard")} disabled={watching() || message().state === "sending"} press={() => void changePending(message().id,"discard")}/></View>}</Each></Scroll></If>
              <View class="p-2 bg-muted border-t border-border gap-1" style={shift()}><View class="flex-row items-center gap-2"><FieldLabel text={t("message.label")}/><Input class={`${ui.field} flex-1 max-h-24`} multiline value={draft()} onChange={({value}) => draft.set(value)} accessibilityLabel={t("message.draft")}/></View><View class={ui.row}><Action tone="primary" label={t("message.send")} disabled={!inputReady() || !canManage() || !draft().trim()} press={() => void submit("immediate")}/><Action tone="quiet" label={t("message.queue")} disabled={!inputReady() || !canManage() || !draft().trim()} press={() => void submit("queue")}/><Action tone="quiet" label={t("message.hold")} disabled={!inputReady() || !canManage() || !draft().trim()} press={() => void submit("hold")}/></View></View></If>
            </View>
          </View>
          <View class="flex-row items-center gap-3 bg-card border-t border-border px-4 py-2" style={shift()}><Text class="flex-1 text-xs text-muted-foreground" style={{numberOfLines:1}}>{show(status())}</Text><If when={deliveryVisible()}><Text class="text-xs font-semibold text-foreground">{watching() ? t("shell.readOnly") : inputReady() ? t("shell.inputEnabled") : t("shell.inputPaused")}</Text></If></View>
        </View>
      </View>
    </Window>
  );
}

mount(App);
