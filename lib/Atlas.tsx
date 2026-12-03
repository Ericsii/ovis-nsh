import { Text, View } from "nsh";
import { Button } from "nsh/base";

const base = "self-start flex-row items-center justify-center rounded-md border px-3 py-2 focus-visible:border-ring disabled:opacity-45";
const tones = {
  quiet: `${base} border-transparent hover:bg-secondary active:bg-accent`,
  secondary: `${base} border-border bg-card hover:bg-secondary active:bg-accent`,
  primary: `${base} border-primary bg-primary hover:opacity-90 active:opacity-80`,
  danger: `${base} border-destructive bg-destructive hover:opacity-90`,
  chosen: `${base} border-transparent bg-accent`,
};
export const ui = {
  field: "min-w-0 rounded-md border border-input bg-card px-3 py-2 text-base text-foreground focus:border-ring",
  title: "text-xl font-semibold text-foreground", body: "text-base text-foreground", note: "text-sm text-muted-foreground",
  label: "text-sm font-semibold text-foreground", rule: "h-px bg-border", group: "rounded-md border border-border bg-card p-4 gap-3",
  row: "flex-row items-center flex-wrap gap-2", toolRow: "flex-row items-center flex-wrap gap-1 px-3 py-1 border-b border-border",
  railLabel: "text-xs font-semibold text-sidebar-muted px-3 pt-4 pb-2",
};
export function Action(p: { label: string; tone?: keyof typeof tones; disabled?: boolean; selected?: boolean; press(): void }) {
  return <Button class={tones[p.tone ?? "secondary"]} disabled={p.disabled} selected={p.selected} onPress={p.press}><Text class={p.tone === "primary" ? "text-sm font-semibold text-primary-foreground" : p.tone === "danger" ? "text-sm font-semibold text-background" : "text-sm font-medium text-foreground"}>{p.label}</Text></Button>;
}
export function IndexRow(p: { label: string; detail?: string; selected?: boolean; inset?: boolean; disabled?: boolean; press(): void }) {
  return <Button selected={p.selected} disabled={p.disabled} onPress={p.press} class={`rounded-md overflow-hidden flex-row items-stretch border border-transparent focus-visible:border-marker disabled:opacity-50 ${p.selected ? "bg-accent" : "hover:bg-sidebar-accent"}`}>
    <View class={p.selected ? "w-1 bg-marker" : "w-1"} />
    <View class={`min-w-0 flex-1 gap-1 py-2 pr-2 ${p.inset ? "pl-6" : "pl-2"}`}><Text style={{ numberOfLines: 1 }} class={p.selected ? "text-sm font-semibold text-accent-foreground" : "text-sm font-medium text-sidebar-foreground"}>{p.label}</Text><If when={Boolean(p.detail)}><Text style={{ numberOfLines: 1 }} class={p.selected ? "text-xs text-muted-foreground" : "text-xs text-sidebar-muted"}>{p.detail}</Text></If></View>
  </Button>;
}
export function FieldLabel(p: { text: string }) { return <Text class={ui.label}>{p.text}</Text>; }
export function Notice(p: { text: string; error?: boolean }) { return <View class={p.error ? "m-2 rounded-md px-4 py-2 bg-destructive/10 border border-destructive/40" : "m-2 rounded-md px-4 py-2 bg-accent border border-border"}><Text class={p.error ? "text-sm font-medium text-destructive" : "text-sm text-accent-foreground"}>{p.text}</Text></View>; }
