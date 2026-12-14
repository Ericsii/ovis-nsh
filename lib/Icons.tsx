import { Canvas, colorScheme, Image, Path2D, reduceMotion, Text, token, View, type ColorValue, type ViewStyle } from "nsh";
import lightLogo from "../fixtures/assets/navigation/logo-light.png";
import darkLogo from "../fixtures/assets/navigation/logo-dark.png";
import agy from "../fixtures/assets/navigation/agy.svg";
import claude from "../fixtures/assets/navigation/claude.svg";
import codex from "../fixtures/assets/navigation/codex.svg";
import copilot from "../fixtures/assets/navigation/copilot.svg";
import cursor from "../fixtures/assets/navigation/cursor.svg";
import gemini from "../fixtures/assets/navigation/gemini.svg";
import omp from "../fixtures/assets/navigation/omp.svg";
import opencode from "../fixtures/assets/navigation/opencode.svg";
import pi from "../fixtures/assets/navigation/pi.svg";

// Source: Ovis Desktop src/assets/brand and src/components/{AgentMark,agentSvgMarks}.
const marks = { agy, antigravity: agy, claude, codex, copilot, cursor, gemini, omp, opencode, pi };
const monochrome = { codex: true, copilot: true, cursor: true, pi: true };

export function OvisWordmark() {
  return <Image accessibilityLabel="Ovis" src={colorScheme() === "dark" ? darkLogo : lightLogo} style={{ width: 57, height: 20 }} />;
}

export function AgentMark(p: { agent?: string | null; size: number }) {
  const name = () => p.agent?.trim().toLowerCase() ?? "";
  const asset = () => Object.hasOwn(marks, name()) ? marks[name() as keyof typeof marks] : undefined;
  return <View class="items-center justify-center shrink-0" style={{ width: p.size, height: p.size }}>
    <If when={Boolean(asset())}><Image src={asset()} accessibilityLabel={p.agent ?? undefined} style={{ width: p.size, height: p.size, tintColor: Object.hasOwn(monochrome, name()) ? token("foreground") : undefined }} /></If>
    <If when={!asset() && Boolean(name())}><Text accessibilityLabel={p.agent ?? undefined} class="rounded-full bg-secondary text-foreground text-xs font-medium">{name().slice(0, 1).toUpperCase()}</Text></If>
    <If when={!name()}><Icon name="shell" size={p.size} tone="muted" /></If>
  </View>;
}

/**
 * Crisp 24x24 Lucide-aligned vector icon system rendered via NSH's native `<Canvas>` and `Path2D`.
 * No Unicode or emoji glyphs are used as UI icons anywhere in the shell.
 */
export type IconName =
  | "panelLeft"
  | "panelLeftOpen"
  | "settings"
  | "plus"
  | "chevronDown"
  | "chevronUp"
  | "chevronRight"
  | "chevronLeft"
  | "search"
  | "columns2"
  | "rows2"
  | "messageSquare"
  | "terminal"
  | "shell"
  | "folder"
  | "folderOpen"
  | "fileText"
  | "gitBranch"
  | "gitPullRequest"
  | "x"
  | "check"
  | "ellipsis"
  | "arrowUp"
  | "arrowDown"
  | "arrowLeft"
  | "arrowRight"
  | "square"
  | "monitor"
  | "refresh"
  | "trash"
  | "pencil"
  | "maximize"
  | "minimize"
  | "sparkles"
  | "bell"
  | "keyboard"
  | "bot"
  | "cpu"
  | "shieldCheck"
  | "layers"
  | "server"
  | "info"
  | "palette"
  | "sun"
  | "moon"
  | "laptop"
  | "lock"
  | "copy"
  | "cornerLeftUp"
  | "alertTriangle"
  | "rotateCcw"
  | "pin"
  | "send";

const ICON_PATHS: Readonly<Record<IconName, readonly string[]>> = {
  shell: ["M4 5 L10 11 L4 17", "M12 19 H21"],
  panelLeft: [
    "M5 3 H19 A2 2 0 0 1 21 5 V19 A2 2 0 0 1 19 21 H5 A2 2 0 0 1 3 19 V5 A2 2 0 0 1 5 3 Z",
    "M9 3 V21",
  ],
  panelLeftOpen: [
    "M5 3 H19 A2 2 0 0 1 21 5 V19 A2 2 0 0 1 19 21 H5 A2 2 0 0 1 3 19 V5 A2 2 0 0 1 5 3 Z",
    "M9 3 V21",
    "M14 9 L17 12 L14 15",
  ],
  settings: [
    "M12 9 A3 3 0 1 0 12 15 A3 3 0 1 0 12 9 Z",
    "M19.4 15 A1.65 1.65 0 0 0 19.73 16.82 L19.79 16.88 A2 2 0 1 1 16.96 19.71 L16.9 19.65 A1.65 1.65 0 0 0 15.08 19.32 A1.65 1.65 0 0 0 14 20.83 V21 A2 2 0 1 1 10 21 V20.91 A1.65 1.65 0 0 0 8.92 19.4 A1.65 1.65 0 0 0 7.1 19.73 L7.04 19.79 A2 2 0 1 1 4.21 16.96 L4.27 16.9 A1.65 1.65 0 0 0 4.6 15.08 A1.65 1.65 0 0 0 3.09 14 H3 A2 2 0 1 1 3 10 H3.09 A1.65 1.65 0 0 0 4.6 8.92 A1.65 1.65 0 0 0 4.27 7.1 L4.21 7.04 A2 2 0 1 1 7.04 4.21 L7.1 4.27 A1.65 1.65 0 0 0 8.92 4.6 H9 A1.65 1.65 0 0 0 10 3.09 V3 A2 2 0 1 1 14 3 V3.09 A1.65 1.65 0 0 0 15 4.6 A1.65 1.65 0 0 0 16.82 4.27 L16.88 4.21 A2 2 0 1 1 19.71 7.04 L19.65 7.1 A1.65 1.65 0 0 0 19.32 8.92 V9 A1.65 1.65 0 0 0 20.83 10 H21 A2 2 0 1 1 21 14 H20.91 A1.65 1.65 0 0 0 19.4 15 Z",
  ],
  plus: ["M12 5 V19", "M5 12 H19"],
  chevronDown: ["M6 9 L12 15 L18 9"],
  chevronUp: ["M18 15 L12 9 L6 15"],
  chevronRight: ["M9 18 L15 12 L9 6"],
  chevronLeft: ["M15 18 L9 12 L15 6"],
  search: [
    "M11 4 A7 7 0 1 0 11 18 A7 7 0 1 0 11 4 Z",
    "M21 21 L16.65 16.65",
  ],
  columns2: [
    "M5 3 H19 A2 2 0 0 1 21 5 V19 A2 2 0 0 1 19 21 H5 A2 2 0 0 1 3 19 V5 A2 2 0 0 1 5 3 Z",
    "M12 3 V21",
  ],
  rows2: [
    "M5 3 H19 A2 2 0 0 1 21 5 V19 A2 2 0 0 1 19 21 H5 A2 2 0 0 1 3 19 V5 A2 2 0 0 1 5 3 Z",
    "M3 12 H21",
  ],
  messageSquare: [
    "M21 15 A2 2 0 0 1 19 17 H7 L3 21 V5 A2 2 0 0 1 5 3 H19 A2 2 0 0 1 21 5 Z",
  ],
  terminal: [
    "M5 3 H19 A2 2 0 0 1 21 5 V19 A2 2 0 0 1 19 21 H5 A2 2 0 0 1 3 19 V5 A2 2 0 0 1 5 3 Z",
    "M7 9 L10 12 L7 15",
    "M12 15 H17",
  ],
  folder: [
    "M20 20 A2 2 0 0 0 22 18 V8 A2 2 0 0 0 20 6 H12.1 A2 2 0 0 1 10.4 5.1 L9.6 3.9 A2 2 0 0 0 7.9 3 H4 A2 2 0 0 0 2 5 V18 A2 2 0 0 0 4 20 Z",
  ],
  folderOpen: [
    "M5 19 H19 A2 2 0 0 0 20.9 17.6 L22.5 11.6 A1.5 1.5 0 0 0 21 9.7 H6.5 A2 2 0 0 0 4.6 11.1 L3 17",
    "M3 17 V5 A2 2 0 0 1 5 3 H8.2 A2 2 0 0 1 9.8 3.8 L11.2 5.6 A2 2 0 0 0 12.8 6.4 H18 A2 2 0 0 1 20 8.4 V9.7",
  ],
  fileText: [
    "M14 2 H6 A2 2 0 0 0 4 4 V20 A2 2 0 0 0 6 22 H18 A2 2 0 0 0 20 20 V8 Z",
    "M14 2 V8 H20",
    "M16 13 H8",
    "M16 17 H8",
    "M10 9 H8",
  ],
  gitBranch: [
    "M6 3 V15",
    "M18 3 A3 3 0 1 0 18 9 A3 3 0 1 0 18 3 Z",
    "M6 15 A3 3 0 1 0 6 21 A3 3 0 1 0 6 15 Z",
    "M18 9 A9 9 0 0 1 9 18",
  ],
  gitPullRequest: [
    "M18 15 A3 3 0 1 0 18 21 A3 3 0 1 0 18 15 Z",
    "M6 3 A3 3 0 1 0 6 9 A3 3 0 1 0 6 3 Z",
    "M13 6 H16 A2 2 0 0 1 18 8 V15",
    "M6 9 V21",
  ],
  x: ["M18 6 L6 18", "M6 6 L18 18"],
  check: ["M20 6 L9 17 L4 12"],
  ellipsis: [
    "M12 11 A1 1 0 1 0 12 13 A1 1 0 1 0 12 11 Z",
    "M19 11 A1 1 0 1 0 19 13 A1 1 0 1 0 19 11 Z",
    "M5 11 A1 1 0 1 0 5 13 A1 1 0 1 0 5 11 Z",
  ],
  arrowUp: ["M12 19 V5", "M5 12 L12 5 L19 12"],
  arrowDown: ["M12 5 V19", "M19 12 L12 19 L5 12"],
  arrowLeft: ["M19 12 H5", "M12 19 L5 12 L12 5"],
  arrowRight: ["M5 12 H19", "M12 5 L19 12 L12 19"],
  square: ["M6 4 H18 A2 2 0 0 1 20 6 V18 A2 2 0 0 1 18 20 H6 A2 2 0 0 1 4 18 V6 A2 2 0 0 1 6 4 Z"],
  monitor: [
    "M4 3 H20 A2 2 0 0 1 22 5 V15 A2 2 0 0 1 20 17 H4 A2 2 0 0 1 2 15 V5 A2 2 0 0 1 4 3 Z",
    "M8 21 H16",
    "M12 17 V21",
  ],
  refresh: [
    "M3 12 A9 9 0 0 1 18 5.3 L21 8",
    "M21 3 V8 H16",
    "M21 12 A9 9 0 0 1 6 18.7 L3 16",
    "M3 21 V16 H8",
  ],
  trash: [
    "M3 6 H21",
    "M19 6 V20 A2 2 0 0 1 17 22 H7 A2 2 0 0 1 5 20 V6",
    "M8 6 V4 A2 2 0 0 1 10 2 H14 A2 2 0 0 1 16 4 V6",
    "M10 11 V17",
    "M14 11 V17",
  ],
  pencil: [
    "M17 3 A2.83 2.83 0 1 1 21 7 L7.5 20.5 L2 22 L3.5 16.5 Z",
    "M15 5 L19 9",
  ],
  maximize: [
    "M15 3 H21 V9",
    "M9 21 H3 V15",
    "M21 3 L14 10",
    "M3 21 L10 14",
  ],
  minimize: [
    "M4 14 H10 V20",
    "M20 10 H14 V4",
    "M14 10 L21 3",
    "M3 21 L10 14",
  ],
  sparkles: [
    "M12 3 L13.9 8.1 L19 10 L13.9 11.9 L12 17 L10.1 11.9 L5 10 L10.1 8.1 Z",
    "M19 16 L19.8 18.2 L22 19 L19.8 19.8 L19 22 L18.2 19.8 L16 19 L18.2 18.2 Z",
  ],
  bell: [
    "M6 8 A6 6 0 0 1 18 8 C18 15 21 17 21 17 H3 C3 17 6 15 6 8 Z",
    "M10.3 21 A1.94 1.94 0 0 0 13.7 21",
  ],
  keyboard: [
    "M4 5 H20 A2 2 0 0 1 22 7 V17 A2 2 0 0 1 20 19 H4 A2 2 0 0 1 2 17 V7 A2 2 0 0 1 4 5 Z",
    "M6 9 H6.01",
    "M10 9 H10.01",
    "M14 9 H14.01",
    "M18 9 H18.01",
    "M8 15 H16",
  ],
  bot: [
    "M12 8 V4 H8",
    "M6 8 H18 A2 2 0 0 1 20 10 V18 A2 2 0 0 1 18 20 H6 A2 2 0 0 1 4 18 V10 A2 2 0 0 1 6 8 Z",
    "M2 14 H4",
    "M20 14 H22",
    "M9 13 V15",
    "M15 13 V15",
  ],
  cpu: [
    "M6 4 H18 A2 2 0 0 1 20 6 V18 A2 2 0 0 1 18 20 H6 A2 2 0 0 1 4 18 V6 A2 2 0 0 1 6 4 Z",
    "M9 9 H15 V15 H9 Z",
    "M9 2 V4", "M15 2 V4", "M9 20 V22", "M15 20 V22",
    "M20 9 H22", "M20 14 H22", "M2 9 H4", "M2 14 H4",
  ],
  shieldCheck: [
    "M12 22 C12 22 20 18 20 12 V5 L12 2 L4 5 V12 C4 18 12 22 12 22 Z",
    "M9 12 L11 14 L15 10",
  ],
  layers: [
    "M12 2 L2 7 L12 12 L22 7 Z",
    "M2 12 L12 17 L22 12",
    "M2 17 L12 22 L22 17",
  ],
  server: [
    "M4 2 H20 A2 2 0 0 1 22 4 V8 A2 2 0 0 1 20 10 H4 A2 2 0 0 1 2 8 V4 A2 2 0 0 1 4 2 Z",
    "M4 14 H20 A2 2 0 0 1 22 16 V20 A2 2 0 0 1 20 22 H4 A2 2 0 0 1 2 20 V16 A2 2 0 0 1 4 14 Z",
    "M6 6 H6.01",
    "M6 18 H6.01",
  ],
  info: [
    "M12 2 A10 10 0 1 0 12 22 A10 10 0 1 0 12 2 Z",
    "M12 16 V12",
    "M12 8 H12.01",
  ],
  palette: [
    "M12 2 A10 10 0 0 0 2 12 A10 10 0 0 0 12 22 A2.5 2.5 0 0 0 14.5 19.5 C14.5 18.8 14.2 18.2 13.8 17.8 C13.5 17.4 13.3 17 13.3 16.5 A2.5 2.5 0 0 1 15.8 14 H17.5 A4.5 4.5 0 0 0 22 9.5 C22 5.4 17.5 2 12 2 Z",
    "M7.5 10.5 H7.51",
    "M12 7.5 H12.01",
    "M16.5 10.5 H16.51",
  ],
  sun: [
    "M12 8 A4 4 0 1 0 12 16 A4 4 0 1 0 12 8 Z",
    "M12 2 V4", "M12 20 V22",
    "M4.93 4.93 L6.34 6.34", "M17.66 17.66 L19.07 19.07",
    "M2 12 H4", "M20 12 H22",
    "M6.34 17.66 L4.93 19.07", "M19.07 4.93 L17.66 6.34",
  ],
  moon: [
    "M12 3 A6 6 0 0 0 21 12 A9 9 0 1 1 12 3 Z",
  ],
  laptop: [
    "M20 16 V7 A2 2 0 0 0 18 5 H6 A2 2 0 0 0 4 7 V16",
    "M2 17 H22 L21 19 H3 Z",
  ],
  lock: [
    "M5 11 H19 A2 2 0 0 1 21 13 V20 A2 2 0 0 1 19 22 H5 A2 2 0 0 1 3 20 V13 A2 2 0 0 1 5 11 Z",
    "M7 11 V7 A5 5 0 0 1 17 7 V11",
  ],
  copy: [
    "M10 9 H20 A2 2 0 0 1 22 11 V20 A2 2 0 0 1 20 22 H10 A2 2 0 0 1 8 20 V11 A2 2 0 0 1 10 9 Z",
    "M4 15 A2 2 0 0 1 2 13 V4 A2 2 0 0 1 4 2 H13 A2 2 0 0 1 15 4",
  ],
  cornerLeftUp: [
    "M14 9 L9 4 L4 9",
    "M20 20 H13 A4 4 0 0 1 9 16 V4",
  ],
  alertTriangle: [
    "M10.29 3.86 L1.82 18 A2 2 0 0 0 3.53 21 H20.47 A2 2 0 0 0 22.18 18 L13.71 3.86 A2 2 0 0 0 10.29 3.86 Z",
    "M12 9 V13",
    "M12 17 H12.01",
  ],
  rotateCcw: [
    "M3 12 A9 9 0 1 0 6 5.3 L3 8",
    "M3 3 V8 H8",
  ],
  pin: [
    "M12 17 V22",
    "M5 17 H19 V15 L17 13 V7 L18 5 V3 H6 V5 L7 7 V13 L5 15 Z",
  ],
  send: [
    "M22 2 L11 13",
    "M22 2 L15 22 L11 13 L2 9 Z",
  ],
};

const compiledCache = new Map<IconName, readonly Path2D[]>();

function pathsFor(name: IconName): readonly Path2D[] {
  let cached = compiledCache.get(name);
  if (!cached) {
    cached = ICON_PATHS[name].map((svg) => new Path2D(svg));
    compiledCache.set(name, cached);
  }
  return cached;
}

export type IconTone = "foreground" | "muted" | "primary" | "primaryForeground" | "sidebar" | "sidebarMuted" | "accent" | "destructive" | ColorValue;

function resolveColor(tone: IconTone): ColorValue {
  switch (tone) {
    case "foreground": return token("foreground");
    case "muted": return token("muted-foreground");
    case "primary": return token("primary");
    case "primaryForeground": return token("primary-foreground");
    case "sidebar": return token("sidebar-foreground");
    case "sidebarMuted": return token("sidebar-muted");
    case "accent": return token("accent-foreground");
    case "destructive": return token("destructive");
    default: return tone;
  }
}

export function Icon(props: {
  name: IconName;
  size?: number;
  tone?: IconTone;
  strokeWidth?: number;
  fill?: boolean;
  style?: ViewStyle;
}) {
  const size = () => props.size ?? 15;
  return (
    <Canvas
      importantForAccessibility="no"
      accessibilityElementsHidden
      style={{ width: size(), height: size(), flexShrink: 0, ...props.style }}
      draw={(cx, canvasSize) => {
        const s = Math.min(canvasSize.width, canvasSize.height) / 24;
        if (s <= 0) return;
        const paint = resolveColor(props.tone ?? "foreground");
        cx.save();
        cx.scale(s, s);
        cx.strokeStyle = paint;
        cx.fillStyle = paint;
        cx.lineWidth = (props.strokeWidth ?? 1.9);
        cx.lineCap = "round";
        cx.lineJoin = "round";
        for (const path of pathsFor(props.name)) {
          if (props.fill) cx.fill(path);
          cx.stroke(path);
        }
        cx.restore();
      }}
    />
  );
}

/** Semantic status dot matching Ovis Desktop's connected / working / blocked / idle indicators. */
export function StatusDot(props: {
  status: "connected" | "idle" | "done" | "working" | "blocked" | "offline" | "error";
  size?: number;
  pulse?: boolean;
}) {
  const size = () => props.size ?? 8;
  const color = (): string => {
    switch (props.status) {
      case "connected":
      case "done":
        return "#16A34A";
      case "working":
        return "#2563EB";
      case "blocked":
        return "#D97706";
      case "error":
        return "#DC2626";
      case "offline":
      case "idle":
      default:
        return "#9CA3AF";
    }
  };
  return (
    <View
      importantForAccessibility="no"
      accessibilityElementsHidden
      class="rounded-full shrink-0"
      style={{
        width: size(),
        height: size(),
        backgroundColor: color(),
        ...(props.pulse && !reduceMotion() ? { animationName: "pulse", animationDuration: 1400, animationIterationCount: 1 } : {}),
      }}
    />
  );
}
