import { computed, effect, reduceMotion, Scroll, signal, Text, View, windowSize } from "nsh";
import { Button, Command, Dialog, type CommandItem } from "nsh/base";
import type { HerdrPane, SessionSnapshot } from "../vendor/ovis/shared/protocol.ts";
import { cardElevation, IconButton, shift, ui } from "./Atlas.tsx";
import { AgentMark, Icon, StatusDot, type IconName } from "./Icons.tsx";
import { language, t, type Key } from "./i18n.ts";
import { shortcutFor } from "./settings.ts";
import { displayPaneLabel, mapStatusDot } from "./Sidebar.tsx";

export interface CommandPaletteModalProps {
  readonly open: boolean;
  readonly snapshot: SessionSnapshot | null;
  readonly selectedPaneId?: string | null;
  readonly canManage: boolean;
  readonly onClose: () => void;
  readonly onSelectPane: (paneId: string) => void;
  readonly onRunAction: (actionId: string) => void;
}

const filters = ["all", "blocked", "working", "idle", "done", "waiting"] as const;
type Filter = typeof filters[number];
const filterLabel = (status: Filter) => status === "waiting" ? (language() === "zh" ? "后台" : "Background") : t(({
  all: "palette.filterAll", blocked: "palette.filterBlocked", working: "palette.filterWorking", idle: "state.idle", done: "state.done",
} as const)[status]);

function paneState(pane: HerdrPane): string {
  if (pane.background_wait && pane.agent_status !== "working" && pane.agent_status !== "blocked") return "waiting";
  return "turn_failed" in pane && pane.turn_failed === true && pane.agent_status === "idle" ? "failed" : pane.agent_status;
}

type PaletteAction = { id: string; name: Key; icon: IconName; bind?: string; target?: boolean; write?: boolean; settings?: boolean };
const actions = [
  { id: "new-workspace", name: "shell.newWorkspace", icon: "plus", bind: "new-workspace", write: true },
  { id: "new-tab", name: "workspace.newTab", icon: "plus", bind: "new-tab", target: true, write: true },
  { id: "split-right", name: "workspace.splitRight", icon: "columns2", bind: "split-right", target: true, write: true },
  { id: "split-down", name: "workspace.splitDown", icon: "rows2", bind: "split-down", target: true, write: true },
  { id: "toggle-lens", name: "shortcut.toggleLens", icon: "terminal", bind: "toggle-lens", target: true },
  { id: "toggle-files", name: "shortcut.toggleFiles", icon: "folderOpen", bind: "toggle-files", target: true },
  { id: "toggle-sidebar", name: "shortcut.toggleSidebar", icon: "panelLeft", bind: "toggle-sidebar" },
  { id: "settings-appearance", name: "settings.appearance", icon: "palette", bind: "settings", settings: true },
  { id: "settings-shortcuts", name: "settings.shortcuts", icon: "keyboard", settings: true },
  { id: "connections", name: "shell.remotePCs", icon: "server", settings: true },
] as const satisfies readonly PaletteAction[];

export function CommandPaletteModal(props: CommandPaletteModalProps) {
  const filter = signal<Filter>("all");
  const query = signal("");
  effect(() => { if (!props.open) { filter.set("all"); query.set(""); } });
  const index = computed(() => {
    const snapshot = props.snapshot;
    const workspaces = new Map(snapshot?.workspaces.map(ws => [ws.workspace_id, ws.label || ws.workspace_id]));
    const tabs = new Map(snapshot?.tabs.map(tab => [tab.tab_id, tab.label || t("workspace.tabNumber", {number:tab.number})]));
    return new Map(snapshot?.panes.map(pane => {
      const state = paneState(pane);
      return [pane.pane_id, { pane, title: displayPaneLabel(pane), workspace: workspaces.get(pane.workspace_id) || pane.workspace_id,
        tab: tabs.get(pane.tab_id) || pane.tab_id, state, filter: state === "failed" ? "blocked" : state }];
    }));
  });
  const counts = computed(() => {
    const count = {all:index().size, blocked:0, working:0, idle:0, done:0, waiting:0};
    for (const row of index().values()) {
      if (row.filter === "blocked" || row.filter === "working" || row.filter === "idle" || row.filter === "done" || row.filter === "waiting") count[row.filter]++;
    }
    return count;
  });
  const items = computed<CommandItem[]>(() => {
    const out: CommandItem[] = [];
    const target = props.selectedPaneId === undefined ? props.snapshot?.focused_pane_id : props.selectedPaneId;
    const text = query().trim().toLocaleLowerCase();
    const actionsOnly = text.startsWith(">");
    const words = (actionsOnly ? text.slice(1) : text).trim().split(/\s+/);
    if (!actionsOnly) {
      for (const {pane, title, workspace, tab, state, filter: status} of index().values()) {
        if (filter() !== "all" && filter() !== status) continue;
        out.push({ id:`pane:${pane.pane_id}`, label:title, group:workspace, checked:pane.pane_id === target,
          keywords:[tab, pane.pane_id, pane.agent ?? "", pane.cwd ?? "", state] });
      }
    }
    if (actionsOnly || filter() === "all") {
      for (const command of actions) {
        const action: PaletteAction = command;
        out.push({ id:`action:${action.id}`, label:t(command.name), keywords:[action.id],
          group:t(action.settings ? "palette.groupSettings" : "palette.groupActions"), shortcut:action.bind ? shortcutFor(action.bind) : null,
          disabled:(action.write && !props.canManage) || (!!action.target && (!target || !index().has(target))) });
      }
    }
    if (!words[0]) return out;
    return out.filter(item => {
      const terms = [item.label, item.group, ...(item.keywords ?? [])].join(" ").toLocaleLowerCase();
      return words.every(word => terms.includes(word));
    });
  });
  return (
    <Dialog open={props.open} testID="command-palette" animation={reduceMotion() ? "none" : "fade"}
      accessibilityLabel={t("shell.commandPalette")} backdropClass={ui.modalBackdrop}
      onOpenChange={({open}) => { if (!open) props.onClose(); }} class="self-center rounded-xl border border-border bg-card overflow-hidden"
      style={{...cardElevation(), width:Math.min(640, windowSize().width - 16), marginTop:Math.round(windowSize().height * 0.12)}}>
      <Command autoFocus items={items()} filterable={false} query={query()} onQueryChange={event => query.set(event.query)}
        placeholder={t("palette.placeholder")} accessibilityLabel={t("shell.commandPalette")}
        searchBarClass="flex-row items-center gap-2 px-3 py-2 bg-card border-b border-border" searchPrefix={<Icon name="search" size={16} tone="muted"/>}
        searchClass={`${ui.field} flex-1`} searchSuffix={<IconButton icon="x" label={t("shell.close")} press={props.onClose}/>}
        header={<If when={!query().trimStart().startsWith(">") && index().size > 0}>
          <Scroll horizontal class="h-10 bg-card" contentClass="flex-row items-center gap-1 px-3">
            <Each of={filters} key={status => status}>{status => (
              <Button selected={filter() === status()} accessibilityLabel={`${filterLabel(status())} (${counts()[status()]})`}
                onPress={() => filter.set(status())} style={shift()}
                class={`flex-row items-center gap-1.5 border rounded-full px-2 py-1 focus-visible:border-ring ${filter() === status() ? "bg-secondary border-ring" : "border-border hover:bg-secondary"}`}>
                <Text class="text-xs text-foreground">{filterLabel(status())}</Text><Text class="font-mono text-xs text-muted-foreground">{counts()[status()]}</Text>
              </Button>
            )}</Each>
          </Scroll>
        </If>}
        listClass="min-h-0 p-1" listStyle={{maxHeight:Math.max(60, Math.min(480, windowSize().height * 0.84 - 100))}}
        groupClass="px-2.5 pt-2 pb-1 text-xs font-semibold text-muted-foreground" separatorClass="h-px bg-border my-1"
        itemClass="flex-row items-center gap-2 rounded-md px-2.5 py-2 hover:bg-secondary focus:bg-secondary disabled:opacity-40"
        empty={<View class="py-8 px-3 items-center"><Text class={ui.note}>{t("palette.empty")}</Text></View>}
        renderItem={entry => {
          const row = index().get(entry.id.slice(5));
          const isPane = entry.id.startsWith("pane:") && !!row;
          return <View class="flex-1 flex-row items-center gap-2">
            <If when={isPane} else={<Icon name={actions.find(a => a.id === entry.id.slice(7))?.icon ?? "settings"} size={15} tone="muted"/>}>
              <AgentMark agent={row?.pane.display_agent || row?.pane.agent} size={16}/>
            </If>
            <View class="flex-1 min-w-0"><Text class="text-sm text-foreground" style={{numberOfLines:1}}>{entry.label}</Text>
              <If when={isPane}><Text class={ui.note} style={{numberOfLines:1}}>{row?.tab}{row?.pane.cwd ? ` · ${row.pane.cwd}` : ""}</Text></If>
            </View>
            <If when={entry.checked}><Icon name="check" size={13} tone="primary"/></If>
            <If when={isPane}>
              <StatusDot status={mapStatusDot(row?.state)} size={7}/>
              <Text class={ui.note}>{row?.state === "failed" ? t("state.error") : filters.some(key => key === row?.state) ? filterLabel(row!.state as Filter) : t("state.unknown")}</Text>
            </If>
            <If when={!!entry.shortcutLabel}><Text class="px-1.5 py-0.5 rounded border border-border font-mono text-xs text-muted-foreground">{entry.shortcutLabel}</Text></If>
          </View>;
        }}
        onCancel={props.onClose} onSelect={({id}) => {
          props.onClose();
          if (id.startsWith("pane:")) props.onSelectPane(id.slice(5));
          else props.onRunAction(id.slice(7));
        }}/>
    </Dialog>
  );
}
