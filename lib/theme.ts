import { colorScheme, setColorScheme, setTheme, signal, Storage } from "nsh";

/** The shadcn/ui roles NSH resolves from `theme.cssVars`; every preset fills all of them. */
export type TokenName =
  | "background" | "foreground" | "card" | "card-foreground"
  | "primary" | "primary-foreground" | "secondary" | "secondary-foreground"
  | "accent" | "accent-foreground" | "muted" | "muted-foreground"
  | "border" | "input" | "ring" | "destructive"
  | "sidebar" | "sidebar-foreground" | "sidebar-accent" | "sidebar-muted" | "marker" | "terminal";

export type Palette = Record<TokenName, string>;
/** The catalog keys the six preset tiles read; kept narrow so `t` needs no parameters. */
export type AppearanceLabel = "appearance.swiss" | "appearance.organic" | "appearance.aiNative" | "appearance.oled" | "appearance.cyberpunk" | "appearance.dashboard";
export type AppearanceDetail = "appearance.swissDetail" | "appearance.organicDetail" | "appearance.aiNativeDetail" | "appearance.oledDetail" | "appearance.cyberpunkDetail" | "appearance.dashboardDetail";
export type PresetId = "swiss" | "organic" | "ai-native" | "oled" | "cyberpunk" | "dashboard";

export interface Preset {
  readonly id: PresetId;
  /** The appearance the preset is built for; choosing it pins the app to it. */
  readonly mode: "light" | "dark";
  readonly label: AppearanceLabel;
  readonly detail: AppearanceDetail;
  readonly light: Palette;
  readonly dark: Palette;
}

/**
 * Six presets from the UI style catalog: Swiss (minimalism), Organic
 * (biophilic), AI-Native (AI product), OLED (true black), Cyberpunk
 * (neon) and Dashboard (data dense). Each carries both appearances: the
 * one it is built for, and a coherent companion for the other so the
 * bundled theme never has a hole.
 */
export const presets: readonly Preset[] = [
  {
    id: "swiss", mode: "light", label: "appearance.swiss", detail: "appearance.swissDetail",
    light: {
      background: "#FFFFFF", foreground: "#000000", card: "#FFFFFF", "card-foreground": "#000000",
      primary: "#000000", "primary-foreground": "#FFFFFF", secondary: "#F3F4F6", "secondary-foreground": "#000000",
      accent: "#F5F1E8", "accent-foreground": "#000000", muted: "#F3F4F6", "muted-foreground": "#4B5563",
      border: "#E5E7EB", input: "#808080", ring: "#000000", destructive: "#953F32",
      sidebar: "#F5F1E8", "sidebar-foreground": "#000000", "sidebar-accent": "#E5E7EB", "sidebar-muted": "#4B5563",
      marker: "#000000",
      terminal: "#F4F4F2",
    },
    dark: {
      background: "#0B0B0C", foreground: "#FAFAFA", card: "#131315", "card-foreground": "#FAFAFA",
      primary: "#FFFFFF", "primary-foreground": "#0B0B0C", secondary: "#1C1C1F", "secondary-foreground": "#FAFAFA",
      accent: "#26262A", "accent-foreground": "#FFFFFF", muted: "#1C1C1F", "muted-foreground": "#A1A1AA",
      border: "#2E2E33", input: "#8A8A93", ring: "#FFFFFF", destructive: "#F87171",
      sidebar: "#131315", "sidebar-foreground": "#FAFAFA", "sidebar-accent": "#26262A", "sidebar-muted": "#A1A1AA",
      marker: "#FFFFFF",
      terminal: "#101013",
    },
  },
  {
    id: "organic", mode: "light", label: "appearance.organic", detail: "appearance.organicDetail",
    light: {
      background: "#F5F1E8", foreground: "#3E4A32", card: "#FFFFFF", "card-foreground": "#3E4A32",
      primary: "#5D6B4D", "primary-foreground": "#FFFFFF", secondary: "#E8E0D0", "secondary-foreground": "#3E4A32",
      accent: "#D4E4C1", "accent-foreground": "#3E4A32", muted: "#E8E0D0", "muted-foreground": "#3E4A32",
      border: "#E0D8C8", input: "#5D6B4D", ring: "#5D6B4D", destructive: "#953F32",
      sidebar: "#3E4A32", "sidebar-foreground": "#FFFFFF", "sidebar-accent": "#5D6B4D", "sidebar-muted": "#C8D4B8",
      marker: "#8FBC8F",
      terminal: "#ECE6D8",
    },
    dark: {
      background: "#1E241A", foreground: "#E9EFDF", card: "#262D21", "card-foreground": "#E9EFDF",
      primary: "#B7CC9A", "primary-foreground": "#1E241A", secondary: "#343D2C", "secondary-foreground": "#E9EFDF",
      accent: "#3F4B34", "accent-foreground": "#F1F6E6", muted: "#2C3526", "muted-foreground": "#B9C6A8",
      border: "#47543A", input: "#8B9C74", ring: "#CBDCA9", destructive: "#F0A698",
      sidebar: "#171C13", "sidebar-foreground": "#EFF4E5", "sidebar-accent": "#3A4530", "sidebar-muted": "#BCC9A9",
      marker: "#8FBC8F",
      terminal: "#141810",
    },
  },
  {
    id: "ai-native", mode: "light", label: "appearance.aiNative", detail: "appearance.aiNativeDetail",
    light: {
      background: "#F8FAFC", foreground: "#1E293B", card: "#FFFFFF", "card-foreground": "#1E293B",
      primary: "#7C3AED", "primary-foreground": "#FFFFFF", secondary: "#F1F5F9", "secondary-foreground": "#1E293B",
      accent: "#EDE9FE", "accent-foreground": "#6D28D9", muted: "#F1F5F9", "muted-foreground": "#475569",
      border: "#E2E8F0", input: "#64748B", ring: "#8B5CF6", destructive: "#953F32",
      sidebar: "#F1F5F9", "sidebar-foreground": "#1E293B", "sidebar-accent": "#E2E8F0", "sidebar-muted": "#475569",
      marker: "#7C3AED",
      terminal: "#EDF1F7",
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
      marker: "#B45309",
      terminal: "#F2F2F2",
    },
    dark: {
      background: "#000000", foreground: "#FFFFFF", card: "#121212", "card-foreground": "#FFFFFF",
      primary: "#39FF14", "primary-foreground": "#000000", secondary: "#121212", "secondary-foreground": "#FFFFFF",
      accent: "#0A0E27", "accent-foreground": "#FFFFFF", muted: "#121212", "muted-foreground": "#9CA3AF",
      border: "#333333", input: "#9CA3AF", ring: "#0080FF", destructive: "#F0A698",
      sidebar: "#121212", "sidebar-foreground": "#FFFFFF", "sidebar-accent": "#0A0E27", "sidebar-muted": "#9CA3AF",
      marker: "#FFD700",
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
      marker: "#CA8A04",
      terminal: "#F4F6FA",
    },
    dark: {
      background: "#000000", foreground: "#FFFFFF", card: "#111827", "card-foreground": "#FFFFFF",
      primary: "#00FFFF", "primary-foreground": "#000000", secondary: "#111827", "secondary-foreground": "#FFFFFF",
      accent: "#1F2937", "accent-foreground": "#FFFFFF", muted: "#111827", "muted-foreground": "#9CA3AF",
      border: "#374151", input: "#6B7280", ring: "#22D3EE", destructive: "#EF4444",
      sidebar: "#030712", "sidebar-foreground": "#FFFFFF", "sidebar-accent": "#111827", "sidebar-muted": "#9CA3AF",
      marker: "#FFFF00",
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
      sidebar: "#FFFFFF", "sidebar-foreground": "#0F172A", "sidebar-accent": "#E2E8F0", "sidebar-muted": "#475569",
      marker: "#CA8A04",
      terminal: "#EEF2F7",
    },
    dark: {
      background: "#0F172A", foreground: "#FFFFFF", card: "#1E293B", "card-foreground": "#FFFFFF",
      primary: "#2563EB", "primary-foreground": "#FFFFFF", secondary: "#334155", "secondary-foreground": "#FFFFFF",
      accent: "#334155", "accent-foreground": "#FFFFFF", muted: "#1E293B", "muted-foreground": "#94A3B8",
      border: "#334155", input: "#94A3B8", ring: "#3B82F6", destructive: "#F87171",
      sidebar: "#1E293B", "sidebar-foreground": "#FFFFFF", "sidebar-accent": "#334155", "sidebar-muted": "#94A3B8",
      marker: "#EAB308",
      terminal: "#0B1220",
    },
  },
];

export const lightPresets = presets.filter((preset) => preset.mode === "light");
export const darkPresets = presets.filter((preset) => preset.mode === "dark");

/** The preset the app shows; `null` until the saved one is read. */
export const appearance = signal<PresetId | null>(null);

const storageKey = "ovis:appearance";
let selection = 0;

/** Applies both appearance maps natively and pins the app to the preset's own mode. */
export function showAppearance(id: PresetId): void {
  const preset = presets.find((candidate) => candidate.id === id)!;
  setTheme({ cssVars: { light: preset.light, dark: preset.dark } });
  setColorScheme(preset.mode);
  appearance.set(id);
}

/** The first run follows the system appearance; a saved choice wins over it. */
export function defaultAppearance(): PresetId {
  return colorScheme() === "dark" ? "dashboard" : "ai-native";
}

export async function restoreAppearance(): Promise<void> {
  const before = selection;
  const saved = await Storage.getItem(storageKey);
  if (before !== selection) return;
  showAppearance(presets.some((preset) => preset.id === saved) ? saved as PresetId : defaultAppearance());
}

export async function chooseAppearance(id: PresetId): Promise<void> {
  ++selection;
  showAppearance(id);
  await Storage.setItem(storageKey, id);
}
