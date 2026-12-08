import { setColorScheme, setTheme, signal, Storage } from "nsh";

/** The shadcn/ui roles NSH resolves from `theme.cssVars`; every preset fills all of them. */
export type TokenName =
  | "background" | "foreground" | "card" | "card-foreground"
  | "primary" | "primary-foreground" | "secondary" | "secondary-foreground"
  | "accent" | "accent-foreground" | "muted" | "muted-foreground"
  | "border" | "input" | "ring" | "destructive"
  | "sidebar" | "sidebar-foreground" | "sidebar-accent" | "sidebar-muted" | "marker" | "terminal";

export type Palette = Record<TokenName, string>;

export type AppearanceLabel =
  | "appearance.codex"
  | "appearance.swiss"
  | "appearance.organic"
  | "appearance.aiNative"
  | "appearance.oled"
  | "appearance.cyberpunk"
  | "appearance.dashboard";
export type AppearanceDetail =
  | "appearance.codexDetail"
  | "appearance.swissDetail"
  | "appearance.organicDetail"
  | "appearance.aiNativeDetail"
  | "appearance.oledDetail"
  | "appearance.cyberpunkDetail"
  | "appearance.dashboardDetail";
export type PresetId = "codex" | "swiss" | "organic" | "ai-native" | "oled" | "cyberpunk" | "dashboard";
export type ThemeMode = "system" | "light" | "dark";

export interface Preset {
  readonly id: PresetId;
  /** The appearance the preset is built for; choosing it pins the app to it unless system mode is active. */
  readonly mode: "light" | "dark";
  readonly label: AppearanceLabel;
  readonly detail: AppearanceDetail;
  readonly light: Palette;
  readonly dark: Palette;
}

/**
 * Six presets from the UI style catalog, tuned to Ovis Desktop's warm-paper / crisp-card chrome
 * while preserving every WCAG contrast floor and distinct non-pure-black/white terminal surface:
 * - Swiss: Warm paper light matching Ovis Desktop (`#F6F6F4` sidebar, `#FAFAF9` work background, `#FFFFFF` raised cards, `#F4F4F2` terminal)
 * - Organic: Warm biophilic paper & sage
 * - AI-Native: Clean slate & violet signal
 * - OLED: True black & phosphor green / amber
 * - Cyberpunk: Deep obsidian & neon cyan
 * - Dashboard: Deep navy & cobalt blue
 */
export const presets: readonly Preset[] = [
  {
    id: "codex", mode: "dark", label: "appearance.codex", detail: "appearance.codexDetail",
    light: {
      "background": "#FFFFFF",
      "foreground": "#252525",
      "card": "#F3F3F3",
      "card-foreground": "#252525",
      "primary": "#181818",
      "primary-foreground": "#FFFFFF",
      "secondary": "#EBEBEB",
      "secondary-foreground": "#252525",
      "accent": "#E5E5E5",
      "accent-foreground": "#181818",
      "muted": "#F9F9F9",
      "muted-foreground": "#626262",
      "border": "#D0D0D0",
      "input": "#888888",
      "ring": "#2366B5",
      "destructive": "#B42323",
      "sidebar": "#FFFFFF",
      "sidebar-foreground": "#252525",
      "sidebar-accent": "#EBEBEB",
      "sidebar-muted": "#626262",
      "marker": "#15803D",
      "terminal": "#FAFAFA"
    },
    dark: {
      "background": "#181818",
      "foreground": "#ECECEC",
      "card": "#262626",
      "card-foreground": "#ECECEC",
      "primary": "#FFFFFF",
      "primary-foreground": "#181818",
      "secondary": "#2F2F2F",
      "secondary-foreground": "#ECECEC",
      "accent": "#303030",
      "accent-foreground": "#FFFFFF",
      "muted": "#1F1F1F",
      "muted-foreground": "#A3A3A3",
      "border": "#404040",
      "input": "#737373",
      "ring": "#81B0FA",
      "destructive": "#FC8D8B",
      "sidebar": "#181818",
      "sidebar-foreground": "#ECECEC",
      "sidebar-accent": "#2F2F2F",
      "sidebar-muted": "#A3A3A3",
      "marker": "#40C977",
      "terminal": "#181818"
    },
  },
  {
    id: "swiss", mode: "light", label: "appearance.swiss", detail: "appearance.swissDetail",
    light: {
      background: "#FAFAF9", foreground: "#18181B", card: "#FFFFFF", "card-foreground": "#18181B",
      primary: "#18181B", "primary-foreground": "#FFFFFF", secondary: "#EFEFEC", "secondary-foreground": "#18181B",
      accent: "#ECECE8", "accent-foreground": "#18181B", muted: "#F3F3F0", "muted-foreground": "#575752",
      border: "#E4E4E0", input: "#8A8A84", ring: "#18181B", destructive: "#B91C1C",
      sidebar: "#F5F1E8", "sidebar-foreground": "#18181B", "sidebar-accent": "#E8E4DA", "sidebar-muted": "#57534E",
      marker: "#16A34A",
      terminal: "#F4F4F2",
    },
    dark: {
      background: "#111113", foreground: "#F4F4F5", card: "#18181B", "card-foreground": "#F4F4F5",
      primary: "#F4F4F5", "primary-foreground": "#111113", secondary: "#222226", "secondary-foreground": "#F4F4F5",
      accent: "#27272A", "accent-foreground": "#FAFAFA", muted: "#1E1E22", "muted-foreground": "#A1A1AA",
      border: "#2E2E33", input: "#8A8A93", ring: "#D4D4D8", destructive: "#F87171",
      sidebar: "#141417", "sidebar-foreground": "#F4F4F5", "sidebar-accent": "#242429", "sidebar-muted": "#A1A1AA",
      marker: "#22C55E",
      terminal: "#0E0E11",
    },
  },
  {
    id: "organic", mode: "light", label: "appearance.organic", detail: "appearance.organicDetail",
    light: {
      background: "#F5F1E8", foreground: "#3E4A32", card: "#FFFFFF", "card-foreground": "#3E4A32",
      primary: "#4D5D3D", "primary-foreground": "#FFFFFF", secondary: "#EAE3D5", "secondary-foreground": "#3E4A32",
      accent: "#DCE7CE", "accent-foreground": "#2D3823", muted: "#EBE4D6", "muted-foreground": "#47543A",
      border: "#DFD7C7", input: "#5D6B4D", ring: "#4D5D3D", destructive: "#953F32",
      sidebar: "#EFEADF", "sidebar-foreground": "#2D3823", "sidebar-accent": "#E2DACB", "sidebar-muted": "#526044",
      marker: "#4D7C0F",
      terminal: "#ECE6D8",
    },
    dark: {
      background: "#1E241A", foreground: "#E9EFDF", card: "#262D21", "card-foreground": "#E9EFDF",
      primary: "#B7CC9A", "primary-foreground": "#1E241A", secondary: "#343D2C", "secondary-foreground": "#E9EFDF",
      accent: "#3F4B34", "accent-foreground": "#F1F6E6", muted: "#2C3526", "muted-foreground": "#B9C6A8",
      border: "#47543A", input: "#8B9C74", ring: "#CBDCA9", destructive: "#F0A698",
      sidebar: "#171C13", "sidebar-foreground": "#EFF4E5", "sidebar-accent": "#3A4530", "sidebar-muted": "#BCC9A9",
      marker: "#84CC16",
      terminal: "#141810",
    },
  },
  {
    id: "ai-native", mode: "light", label: "appearance.aiNative", detail: "appearance.aiNativeDetail",
    light: {
      background: "#F8FAFC", foreground: "#1E293B", card: "#FFFFFF", "card-foreground": "#1E293B",
      primary: "#7C3AED", "primary-foreground": "#FFFFFF", secondary: "#F1F5F9", "secondary-foreground": "#1E293B",
      accent: "#EDE9FE", "accent-foreground": "#5B21B6", muted: "#F1F5F9", "muted-foreground": "#475569",
      border: "#E2E8F0", input: "#64748B", ring: "#8B5CF6", destructive: "#B91C1C",
      sidebar: "#F3F4F6", "sidebar-foreground": "#1E293B", "sidebar-accent": "#E5E7EB", "sidebar-muted": "#4B5563",
      marker: "#7C3AED",
      terminal: "#F3F5F8",
    },
    dark: {
      background: "#0F172A", foreground: "#E2E8F0", card: "#172033", "card-foreground": "#E2E8F0",
      primary: "#A78BFA", "primary-foreground": "#1E1B4B", secondary: "#1E293B", "secondary-foreground": "#E2E8F0",
      accent: "#312E81", "accent-foreground": "#DDD6FE", muted: "#1B2537", "muted-foreground": "#A5B4C8",
      border: "#2C3A4F", input: "#7C8AA0", ring: "#A78BFA", destructive: "#F0A698",
      sidebar: "#131C2E", "sidebar-foreground": "#E2E8F0", "sidebar-accent": "#26334A", "sidebar-muted": "#A5B4C8",
      marker: "#A78BFA",
      terminal: "#0B1220",
    },
  },
  {
    id: "oled", mode: "dark", label: "appearance.oled", detail: "appearance.oledDetail",
    light: {
      background: "#FFFFFF", foreground: "#0A0A0A", card: "#F7F7F7", "card-foreground": "#0A0A0A",
      primary: "#0B6B2E", "primary-foreground": "#FFFFFF", secondary: "#F1F5F1", "secondary-foreground": "#0A0A0A",
      accent: "#E8F5E4", "accent-foreground": "#14532D", muted: "#F1F5F1", "muted-foreground": "#4B5563",
      border: "#E5E7EB", input: "#6B7280", ring: "#0B6B2E", destructive: "#B91C1C",
      sidebar: "#F3F4F6", "sidebar-foreground": "#0A0A0A", "sidebar-accent": "#E5E7EB", "sidebar-muted": "#4B5563",
      marker: "#16A34A",
      terminal: "#F2F2F2",
    },
    dark: {
      background: "#000000", foreground: "#FFFFFF", card: "#121212", "card-foreground": "#FFFFFF",
      primary: "#39FF14", "primary-foreground": "#000000", secondary: "#18181B", "secondary-foreground": "#FFFFFF",
      accent: "#1E293B", "accent-foreground": "#FFFFFF", muted: "#141414", "muted-foreground": "#9CA3AF",
      border: "#2E2E2E", input: "#9CA3AF", ring: "#39FF14", destructive: "#F0A698",
      sidebar: "#0A0A0B", "sidebar-foreground": "#FFFFFF", "sidebar-accent": "#18181B", "sidebar-muted": "#9CA3AF",
      marker: "#39FF14",
      terminal: "#0C0C0E",
    },
  },
  {
    id: "cyberpunk", mode: "dark", label: "appearance.cyberpunk", detail: "appearance.cyberpunkDetail",
    light: {
      background: "#FFFFFF", foreground: "#0B0B12", card: "#F8FAFC", "card-foreground": "#0B0B12",
      primary: "#0E7490", "primary-foreground": "#FFFFFF", secondary: "#ECFEFF", "secondary-foreground": "#0B0B12",
      accent: "#CFFAFE", "accent-foreground": "#155E75", muted: "#F1F5F9", "muted-foreground": "#475569",
      border: "#CBD5E1", input: "#64748B", ring: "#0891B2", destructive: "#DC2626",
      sidebar: "#F1F5F9", "sidebar-foreground": "#0B0B12", "sidebar-accent": "#E2E8F0", "sidebar-muted": "#475569",
      marker: "#0891B2",
      terminal: "#F4F6FA",
    },
    dark: {
      background: "#05070E", foreground: "#FFFFFF", card: "#111827", "card-foreground": "#FFFFFF",
      primary: "#00FFFF", "primary-foreground": "#000000", secondary: "#1E293B", "secondary-foreground": "#FFFFFF",
      accent: "#1F2937", "accent-foreground": "#FFFFFF", muted: "#111827", "muted-foreground": "#9CA3AF",
      border: "#374151", input: "#6B7280", ring: "#22D3EE", destructive: "#F87171",
      sidebar: "#030712", "sidebar-foreground": "#FFFFFF", "sidebar-accent": "#111827", "sidebar-muted": "#9CA3AF",
      marker: "#00FFFF",
      terminal: "#0B0B10",
    },
  },
  {
    id: "dashboard", mode: "dark", label: "appearance.dashboard", detail: "appearance.dashboardDetail",
    light: {
      background: "#F8FAFC", foreground: "#0F172A", card: "#FFFFFF", "card-foreground": "#0F172A",
      primary: "#1D4ED8", "primary-foreground": "#FFFFFF", secondary: "#F1F5F9", "secondary-foreground": "#0F172A",
      accent: "#DBEAFE", "accent-foreground": "#1E3A8A", muted: "#F1F5F9", "muted-foreground": "#475569",
      border: "#E2E8F0", input: "#64748B", ring: "#2563EB", destructive: "#B91C1C",
      sidebar: "#F3F5F9", "sidebar-foreground": "#0F172A", "sidebar-accent": "#E2E8F0", "sidebar-muted": "#475569",
      marker: "#2563EB",
      terminal: "#EEF2F7",
    },
    dark: {
      background: "#0F172A", foreground: "#FFFFFF", card: "#1E293B", "card-foreground": "#FFFFFF",
      primary: "#2563EB", "primary-foreground": "#FFFFFF", secondary: "#334155", "secondary-foreground": "#FFFFFF",
      accent: "#334155", "accent-foreground": "#FFFFFF", muted: "#1E293B", "muted-foreground": "#94A3B8",
      border: "#334155", input: "#94A3B8", ring: "#3B82F6", destructive: "#F87171",
      sidebar: "#1E293B", "sidebar-foreground": "#FFFFFF", "sidebar-accent": "#334155", "sidebar-muted": "#94A3B8",
      marker: "#3B82F6",
      terminal: "#0B1220",
    },
  },
];

export const lightPresets = presets.filter((preset) => preset.mode === "light");
export const darkPresets = presets.filter((preset) => preset.mode === "dark");

/** The preset the app shows; `null` until the saved one is read. */
export const appearance = signal<PresetId | null>(null);
export const themeMode = signal<ThemeMode>("system");

const storageKey = "ovis:appearance";
const modeStorageKey = "ovis:theme-mode";
let selection = 0;

/** Applies both appearance maps natively and pins the app to the preset's own mode. */
export function showAppearance(id: PresetId, overrideMode?: ThemeMode): void {
  const preset = presets.find((candidate) => candidate.id === id) ?? presets[0]!;
  setTheme({ cssVars: { light: preset.light, dark: preset.dark } });
  const nextMode = overrideMode ?? preset.mode;
  setColorScheme(nextMode);
  themeMode.set(nextMode);
  appearance.set(preset.id);
}

/** Start with the neutral desktop appearance until the user chooses a preset. */
export function defaultAppearance(): PresetId {
  return "codex";
}

export async function restoreAppearance(): Promise<void> {
  const before = selection;
  const [saved, savedMode] = await Promise.all([
    Storage.getItem(storageKey),
    Storage.getItem(modeStorageKey),
  ]);
  if (before !== selection) return;
  const presetId = presets.some((preset) => preset.id === saved) ? saved as PresetId : defaultAppearance();
  const mode = savedMode === "light" || savedMode === "dark" || savedMode === "system" ? savedMode : saved ? undefined : "dark";
  showAppearance(presetId, mode);
}

export async function chooseAppearance(id: PresetId): Promise<void> {
  ++selection;
  const preset = presets.find((candidate) => candidate.id === id) ?? presets[0]!;
  showAppearance(preset.id, preset.mode);
  await Promise.all([
    Storage.setItem(storageKey, preset.id),
    Storage.setItem(modeStorageKey, preset.mode),
  ]);
}

export async function chooseThemeMode(mode: ThemeMode): Promise<void> {
  ++selection;
  const currentId = appearance() ?? defaultAppearance();
  let targetId = currentId;
  if (mode === "light" && presets.find((p) => p.id === currentId)?.mode === "dark") {
    targetId = "swiss";
  } else if (mode === "dark" && presets.find((p) => p.id === currentId)?.mode === "light") {
    targetId = "codex";
  }
  const preset = presets.find((p) => p.id === targetId) ?? presets[0]!;
  setTheme({ cssVars: { light: preset.light, dark: preset.dark } });
  setColorScheme(mode);
  themeMode.set(mode);
  appearance.set(preset.id);
  await Promise.all([
    Storage.setItem(storageKey, preset.id),
    Storage.setItem(modeStorageKey, mode),
  ]);
}
