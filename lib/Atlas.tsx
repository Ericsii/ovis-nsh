import { createMotion, reduceMotion, Text, View, type JSX, type ViewStyle } from "nsh";
import { Button, Switch, Tab, Tabs } from "nsh/base";
import { Icon, StatusDot, type IconName, type IconTone } from "./Icons.tsx";

/**
 * Ovis NSH Component Kit — 1:1 Desktop structural parity with Ovis Desktop.
 * Every surface takes its colors from the active preset's tokens, and interactive
 * transitions respect `reduceMotion()`. No one-sided colored border bars (`border-l-4`)
 * and no Unicode/emoji icon stand-ins.
 */

/** Smooth color and transform transition with crisp ease-out curve. */
export function shift(duration = 160): ViewStyle {
  return {
    transitionProperty: "background-color, border-color, color, opacity, transform",
    transitionDuration: reduceMotion() ? 0 : duration,
    transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
  };
}

/** Subtle elevation shadow for active workspace cards, active pill tabs, and floating composer/modals. */
export function cardElevation(active = true): ViewStyle {
  if (!active) return shift();
  return {
    ...shift(),
    boxShadow: [{ x: 0, y: 1, blur: 3, spread: 0, color: "rgba(0, 0, 0, 0.06)" }],
  };
}

const base = "self-start flex-row items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 focus-visible:border-ring disabled:opacity-45";
const tones = {
  quiet: `${base} border-transparent hover:bg-secondary active:bg-accent`,
  secondary: `${base} border-border bg-card hover:bg-secondary active:bg-accent`,
  primary: `${base} border-primary bg-primary hover:opacity-90 active:opacity-80`,
  danger: `${base} border-destructive bg-destructive hover:opacity-90`,
  chosen: `${base} border-border bg-card`,
};

const toneText: Record<keyof typeof tones, string> = {
  quiet: "text-xs font-medium text-foreground",
  secondary: "text-xs font-medium text-foreground",
  primary: "text-xs font-semibold text-primary-foreground",
  danger: "text-xs font-semibold text-background",
  chosen: "text-xs font-semibold text-foreground",
};

const toneIcon: Record<keyof typeof tones, IconTone> = {
  quiet: "foreground",
  secondary: "foreground",
  primary: "primaryForeground",
  danger: "#FFFFFF",
  chosen: "foreground",
};

export const ui = {
  field: "min-w-0 rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:border-ring",
  composerCard: "rounded-xl border border-border bg-card px-3.5 py-2.5 gap-2 focus-within:border-ring",
  title: "text-base font-semibold text-foreground",
  body: "text-sm text-foreground",
  note: "text-xs text-muted-foreground",
  label: "text-xs font-semibold text-foreground",
  rule: "h-px bg-border",
  group: "rounded-xl border border-border bg-card p-4 gap-3",
  panel: "rounded-xl border border-border bg-card p-3.5 gap-2.5",
  row: "flex-row items-center flex-wrap gap-2",
  toolRow: "flex-row items-center gap-2 px-3 py-1.5 bg-sidebar border-b border-border",
  railLabel: "text-xs font-semibold text-sidebar-muted px-2.5 pt-3 pb-1",
  sectionLabel: "text-xs font-semibold text-muted-foreground pt-1",
  badge: "rounded-md border border-border bg-secondary px-1.5 py-0.5 text-xs font-medium text-muted-foreground",
  menuSurface: "min-w-44 rounded-xl border border-border bg-card p-1",
  menuRow: "flex-row items-center gap-2 px-2.5 py-1.5 rounded-lg bg-card hover:bg-secondary focus:bg-secondary",
  menuTrigger: "flex-row items-center gap-1.5 px-2.5 py-1.5 border border-transparent rounded-lg hover:bg-secondary focus-visible:border-ring",
  modalBackdrop: "bg-black/35",
  modalSurface: "rounded-2xl border border-border bg-background overflow-hidden",
  overlay: "absolute inset-0 z-10 bg-background",
};

export function Action(p: {
  label: string;
  icon?: IconName;
  trailingIcon?: IconName;
  tone?: keyof typeof tones;
  disabled?: boolean;
  selected?: boolean;
  fullWidth?: boolean;
  testID?: string;
  accessibilityLabel?: string;
  press(): void;
}) {
  const tone = () => p.tone ?? "secondary";
  return (
    <Button
      testID={p.testID}
      accessibilityLabel={p.accessibilityLabel ?? p.label}
      class={`${tones[tone()]} ${p.fullWidth ? "self-stretch w-full" : ""}`}
      style={tone() === "chosen" || tone() === "secondary" ? cardElevation(Boolean(p.selected)) : shift()}
      disabled={p.disabled}
      selected={p.selected}
      onPress={p.press}
    >
      <If when={Boolean(p.icon)}><Icon name={p.icon!} size={14} tone={toneIcon[tone()]} /></If>
      <Text class={toneText[tone()]} style={{ numberOfLines: 1 }}>{p.label}</Text>
      <If when={Boolean(p.trailingIcon)}><Icon name={p.trailingIcon!} size={13} tone="muted" /></If>
    </Button>
  );
}

export function IconButton(p: {
  icon: IconName;
  label: string;
  size?: number;
  active?: boolean;
  disabled?: boolean;
  tone?: IconTone;
  testID?: string;
  press(): void;
}) {
  return (
    <Button
      testID={p.testID}
      accessibilityLabel={p.label}
      selected={p.active}
      disabled={p.disabled}
      onPress={p.press}
      style={p.active ? cardElevation(true) : shift()}
      class={`items-center justify-center rounded-lg border p-1.5 focus-visible:border-ring disabled:opacity-40 ${
        p.active ? "border-border bg-card" : "border-transparent hover:bg-secondary active:bg-accent"
      }`}
    >
      <Icon name={p.icon} size={p.size ?? 15} tone={p.tone ?? (p.active ? "foreground" : "muted")} />
    </Button>
  );
}

/**
 * 1:1 Ovis Desktop Workspace Card in the left sidebar:
 * Active workspace is a raised `#FFFFFF` rounded-xl card with crisp border, bold title,
 * dim home-relative path (`~/code/ovis-nsh`), and trailing semantic status dot.
 */
export function WorkspaceCard(p: {
  label: string;
  detail?: string;
  selected?: boolean;
  pinned?: boolean;
  status?: "connected" | "idle" | "done" | "working" | "blocked" | "offline" | "error";
  twoLines?: boolean;
  disabled?: boolean;
  testID?: string;
  press(): void;
  menuTrigger?: JSX.Element;
}) {
  return (
    <View
      class={`flex-row items-center rounded-xl border px-3 py-2 gap-2 ${
        p.selected
          ? "bg-card border-border"
          : "border-transparent hover:bg-sidebar-accent/70"
      }`}
      style={cardElevation(Boolean(p.selected))}
    >
      <Button
        testID={p.testID}
        selected={p.selected}
        disabled={p.disabled}
        accessibilityLabel={p.label}
        onPress={p.press}
        class="flex-1 min-w-0 flex-row items-center gap-2.5 text-left focus-visible:border-ring disabled:opacity-50"
      >
        <View class="flex-1 min-w-0 gap-0.5">
          <View class="flex-row items-center gap-1.5">
            <If when={Boolean(p.pinned)}><Icon name="pin" size={11} tone="sidebarMuted" /></If>
            <Text
              style={{ numberOfLines: 1 }}
              class={p.selected ? "flex-1 text-sm font-semibold text-card-foreground" : "flex-1 text-sm font-medium text-sidebar-foreground"}
            >
              {p.label}
            </Text>
          </View>
          <If when={p.twoLines !== false && Boolean(p.detail)}>
            <Text
              style={{ numberOfLines: 1 }}
              class={p.selected ? "text-xs text-muted-foreground" : "text-xs text-sidebar-muted"}
            >
              {p.detail}
            </Text>
          </If>
        </View>
        <If when={Boolean(p.status)}>
          <StatusDot status={p.status!} size={8} pulse={p.status === "working"} />
        </If>
      </Button>
      <If when={Boolean(p.menuTrigger)}>{p.menuTrigger}</If>
    </View>
  );
}

/** Backwards-compatible navigation row used by WebPreview and secondary lists (no left border bar!). */
export function IndexRow(p: {
  label: string;
  detail?: string;
  icon?: IconName;
  selected?: boolean;
  inset?: boolean;
  disabled?: boolean;
  status?: "connected" | "idle" | "done" | "working" | "blocked" | "offline" | "error";
  press(): void;
}) {
  return (
    <Button
      selected={p.selected}
      disabled={p.disabled}
      onPress={p.press}
      style={cardElevation(Boolean(p.selected))}
      class={`rounded-lg flex-row items-center gap-2 border py-1.5 pr-2.5 focus-visible:border-ring disabled:opacity-50 ${
        p.inset ? "pl-6" : "pl-2.5"
      } ${p.selected ? "bg-card border-border" : "border-transparent hover:bg-sidebar-accent/70"}`}
    >
      <If when={Boolean(p.icon)}><Icon name={p.icon!} size={14} tone={p.selected ? "foreground" : "sidebarMuted"} /></If>
      <View class="min-w-0 flex-1 gap-0.5">
        <Text style={{ numberOfLines: 1 }} class={p.selected ? "text-xs font-semibold text-card-foreground" : "text-xs font-medium text-sidebar-foreground"}>
          {p.label}
        </Text>
        <If when={Boolean(p.detail)}>
          <Text style={{ numberOfLines: 1 }} class={p.selected ? "text-xs text-muted-foreground" : "text-xs text-sidebar-muted"}>
            {p.detail}
          </Text>
        </If>
      </View>
      <If when={Boolean(p.status)}><StatusDot status={p.status!} size={7} pulse={p.status === "working"} /></If>
    </Button>
  );
}

/** Native spring-animated segmented pill control (e.g. `Chat | Terminal`, `Dark | Light | System`). */
export function SegmentedControl<T extends string>(p: {
  label: string;
  value: T;
  options: readonly { readonly id: T; readonly label: string; readonly icon?: IconName; readonly disabled?: boolean }[];
  testID?: string;
  change(next: T): void;
}) {
  return (
    <Tabs
      testID={p.testID}
      orientation="horizontal"
      accessibilityLabel={p.label}
      class="flex-row items-center rounded-lg bg-secondary p-0.5 border border-border/70"
      indicatorClass="inset-y-0.5 rounded-md bg-card border border-border/80"
      indicatorStyle={{ boxShadow: [{ x: 0, y: 1, blur: 2, spread: 0, color: "rgba(0, 0, 0, 0.06)" }] }}
    >
      {p.options.map((opt) => (
        <Tab
          selected={p.value === opt.id}
          disabled={opt.disabled}
          accessibilityLabel={opt.label}
          onPress={() => { if (!opt.disabled && p.value !== opt.id) p.change(opt.id); }}
          class="flex-row items-center justify-center gap-1.5 px-2.5 py-1 rounded-md z-10 disabled:opacity-40"
        >
          <If when={Boolean(opt.icon)}>
            <Icon name={opt.icon!} size={13} tone={p.value === opt.id ? "foreground" : "muted"} />
          </If>
          <Text class={p.value === opt.id ? "text-xs font-semibold text-foreground" : "text-xs font-medium text-muted-foreground"}>
            {opt.label}
          </Text>
        </Tab>
      ))}
    </Tabs>
  );
}

export function SettingSwitch(p: {
  checked: boolean;
  label: string;
  disabled?: boolean;
  change(checked: boolean): void;
}) {
  return (
    <Switch
      checked={p.checked}
      disabled={p.disabled}
      accessibilityLabel={p.label}
      onChange={({ checked }) => p.change(checked)}
      trackClass="w-9 h-5 rounded-full p-0.5 bg-secondary border border-border checked:bg-primary checked:border-primary transition-colors"
      thumbClass="size-3.5 rounded-full bg-card checked:bg-primary-foreground checked:translate-x-4 transition-transform"
    />
  );
}

export function FieldLabel(p: { text: string }) {
  return <Text class={ui.label}>{p.text}</Text>;
}

export function Notice(p: { text: string; error?: boolean; onDismiss?: () => void }) {
  return (
    <View
      class={
        p.error
          ? "mx-3 my-1.5 flex-row items-center gap-2 rounded-lg px-3 py-2 bg-destructive/10 border border-destructive/35"
          : "mx-3 my-1.5 flex-row items-center gap-2 rounded-lg px-3 py-2 bg-secondary border border-border"
      }
      style={shift()}
    >
      <Icon name={p.error ? "alertTriangle" : "info"} size={14} tone={p.error ? "destructive" : "muted"} />
      <Text class={p.error ? "flex-1 text-xs font-medium text-destructive" : "flex-1 text-xs text-foreground"}>
        {p.text}
      </Text>
      <If when={Boolean(p.onDismiss)}>
        <IconButton icon="x" label="Dismiss" size={13} press={() => p.onDismiss?.()} />
      </If>
    </View>
  );
}

/**
 * Appearance preset preview card in Settings → Appearance:
 * Full crisp border + check badge when selected (no one-sided border bar).
 */
export function ThemeTile(p: {
  label: string;
  detail: string;
  colors: readonly string[];
  selected: boolean;
  disabled?: boolean;
  press(): void;
}) {
  return (
    <Button
      selected={p.selected}
      disabled={p.disabled}
      onPress={p.press}
      accessibilityLabel={p.label}
      accessibilityHint={p.detail}
      style={{ ...cardElevation(p.selected), width: 212 }}
      class={`self-start overflow-hidden rounded-xl border bg-card p-3 gap-2 text-left focus-visible:border-ring disabled:opacity-45 ${
        p.selected ? "border-ring" : "border-border hover:bg-secondary/60"
      }`}
    >
      <View class="flex-row items-center gap-1">
        {p.colors.map((color) => (
          <View class="h-4 flex-1 rounded-sm border border-black/10" style={{ backgroundColor: color }} />
        ))}
      </View>
      <View class="flex-row items-center justify-between gap-1.5">
        <Text style={{ numberOfLines: 1 }} class="flex-1 text-xs font-semibold text-foreground">{p.label}</Text>
        <If when={p.selected}>
          <View class="size-4 rounded-full bg-primary items-center justify-center">
            <Icon name="check" size={10} tone="primaryForeground" strokeWidth={2.5} />
          </View>
        </If>
      </View>
      <Text style={{ numberOfLines: 2 }} class="text-xs text-muted-foreground">{p.detail}</Text>
    </Button>
  );
}

/** Native spring-driven rise & fade entrance motion; respects `reduceMotion()`. */
export function Reveal(p: { class?: string; style?: ViewStyle; children?: JSX.Element }) {
  const motion = createMotion({
    enter: {
      keyframes: { opacity: [0, 1], translateY: [10, 0] },
      spring: { stiffness: 360, damping: 32, mass: 0.85 },
    },
  });
  return <View class={p.class} style={reduceMotion() ? p.style : [motion.style, p.style]}>{p.children}</View>;
}
