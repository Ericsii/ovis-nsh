import { cleanup, computed, effect, reduceMotion, Scroll, signal, Storage, Text, View, windowSize } from "nsh";
import { Button, Dialog, Input, Select } from "nsh/base";
import type { AgentKind } from "../vendor/ovis/shared/agents.ts";
import type { DirectoryListing } from "../vendor/ovis/shared/directories.ts";
import { MAX_LABEL_CHARS } from "../vendor/ovis/shared/labels.ts";
import { MAX_FIRST_MESSAGE_CHARS, MODEL_NAME } from "../vendor/ovis/shared/launch-rules.ts";
import { machinePath, messageOf, type Connection } from "./client.ts";
import { Action, cardElevation, FieldLabel, IconButton, Notice, ui } from "./Atlas.tsx";
import { Icon } from "./Icons.tsx";
import { language, t } from "./i18n.ts";
import { appSettings } from "./settings.ts";

export interface NewSessionModalProps {
  readonly mode: "workspace" | "tab";
  readonly workspaceId?: string | null;
  readonly workspaceLabel?: string;
  readonly machineName: string;
  readonly machineId: string;
  readonly defaultFolder?: string;
  readonly connection: Connection | null;
  readonly agents: readonly AgentKind[];
  readonly canManage: boolean;
  readonly working: boolean;
  readonly error?: string;
  readonly report: (error: unknown) => void;
  readonly onSubmit: (payload: {
    mode: "workspace" | "tab";
    workspaceId?: string;
    label: string;
    cwd?: string;
    agentKind?: string;
    agentArgs?: string[];
    firstMessage?: string;
  }) => Promise<boolean>;
  readonly onCancel: () => void;
}

const copy = (en: string, zh: string) => language() === "zh" ? zh : en;
const childPath = (parent: string, child: string) => `${parent.replace(/[\\/]$/, "")}${parent.includes("\\") ? "\\" : "/"}${child}`;

export function NewSessionModal(props: NewSessionModalProps) {
  const name = signal("");
  const folder = signal(props.defaultFolder ?? "");
  const selectedAgent = signal("");
  const prompt = signal("");
  const model = signal("");
  const permission = signal("default");
  const browsing = signal(false);
  const listing = signal<DirectoryListing | null>(null);
  const reading = signal(false);
  const directoryError = signal("");
  const starting = signal(false);
  const recent = signal<string[]>([]);
  const recentKey = () => `ovis:recent-folders:${JSON.stringify([props.connection?.id, props.machineId])}`;
  let dirRevision = 0, present = true;
  cleanup(() => { present = false; ++dirRevision; });
  effect(() => {
    const key = recentKey();
    recent.set([]);
    void Storage.getItem(key).then(raw => {
      if (!raw || !present || recentKey() !== key) return;
      const value: unknown = JSON.parse(raw);
      if (Array.isArray(value)) recent.set(value.filter((s): s is string => typeof s === "string").slice(0, 10));
    }).catch(props.report);
  });
  const items = computed(() => [
    { value: "", title: t("workspace.shellOnly") },
    ...props.agents.filter(a => a.installed !== false).map(a => ({ value: a.kind, title: a.label })),
  ]);
  const pickAgent = (kind: string) => {
    const settings = appSettings();
    selectedAgent.set(kind);
    model.set(kind === "claude" ? settings.claudeLaunchModel : kind === "codex" ? settings.codexLaunchModel : "");
    permission.set(kind === "claude" ? settings.claudeLaunchMode : kind === "codex" ? settings.codexLaunchMode : "default");
  };
  const launchOptions = () => selectedAgent() === "claude" || selectedAgent() === "codex";
  const badModel = () => launchOptions() && model().trim() !== "" && !MODEL_NAME.test(model().trim());
  const locked = () => starting() || props.working;
  const ready = () => props.connection !== null && props.canManage && !locked() && !reading() && !badModel()
    && items().some(item => item.value === selectedAgent()) && (props.mode !== "tab" || !!props.workspaceId);
  const chooseFolder = (path: string) => { ++dirRevision; folder.set(path); browsing.set(false); reading.set(false); directoryError.set(""); };
  const loadDir = async (path: string) => {
    const connection = props.connection, machine = props.machineId, ticket = ++dirRevision;
    if (!connection) return;
    reading.set(true); directoryError.set("");
    try {
      const value = await connection.request<DirectoryListing>(machinePath(machine, `workspace/directories?${new URLSearchParams({ path: path || "~" })}`));
      if (ticket !== dirRevision || connection !== props.connection || machine !== props.machineId) return;
      listing.set(value); folder.set(value.path);
    } catch (cause) { if (ticket === dirRevision) directoryError.set(messageOf(cause)); }
    finally { if (ticket === dirRevision) reading.set(false); }
  };
  const submit = async () => {
    if (!ready()) return;
    const kind = selectedAgent(), cwd = folder().trim(), key = recentKey(), args: string[] = [];
    if (kind === "claude" && permission() !== "default") args.push("--permission-mode", permission());
    if (kind === "codex" && permission() !== "default") {
      if (permission() === "full-auto") args.push("--full-auto");
      else args.push("--sandbox", permission(), "--ask-for-approval", "on-request");
    }
    if (launchOptions() && model().trim()) args.push("--model", model().trim());
    starting.set(true);
    try {
      const ok = await props.onSubmit({
        mode: props.mode, label: name().trim(),
        ...(props.mode === "tab" && props.workspaceId ? { workspaceId: props.workspaceId } : {}),
        ...(cwd ? { cwd } : {}),
        ...(kind ? { agentKind: kind } : {}),
        ...(args.length ? { agentArgs: args } : {}),
        ...(kind && prompt().trim() ? { firstMessage: prompt() } : {}),
      });
      if (ok) {
        if (props.mode === "workspace" && cwd) void Storage.setItem(key, JSON.stringify([cwd, ...recent().filter(p => p !== cwd)].slice(0, 10))).catch(props.report);
        if (present) props.onCancel();
      }
    } catch (cause) { props.report(cause); }
    finally { if (present) starting.set(false); }
  };
  const title = computed(() => props.mode === "workspace" ? `${t("shell.newWorkspace")} · ${props.machineName}` : `${t("workspace.newTab")} · ${props.workspaceLabel || props.machineName}`);
  const chooser = "flex-row items-center gap-2 rounded-lg border border-border bg-card px-3 py-2";
  const menu = "rounded-lg border border-border bg-card p-1";
  const menuItem = "rounded-md px-3 py-2 text-sm text-foreground hover:bg-secondary focus:bg-secondary selected:bg-accent";
  const permissionItems = computed(() => {
    const choices: [string, string][] = selectedAgent() === "claude"
      ? [["default", copy("Agent default", "Agent 默认设置")], ["plan", copy("Plan", "计划模式")], ["acceptEdits", copy("Accept edits", "接受编辑")], ["bypassPermissions", copy("Bypass permissions", "跳过权限检查")]]
      : [["default", copy("Agent default", "Agent 默认设置")], ["read-only", t("shell.readOnly")], ["workspace-write", copy("Workspace write", "可写工作区")], ["full-auto", copy("Full auto", "全自动")]];
    return choices.map(([value, title]) => ({value, title}));
  });
  return (
    <Dialog testID="new-session-modal" accessibilityLabel={title()} animation={reduceMotion() ? "none" : "fade"}
      closeOnEscape={!locked()} closeOnBackdropPress={!locked()} closeOnSwipe={!locked()} onOpenChange={({ open }) => { if (!open) props.onCancel(); }}
      class={`${ui.modalSurface} self-center`} backdropClass={ui.modalBackdrop}
      style={{ ...cardElevation(), width: Math.min(480, windowSize().width - 24), marginTop: Math.min(80, windowSize().height * 0.07) }}>
      <View class="flex-row items-center justify-between gap-2 bg-card px-4 py-3 border-b border-border">
        <Text class="flex-1 text-base font-semibold text-foreground" style={{ numberOfLines: 1 }}>{title()}</Text>
        <IconButton icon="x" label={t("shell.close")} disabled={locked()} press={props.onCancel} />
      </View>
      <Scroll style={{ maxHeight: Math.max(72, windowSize().height * 0.86 - 108) }} contentClass="bg-card px-4 py-4 gap-4">
        <View class="gap-1.5"><FieldLabel text={t("workspace.agent")} />
          <Select accessibilityLabel={t("workspace.agent")} items={items()} value={selectedAgent()} disabled={locked()}
            onChange={({value}) => pickAgent(value ?? "")} popupClass={menu} itemClass={menuItem}
            trigger={<View class={chooser}><Icon name={selectedAgent() ? "bot" : "terminal"} size={16}/><Text class="flex-1 text-sm text-foreground">{items().find(a => a.value === selectedAgent())?.title}</Text><Icon name="chevronDown" size={14} tone="muted"/></View>} />
        </View>
        <View class="gap-1.5"><FieldLabel text={t("file.directory")} />
          <If when={props.mode === "workspace"} else={<View class={chooser}><Icon name="folderOpen" size={15} tone="muted"/><Text class="flex-1 font-mono text-xs text-muted-foreground">{folder() || t("workspace.defaultFolder")}</Text></View>}>
            <View class="flex-row items-center gap-2">
              <Input class={`${ui.field} flex-1 font-mono`} value={folder()} readonly={locked()} autoCapitalize="none" autoCorrect={false} placeholder="~/projects/app" accessibilityLabel={t("workspace.folderLabel")} onChange={({value}) => chooseFolder(value)} />
              <Action icon="folderOpen" label={t("tool.browse")} disabled={locked()} press={() => { if (browsing()) chooseFolder(folder()); else { browsing.set(true); listing.set(null); void loadDir(folder()); } }} />
            </View>
            <If when={browsing()}>
              <View class="rounded-lg border border-border bg-background overflow-hidden">
                <View class="flex-row items-center gap-2 border-b border-border px-2 py-1"><IconButton icon="cornerLeftUp" label={t("file.parent")} disabled={!listing()?.parent || reading()} press={() => void loadDir(listing()!.parent!)} /><Text class="flex-1 text-xs font-mono text-foreground" style={{numberOfLines:1}}>{listing()?.path ?? folder()}</Text><IconButton icon="check" label={copy("Use this folder", "使用此文件夹")} disabled={!listing() || reading()} press={() => chooseFolder(listing()!.path)} /></View>
                <If when={reading()}><Text class="px-3 py-2 text-xs text-muted-foreground">{copy("Loading folders…", "正在读取文件夹…")}</Text></If>
                <If when={!!directoryError()}><Notice text={directoryError()} error /></If>
                <Scroll class="max-h-36" contentClass="p-1">
                  <Each of={listing()?.directories ?? []} key={s => s}>{dir => <Button disabled={reading()} class="flex-row items-center gap-2 rounded-md px-2 py-1.5 hover:bg-secondary" onPress={() => void loadDir(childPath(listing()!.path, dir()))}><Icon name="folder" size={14} tone="muted"/><Text class="flex-1 text-xs text-foreground">{dir()}</Text></Button>}</Each>
                  <If when={!!listing() && !reading() && !listing()?.directories.length}><Text class="px-2 py-2 text-xs text-muted-foreground">{copy("No subfolders", "没有子文件夹")}</Text></If>
                  <If when={listing()?.truncated}><Text class={ui.note}>{t("file.truncated")}</Text></If>
                </Scroll>
              </View>
            </If>
            <If when={recent().length > 0}><FieldLabel text={t("workspace.recentFolders")}/><Scroll horizontal class="max-h-10" contentClass="flex-row gap-2"><Each of={recent()} key={s=>s}>{path => <Button class="flex-row items-center gap-1 max-w-48 rounded-full border border-border px-2 py-1 hover:bg-secondary" disabled={locked()} accessibilityLabel={path()} onPress={() => chooseFolder(path())}><Icon name="folder" size={13} tone="muted"/><Text class="text-xs text-foreground shrink" style={{numberOfLines:1}}>{path().split(/[\\/]/).filter(Boolean).pop() || path()}</Text></Button>}</Each></Scroll></If>
          </If>
        </View>
        <View class="gap-1.5">
          <FieldLabel text={props.mode === "tab" ? copy("Tab name (optional)", "标签页名称（可选）") : copy("Optional workspace label", "工作区名称（可选）")} />
          <Input class={ui.field} value={name()} maxLength={MAX_LABEL_CHARS} readonly={locked()} onChange={({value}) => name.set(value)}
            onSubmit={() => void submit()} placeholder={t("workspace.nameOptional")} accessibilityLabel={props.mode === "workspace" ? t("workspace.name") : t("workspace.nameOptional")} />
        </View>
        <If when={launchOptions()}>
          <View class="gap-1.5">
            <FieldLabel text={t("settings.permissionMode")}/>
            <Select accessibilityLabel={t("settings.permissionMode")} disabled={locked()} items={permissionItems()} value={permission()}
              onChange={({value})=>permission.set(value ?? "default")} popupClass={menu} itemClass={menuItem}
              trigger={<View class={chooser}>
                <Text class="text-sm flex-1 text-foreground">{permissionItems().find(option => option.value === permission())?.title}</Text>
                <Icon name="chevronDown" size={14} tone="muted"/>
              </View>} />
          </View>
          <View class="gap-1.5">
            <FieldLabel text={t("settings.defaultModel")}/>
            <Input class={ui.field} value={model()} readonly={locked()} autoCapitalize="none" autoCorrect={false}
              accessibilityLabel={t("settings.defaultModel")} onChange={({value})=>model.set(value)} />
            <If when={badModel()}><Text class="text-xs text-destructive">{copy("Enter one model name without spaces.", "请输入不含空格的模型名称。")}</Text></If>
          </View>
        </If>
        <If when={selectedAgent() !== ""}>
          <View class="gap-1.5">
            <FieldLabel text={t("workspace.firstMessage")} />
            <Input class={`${ui.field} min-h-20`} multiline maxLength={MAX_FIRST_MESSAGE_CHARS} readonly={locked()} value={prompt()}
              onChange={({value})=>prompt.set(value)} accessibilityLabel={t("workspace.firstMessage")} />
            <Text class={ui.note}>{t("workspace.firstMessageHint")}</Text>
          </View>
        </If>
        <If when={!!props.error}><Notice error text={props.error ?? ""}/></If>
      </Scroll>
      <View class="flex-row items-center justify-end gap-2 px-4 py-3 border-t border-border bg-card">
        <Action tone="quiet" label={t("shell.cancel")} disabled={locked()} press={props.onCancel}/>
        <Action tone="primary" label={locked() ? copy("Starting…", "正在启动…") : props.mode === "tab" ? t("workspace.createTab") : t("workspace.create")}
          disabled={!ready()} press={() => void submit()}/>
      </View>
    </Dialog>
  );
}
