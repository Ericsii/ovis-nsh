import { signal, Storage } from "nsh";

export type Density = "comfortable" | "compact";
export type SidebarRows = "one" | "two";
export type StatusIndicators = "classic" | "dots" | "symbols";
export type WorkingStyle = "wool" | "spark" | "minimal" | "dot";
export type DefaultView = "auto" | "chat" | "terminal";
export type ChatWidth = "narrow" | "default" | "wide" | "full";
export type FilePresentation = "panel" | "popup";
export type DiffStyle = "unified" | "split";
export type TerminalInputMode = "direct" | "line" | "auto";
export type DoneAlerts = "off" | "long" | "all";
export type MarkdownStyle = "default" | "editorial" | "compact";
export type ClaudeLaunchMode = "default" | "plan" | "acceptEdits" | "bypassPermissions";
export type CodexLaunchMode = "default" | "read-only" | "workspace-write" | "full-auto";
export type ConnectionMode = "private" | "direct";

export interface AppSettings {
  readonly density: Density;
  readonly uiFontSize: number;
  readonly chatFontSize: number;
  readonly terminalFontSize: number;
  readonly terminalLigatures: boolean;
  readonly markdownStyle: MarkdownStyle;
  readonly sidebarRows: SidebarRows;
  readonly sidebarFilter: boolean;
  readonly sidebarAgentTree: boolean;
  readonly sidebarPeek: boolean;
  readonly sidebarWidth: number;
  readonly sidebarCollapsed: boolean;
  readonly statusIndicators: StatusIndicators;
  readonly workingStyle: WorkingStyle;
  readonly defaultView: DefaultView;
  readonly showThinking: boolean;
  readonly foldWork: boolean;
  readonly chatWidth: ChatWidth;
  readonly enterSends: boolean;
  readonly autoSendQueued: boolean;
  readonly showQuickReplies: boolean;
  readonly quickReplies: readonly string[];
  readonly fileOpen: FilePresentation;
  readonly diffStyle: DiffStyle;
  readonly wrapCode: boolean;
  readonly editTextFiles: boolean;
  readonly terminalInputMode: TerminalInputMode;
  readonly terminalWheelSpeed: number;
  readonly paneClipboard: boolean;
  readonly alertsOn: boolean;
  readonly alertInput: boolean;
  readonly alertDone: DoneAlerts;
  readonly alertSound: boolean;
  readonly keepAwakeWhileWorking: boolean;
  readonly keepAwakeOnBattery: boolean;
  readonly claudeLaunchMode: ClaudeLaunchMode;
  readonly claudeLaunchModel: string;
  readonly claudeLaunchEffort: string;
  readonly codexLaunchMode: CodexLaunchMode;
  readonly codexLaunchModel: string;
  readonly codexLaunchEffort: string;
  readonly pinnedWorkspaces: readonly string[];
  readonly recentFolders: readonly string[];
  readonly shortcutOverrides: Readonly<Record<string, string>>;
  readonly connectionMode: ConnectionMode;
  readonly directAddress: string;
  readonly relayUrl: string;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  density: "comfortable",
  uiFontSize: 14,
  chatFontSize: 14,
  terminalFontSize: 14,
  terminalLigatures: true,
  markdownStyle: "default",
  sidebarRows: "two",
  sidebarFilter: true,
  sidebarAgentTree: false,
  sidebarPeek: true,
  sidebarWidth: 360,
  sidebarCollapsed: false,
  statusIndicators: "dots",
  workingStyle: "wool",
  defaultView: "auto",
  showThinking: false,
  foldWork: true,
  chatWidth: "default",
  enterSends: true,
  autoSendQueued: true,
  showQuickReplies: false,
  quickReplies: ["continue", "yes", "no", "commit and push", "retry"],
  fileOpen: "panel",
  diffStyle: "unified",
  wrapCode: true,
  editTextFiles: true,
  terminalInputMode: "direct",
  terminalWheelSpeed: 1,
  paneClipboard: true,
  alertsOn: true,
  alertInput: true,
  alertDone: "long",
  alertSound: false,
  keepAwakeWhileWorking: true,
  keepAwakeOnBattery: false,
  claudeLaunchMode: "default",
  claudeLaunchModel: "",
  claudeLaunchEffort: "",
  codexLaunchMode: "default",
  codexLaunchModel: "",
  codexLaunchEffort: "",
  pinnedWorkspaces: [],
  recentFolders: [],
  shortcutOverrides: {},
  connectionMode: "private",
  directAddress: "http://127.0.0.1:7317",
  relayUrl: "wss://relay.ovis.sh",
};

export const SHORTCUT_DEFINITIONS: readonly {
  readonly id: string;
  readonly defaultBinding: string;
  readonly labelKey:
    | "shortcut.commandPalette"
    | "shortcut.settings"
    | "shortcut.newWorkspace"
    | "shortcut.newTab"
    | "shortcut.splitRight"
    | "shortcut.splitDown"
    | "shortcut.toggleSidebar"
    | "shortcut.toggleLens"
    | "shortcut.toggleFiles";
}[] = [
  { id: "command-palette", defaultBinding: "mod+k", labelKey: "shortcut.commandPalette" },
  { id: "settings", defaultBinding: "mod+,", labelKey: "shortcut.settings" },
  { id: "new-workspace", defaultBinding: "mod+shift+n", labelKey: "shortcut.newWorkspace" },
  { id: "new-tab", defaultBinding: "mod+t", labelKey: "shortcut.newTab" },
  { id: "split-right", defaultBinding: "mod+d", labelKey: "shortcut.splitRight" },
  { id: "split-down", defaultBinding: "mod+shift+d", labelKey: "shortcut.splitDown" },
  { id: "toggle-sidebar", defaultBinding: "mod+b", labelKey: "shortcut.toggleSidebar" },
  { id: "toggle-lens", defaultBinding: "mod+e", labelKey: "shortcut.toggleLens" },
  { id: "toggle-files", defaultBinding: "mod+shift+e", labelKey: "shortcut.toggleFiles" },
];

export const appSettings = signal<AppSettings>(DEFAULT_APP_SETTINGS);

const SETTINGS_KEY = "ovis:settings";
const LEGACY_FONT_KEY = "ovis:font-size";
const LEGACY_ADDRESS_KEY = "ovis:last-address";
let settingsEpoch = 0;

function clamp(n: number, min: number, max: number, fallback: number): number {
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
}

export function sanitizeAppSettings(raw: unknown): AppSettings {
  const rec = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    density: rec.density === "compact" ? "compact" : "comfortable",
    uiFontSize: clamp(Number(rec.uiFontSize), 11, 20, DEFAULT_APP_SETTINGS.uiFontSize),
    chatFontSize: clamp(Number(rec.chatFontSize), 11, 24, DEFAULT_APP_SETTINGS.chatFontSize),
    terminalFontSize: clamp(Number(rec.terminalFontSize), 10, 24, DEFAULT_APP_SETTINGS.terminalFontSize),
    terminalLigatures: rec.terminalLigatures !== false,
    markdownStyle: rec.markdownStyle === "editorial" || rec.markdownStyle === "compact" ? rec.markdownStyle : "default",
    sidebarRows: rec.sidebarRows === "one" ? "one" : "two",
    sidebarFilter: typeof rec.sidebarFilter === "boolean" ? rec.sidebarFilter : DEFAULT_APP_SETTINGS.sidebarFilter,
    sidebarAgentTree: rec.sidebarAgentTree === true,
    sidebarPeek: typeof rec.sidebarPeek === "boolean" ? rec.sidebarPeek : DEFAULT_APP_SETTINGS.sidebarPeek,
    sidebarWidth: clamp(Number(rec.sidebarWidth), 220, 480, DEFAULT_APP_SETTINGS.sidebarWidth),
    sidebarCollapsed: rec.sidebarCollapsed === true,
    statusIndicators: rec.statusIndicators === "classic" || rec.statusIndicators === "symbols" ? rec.statusIndicators : "dots",
    workingStyle: rec.workingStyle === "spark" || rec.workingStyle === "minimal" || rec.workingStyle === "dot" ? rec.workingStyle : "wool",
    defaultView: rec.defaultView === "chat" || rec.defaultView === "terminal" ? rec.defaultView : "auto",
    showThinking: rec.showThinking === true,
    foldWork: typeof rec.foldWork === "boolean" ? rec.foldWork : DEFAULT_APP_SETTINGS.foldWork,
    chatWidth: rec.chatWidth === "narrow" || rec.chatWidth === "wide" || rec.chatWidth === "full" ? rec.chatWidth : "default",
    enterSends: typeof rec.enterSends === "boolean" ? rec.enterSends : DEFAULT_APP_SETTINGS.enterSends,
    autoSendQueued: typeof rec.autoSendQueued === "boolean" ? rec.autoSendQueued : DEFAULT_APP_SETTINGS.autoSendQueued,
    showQuickReplies: rec.showQuickReplies === true,
    quickReplies: Array.isArray(rec.quickReplies)
      ? rec.quickReplies.filter((item): item is string => typeof item === "string" && item.trim() !== "").slice(0, 12)
      : DEFAULT_APP_SETTINGS.quickReplies,
    fileOpen: rec.fileOpen === "popup" ? "popup" : "panel",
    diffStyle: rec.diffStyle === "split" ? "split" : "unified",
    wrapCode: typeof rec.wrapCode === "boolean" ? rec.wrapCode : DEFAULT_APP_SETTINGS.wrapCode,
    editTextFiles: typeof rec.editTextFiles === "boolean" ? rec.editTextFiles : DEFAULT_APP_SETTINGS.editTextFiles,
    terminalInputMode: rec.terminalInputMode === "line" || rec.terminalInputMode === "auto" ? rec.terminalInputMode : "direct",
    terminalWheelSpeed: clamp(Number(rec.terminalWheelSpeed), 1, 10, DEFAULT_APP_SETTINGS.terminalWheelSpeed),
    paneClipboard: typeof rec.paneClipboard === "boolean" ? rec.paneClipboard : DEFAULT_APP_SETTINGS.paneClipboard,
    alertsOn: typeof rec.alertsOn === "boolean" ? rec.alertsOn : DEFAULT_APP_SETTINGS.alertsOn,
    alertInput: typeof rec.alertInput === "boolean" ? rec.alertInput : DEFAULT_APP_SETTINGS.alertInput,
    alertDone: rec.alertDone === "off" || rec.alertDone === "all" ? rec.alertDone : "long",
    alertSound: rec.alertSound === true,
    keepAwakeWhileWorking: typeof rec.keepAwakeWhileWorking === "boolean" ? rec.keepAwakeWhileWorking : DEFAULT_APP_SETTINGS.keepAwakeWhileWorking,
    keepAwakeOnBattery: rec.keepAwakeOnBattery === true,
    claudeLaunchMode: rec.claudeLaunchMode === "plan" || rec.claudeLaunchMode === "acceptEdits" || rec.claudeLaunchMode === "bypassPermissions"
      ? rec.claudeLaunchMode : "default",
    claudeLaunchModel: typeof rec.claudeLaunchModel === "string" ? rec.claudeLaunchModel.trim() : "",
    claudeLaunchEffort: typeof rec.claudeLaunchEffort === "string" ? rec.claudeLaunchEffort.trim() : "",
    codexLaunchMode: rec.codexLaunchMode === "read-only" || rec.codexLaunchMode === "workspace-write" || rec.codexLaunchMode === "full-auto"
      ? rec.codexLaunchMode : "default",
    codexLaunchModel: typeof rec.codexLaunchModel === "string" ? rec.codexLaunchModel.trim() : "",
    codexLaunchEffort: typeof rec.codexLaunchEffort === "string" ? rec.codexLaunchEffort.trim() : "",
    pinnedWorkspaces: Array.isArray(rec.pinnedWorkspaces)
      ? [...new Set(rec.pinnedWorkspaces.filter((id): id is string => typeof id === "string" && id.length > 0))]
      : [],
    recentFolders: Array.isArray(rec.recentFolders)
      ? [...new Set(rec.recentFolders.filter((p): p is string => typeof p === "string" && p.trim() !== ""))].slice(0, 10)
      : [],
    shortcutOverrides: typeof rec.shortcutOverrides === "object" && rec.shortcutOverrides !== null
      ? Object.fromEntries(
        Object.entries(rec.shortcutOverrides as Record<string, unknown>)
          .filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1].trim() !== ""),
      )
      : {},
    connectionMode: rec.connectionMode === "direct" ? "direct" : "private",
    directAddress: typeof rec.directAddress === "string" && rec.directAddress.trim() !== ""
      ? rec.directAddress.trim()
      : DEFAULT_APP_SETTINGS.directAddress,
    relayUrl: typeof rec.relayUrl === "string" && rec.relayUrl.trim() !== ""
      ? rec.relayUrl.trim()
      : DEFAULT_APP_SETTINGS.relayUrl,
  };
}

export async function restoreAppSettings(): Promise<void> {
  const before = settingsEpoch;
  const [saved, legacyFont, legacyAddress] = await Promise.all([
    Storage.getItem(SETTINGS_KEY),
    Storage.getItem(LEGACY_FONT_KEY),
    Storage.getItem(LEGACY_ADDRESS_KEY),
  ]);
  if (before !== settingsEpoch) return;
  let parsed: Record<string, unknown> = {};
  if (saved) {
    try {
      const json = JSON.parse(saved);
      if (typeof json === "object" && json !== null) parsed = json as Record<string, unknown>;
    } catch {}
  }
  if (parsed.terminalFontSize === undefined && legacyFont && Number(legacyFont) >= 10 && Number(legacyFont) <= 24) {
    parsed.terminalFontSize = Number(legacyFont);
  }
  if (parsed.directAddress === undefined && legacyAddress && legacyAddress.trim() !== "") {
    parsed.directAddress = legacyAddress.trim();
  }
  appSettings.set(sanitizeAppSettings(parsed));
}

export async function updateAppSettings(patch: Partial<AppSettings> | ((prev: AppSettings) => Partial<AppSettings>)): Promise<void> {
  ++settingsEpoch;
  const current = appSettings();
  const delta = typeof patch === "function" ? patch(current) : patch;
  const next = sanitizeAppSettings({ ...current, ...delta });
  appSettings.set(next);
  await Storage.setItem(SETTINGS_KEY, JSON.stringify(next));
  if (delta.terminalFontSize !== undefined) {
    await Storage.setItem(LEGACY_FONT_KEY, String(next.terminalFontSize));
  }
  if (delta.directAddress !== undefined) {
    await Storage.setItem(LEGACY_ADDRESS_KEY, next.directAddress);
  }
}

export async function resetSetting<K extends keyof AppSettings>(key: K): Promise<void> {
  await updateAppSettings({ [key]: DEFAULT_APP_SETTINGS[key] } as Pick<AppSettings, K>);
}

export async function rememberFolder(folder: string): Promise<void> {
  const clean = folder.trim();
  if (!clean) return;
  await updateAppSettings((prev) => ({
    recentFolders: [clean, ...prev.recentFolders.filter((item) => item !== clean)].slice(0, 10),
  }));
}

export function shortcutFor(id: string): string {
  const override = appSettings().shortcutOverrides[id];
  if (override) return override;
  return SHORTCUT_DEFINITIONS.find((item) => item.id === id)?.defaultBinding ?? "";
}
