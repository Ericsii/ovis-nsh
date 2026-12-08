import { computed, Scroll, signal, Text, untracked, View, type JSX } from "nsh";
import { Button, ResizablePanel, ResizablePanelGroup } from "nsh/base";
import type { HerdrPane, PaneLayoutRect, PaneLayoutSnapshot } from "../vendor/ovis/shared/protocol.ts";
import { IconButton, shift } from "./Atlas.tsx";
import { StatusDot } from "./Icons.tsx";
import { t } from "./i18n.ts";
import { displayPaneLabel, mapStatusDot } from "./Sidebar.tsx";

type PaneLayoutSplit = PaneLayoutSnapshot["splits"][number];

export type LayoutTreeNode =
  | { readonly kind: "leaf"; readonly paneId: string }
  | {
    readonly kind: "split";
    readonly splitId: string;
    readonly path: boolean[];
    readonly direction: "right" | "down";
    readonly ratio: number;
    readonly first: LayoutTreeNode;
    readonly second: LayoutTreeNode;
  };

export function parseSplitPath(id: string): boolean[] | null {
  const match = /^split_\d+_(root|[01]+)$/.exec(id);
  if (!match) return null;
  return match[1] === "root" ? [] : [...match[1]!].map((ch) => ch === "1");
}

function rectContains(outer: PaneLayoutRect, inner: PaneLayoutRect): boolean {
  const cx = inner.x + inner.width / 2;
  const cy = inner.y + inner.height / 2;
  return cx >= outer.x && cx < outer.x + outer.width && cy >= outer.y && cy < outer.y + outer.height;
}

function buildSplitTree(
  splitsByPath: Map<string, { split: PaneLayoutSplit; path: boolean[] }>,
  panes: readonly PaneLayoutSnapshot["panes"][number][],
  pathKey: string,
  region: PaneLayoutRect,
): LayoutTreeNode | null {
  const entry = splitsByPath.get(pathKey);
  if (entry) {
    const { split, path } = entry;
    const horiz = split.direction === "right";
    const r = split.ratio;
    if (!Number.isFinite(r) || r <= 0 || r >= 1) return null;
    const firstRect: PaneLayoutRect = horiz
      ? { ...region, width: Math.round(region.width * r) }
      : { ...region, height: Math.round(region.height * r) };
    const secondRect: PaneLayoutRect = horiz
      ? { x: region.x + firstRect.width, y: region.y, width: region.width - firstRect.width, height: region.height }
      : { x: region.x, y: region.y + firstRect.height, width: region.width, height: region.height - firstRect.height };
    const leftChild = buildSplitTree(splitsByPath, panes, `${pathKey}0`, firstRect);
    const rightChild = buildSplitTree(splitsByPath, panes, `${pathKey}1`, secondRect);
    if (leftChild && rightChild) {
      return {
        kind: "split",
        splitId: split.id,
        path,
        direction: horiz ? "right" : "down",
        ratio: r,
        first: leftChild,
        second: rightChild,
      };
    }
    return null;
  }
  const candidates = panes.filter((p) => rectContains(region, p.rect));
  return candidates.length === 1 ? { kind: "leaf", paneId: candidates[0]!.pane_id } : null;
}

export function resolveTabLayoutTree(
  layout: PaneLayoutSnapshot | undefined,
  tabPanes: readonly HerdrPane[],
  selectedPaneId: string | null,
): { readonly tree: LayoutTreeNode | null; readonly zoomed: boolean; readonly multiPane: boolean } {
  if (tabPanes.length === 0) return { tree: null, zoomed: false, multiPane: false };
  if (tabPanes.length === 1) {
    return { tree: { kind: "leaf", paneId: tabPanes[0]!.pane_id }, zoomed: false, multiPane: false };
  }
  if (layout?.tab_id !== tabPanes[0]!.tab_id) layout = undefined;
  if (layout?.zoomed) {
    const target = tabPanes.find((p) => p.pane_id === layout.focused_pane_id)
      ?? tabPanes.find((p) => p.pane_id === selectedPaneId)
      ?? tabPanes[0]!;
    return { tree: { kind: "leaf", paneId: target.pane_id }, zoomed: true, multiPane: true };
  }
  if (layout && layout.splits.length > 0 && layout.panes.length > 1) {
    const byPath = new Map<string, { split: PaneLayoutSplit; path: boolean[] }>();
    for (const split of layout.splits) {
      const path = parseSplitPath(split.id);
      if (path !== null) {
        byPath.set(path.map((b) => (b ? "1" : "0")).join(""), { split, path });
      }
    }
    const paneIds = new Set(tabPanes.map(pane => pane.pane_id));
    const compatible = layout.panes.length === paneIds.size && layout.panes.every(pane => paneIds.has(pane.pane_id));
    const built = compatible ? buildSplitTree(byPath, layout.panes, "", layout.area) : null;
    if (built?.kind === "split") return { tree: built, zoomed: false, multiPane: true };
  }
  // An old or incomplete snapshot gives no authority to resize a guessed split.
  const active = tabPanes.find(p => p.pane_id === selectedPaneId) ?? tabPanes[0]!;
  return { tree: { kind: "leaf", paneId: active.pane_id }, zoomed: false, multiPane: true };
}

export interface SplitCanvasProps {
  readonly layout: PaneLayoutSnapshot | undefined;
  readonly tabPanes: readonly HerdrPane[];
  readonly selectedPaneId: string | null;
  readonly canManage: boolean;
  readonly onSelectPane: (paneId: string) => void;
  readonly onSplitPane: (paneId: string, direction: "right" | "down") => void;
  readonly onZoomPane: (paneId: string, zoomedNow: boolean) => void;
  readonly onClosePane: (pane: HerdrPane) => void;
  readonly onRatioChange: (tabId: string, path: boolean[], ratio: number) => void;
  readonly renderActivePaneContent: (pane: HerdrPane, isSplit: boolean) => JSX.Element;
  readonly renderInactivePanePreview: (pane: HerdrPane) => JSX.Element;
}

export function SplitCanvas(props: SplitCanvasProps) {
  // TerminalRef belongs to the mounted pane. A metadata-only snapshot must not remount it.
  const resolved = computed(() => resolveTabLayoutTree(props.layout, props.tabPanes, props.selectedPaneId), {
    equals: (previous, next) => JSON.stringify(previous) === JSON.stringify(next),
  });
  const compact = signal(false);

  const renderNode = (node: LayoutTreeNode, showHeader: boolean, zoomed: boolean): JSX.Element => {
    if (node.kind === "leaf") {
      const pane = computed(() => props.tabPanes.find(p => p.pane_id === node.paneId));
      const isSelected = computed(() => node.paneId === props.selectedPaneId);
      return (
        <View
          testID={`split-pane-frame-${node.paneId}`}
          class={`flex-1 min-w-0 min-h-0 ${
            showHeader
              ? isSelected()
                ? "border border-ring/45"
                : "border border-border/70"
              : ""
          }`}
          style={shift()}
        >
          <If when={showHeader}>
            <View
              class={`flex-row items-center justify-between gap-2 px-2.5 py-1 border-b border-border ${
                isSelected() ? "bg-card" : "bg-sidebar/70"
              }`}
              style={shift()}
            >
              <Button
                selected={isSelected()}
                accessibilityLabel={pane() ? displayPaneLabel(pane()!) : node.paneId}
                onPress={() => props.onSelectPane(node.paneId)}
                class="flex-1 min-w-0 flex-row items-center gap-1.5 text-left"
              >
                <If when={pane()}><StatusDot status={mapStatusDot(pane()!.agent_status)} size={7} pulse={pane()?.agent_status === "working"} /></If>
                <Text
                  style={{ numberOfLines: 1 }}
                  class={isSelected() ? "text-xs font-semibold text-foreground" : "text-xs font-medium text-muted-foreground"}
                >
                  {pane() ? displayPaneLabel(pane()!) : node.paneId}
                </Text>
              </Button>
              <View class="flex-row items-center gap-0.5">
                <IconButton
                  icon="columns2"
                  size={12}
                  label={t("workspace.splitRight")}
                  disabled={!props.canManage}
                  press={() => props.onSplitPane(node.paneId, "right")}
                />
                <IconButton icon="rows2" size={12} label={t("workspace.splitDown")} disabled={!props.canManage}
                  press={() => props.onSplitPane(node.paneId, "down")} />
                <IconButton
                  icon={zoomed ? "minimize" : "maximize"}
                  size={12}
                  label={zoomed ? t("workspace.unzoom") : t("workspace.zoom")}
                  disabled={!props.canManage}
                  press={() => props.onZoomPane(node.paneId, zoomed)}
                />
                <IconButton
                  icon="x"
                  size={12}
                  label={t("workspace.closeMenu", { kind: t("workspace.pane") })}
                  disabled={!props.canManage}
                  press={() => { const current = pane(); if (current) props.onClosePane(current); }}
                />
              </View>
            </View>
          </If>
          <View class="flex-1 min-h-0">
            <If when={isSelected() && Boolean(pane())}>{untracked(() => props.renderActivePaneContent(pane()!, showHeader))}</If>
            <If when={!isSelected() && Boolean(pane())}>{props.renderInactivePanePreview(pane()!)}</If>
          </View>
        </View>
      );
    }

    const extent = signal(0);
    return (
      <ResizablePanelGroup
        axis={node.direction === "right" ? "horizontal" : "vertical"}
        onLayout={({ bounds }) => extent.set(node.direction === "right" ? bounds.size.width : bounds.size.height)}
        disabled={!props.canManage}
        class="flex-1 min-w-0 min-h-0"
        handleClass="bg-border group-hover:bg-ring/60 group-active:bg-ring transition-colors"
        handleThumbClass="h-6 w-1 rounded-full bg-muted-foreground opacity-0 group-hover:opacity-60 transition-opacity"
        onResize={({ sizes }) => {
          if (!props.canManage || !props.layout || sizes.length < 2 || props.layout.tab_id !== props.tabPanes[0]?.tab_id) return;
          const total = sizes[0]! + sizes[1]!;
          if (total <= 0) return;
          const nextRatio = Math.max(0.1, Math.min(0.9, sizes[0]! / total));
          props.onRatioChange(props.layout.tab_id, node.path, nextRatio);
        }}
      >
        <ResizablePanel size={extent() ? Math.round(extent() * node.ratio) : undefined} minSize={80} class="min-w-0 min-h-0">
          {renderNode(node.first, showHeader, zoomed)}
        </ResizablePanel>
        <ResizablePanel size={extent() ? Math.round(extent() * (1 - node.ratio)) : undefined} minSize={80} class="min-w-0 min-h-0">
          {renderNode(node.second, showHeader, zoomed)}
        </ResizablePanel>
      </ResizablePanelGroup>
    );
  };

  return (
    <View class="flex-1 min-w-0 min-h-0" onLayout={({ bounds }) => compact.set(bounds.size.width < 600 || bounds.size.height < 300)}>
      {(() => {
        const state = resolved();
        if (!state.tree) return <View class="flex-1 bg-background" />;
        if (state.multiPane && (compact() || (!state.zoomed && state.tree.kind === "leaf"))) {
          const paneId = props.selectedPaneId ?? (state.tree.kind === "leaf" ? state.tree.paneId : null);
          return <View class="flex-1 min-h-0"><Scroll horizontal scrollbar={false} class="shrink-0" contentClass="flex-row items-center gap-1 px-2 py-1 bg-card">
            <Each of={props.tabPanes} key={p => p.pane_id}>{item => <Button selected={item().pane_id === paneId}
              class={item().pane_id === paneId ? "rounded-md bg-secondary px-2 py-1" : "rounded-md px-2 py-1 hover:bg-secondary"}
              onPress={() => props.onSelectPane(item().pane_id)}><Text class="text-xs text-foreground" style={{ numberOfLines: 1 }}>{displayPaneLabel(item())}</Text></Button>}</Each>
          </Scroll><If when={paneId}>{renderNode({ kind: "leaf", paneId: paneId! }, false, state.zoomed)}</If></View>;
        }
        return renderNode(state.tree, state.multiPane, state.zoomed);
      })()}
    </View>
  );
}
