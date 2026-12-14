import { computed, Scroll, Text, View } from "nsh";
import { Button, ContextMenu, Menu, MenuItem, Tab, Tabs } from "nsh/base";
import type { HerdrPane, HerdrTab, SessionSnapshot } from "../vendor/ovis/shared/protocol.ts";
import { IconButton, shift, ui } from "./Atlas.tsx";
import { AgentMark, Icon, StatusDot, type IconName } from "./Icons.tsx";
import { t, type Copy } from "./i18n.ts";
import { mapStatusDot, paneSessionTitle } from "./Sidebar.tsx";
import { agentDisplayName } from "../vendor/ovis/shared/agent-names.ts";

type Kind = "pane" | "tab" | "workspace";
const kinds = ["pane", "tab", "workspace"] as const;
const lenses = [{ id: "chat", icon: "messageSquare", label: "tool.chat" }, { id: "terminal", icon: "terminal", label: "tool.terminal" }] as const;
const roundControl = "items-center justify-center rounded-full border border-border hover:bg-accent";

export interface TopBarProps {
  readonly sidebarCollapsed: boolean;
  readonly connected: boolean;
  readonly canManage: boolean;
  readonly compact: boolean;
  readonly statusText?: Copy;
  readonly snapshot: SessionSnapshot | null;
  readonly tabs: readonly HerdrTab[];
  readonly activeTabId: string | null;
  readonly chosenPane: HerdrPane | undefined;
  readonly lens: "chat" | "terminal";
  readonly filesOpen: boolean;
  readonly hasPrompt: boolean;
  readonly onExpandSidebar: () => void;
  readonly onSelectTab: (tabId: string) => void;
  readonly onNewTab?: () => void;
  readonly onCloseTab?: (tab: HerdrTab) => void;
  readonly onRenameTab?: (tab: HerdrTab) => void;
  readonly onSplitRight?: () => void;
  readonly onSplitDown?: () => void;
  readonly onChangeLens?: (lens: "chat" | "terminal") => void;
  readonly onToggleFiles?: () => void;
  readonly onTogglePrompt?: () => void;
  readonly onRefresh?: () => void;
  readonly onDisconnect?: () => void;
  readonly onRequestRenameKind?: (kind: Kind) => void;
  readonly onRequestCloseKind?: (kind: Kind) => void;
  /** Learned first-message titles, if supplied by the session. An explicit tab name always wins. */
  readonly tabTitles?: Readonly<Record<string, string>>;
}

interface BarAction { id: string; label: string; icon: IconName; run: () => void; destructive?: boolean }

export function TopBar(p: TopBarProps) {
  const items = computed(() => {
    const panesByTab = new Map<string, HerdrPane[]>();
    for (const pane of p.snapshot?.panes ?? []) {
      const panes = panesByTab.get(pane.tab_id);
      if (panes) panes.push(pane); else panesByTab.set(pane.tab_id, [pane]);
    }
    return p.tabs.map((tab, index) => {
      const panes = panesByTab.get(tab.tab_id) ?? [];
      const pane = panes.find(candidate => candidate.pane_id === p.chosenPane?.pane_id) ?? panes.find(candidate => candidate.focused) ?? panes[0];
      const place = index + 1;
      const given = tab.label?.trim();
      const agent = pane?.display_agent || pane?.agent || panes.find(candidate => candidate.agent)?.agent;
      const learned = paneSessionTitle(pane, p.tabTitles?.[tab.tab_id]);
      const label = given && given !== String(place)
        ? given
        : learned || pane?.label?.trim() || (agent ? agentDisplayName(agent) : t("workspace.tabNumber", { number: place }));
      return { tab, label, agent, pane };
    }).filter(item => item.pane);
  });
  const active = computed(() => items().find(item => item.tab.tab_id === p.activeTabId));
  const manage = computed(() => p.connected && p.canManage && Boolean(p.chosenPane));
  const actions = computed(() => {
    const result: BarAction[] = [];
    if (!p.connected) return result;
    if (p.chosenPane && p.hasPrompt && p.onTogglePrompt) result.push({ id: "prompt", label: t("tool.prompt"), icon: "alertTriangle", run: p.onTogglePrompt });
    if (manage()) {
      if (p.onSplitRight && !p.chosenPane?.own_tab) result.push({ id: "split-right", label: t("workspace.splitRight"), icon: "columns2", run: p.onSplitRight });
      if (p.onSplitDown && !p.chosenPane?.own_tab) result.push({ id: "split-down", label: t("workspace.splitDown"), icon: "rows2", run: p.onSplitDown });
      for (const kind of kinds) {
        if (p.onRequestRenameKind) result.push({ id: `rename-${kind}`, label: t("workspace.renameMenu", { kind: t(`workspace.${kind}`) }), icon: "pencil", run: () => p.onRequestRenameKind?.(kind) });
        if (p.onRequestCloseKind) result.push({ id: `close-${kind}`, label: t("workspace.closeMenu", { kind: t(`workspace.${kind}`) }), icon: "trash", run: () => p.onRequestCloseKind?.(kind), destructive: true });
      }
    }
    if (p.onRefresh) result.push({ id: "refresh", label: t("shell.refresh"), icon: "refresh", run: p.onRefresh });
    if (p.onDisconnect) result.push({ id: "disconnect", label: t("shell.disconnect"), icon: "x", run: p.onDisconnect, destructive: true });
    return result;
  });
  const tabMenu = (tab: HerdrTab) => <>
    <If when={manage() && Boolean(p.onRenameTab)}><MenuItem class={ui.menuRow} onSelect={() => p.onRenameTab?.(tab)}><Icon name="pencil" size={14} tone="muted" /><Text class={ui.body}>{t("workspace.renameMenu", { kind: t("workspace.tab") })}</Text></MenuItem></If>
    <If when={manage() && Boolean(p.onCloseTab)}><MenuItem destructive class={ui.menuRow} onSelect={() => p.onCloseTab?.(tab)}><Icon name="x" size={14} tone="destructive" /><Text class="text-sm text-destructive">{t("workspace.closeMenu", { kind: t("workspace.tab") })}</Text></MenuItem></If>
  </>;

  return <View testID="workspace-topbar" class="h-[42px] shrink-0 min-w-0 flex-row items-center gap-1 bg-card border-b border-border px-2" style={shift()}>
    <If when={p.sidebarCollapsed}><IconButton testID="topbar-expand-sidebar-btn" icon="panelLeftOpen" label={t("shell.expandSidebar")} press={p.onExpandSidebar} /></If>
    <View class="flex-1 min-w-0 flex-row items-center gap-1">
      <If when={p.connected && !p.compact && items().length > 0}>
        <Scroll horizontal scrollbar={false} class="shrink min-w-0" contentClass="flex-row items-center gap-1">
          <Each of={items()} key={item => item.tab.tab_id}>{item => {
            const selected = () => item().tab.tab_id === p.activeTabId;
            return <ContextMenu popupClass={ui.menuSurface} disabled={!manage() || !(p.onRenameTab || p.onCloseTab)} trigger={
              <View class={`shrink-0 flex-row items-center rounded-md ${selected() ? "bg-accent" : "hover:bg-secondary"}`}>
                <Button testID={`tab-pill-${item().tab.tab_id}`} selected={selected()} accessibilityLabel={item().label} onPress={() => p.onSelectTab(item().tab.tab_id)}
                  class="h-7 flex-row items-center gap-1.5 px-2 rounded-md border border-transparent focus-visible:border-ring">
                  <AgentMark agent={item().agent} size={14} />
                  <Text class={selected() ? "text-xs font-semibold text-foreground" : "text-xs text-muted-foreground"} style={{ numberOfLines: 1, maxWidth: 160 }}>{item().label}</Text>
                  <If when={item().tab.agent_status === "working" || item().tab.agent_status === "blocked"}><StatusDot size={6} status={mapStatusDot(item().tab.agent_status)} /></If>
                </Button>
                <If when={selected() && manage() && Boolean(p.onCloseTab)}><IconButton icon="x" size={10} label={`${t("workspace.closeMenu", { kind: t("workspace.tab") })} · ${item().label}`} press={() => p.onCloseTab?.(item().tab)} /></If>
              </View>
            }>{tabMenu(item().tab)}</ContextMenu>;
          }}</Each>
        </Scroll>
      </If>
      <If when={p.connected && p.compact && items().length > 0}>
        <Menu align="start" popupClass={ui.menuSurface} accessibilityLabel={active()?.label ?? t("workspace.tab")} trigger={
          <View class="min-w-0 shrink flex-row items-center gap-1.5 px-2 h-7 rounded-md bg-accent"><AgentMark size={14} agent={active()?.agent} /><Text style={{ numberOfLines: 1 }} class="shrink text-xs font-semibold text-foreground">{active()?.label ?? t("workspace.tab")}</Text><Icon name="chevronDown" size={12} tone="muted" /></View>
        }>
          <Each of={items()} key={item => item.tab.tab_id}>{item => <MenuItem class={ui.menuRow} checked={item().tab.tab_id === p.activeTabId} onSelect={() => p.onSelectTab(item().tab.tab_id)}><AgentMark size={14} agent={item().agent} /><Text style={{ numberOfLines: 1 }} class="flex-1 text-sm text-foreground">{item().label}</Text></MenuItem>}</Each>
          <If when={active()}>{current => tabMenu(current().tab)}</If>
        </Menu>
      </If>
      <If when={manage() && Boolean(p.onNewTab)}><IconButton testID="topbar-new-tab-btn" icon="plus" size={14} label={t("workspace.newTab")} press={() => p.onNewTab?.()} /></If>
    </View>
    <If when={p.connected && p.chosenPane !== undefined}>
      <If when={Boolean(p.onChangeLens)}>
        <Tabs
          testID="topbar-lens-switch"
          orientation="horizontal"
          accessibilityLabel={t("shell.lens")}
          class="shrink-0 flex-row items-center rounded-lg bg-secondary p-0.5 border border-border/70"
          indicatorClass="inset-y-0.5 rounded-md bg-card border border-border/80"
          indicatorStyle={{ boxShadow: [{ x: 0, y: 1, blur: 2, spread: 0, color: "rgba(0, 0, 0, 0.06)" }] }}
        >
          <Each of={lenses} key={option => option.id}>{option => (
            <Tab
              selected={p.lens === option().id}
              accessibilityLabel={t(option().label)}
              onPress={() => { if (p.lens !== option().id) p.onChangeLens?.(option().id); }}
              class="h-6 flex-row items-center justify-center gap-1 rounded-md px-2 z-10 focus-visible:border-ring"
            >
              <Icon name={option().icon} size={13} tone={p.lens === option().id ? "foreground" : "muted"} />
              <If when={!p.compact}>
                <Text class={`text-xs ${p.lens === option().id ? "font-semibold text-foreground" : "font-medium text-muted-foreground"}`}>{t(option().label)}</Text>
              </If>
            </Tab>
          )}</Each>
        </Tabs>
      </If>
      <If when={Boolean(p.onToggleFiles)}><Button testID="topbar-files-btn" selected={p.filesOpen} accessibilityLabel={t("tool.files")} class={`${roundControl} h-7 w-7 focus-visible:border-ring ${p.filesOpen ? "bg-accent" : ""}`} onPress={p.onToggleFiles}><Icon name="folderOpen" size={14} tone={p.filesOpen ? "foreground" : "muted"} /></Button></If>
    </If>
    <If when={actions().length > 0}><Menu align="end" accessibilityLabel={t("shell.moreActions")} popupClass={ui.menuSurface}
      trigger={<View class={`${roundControl} h-7 w-7`}><Icon name="ellipsis" size={15} tone="muted" /></View>}>
      <Each of={actions()} key={action => action.id}>{action => <MenuItem class={ui.menuRow} destructive={action().destructive} onSelect={() => action().run()}>
        <Icon name={action().icon} size={14} tone={action().destructive ? "destructive" : "muted"} /><Text class={action().destructive ? "text-sm text-destructive" : ui.body}>{action().label}</Text>
      </MenuItem>}</Each>
    </Menu></If>
  </View>;
}
