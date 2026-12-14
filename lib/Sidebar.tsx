import { computed, Scroll, signal, Text, View, type JSX } from "nsh";
import { Button, ContextMenu, Input, Menu, MenuItem, Progress } from "nsh/base";
import type { HerdrPane, HerdrWorkspace, Machine, SessionSnapshot } from "../vendor/ovis/shared/protocol.ts";
import type { RelayDevice } from "../vendor/ovis/shared/relay-device.ts";
import { folderName, shortPathTitle, stripPaneChrome } from "../vendor/ovis/shared/pane-title.ts";
import { Action, IconButton, shift, ui } from "./Atlas.tsx";
import { AgentMark, Icon, OvisWordmark, StatusDot } from "./Icons.tsx";
import { language, t } from "./i18n.ts";
import type { DiscoveredOrigin } from "./local.ts";
import { appSettings, updateAppSettings } from "./settings.ts";

const GENERIC_SHELL_TITLE = /^(?:(?:[A-Za-z]:\\|\/).*[\\/])?(?:cmd|powershell|pwsh|bash|zsh|fish|sh|wsl|nu|wt|conhost|node|bun)(?:\.exe)?$/i;
const RAW_PATH_TITLE = /^(?:~(?=$|[\\/])|\/|[A-Za-z]:[\\/])/;

/** Live agent/session title from OSC terminal title (ignoring generic shell/path titles), else learned fallback. */
export const paneSessionTitle = (pane: HerdrPane | undefined, learned?: string): string | null => {
  if (!pane) return null;
  const agent = pane.display_agent || pane.agent || pane.agent_kind || pane.agent_session?.agent || null;
  const rawTitle = pane.terminal_title_stripped?.trim() || pane.terminal_title?.trim() || pane.title?.trim() || "";
  if (rawTitle) {
    const cleaned = stripPaneChrome(rawTitle, agent).trim();
    if (cleaned && !GENERIC_SHELL_TITLE.test(cleaned) && !RAW_PATH_TITLE.test(cleaned)) return cleaned;
  }
  const fallback = learned?.trim();
  return fallback || null;
};

export const displayPaneLabel = (pane: HerdrPane, learned?: string): string => {
  if (pane.label?.trim()) return pane.label.trim();
  const sessionTitle = paneSessionTitle(pane, learned);
  if (sessionTitle) return sessionTitle;
  const raw = pane.terminal_title_stripped?.trim() || pane.terminal_title?.trim() || pane.title?.trim() || pane.foreground_cwd || pane.cwd || pane.display_agent || pane.agent || pane.pane_id;
  return shortPathTitle(stripPaneChrome(raw, pane.agent)) || raw;
};

export const mapStatusDot = (status: string | null | undefined): "connected" | "idle" | "done" | "working" | "blocked" | "offline" | "error" => {
  switch (status) {
    case "connected": case "working": case "blocked": case "error": case "done": return status;
    case "connecting": case "reconnecting": case "waiting": return "working";
    case "failed": return "error";
    case "disconnected": return "offline";
    default: return "idle";
  }
};

export interface SidebarProps {
  readonly connected: boolean;
  readonly working: boolean;
  readonly canManage: boolean;
  readonly source: "private" | "direct" | "relay";
  readonly pcDisplayName: string;
  readonly homeDir?: string | null;
  readonly discoveredOrigins?: readonly DiscoveredOrigin[];
  readonly pairedDevices?: readonly RelayDevice[];
  readonly machines: readonly Machine[];
  readonly activeMachine: string;
  readonly snapshot: SessionSnapshot | null;
  readonly selectedPaneId: string | null;
  readonly activeView: "workspace" | "connections" | "settings";
  readonly onCollapseToggle: () => void;
  readonly onOpenSettings: () => void;
  readonly onOpenConnections: () => void;
  readonly onOpenCommandPalette?: () => void;
  readonly onOpenNewWorkspace?: () => void;
  readonly onOpenNewTab?: (workspaceId: string) => void;
  readonly onSelectMachine: (machineId: string) => void;
  readonly onBridgeUpdate?: (machine: Machine, cancel: boolean) => void;
  readonly onSelectWorkspace: (workspaceId: string) => void;
  readonly onSelectPane: (paneId: string) => void;
  readonly onOpenMachineWorkspace?: (machineId: string, workspaceId: string) => void;
  readonly onOpenMachinePane?: (machineId: string, paneId: string) => void;
  readonly onSwitchPrivateLocal?: () => void;
  readonly onSwitchDirectOrigin?: (origin: string) => void;
  readonly onSwitchPairedRelay?: (device: RelayDevice) => void;
  readonly onRequestRenameWorkspace?: (workspace: HerdrWorkspace) => void;
  readonly onRequestCloseWorkspace?: (workspace: HerdrWorkspace) => void;
}

const stateKey = { connected: "state.connectedPC", connecting: "state.connectingPC", disconnected: "state.disconnected", reconnecting: "state.reconnecting", error: "state.error" } as const;
const rowClass = "min-w-0 flex-row items-center rounded-md gap-2 px-2 py-1 border border-transparent";
const oneLine = { numberOfLines: 1 } as const;

// A stale/offline roster is readable, but cannot be selected or edited.
function RailRow(p: { label: string; selected?: boolean; press?: () => void; children?: JSX.Element; testID?: string }) {
  return <>
    <If when={Boolean(p.press)}><Button testID={p.testID} accessibilityLabel={p.label} selected={p.selected} onPress={p.press} style={shift()}
      class={`${rowClass} focus-visible:border-ring ${p.selected ? "bg-sidebar-accent" : "hover:bg-sidebar-accent/60"}`}>{p.children}</Button></If>
    <If when={!p.press}><View accessibilityLabel={p.label} class={rowClass}>{p.children}</View></If>
  </>;
}

interface MachineGroup {
  id: string;
  name: string;
  kind: Machine["kind"];
  state: Machine["state"];
  snapshot: SessionSnapshot | null;
  machine?: Machine;
}

function fuzzyMatch(query: string, value: string | null | undefined): boolean {
  if (!value) return false;
  const text = value.toLowerCase();
  let index = -1;
  for (const char of query) {
    index = text.indexOf(char, index + 1);
    if (index === -1) return false;
  }
  return true;
}

export function Sidebar(p: SidebarProps) {
  const filter = signal("");
  const agentsOpen = signal(false);
  const query = computed(() => appSettings().sidebarFilter ? filter().trim().toLowerCase() : "");
  const groups = computed(() => {
    if (!p.connected) return [];
    const pcs: MachineGroup[] = p.machines.map(machine => ({ id: machine.id, name: machine.name, kind: machine.kind, state: machine.state, machine, snapshot: machine.id === p.activeMachine ? p.snapshot : machine.snapshot }));
    if (!pcs.some(pc => pc.id === p.activeMachine)) pcs.unshift({ id: p.activeMachine, name: p.pcDisplayName, kind: "local", state: "connected", snapshot: p.snapshot });
    return pcs;
  });
  const roster = computed(() => {
    const q = query();
    const pinned = new Set(appSettings().pinnedWorkspaces);
    return groups().map(pc => {
      const snapshot = pc.snapshot;
      const active = pc.id === p.activeMachine;
      const ready = pc.state === "connected" && !p.working;
      const pcMatch = !q || fuzzyMatch(q, pc.name);
      const byWorkspace = new Map<string, HerdrPane[]>();
      for (const pane of snapshot?.panes ?? []) {
        const list = byWorkspace.get(pane.workspace_id);
        if (list) list.push(pane); else byWorkspace.set(pane.workspace_id, [pane]);
      }
      const tabNames = new Map(snapshot?.tabs.map(tab => [tab.tab_id, tab.label]));
      const agentByPane = new Map(snapshot?.agents.map(agent => [agent.pane_id, agent]));
      const rows = (snapshot?.workspaces ?? []).map(ws => {
        const panes = byWorkspace.get(ws.workspace_id) ?? [];
        const chosen = active ? panes.find(pane => pane.pane_id === p.selectedPaneId) : undefined;
        const pane = chosen ?? panes.find(item => item.tab_id === ws.active_tab_id && item.focused) ?? panes.find(item => item.tab_id === ws.active_tab_id) ?? panes[0];
        const label = ws.label.trim() || ws.worktree?.repo_name || ws.workspace_id;
        const cwd = pane?.foreground_cwd || pane?.cwd || ws.worktree?.checkout_path;
        const folder = cwd && cwd !== (active ? p.homeDir : null) ? folderName(cwd) : null;
        const detail = [pane && displayPaneLabel(pane), folder].find(text => text && text !== "~" && text !== label && text !== pane?.pane_id);
        const ownMatch = pcMatch || fuzzyMatch(q, label) || fuzzyMatch(q, detail);
        const children = panes.map(item => {
          const agent = agentByPane.get(item.pane_id);
          const mark = item.agent || agent?.agent || item.display_agent || agent?.display_agent;
          const title = item.label?.trim() || agent?.title?.trim() || displayPaneLabel(item);
          const matches = ownMatch || [title, mark, item.display_agent, agent?.name, tabNames.get(item.tab_id)].some(text => fuzzyMatch(q, text));
          return { item, title, mark, matches };
        });
        return { ws, label, detail, children, mark: children.find(item => item.item === pane)?.mark, pane, pinned: pinned.has(ws.workspace_id), selected: p.activeView === "workspace" && Boolean(chosen), matches: ownMatch || children.some(item => item.matches) };
      });
      rows.sort((a, b) => Number(b.pinned) - Number(a.pinned));
      const machine = pc.machine;
      const update = machine?.updating;
      const updateRequired = machine?.action_required === "update_bridge";
      const progress = update?.progress;
      const percent = progress?.total && progress.total > 0 ? Math.max(0, Math.min(100, Math.round(100 * progress.done / progress.total))) : undefined;
      const notice = update ? (language() === "zh" ? "正在更新 bridge" : "Updating bridge") : updateRequired ? (language() === "zh" ? "需要更新 bridge" : "Bridge update required") : null;
      const detail = update?.step || machine?.update_error || machine?.error;
      return { pc, active, ready, pcMatch, rows, notice, detail, percent, updateRequired };
    });
  });
  const agents = computed(() => roster().flatMap(group => group.rows.flatMap(row => row.children.filter(child => child.mark && child.matches).map(child => ({ group, ...child })))));
  const noMatches = computed(() => query() && !roster().some(group => group.pcMatch || group.rows.some(row => row.matches)));
  const openPane = (pc: MachineGroup, pane: HerdrPane) => pc.state !== "connected" || p.working ? undefined : pc.id === p.activeMachine ? () => p.onSelectPane(pane.pane_id) : p.onOpenMachinePane ? () => p.onOpenMachinePane?.(pc.id, pane.pane_id) : undefined;
  const togglePin = (id: string) => {
    const pins = appSettings().pinnedWorkspaces;
    void updateAppSettings({ pinnedWorkspaces: pins.includes(id) ? pins.filter(pin => pin !== id) : [...pins, id] });
  };
  const filterLabel = () => language() === "zh" ? "筛选工作区和 Agent" : "Filter workspaces and agents";
  const canSwitch = computed(() => !p.working && Boolean((p.source !== "private" && p.onSwitchPrivateLocal) || (p.onSwitchDirectOrigin && p.discoveredOrigins?.some(device => device.kind === "ovis-desktop")) || (p.onSwitchPairedRelay && p.pairedDevices?.length)));

  return <View testID="shell-sidebar" class="flex-1 min-h-0 min-w-0 bg-sidebar border-r border-border">
    <View class="h-10 shrink-0 flex-row items-center justify-between px-2"><OvisWordmark />
      <IconButton testID="sidebar-collapse-btn" icon="panelLeft" label={t("shell.collapseSidebar")} press={p.onCollapseToggle} />
    </View>
    <If when={appSettings().sidebarFilter}>
      <View class="mx-1 my-1 px-2 h-8 flex-row items-center gap-2 rounded-md border border-input bg-card">
        <Icon name="search" tone="muted" size={15} />
        <Input testID="sidebar-filter" class="min-w-0 flex-1 text-xs text-foreground" value={filter()} onChange={({ value }) => filter.set(value)} placeholder={filterLabel()} accessibilityLabel={filterLabel()} />
        <If when={Boolean(filter())}><IconButton icon="x" size={12} label={t("shell.reset")} press={() => filter.set("")} /></If>
      </View>
    </If>
    <Scroll class="flex-1 min-h-0" contentClass="px-1 pt-1 pb-2 gap-1">
      <Each of={roster()} key={g => g.pc.id}>{g => <If when={g().pcMatch || g().active || g().rows.some(row => row.matches)}>
        <View class="gap-0.5">
          <View class="flex-row items-center min-w-0">
            <View class="flex-1 min-w-0"><RailRow label={`${g().pc.name} · ${t(stateKey[g().pc.state])}`} press={!g().active && g().ready ? () => p.onSelectMachine(g().pc.id) : undefined}>
              <Icon name="monitor" size={16} tone="sidebarMuted" />
              <Text class={`shrink text-xs ${g().active ? "font-semibold text-sidebar-foreground" : "text-sidebar-muted"}`} style={oneLine}>{g().pc.name}</Text>
              <Text class="text-xs text-sidebar-muted">{g().pc.kind === "local" ? (language() === "zh" ? "主机" : "Host") : g().pc.kind.toUpperCase()}</Text>
              <If when={g().pc.state !== "connected"}><StatusDot status={mapStatusDot(g().pc.state)} size={6} /></If>
              <View class="flex-1" /><Text class="text-xs text-sidebar-muted">{g().pc.snapshot?.workspaces.length ?? ""}</Text>
            </RailRow></View>
            <If when={g().active && g().ready && p.canManage && !g().pc.machine?.view_only && Boolean(p.onOpenNewWorkspace)}><IconButton testID="sidebar-new-workspace-btn" icon="plus" size={13} label={t("shell.newWorkspace")} press={() => p.onOpenNewWorkspace?.()} /></If>
          </View>
          <If when={g().notice || g().detail}>
            <View class={`ml-7 gap-1 rounded-md border bg-card px-3 py-2 ${g().updateRequired ? "border-destructive" : "border-border"}`}>
              <If when={g().notice}><Text class={`text-xs font-medium ${g().updateRequired ? "text-destructive" : "text-foreground"}`}>{g().notice}</Text></If>
              <If when={g().notice}><Text class="text-xs text-muted-foreground">{t(g().pc.machine?.updating ? "bridge.runningHelp" : "bridge.requiredHelp")}</Text></If>
              <If when={g().detail}><Text class="text-xs text-muted-foreground" style={{ numberOfLines: 4 }}>{g().detail}</Text></If>
              <If when={g().percent !== undefined}><Progress value={g().percent} accessibilityLabel={g().notice} trackClass="h-1 rounded-full bg-secondary" indicatorClass="h-1 rounded-full bg-primary" /></If>
              <If when={p.onBridgeUpdate && g().notice && !g().pc.machine?.view_only && g().pc.machine?.ovis_update?.updatable !== false}><Action tone={g().pc.machine?.updating ? "quiet" : "primary"} disabled={p.working} label={t(g().pc.machine?.updating ? "bridge.cancel" : "bridge.update")} press={() => p.onBridgeUpdate?.(g().pc.machine!, Boolean(g().pc.machine?.updating))}/></If>
            </View>
          </If>
          <Each of={g().rows.filter(row => row.matches || row.selected)} key={row => row.ws.workspace_id}>{row => <View>
            <ContextMenu popupClass={ui.menuSurface} disabled={!g().active} trigger={
              <RailRow testID={`workspace-card-${row().ws.workspace_id}`} label={[row().label, row().detail].filter(Boolean).join(" · ")} selected={row().selected && !appSettings().sidebarAgentTree && !query()}
                press={!g().ready || !row().pane ? undefined : g().active ? () => p.onSelectWorkspace(row().ws.workspace_id) : p.onOpenMachineWorkspace ? () => p.onOpenMachineWorkspace?.(g().pc.id, row().ws.workspace_id) : undefined}>
                <Icon name={row().pinned ? "pin" : "folder"} size={16} tone={row().selected ? "sidebar" : "sidebarMuted"} />
                <AgentMark agent={row().mark} size={16} />
                <View class="flex-1 min-w-0"><Text class={`text-sm ${row().selected ? "font-semibold text-sidebar-foreground" : "text-sidebar-muted"}`} style={oneLine}>{row().label}</Text>
                  <If when={appSettings().sidebarRows === "two" && Boolean(row().detail)}><Text class="text-xs text-sidebar-muted" style={oneLine}>{row().detail}</Text></If>
                </View>
                <If when={row().ws.agent_status === "working" || row().ws.agent_status === "blocked"}><StatusDot status={mapStatusDot(row().ws.agent_status)} size={7} /></If>
              </RailRow>
            }>
              <MenuItem class={ui.menuRow} onSelect={() => togglePin(row().ws.workspace_id)}><Text class={ui.body}>{row().pinned ? t("workspace.unpin") : t("workspace.pin")}</Text></MenuItem>
              <If when={g().active && g().ready && p.canManage && !g().pc.machine?.view_only}>
                <If when={Boolean(p.onOpenNewTab)}><MenuItem class={ui.menuRow} onSelect={() => p.onOpenNewTab?.(row().ws.workspace_id)}><Text class={ui.body}>{t("workspace.newTab")}</Text></MenuItem></If>
                <If when={Boolean(p.onRequestRenameWorkspace)}><MenuItem class={ui.menuRow} onSelect={() => p.onRequestRenameWorkspace?.(row().ws)}><Text class={ui.body}>{t("workspace.renameMenu", { kind: t("workspace.workspace") })}</Text></MenuItem></If>
                <If when={Boolean(p.onRequestCloseWorkspace)}><MenuItem destructive class={ui.menuRow} onSelect={() => p.onRequestCloseWorkspace?.(row().ws)}><Text class="text-sm text-destructive">{t("workspace.closeMenu", { kind: t("workspace.workspace") })}</Text></MenuItem></If>
              </If>
            </ContextMenu>
            <If when={appSettings().sidebarAgentTree || Boolean(query())}>
              <View class="pl-7"><Each of={row().children.filter(child => child.matches || (g().active && child.item.pane_id === p.selectedPaneId))} key={child => child.item.pane_id}>{child =>
                <RailRow label={child().title} selected={row().selected && child().item.pane_id === p.selectedPaneId} press={openPane(g().pc, child().item)}><AgentMark agent={child().mark} size={14} /><Text class="flex-1 text-xs text-sidebar-foreground" style={oneLine}>{child().title}</Text></RailRow>
              }</Each></View>
            </If>
          </View>}</Each>
        </View>
      </If>}</Each>
      <If when={Boolean(noMatches())}><Text class="px-2 py-2 text-xs text-sidebar-muted">{language() === "zh" ? "没有匹配的工作区或 Agent" : "No matching workspaces or agents"}</Text></If>
    </Scroll>
    <If when={agents().length > 0}>
      <Button class={`${rowClass} mx-1 py-2 border-t border-border focus-visible:border-ring`} expanded={agentsOpen()} onPress={() => agentsOpen.set(!agentsOpen())} accessibilityLabel={`Agent · ${agents().length}`}>
        <Icon name={agentsOpen() ? "chevronDown" : "chevronRight"} size={13} tone="sidebarMuted" /><Text class="flex-1 text-xs text-sidebar-muted">{language() === "zh" ? "Agent" : "Agents"}</Text><Text class="text-xs text-sidebar-muted">{agents().length}</Text>
      </Button>
      <If when={agentsOpen()}><Scroll style={{ maxHeight: 160 }} contentClass="px-2"><Each of={agents()} key={agent => `${agent.group.pc.id}:${agent.item.pane_id}`}>{agent =>
        <RailRow label={`${agent().group.pc.name} · ${agent().title}`} selected={agent().group.active && p.activeView === "workspace" && p.selectedPaneId === agent().item.pane_id} press={openPane(agent().group.pc, agent().item)}><AgentMark agent={agent().mark} size={14} /><Text class="flex-1 text-xs text-sidebar-foreground" style={oneLine}>{agent().title}</Text></RailRow>
      }</Each></Scroll></If>
    </If>
    <View class="shrink-0 flex-row items-center px-1 py-1 gap-1">
      <IconButton testID="sidebar-settings-btn" icon="settings" active={p.activeView === "settings"} label={t("shell.settings")} press={p.onOpenSettings} />
      <IconButton icon="server" active={p.activeView === "connections"} label={t("shell.remotePCs")} press={p.onOpenConnections} />
      <If when={p.onOpenCommandPalette !== undefined}><IconButton testID="sidebar-palette-btn" icon="keyboard" label={t("shell.commandPalette")} press={() => p.onOpenCommandPalette?.()} /></If>
      <If when={canSwitch()}><Menu accessibilityLabel={t("shell.switchPC")} popupClass={ui.menuSurface} trigger={<View class="rounded-md p-1.5 hover:bg-sidebar-accent"><Icon name="monitor" size={15} tone="sidebarMuted" /></View>}>
        <If when={Boolean(p.onSwitchPrivateLocal) && p.source !== "private"}><MenuItem class={ui.menuRow} onSelect={p.onSwitchPrivateLocal}><Text class={ui.body}>{t("shell.private")}</Text></MenuItem></If>
        <If when={Boolean(p.onSwitchDirectOrigin)}><Each of={p.discoveredOrigins?.filter(item => item.kind === "ovis-desktop") ?? []} key={item => item.origin}>{item => <MenuItem class={ui.menuRow} onSelect={() => p.onSwitchDirectOrigin?.(item().origin)}><Text class={ui.body}>{t("shell.ovisDesktop", { port: item().port })}</Text></MenuItem>}</Each></If>
        <If when={Boolean(p.onSwitchPairedRelay)}><Each of={p.pairedDevices ?? []} key={item => item.server_id}>{item => <MenuItem class={ui.menuRow} onSelect={() => p.onSwitchPairedRelay?.(item())}><Text class={ui.body}>{item().name || item().server_id}</Text></MenuItem>}</Each></If>
      </Menu></If>
    </View>
  </View>;
}
