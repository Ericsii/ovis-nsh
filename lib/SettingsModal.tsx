import { effect, keymap, reduceMotion, Scroll, signal, Text, View, windowSize, type JSX, type ScrollRef } from "nsh";
import { Button, Dialog, Input, Tab, Tabs } from "nsh/base";
import type { AgentKind } from "../vendor/ovis/shared/agents.ts";
import type { RelayStatus } from "../vendor/ovis/shared/protocol.ts";
import type { RelayDevice } from "../vendor/ovis/shared/relay-device.ts";
import { Action, cardElevation, IconButton, Notice, SegmentedControl, SettingSwitch, shift, ThemeTile, ui } from "./Atlas.tsx";
import { messageOf, type Connection } from "./client.ts";
import { Icon, StatusDot, type IconName } from "./Icons.tsx";
import { chooseLanguage, language, languageOptions, languages, preference, show, t, type Copy, type Key } from "./i18n.ts";
import type { HostInfo } from "./local.ts";
import {
  appSettings,
  DEFAULT_APP_SETTINGS,
  resetSetting,
  SHORTCUT_DEFINITIONS,
  shortcutFor,
  updateAppSettings,
  type AppSettings,
} from "./settings.ts";
import { appearance, chooseAppearance, chooseThemeMode, darkPresets, lightPresets, themeMode } from "./theme.ts";
import type { en } from "./locales/en.ts";

type PlainKey = { [K in Key]: (typeof en)[K] extends `${string}%{${string}` ? never : K }[Key];

export type SettingsPageId =
  | "appearance"
  | "chat"
  | "terminal"
  | "shortcuts"
  | "agents"
  | "runtime"
  | "devices"
  | "about";

const NAV_PAGES: readonly { id: SettingsPageId; icon: IconName; label: PlainKey }[] = [
  { id: "appearance", icon: "palette", label: "settings.appearance" },
  { id: "chat", icon: "messageSquare", label: "settings.chat" },
  { id: "terminal", icon: "terminal", label: "settings.terminal" },
  { id: "shortcuts", icon: "keyboard", label: "settings.shortcuts" },
  { id: "agents", icon: "bot", label: "settings.agents" },
  { id: "runtime", icon: "layers", label: "settings.runtime" },
  { id: "devices", icon: "server", label: "settings.devices" },
  { id: "about", icon: "info", label: "settings.about" },
];

const SEARCH_TERMS: Partial<Record<SettingsPageId, readonly PlainKey[]>> = {
  appearance: ["settings.themeMode", "settings.language", "settings.sidebarRows", "settings.sidebarFilter", "settings.sidebarAgentTree", "settings.size", "appearance.lightGroup", "appearance.darkGroup"],
  chat: ["settings.defaultView", "settings.chatSize", "settings.chatWidth", "settings.showThinking", "settings.foldWork", "settings.enterSends", "settings.quickReplies", "settings.fileOpen", "settings.diffStyle", "settings.wrapCode"],
  terminal: ["settings.size", "settings.terminalLigatures"], agents: ["settings.installedAgents", "settings.permissionMode", "settings.defaultModel"],
  runtime: ["local.name", "local.restart", "settings.startupMode", "settings.serverAddress"], devices: ["settings.relay", "relay.url", "settings.security", "shell.connectPC"], about: ["settings.hostPlatform"],
};

export interface SettingsModalProps {
  readonly initialPage?: SettingsPageId;
  readonly compact: boolean;
  readonly connection: Connection | null;
  readonly hostInfo: HostInfo;
  readonly localStatus: Copy;
  readonly agents: readonly AgentKind[];
  readonly pairedDevices: readonly RelayDevice[];
  readonly working: boolean;
  readonly report: (cause: unknown) => void;
  readonly onOpenLocal: (restart?: boolean) => void;
  readonly onConnectDirect: (address: string) => void;
  readonly onOpenConnections: () => void;
  readonly onOpenPaired: (device: RelayDevice) => void;
  readonly onForgetPaired: (serverId: string) => void;
  readonly onClose: () => void;
}

function SettingRow(p: {
  title: string;
  description?: string;
  modified?: boolean;
  onReset?: () => void;
  control: JSX.Element;
}) {
  return (
    <View class={windowSize().width < 540 ? "gap-2 py-2.5 border-b border-border" : "flex-row items-center justify-between gap-3 py-2.5 border-b border-border"}>
      <View class="flex-1 min-w-0 gap-0.5">
        <View class="flex-row items-center gap-1.5">
          <Text class="text-sm font-medium text-foreground">{p.title}</Text>
          <If when={Boolean(p.modified && p.onReset)}>
            <IconButton icon="rotateCcw" size={12} label={t("shell.reset")} press={() => p.onReset?.()} />
          </If>
        </View>
        <If when={Boolean(p.description)}>
          <Text class="text-xs text-muted-foreground">{p.description}</Text>
        </If>
      </View>
      <View class="shrink-0">{p.control}</View>
    </View>
  );
}

function StepperControl(p: {
  value: number;
  min: number;
  max: number;
  format: (v: number) => string;
  onChange: (next: number) => void;
}) {
  return (
    <View class="flex-row items-center gap-1.5">
      <IconButton icon="chevronLeft" label={t("settings.smaller")} disabled={p.value <= p.min} press={() => p.onChange(p.value - 1)} />
      <Text class="px-2 text-xs font-semibold text-foreground">{p.format(p.value)}</Text>
      <IconButton icon="chevronRight" label={t("settings.larger")} disabled={p.value >= p.max} press={() => p.onChange(p.value + 1)} />
    </View>
  );
}

export function SettingsModal(props: SettingsModalProps) {
  const activePage = signal<SettingsPageId>(props.initialPage ?? "appearance");
  const detailOpen = signal(!!props.initialPage);
  const narrow = () => windowSize().width <= 640;
  const query = signal("");
  const editingShortcut = signal<string | null>(null);
  const binding = signal("");
  const bindingError = signal("");
  const saveShortcut = (id: string) => {
    const value = binding().trim().toLowerCase();
    try {
      const label = keymap.label(value);
      if (SHORTCUT_DEFINITIONS.some(other => other.id !== id && keymap.label(shortcutFor(other.id)) === label)) {
        bindingError.set(language() === "zh" ? "这个快捷键已被使用。" : "Another command uses that shortcut.");
        return;
      }
      // Binding checks the platform’s reserved combinations as well as syntax.
      const release = keymap.bind(value, () => {});
      release();
      void updateAppSettings({shortcutOverrides: {...appSettings().shortcutOverrides, [id]: value}}).catch(props.report);
      editingShortcut.set(null);
    } catch (error) { bindingError.set(error instanceof Error ? error.message : String(error)); }
  };
  let body: ScrollRef | null = null;
  const visiblePages = () => {
    const words = query().trim().toLocaleLowerCase().split(/\s+/);
    if (!words[0]) return NAV_PAGES;
    return NAV_PAGES.filter(page => {
      const haystack = [page.id, t(page.label), ...(SEARCH_TERMS[page.id] ?? []).map(key => t(key))].join(" ").toLocaleLowerCase();
      return words.every(word => haystack.includes(word));
    });
  };
  const selectPage = (page: SettingsPageId) => { activePage.set(page); detailOpen.set(true); query.set(""); body?.scrollTo({ y: 0 }); };

  const set = <K extends keyof AppSettings>(key: K, value: AppSettings[K]): void => {
    void updateAppSettings({ [key]: value } as Pick<AppSettings, K>).catch(props.report);
  };

  const serverAddressDraft = signal(appSettings().directAddress);
  const relayUrlDraft = signal(appSettings().relayUrl);
  const relayStatus = signal<RelayStatus | null>(null);
  const relayBusy = signal(false);
  const relayError = signal("");
  const relayPairCode = signal<{ code: string; expires_at?: string } | null>(null);
  const relayPairLink = signal<{ url: string; expires_at?: string } | null>(null);

  const loadRelay = async (): Promise<void> => {
    const conn = props.connection;
    if (!conn || !conn.id.startsWith("http")) { relayStatus.set(null); return; }
    relayBusy.set(true);
    relayError.set("");
    try {
      const status = await conn.request<RelayStatus>("/api/relay");
      relayStatus.set(status);
    } catch (cause) {
      relayError.set(messageOf(cause));
    } finally {
      relayBusy.set(false);
    }
  };

  const runRelayAction = async (path: "/api/relay/start" | "/api/relay/stop" | "/api/relay/reset-identity"): Promise<void> => {
    const conn = props.connection;
    if (!conn || !conn.id.startsWith("http")) return;
    relayBusy.set(true);
    relayError.set("");
    relayPairCode.set(null);
    relayPairLink.set(null);
    try {
      const status = await conn.request<RelayStatus>(path, "POST");
      relayStatus.set(status);
    } catch (cause) {
      relayError.set(messageOf(cause));
    } finally {
      relayBusy.set(false);
    }
  };

  const requestPairCode = async (): Promise<void> => {
    const conn = props.connection;
    if (!conn || !conn.id.startsWith("http")) return;
    relayBusy.set(true);
    relayError.set("");
    try {
      const res = await conn.request<{ code: string; expires_at?: string }>("/api/relay/code", "POST");
      relayPairCode.set(res);
    } catch (cause) {
      relayError.set(messageOf(cause));
    } finally {
      relayBusy.set(false);
    }
  };

  const requestPairLink = async (): Promise<void> => {
    const conn = props.connection;
    if (!conn || !conn.id.startsWith("http")) return;
    relayBusy.set(true);
    relayError.set("");
    try {
      const res = await conn.request<{ url: string; expires_at?: string }>("/api/relay/offer", "POST");
      relayPairLink.set(res);
    } catch (cause) {
      relayError.set(messageOf(cause));
    } finally {
      relayBusy.set(false);
    }
  };

  effect(() => {
    if (activePage() === "devices" && props.connection) {
      void loadRelay();
    }
  });

  const relayPhaseLabel = (phase: RelayStatus["phase"]): string => {
    switch (phase) {
      case "online": return t("relay.phaseOnline");
      case "connecting": return t("relay.phaseConnecting");
      case "error": return t("relay.phaseError");
      default: return t("relay.phaseOff");
    }
  };
  const relayPhaseDot = (phase: RelayStatus["phase"]): "connected" | "working" | "error" | "offline" => {
    switch (phase) {
      case "online": return "connected";
      case "connecting": return "working";
      case "error": return "error";
      default: return "offline";
    }
  };

  return (
    <Dialog testID="settings-modal" accessibilityLabel={t("shell.settings")} backdropClass={ui.modalBackdrop}
      animation={reduceMotion() ? "none" : "fade"} onOpenChange={({ open }) => { if (!open) props.onClose(); }}
      class={`${ui.modalSurface} self-center flex-row`} style={{ ...cardElevation(), width: Math.min(1025, windowSize().width - (narrow() ? 12 : 32)), height: Math.min(800, windowSize().height - (narrow() ? 16 : 48)), marginTop: Math.max(narrow() ? 8 : 24, (windowSize().height - 800) / 2) }}>
      <If when={!narrow() || !detailOpen()}><View style={{width: narrow() ? "100%" : 240}} class="bg-sidebar border-r border-border min-h-0">
        <View class="px-3 pt-3 pb-2 gap-2 border-b border-border/60">
          <View class="flex-row items-center justify-between gap-2">
            <Text class="text-base font-semibold text-sidebar-foreground">{t("shell.settings")}</Text>
            <If when={narrow()}><IconButton icon="x" label={t("shell.close")} press={props.onClose} /></If>
          </View>
          <Input
            class="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground focus:border-ring"
            value={query()}
            onChange={({ value }) => query.set(value)}
            placeholder={t("settings.search")}
            accessibilityLabel={t("settings.search")}
          />
        </View>

        <Scroll class="flex-1 min-h-0" contentClass="p-2">
          <Tabs
            orientation="vertical"
            accessibilityLabel={t("shell.settings")}
            class="gap-0.5"
            indicatorClass="inset-x-0 rounded-lg bg-card border border-border"
            indicatorStyle={{ boxShadow: [{ x: 0, y: 1, blur: 3, spread: 0, color: "rgba(0, 0, 0, 0.06)" }] }}
          >
            <Each of={visiblePages()} key={(page) => page.id}>
              {(page) => <View>
                <If when={!query() && (page().id === "agents" || page().id === "runtime")}><Text class="px-2.5 pt-4 pb-1 text-xs font-semibold text-muted-foreground">{page().id === "runtime" ? t("shell.connections") : t("workspace.agent")}</Text></If>
                <Tab
                  selected={!narrow() && activePage() === page().id}
                  accessibilityLabel={t(page().label)}
                  onPress={() => selectPage(page().id)}
                  class={`flex-row items-center gap-3 rounded-lg px-2.5 py-2 z-10 focus-visible:border-ring ${!narrow() && activePage() === page().id ? "" : "hover:bg-sidebar-accent/70"}`}
                >
                  <Icon name={page().icon} size={16} tone={!narrow() && activePage() === page().id ? "foreground" : "sidebarMuted"} />
                  <Text class={`flex-1 text-sm ${!narrow() && activePage() === page().id ? "font-semibold text-foreground" : "font-medium text-sidebar-foreground"}`}>{t(page().label)}</Text>
                  <If when={narrow()}><Icon name="chevronRight" size={14} tone="muted" /></If>
                </Tab>
              </View>}
            </Each>
          </Tabs>
          <If when={!visiblePages().length}><Text class="px-2.5 py-4 text-sm text-muted-foreground">{language() === "zh" ? "未找到匹配的设置。" : "No matching settings."}</Text></If>
        </Scroll>
      </View></If>
      <If when={!narrow() || detailOpen()}><View class="flex-1 min-w-0 min-h-0 bg-background">
        <View class="flex-row items-center gap-2 border-b border-border bg-card px-4 py-3">
          <If when={narrow()}><IconButton icon="arrowLeft" label={t("shell.settings")} press={() => detailOpen.set(false)} /></If>
          <Text class="flex-1 text-base font-semibold text-foreground">{t(NAV_PAGES.find(page => page.id === activePage())!.label)}</Text>
          <IconButton icon="x" label={t("shell.close")} press={props.onClose} />
        </View>
      <Scroll ref={ref => {body = ref;}} class="flex-1 min-h-0" contentClass={props.compact ? "p-3 gap-3" : "p-5 gap-4"}>
        {/* APPEARANCE PAGE */}
        <If when={activePage() === "appearance"}>
          <View class="gap-4 max-w-3xl">
            <View class={ui.group} style={cardElevation(false)}>
              <Text class={ui.note}>{t("appearance.help")}</Text>

              <SettingRow
                title={t("settings.themeMode")}
                control={
                  <SegmentedControl
                    label={t("settings.themeMode")}
                    value={themeMode()}
                    options={[
                      { id: "light", label: t("settings.modeLight"), icon: "sun" },
                      { id: "dark", label: t("settings.modeDark"), icon: "moon" },
                      { id: "system", label: t("settings.modeSystem"), icon: "laptop" },
                    ]}
                    change={(mode) => void chooseThemeMode(mode).catch(props.report)}
                  />
                }
              />

              <Text class={ui.sectionLabel}>{t("appearance.lightGroup")}</Text>
              <View class={ui.row}>
                <Each of={lightPresets}>
                  {(preset) => (
                    <ThemeTile
                      label={t(preset().label)}
                      detail={t(preset().detail)}
                      colors={[
                        preset().light.sidebar,
                        preset().light.background,
                        preset().light.card,
                        preset().light.primary,
                        preset().light.marker,
                      ]}
                      selected={appearance() === preset().id}
                      press={() => void chooseAppearance(preset().id).catch(props.report)}
                    />
                  )}
                </Each>
              </View>

              <Text class={ui.sectionLabel}>{t("appearance.darkGroup")}</Text>
              <View class={ui.row}>
                <Each of={darkPresets}>
                  {(preset) => (
                    <ThemeTile
                      label={t(preset().label)}
                      detail={t(preset().detail)}
                      colors={[
                        preset().dark.sidebar,
                        preset().dark.background,
                        preset().dark.card,
                        preset().dark.primary,
                        preset().dark.marker,
                      ]}
                      selected={appearance() === preset().id}
                      press={() => void chooseAppearance(preset().id).catch(props.report)}
                    />
                  )}
                </Each>
              </View>
            </View>

            <View class={ui.group} style={cardElevation(false)}>
              <Text class={ui.title}>{t("settings.language")}</Text>
              <View class={ui.row}>
                <Each of={languageOptions}>
                  {(option) => (
                    <Action
                      label={option() === "system" ? t("settings.system") : languages[option() as keyof typeof languages].name}
                      testID={`language-${option()}`}
                      tone={preference() === option() ? "chosen" : "secondary"}
                      selected={preference() === option()}
                      press={() => void chooseLanguage(option()).catch(props.report)}
                    />
                  )}
                </Each>
              </View>
            </View>
            <View class={ui.group} style={cardElevation(false)}>
              <Text class={ui.title}>{language() === "zh" ? "工作区列表" : "Workspace list"}</Text>

              <SettingRow
                title={t("settings.sidebarRows")}
                modified={appSettings().sidebarRows !== DEFAULT_APP_SETTINGS.sidebarRows}
                onReset={() => void resetSetting("sidebarRows").catch(props.report)}
                control={
                  <SegmentedControl
                    label={t("settings.sidebarRows")}
                    value={appSettings().sidebarRows}
                    options={[
                      { id: "one", label: t("settings.rowsOne") },
                      { id: "two", label: t("settings.rowsTwo") },
                    ]}
                    change={(v) => set("sidebarRows", v)}
                  />
                }
              />

              <SettingRow
                title={t("settings.sidebarFilter")}
                control={
                  <SettingSwitch
                    checked={appSettings().sidebarFilter}
                    label={t("settings.sidebarFilter")}
                    change={(v) => set("sidebarFilter", v)}
                  />
                }
              />

              <SettingRow
                title={t("settings.sidebarAgentTree")}
                control={
                  <SettingSwitch
                    checked={appSettings().sidebarAgentTree}
                    label={t("settings.sidebarAgentTree")}
                    change={(v) => set("sidebarAgentTree", v)}
                  />
                }
              />

              <SettingRow
                title={t("settings.size")}
                modified={appSettings().terminalFontSize !== DEFAULT_APP_SETTINGS.terminalFontSize}
                onReset={() => void resetSetting("terminalFontSize").catch(props.report)}
                control={
                  <StepperControl
                    value={appSettings().terminalFontSize}
                    min={10}
                    max={24}
                    format={(size) => t("settings.points", { size })}
                    onChange={(v) => set("terminalFontSize", v)}
                  />
                }
              />
            </View>
          </View>
        </If>

        {/* CHAT PAGE */}
        <If when={activePage() === "chat"}>
          <View class={`${ui.group} max-w-3xl`} style={cardElevation(false)}>
            <Text class={ui.title}>{t("settings.chat")}</Text>

            <SettingRow
              title={t("settings.defaultView")}
              control={
                <SegmentedControl
                  label={t("settings.defaultView")}
                  value={appSettings().defaultView}
                  options={[
                    { id: "auto", label: t("settings.viewAuto") },
                    { id: "chat", label: t("tool.chat") },
                    { id: "terminal", label: t("tool.terminal") },
                  ]}
                  change={(v) => set("defaultView", v)}
                />
              }
            />

            <SettingRow
              title={t("settings.chatSize")}
              modified={appSettings().chatFontSize !== DEFAULT_APP_SETTINGS.chatFontSize}
              onReset={() => void resetSetting("chatFontSize").catch(props.report)}
              control={
                <StepperControl
                  value={appSettings().chatFontSize}
                  min={11}
                  max={24}
                  format={(size) => t("settings.points", { size })}
                  onChange={(v) => set("chatFontSize", v)}
                />
              }
            />

            <SettingRow
              title={t("settings.chatWidth")}
              control={
                <SegmentedControl
                  label={t("settings.chatWidth")}
                  value={appSettings().chatWidth}
                  options={[
                    { id: "narrow", label: t("settings.widthNarrow") },
                    { id: "default", label: t("settings.widthDefault") },
                    { id: "wide", label: t("settings.widthWide") },
                    { id: "full", label: t("settings.widthFull") },
                  ]}
                  change={(v) => set("chatWidth", v)}
                />
              }
            />

            <SettingRow
              title={t("settings.showThinking")}
              control={<SettingSwitch checked={appSettings().showThinking} label={t("settings.showThinking")} change={(v) => set("showThinking", v)} />}
            />

            <SettingRow
              title={t("settings.foldWork")}
              control={<SettingSwitch checked={appSettings().foldWork} label={t("settings.foldWork")} change={(v) => set("foldWork", v)} />}
            />

            <SettingRow
              title={t("settings.enterSends")}
              control={<SettingSwitch checked={appSettings().enterSends} label={t("settings.enterSends")} change={(v) => set("enterSends", v)} />}
            />

            <SettingRow
              title={t("settings.quickReplies")}
              control={<SettingSwitch checked={appSettings().showQuickReplies} label={t("settings.quickReplies")} change={(v) => set("showQuickReplies", v)} />}
            />

            <SettingRow title={t("settings.fileOpen")} control={<SegmentedControl label={t("settings.fileOpen")}
              value={appSettings().fileOpen} change={v => set("fileOpen", v)} options={[
                { id: "panel", label: t("settings.filePanel") }, { id: "popup", label: t("settings.filePopup") },
              ]} />} />

            <SettingRow
              title={t("settings.diffStyle")}
              control={
                <SegmentedControl
                  label={t("settings.diffStyle")}
                  value={appSettings().diffStyle}
                  options={[
                    { id: "unified", label: t("settings.diffUnified") },
                    { id: "split", label: t("settings.diffSplit") },
                  ]}
                  change={(v) => set("diffStyle", v)}
                />
              }
            />

            <SettingRow
              title={t("settings.wrapCode")}
              control={<SettingSwitch checked={appSettings().wrapCode} label={t("settings.wrapCode")} change={(v) => set("wrapCode", v)} />}
            />
          </View>
        </If>

        {/* TERMINAL PAGE */}
        <If when={activePage() === "terminal"}>
          <View class={`${ui.group} max-w-3xl`} style={cardElevation(false)}>
            <Text class={ui.title}>{t("settings.terminal")}</Text>

            <SettingRow
              title={t("settings.size")}
              modified={appSettings().terminalFontSize !== DEFAULT_APP_SETTINGS.terminalFontSize}
              onReset={() => void resetSetting("terminalFontSize").catch(props.report)}
              control={
                <StepperControl
                  value={appSettings().terminalFontSize}
                  min={10}
                  max={24}
                  format={(size) => t("settings.points", { size })}
                  onChange={(v) => set("terminalFontSize", v)}
                />
              }
            />

            <SettingRow title={t("settings.terminalLigatures")} description={t("settings.terminalLigaturesHelp")}
              control={<SettingSwitch checked={appSettings().terminalLigatures} label={t("settings.terminalLigatures")} change={value => set("terminalLigatures", value)}/>} />
            <Text class={ui.note}>{t("settings.terminalHelp")}</Text>
          </View>
        </If>

        {/* SHORTCUTS PAGE */}
        <If when={activePage() === "shortcuts"}>
          <View class={`${ui.group} max-w-3xl`} style={cardElevation(false)}>
            <View class="flex-row items-center justify-between gap-2">
              <Text class={ui.title}>{t("settings.shortcuts")}</Text>
              <Action
                icon="rotateCcw"
                tone="quiet"
                label={t("shortcut.resetAll")}
                disabled={!Object.keys(appSettings().shortcutOverrides).length}
                press={() => void resetSetting("shortcutOverrides").catch(props.report)}
              />
            </View>
            <Each of={SHORTCUT_DEFINITIONS} key={(item) => item.id}>
              {(item) => (
                <View class="gap-2 py-2 border-b border-border/50">
                  <View class="flex-row items-center justify-between gap-2">
                    <Text class="flex-1 text-sm text-foreground">{t(item().labelKey)}</Text>
                    <Button class="rounded-md border border-border bg-secondary hover:bg-accent px-2 py-1" accessibilityLabel={`${t(item().labelKey)} · ${keymap.label(shortcutFor(item().id))}`}
                      onPress={() => { binding.set(shortcutFor(item().id)); bindingError.set(""); editingShortcut.set(item().id); }}>
                      <Text class="text-xs font-mono font-semibold text-foreground">{keymap.label(shortcutFor(item().id))}</Text>
                    </Button>
                  </View>
                  <If when={editingShortcut() === item().id}><View class="gap-1.5">
                    <Input autoFocus selectTextOnFocus autoCapitalize="none" autoCorrect={false} class={`${ui.field} font-mono`} value={binding()} accessibilityLabel={t(item().labelKey)}
                      onChange={({value}) => { binding.set(value); bindingError.set(""); }} onSubmit={() => saveShortcut(item().id)} />
                    <If when={!!bindingError()}><Text class="text-xs text-destructive">{bindingError()}</Text></If>
                    <View class={ui.row}><Action label={language() === "zh" ? "保存快捷键" : "Save shortcut"} disabled={!binding().trim()} press={() => saveShortcut(item().id)} />
                      <Action label={t("shell.cancel")} tone="quiet" press={() => editingShortcut.set(null)} /></View>
                  </View></If>
                </View>
              )}
            </Each>
          </View>
        </If>

        {/* AGENTS & MODELS PAGE */}
        <If when={activePage() === "agents"}>
          <View class="gap-4 max-w-3xl">
            <View class={ui.group} style={cardElevation(false)}>
              <Text class={ui.title}>{t("settings.installedAgents")}</Text>
              <If when={!props.agents.some(agent => agent.installed !== false)}>
                <Text class={ui.note}>{language() === "zh" ? "当前电脑尚未报告可启动的 Agent。" : "No launchable agents reported by this PC."}</Text>
              </If>
              <View class={ui.row}>
                <Each of={props.agents.filter(agent => agent.installed !== false)} key={(agent) => agent.kind}>
                  {(agent) => (
                    <View class="flex-row items-center gap-1.5 rounded-lg border border-border bg-secondary/60 px-2.5 py-1.5">
                      <Icon name="bot" size={13} tone="primary" />
                      <Text class="text-xs font-medium text-foreground">{agent().label}</Text>
                    </View>
                  )}
                </Each>
              </View>
            </View>

            <If when={props.agents.some(agent => agent.kind === "claude" && agent.installed !== false)}>
            <View class={ui.group} style={cardElevation(false)}>
              <Text class={ui.title}>{t("settings.claudeDefaults")}</Text>
              <SettingRow
                title={t("settings.permissionMode")}
                control={
                  <SegmentedControl
                    label={t("settings.permissionMode")}
                    value={appSettings().claudeLaunchMode}
                    options={[
                      { id: "default", label: "Default" },
                      { id: "plan", label: "Plan" },
                      { id: "acceptEdits", label: "Accept edits" },
                    ]}
                    change={(v) => set("claudeLaunchMode", v)}
                  />
                }
              />
              <View class="gap-1.5">
                <Text class={ui.label}>{t("settings.defaultModel")}</Text>
                <Input
                  class={ui.field}
                  value={appSettings().claudeLaunchModel}
                  autoCapitalize="none" autoCorrect={false}
                  accessibilityLabel={t("settings.defaultModel")}
                  onChange={({ value }) => set("claudeLaunchModel", value)}
                />
              </View>
            </View>
            </If>

            <If when={props.agents.some(agent => agent.kind === "codex" && agent.installed !== false)}>
            <View class={ui.group} style={cardElevation(false)}>
              <Text class={ui.title}>{t("settings.codexDefaults")}</Text>
              <SettingRow
                title={t("settings.permissionMode")}
                control={
                  <SegmentedControl
                    label={t("settings.permissionMode")}
                    value={appSettings().codexLaunchMode}
                    options={[
                      { id: "default", label: "Default" },
                      { id: "workspace-write", label: "Workspace" },
                      { id: "full-auto", label: "Full auto" },
                    ]}
                    change={(v) => set("codexLaunchMode", v)}
                  />
                }
              />
              <View class="gap-1.5">
                <Text class={ui.label}>{t("settings.defaultModel")}</Text>
                <Input
                  class={ui.field}
                  value={appSettings().codexLaunchModel}
                  autoCapitalize="none" autoCorrect={false}
                  accessibilityLabel={t("settings.defaultModel")}
                  onChange={({ value }) => set("codexLaunchModel", value)}
                />
              </View>
            </View>
            </If>
          </View>
        </If>

        {/* RUNTIME PAGE */}
        <If when={activePage() === "runtime"}>
          <View class="gap-4 max-w-3xl">
            <View class={ui.group} style={cardElevation(false)}>
              <Text class={ui.title}>{t("settings.startupMode")}</Text>
              <SettingRow
                title={t("settings.startupMode")}
                description={t("settings.startupModeHelp")}
                modified={appSettings().connectionMode !== DEFAULT_APP_SETTINGS.connectionMode}
                onReset={() => void resetSetting("connectionMode").catch(props.report)}
                control={
                  <SegmentedControl
                    label={t("settings.startupMode")}
                    value={appSettings().connectionMode}
                    options={[
                      { id: "private", label: t("settings.startupPrivate"), icon: "monitor" },
                      { id: "direct", label: t("settings.startupDirect"), icon: "server" },
                    ]}
                    change={(v) => set("connectionMode", v)}
                  />
                }
              />
              <If when={appSettings().connectionMode === "direct"}>
                <View class="gap-2 pt-1">
                  <Text class={ui.label}>{t("settings.serverAddress")}</Text>
                  <Input
                    class={ui.field}
                    value={serverAddressDraft()}
                    autoCapitalize="none" autoCorrect={false}
                    accessibilityLabel={t("settings.serverAddress")}
                    onChange={({ value }) => serverAddressDraft.set(value)}
                    onSubmit={() => {
                      const next = serverAddressDraft().trim();
                      if (!next) return;
                      set("directAddress", next);
                      props.onConnectDirect(next);
                    }}
                  />
                  <View class={ui.row}>
                    <Action
                      tone="primary"
                      label={t("pair.connect")}
                      disabled={props.working || !serverAddressDraft().trim()}
                      press={() => {
                        const next = serverAddressDraft().trim();
                        if (!next) return;
                        set("directAddress", next);
                        props.onConnectDirect(next);
                      }}
                    />
                  </View>
                </View>
              </If>
            </View>

            <View class={ui.group} style={cardElevation(false)}>
              <Text class={ui.title}>{t("local.name")}</Text>
              <Text class={ui.note}>{show(props.localStatus)}</Text>
              <Text class={ui.body}>{t("local.help")}</Text>
              <View class="rounded-lg border border-border bg-secondary/50 p-3 gap-1">
                <Text class="text-xs font-mono text-foreground">
                  {props.hostInfo.hostname} · {props.hostInfo.os}/{props.hostInfo.arch} ({props.hostInfo.target})
                </Text>
                <If when={Boolean(props.hostInfo.activeOrigin)}>
                  <Text class="text-xs font-mono text-muted-foreground">{props.hostInfo.activeOrigin}</Text>
                </If>
              </View>
              <View class={ui.row}>
                <Action label={t("local.open")} disabled={props.working} press={() => props.onOpenLocal(false)} />
                <Action tone="quiet" label={t("local.restart")} disabled={props.working} press={() => props.onOpenLocal(true)} />
              </View>
            </View>
          </View>
        </If>

        {/* DEVICES & RELAY PAGE */}
        <If when={activePage() === "devices"}>
          <View class="gap-4 max-w-3xl">
            <View class={ui.group} style={cardElevation(false)}>
              <View class="flex-row items-center justify-between gap-2">
                <View class="flex-row items-center gap-2">
                  <Icon name="laptop" size={16} tone="muted" />
                  <Text class={ui.title}>{t("settings.relay")}</Text>
                </View>
                <If when={Boolean(props.connection && props.connection.id.startsWith("http"))}>
                  <IconButton icon="refresh" label={t("shell.refresh")} disabled={relayBusy()} press={() => void loadRelay()} />
                </If>
              </View>
              <Text class={ui.note}>{t("settings.relayHelp")}</Text>

              <If when={!props.connection || !props.connection.id.startsWith("http")}>
                <Text class={ui.body}>{t("relay.needConnection")}</Text>
                <View class={ui.row}>
                  <Action icon="server" tone="primary" label={t("shell.connectPC")} press={props.onOpenConnections} />
                </View>
              </If>

              <If when={Boolean(props.connection && props.connection.id.startsWith("http"))}>
                <View class="gap-2">
                  <Text class={ui.label}>{t("relay.url")}</Text>
                  <Input
                    class={ui.field}
                    value={relayUrlDraft()}
                    autoCapitalize="none" autoCorrect={false}
                    accessibilityLabel={t("relay.url")}
                    placeholder="wss://relay.ovis.sh"
                    onChange={({ value }) => { relayUrlDraft.set(value); set("relayUrl", value); }}
                  />
                </View>

                <If when={relayStatus() !== null}>
                  <View class="rounded-lg border border-border bg-secondary/50 p-3 gap-1.5">
                    <View class="flex-row items-center gap-2">
                      <StatusDot status={relayPhaseDot(relayStatus()!.phase)} size={8} pulse={relayStatus()!.phase === "connecting"} />
                      <Text class="text-xs font-semibold text-foreground">{t("relay.status")}: {relayPhaseLabel(relayStatus()!.phase)}</Text>
                      <Text class="text-xs text-muted-foreground">· {t("relay.sessions", { count: relayStatus()!.sessions })}</Text>
                    </View>
                    <Text class="text-xs font-mono text-muted-foreground">{relayStatus()!.relay}</Text>
                    <If when={Boolean(relayStatus()!.server_id)}>
                      <Text class="text-xs font-mono text-muted-foreground">{t("relay.serverId")}: {relayStatus()!.server_id}</Text>
                    </If>
                    <If when={Boolean(relayStatus()!.error)}>
                      <Text class="text-xs text-destructive">{relayStatus()!.error}</Text>
                    </If>
                  </View>

                  <View class={ui.row}>
                    <If when={relayStatus()!.phase === "off" || relayStatus()!.phase === "error"}>
                      <Action tone="primary" label={t("relay.start")} disabled={relayBusy() || relayStatus()!.blocked !== null} press={() => void runRelayAction("/api/relay/start")} />
                    </If>
                    <If when={relayStatus()!.phase === "online" || relayStatus()!.phase === "connecting"}>
                      <Action tone="quiet" label={t("relay.stop")} disabled={relayBusy()} press={() => void runRelayAction("/api/relay/stop")} />
                    </If>
                    <If when={relayStatus()!.phase === "online"}>
                      <Action tone="primary" label={t("relay.pairCode")} disabled={relayBusy()} press={() => void requestPairCode()} />
                      <Action tone="quiet" label={t("relay.pairLink")} disabled={relayBusy()} press={() => void requestPairLink()} />
                    </If>
                  </View>

                  <If when={relayPairCode() !== null}>
                    <View class="rounded-lg border border-border bg-card p-3 gap-1.5">
                      <Text class={ui.note}>{t("relay.codeReady")}</Text>
                      <Text class="font-mono text-lg font-semibold text-foreground" style={{ userSelect: "text" }}>{relayPairCode()!.code}</Text>
                    </View>
                  </If>

                  <If when={relayPairLink() !== null}>
                    <View class="rounded-lg border border-border bg-card p-3 gap-1.5">
                      <Text class={ui.note}>{t("relay.linkReady")}</Text>
                      <Text class="font-mono text-xs text-foreground" style={{ userSelect: "text" }}>{relayPairLink()!.url}</Text>
                    </View>
                  </If>

                  <View class="pt-1">
                    <Action tone="danger" label={t("relay.resetIdentity")} disabled={relayBusy()} press={() => void runRelayAction("/api/relay/reset-identity")} />
                  </View>
                </If>

                <If when={relayError() !== ""}>
                  <Notice error text={relayError()} onDismiss={() => relayError.set("")} />
                </If>
              </If>
            </View>

            <View class={ui.group} style={cardElevation(false)}>
              <Text class={ui.title}>{t("settings.security")}</Text>
              <Text class={ui.body}>{t("settings.securityHelp")}</Text>
            </View>
          </View>
        </If>

        {/* ABOUT PAGE */}
        <If when={activePage() === "about"}>
          <View class={`${ui.group} max-w-3xl`} style={cardElevation(false)}>
            <Text class={ui.title}>Ovis NSH</Text>
            <Text class={ui.body}>{t("settings.aboutSummary")}</Text>
            <View class="rounded-lg border border-border bg-secondary/50 p-3 gap-1">
              <Text class="text-xs font-semibold text-foreground">{t("settings.hostPlatform")}</Text>
              <Text class="text-xs font-mono text-muted-foreground">
                {props.hostInfo.hostname} · {props.hostInfo.os} ({props.hostInfo.arch})
              </Text>
            </View>
          </View>
        </If>
      </Scroll>
      </View></If>
    </Dialog>
  );
}
