import { createMotion, reduceMotion, Text, View, type JSX, type ViewStyle } from "nsh";
import { Button } from "nsh/base";

/**
 * The shell's component kit. Every surface takes its colors from the active
 * preset's tokens, so a preset switch changes the whole workspace without a
 * second class set. Motion is native: color transitions on interactive
 * surfaces, and an entrance for pane tools.
 */

/** Colors of the current preset tween instead of snapping when the preset changes. */
export function shift(): ViewStyle {
  return {
    transitionProperty: "background-color, border-color, color, opacity",
    transitionDuration: reduceMotion() ? 0 : 160,
    transitionTimingFunction: "ease-out",
  };
}

const base = "self-start flex-row items-center justify-center rounded-md border px-3 py-2 focus-visible:border-ring disabled:opacity-45";
const tones = {
  quiet: `${base} border-transparent hover:bg-secondary active:bg-accent`,
  secondary: `${base} border-border bg-card hover:bg-secondary active:bg-accent`,
  primary: `${base} border-primary bg-primary hover:opacity-90 active:opacity-80`,
  danger: `${base} border-destructive bg-destructive hover:opacity-90`,
  chosen: `${base} border-transparent bg-accent`,
};

const toneText: Record<keyof typeof tones, string> = {
  quiet: "text-sm font-medium text-foreground",
  secondary: "text-sm font-medium text-foreground",
  primary: "text-sm font-semibold text-primary-foreground",
  danger: "text-sm font-semibold text-background",
  chosen: "text-sm font-medium text-accent-foreground",
};

export const ui = {
  field: "min-w-0 rounded-md border border-input bg-card px-3 py-2 text-base text-foreground focus:border-ring",
  title: "text-lg font-semibold text-foreground",
  body: "text-base text-foreground",
  note: "text-sm text-muted-foreground",
  label: "text-sm font-semibold text-foreground",
  rule: "h-px bg-border",
  group: "rounded-lg border border-border bg-card p-5 gap-3",
  panel: "rounded-lg border border-border bg-card p-4 gap-3",
  row: "flex-row items-center flex-wrap gap-2",
  toolRow: "flex-row items-center flex-wrap gap-1 px-3 py-1.5 bg-card border-b border-border",
  railLabel: "text-xs font-semibold text-sidebar-muted px-3 pt-4 pb-2",
  sectionLabel: "text-xs font-semibold text-muted-foreground pt-1",
  badge: "rounded-sm border border-border px-1.5 py-0.5 text-xs font-semibold text-muted-foreground",
  menuSurface: "min-w-40 rounded-lg border border-border bg-card p-1",
  menuRow: "px-3 py-2 rounded-sm bg-card hover:bg-accent focus:bg-accent",
  menuTrigger: "px-3 py-2 border border-transparent rounded-md hover:bg-secondary focus-visible:border-ring",
  overlay: "absolute inset-0 z-10 bg-background",
};

export function Action(p: { label: string; tone?: keyof typeof tones; disabled?: boolean; selected?: boolean; press(): void }) {
  return <Button class={tones[p.tone ?? "secondary"]} style={shift()} disabled={p.disabled} selected={p.selected} onPress={p.press}><Text class={toneText[p.tone ?? "secondary"]}>{p.label}</Text></Button>;
}

/** A navigation row: the preset's marker rules the selected row, its accent fills it. */
export function IndexRow(p: { label: string; detail?: string; selected?: boolean; inset?: boolean; disabled?: boolean; press(): void }) {
  return <Button selected={p.selected} disabled={p.disabled} onPress={p.press} style={shift()} class={`rounded-md overflow-hidden flex-row items-stretch border border-transparent focus-visible:border-ring disabled:opacity-50 ${p.selected ? "bg-accent" : "hover:bg-sidebar-accent"}`}>
    <View class={p.selected ? "w-1 bg-marker" : "w-1"} />
    <View class={`min-w-0 flex-1 gap-1 py-2 pr-2 ${p.inset ? "pl-6" : "pl-2"}`}><Text style={{ numberOfLines: 1 }} class={p.selected ? "text-sm font-semibold text-accent-foreground" : "text-sm font-medium text-sidebar-foreground"}>{p.label}</Text><If when={Boolean(p.detail)}><Text style={{ numberOfLines: 1 }} class={p.selected ? "text-xs text-muted-foreground" : "text-xs text-sidebar-muted"}>{p.detail}</Text></If></View>
  </Button>;
}

export function FieldLabel(p: { text: string }) { return <Text class={ui.label}>{p.text}</Text>; }

export function Notice(p: { text: string; error?: boolean }) {
  return <View class={p.error ? "m-2 rounded-md px-4 py-2 bg-destructive/10 border border-destructive/40" : "m-2 rounded-md px-4 py-2 bg-accent border border-border"} style={shift()}><Text class={p.error ? "text-sm font-medium text-destructive" : "text-sm text-accent-foreground"}>{p.text}</Text></View>;
}

/**
 * One appearance preset: its own swatches show what choosing it does. The
 * marker rules the selected tile in the same way it rules the selected row.
 */
export function ThemeTile(p: { label: string; detail: string; colors: readonly string[]; selected: boolean; disabled?: boolean; press(): void }) {
  return <Button selected={p.selected} disabled={p.disabled} onPress={p.press} accessibilityLabel={p.label} accessibilityHint={p.detail} style={{ ...shift(), width: 244 }} class={`self-start flex-row items-stretch overflow-hidden rounded-lg border bg-card text-left focus-visible:border-ring disabled:opacity-45 ${p.selected ? "border-ring" : "border-border hover:bg-secondary"}`}>
    <View class={p.selected ? "w-1 bg-marker" : "w-1"} />
    <View class="flex-1 min-w-0 gap-2 p-3">
      <View class="flex-row items-center gap-1">{p.colors.map((color) => <View class="h-5 flex-1 rounded-sm" style={{ backgroundColor: color }} />)}</View>
      <Text style={{ numberOfLines: 1 }} class="text-sm font-semibold text-foreground">{p.label}</Text>
      <Text style={{ numberOfLines: 2 }} class="text-xs text-muted-foreground">{p.detail}</Text>
    </View>
  </Button>;
}

/**
 * A pane tool enters with a short native fade and rise. `createMotion` lands
 * it without moving when the system asks for less motion, so content is never
 * delayed and the reveal is skipped, not faked.
 */
export function Reveal(p: { class?: string; children?: JSX.Element }) {
  const motion = createMotion({ enter: { keyframes: { opacity: [0, 1], translateY: [6, 0] }, duration: 160 } });
  return <View class={p.class} style={motion.style}>{p.children}</View>;
}