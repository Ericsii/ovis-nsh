import { cleanup, computed, effect, keymap, Scroll, signal, Storage, Text, untracked, View, type InputRef, type ScrollRef, type ViewRef } from "nsh";
import { Button, Input, TextView } from "nsh/base";
import type { Connection, PageCache } from "./client.ts";
import { machinePath, messageOf, StaleRevisionError } from "./client.ts";
import type { ConversationResponse, InteractivePrompt, PromptAnswer, SessionSnapshot } from "../vendor/ovis/shared/protocol.ts";
import type { DirectoryListing } from "../vendor/ovis/shared/directories.ts";
import type { EditableText, TextSaved } from "../vendor/ovis/shared/files.ts";

import { TranscriptFeed, type Transcript } from "./transcript.ts";
import { AppError, show, t, type Copy } from "./i18n.ts";
import { Action, FieldLabel, Notice, ui } from "./Atlas.tsx";

export interface PaneToolsProps {
  connection: Connection | null;
  machine: string;
  pane: SessionSnapshot["panes"][number] | undefined;
  readOnly: boolean;
  active: "chat" | "files" | "prompt" | null;
  revision: number;
  visible?: boolean;
  report(error: unknown): void;
  clearError(): void;
  close(): void;
}

/** Bind field navigation only while this prompt is actually on screen. Plain Return stays a newline. */
function CustomAnswerDock(p: { value: string; disabled: boolean; visible: boolean; change(value: string): void; submit(): void }) {
  let field: InputRef | undefined, submit: ViewRef | undefined;
  const inField = signal(false), onSubmit = signal(false);
  const enabled = computed(() => !p.disabled && Boolean(p.value.trim()));
  const focusKey = "alt+shift+a";
  effect(() => { if (p.visible) cleanup(keymap.bind(focusKey, () => field?.focus(), {when:"always"})); });
  effect(() => {
    if (!p.visible || !inField() || !enabled()) return;
    cleanup(keymap.bind("tab", () => submit?.focus(), {when:"always", forFocus:true, overFocused:true}));
    cleanup(keymap.bind("mod+enter", () => p.submit(), {when:"always", forFocus:true, overFocused:true}));
  });
  effect(() => { if (p.visible && onSubmit()) cleanup(keymap.bind("shift+tab", () => field?.focus(), {forFocus:true, overFocused:true})); });
  return <View class="px-4 py-2 gap-1 bg-muted border-t border-border"><View class="flex-row items-center justify-between gap-2"><FieldLabel text={t("prompt.custom")}/><Text class={ui.note}>{t("prompt.shortcuts", {focus:keymap.label(focusKey), submit:keymap.label("mod+enter")})}</Text></View><View class="flex-row items-center gap-2">
    <Input ref={ref => {field=ref;}} onFocus={() => inField.set(true)} onBlur={() => inField.set(false)} class={`${ui.field} flex-1 max-h-20`} multiline value={p.value} onChange={({value}) => p.change(value)} accessibilityLabel={t("prompt.answerLabel")} accessibilityHint={t("prompt.hint")}/>
    <View ref={ref => {submit=ref;}} focusable role="button" accessibilityLabel={t("prompt.submitCustom")} disabled={!enabled()} onFocus={() => onSubmit.set(true)} onBlur={() => onSubmit.set(false)} onPress={p.submit} class="rounded-md border border-border bg-card px-3 py-2 hover:bg-secondary focus:border-ring focus:bg-accent disabled:opacity-45"><Text class="text-sm font-medium text-foreground">{t("prompt.submitCustom")}</Text></View>
  </View></View>;
}

/** Native transcript, explicit prompt answers, and revision-checked file editing. */
export function PaneTools(props: PaneToolsProps) {
  const conversation = signal<Transcript | null>(null);
  const chatIssue = signal<Copy>("");
  const prompt = signal<InteractivePrompt | null>(null);
  const custom = signal("");
  const checks = signal<number[]>([]);
  const busy = signal(false);
  const listing = signal<DirectoryListing | null>(null);
  const folder = signal("");
  const file = signal<EditableText | null>(null);
  const text = signal("");
  const notice = signal<Copy>("");
  const fileIssue = signal<Copy>("");
  const stale = signal(false);
  const confirmingReplacement = signal(false);
  const replacing = signal(false);
  const tight = signal(false);
  const showDirectory = signal(true);
  const draftKey = (path: string): string => `ovis:file-draft:${JSON.stringify([props.connection?.id, props.machine, path])}`;
  let fileRequest = 0;
  let request = 0;
  let active = true;
  cleanup(() => { active = false; ++request; });
  const dirty = computed(() => file() !== null && text() !== file()!.text);
  const scope = computed(() => [props.connection?.id, props.machine, props.pane?.pane_id, props.pane?.terminal_id, props.pane?.agent_session?.agent, props.pane?.agent_session?.value].join("\0"));
  const following = signal(true);
  let feed: TranscriptFeed | undefined, scroll: ScrollRef | undefined;
  let height = 0, viewport = 0, offset = 0;
  const align = (): void => { if (following() && viewport && height) scroll?.scrollTo({y:Math.max(0, height - viewport), animated:false}); };
  const jump = (): void => { following.set(true); align(); };
  cleanup(() => feed?.close());
  const requestFor = <T,>(path: string, method = "GET", body?: unknown): Promise<T> => {
    if (!props.connection || !props.pane) return Promise.reject(new AppError(() => t("error.selectPane")));
    return props.connection.request<T>(machinePath(props.machine, path), method, body);
  };
  const readFile = (path: string): Promise<EditableText> => requestFor<EditableText>(`fs/text?${new URLSearchParams({ path, pane_id: props.pane!.pane_id })}`);
  const leaveDraft = (): void => notice.set(stale() ? () => t("file.leaveStale") : () => t("file.leaveDirty"));
  const load = async (): Promise<void> => {
    if (!props.connection || !props.pane || !props.active) return;
    if (props.active === "chat") { await feed?.refresh(); return; }
    const ticket = ++request, target = scope(); busy.set(true); notice.set("");
    try {
      if (props.active === "prompt") {
        const value = await requestFor<{ prompt: InteractivePrompt | null }>(`pane/prompt?pane_id=${encodeURIComponent(props.pane.pane_id)}`);
        if (active && ticket === request && target === scope()) {
          if (prompt()?.id !== value.prompt?.id) { checks.set([]); custom.set(""); }
          prompt.set(value.prompt);
        }
      } else if (!listing()) {
        await browse(props.pane.foreground_cwd ?? props.pane.cwd ?? "~");
      }
    } catch (error) { if (active && ticket === request) props.report(error); }
    finally { if (active && ticket === request) busy.set(false); }
  };
  const browse = async (path: string): Promise<void> => {
    if (dirty() || stale()) { leaveDraft(); return; }
    const target = scope(), ticket = ++fileRequest; busy.set(true);
    try {
      const value = await requestFor<DirectoryListing>(`workspace/directories?${new URLSearchParams({ path, files: "1", pane_id: props.pane!.pane_id })}`);
      if (active && ticket === fileRequest && target === scope()) { listing.set(value); folder.set(value.path); file.set(null); }
    } catch (error) { props.report(error); }
    finally { busy.set(false); }
  };
  const openFile = async (name: string): Promise<void> => {
    if (dirty() || stale()) { leaveDraft(); return; }
    const path = `${listing()!.path.replace(/\/$/, "")}/${name}`, target = scope(), ticket = ++fileRequest; busy.set(true);
    try {
      const value = await readFile(path);
      const saved = await Storage.getItem(draftKey(value.path));
      if (active && ticket === fileRequest && target === scope()) {
        fileIssue.set("");
        stale.set(false); confirmingReplacement.set(false);
        showDirectory.set(false);
        if (saved === null) { file.set(value); text.set(value.text); notice.set(""); }
        else {
          const draft = JSON.parse(saved) as { base: EditableText; text: string };
          file.set(draft.base); text.set(draft.text);
          stale.set(draft.base.revision !== value.revision);
          notice.set(stale() ? "" : () => t("file.restored"));
        }
      }
    } catch (error) { props.report(error); }
    finally { busy.set(false); }
  };
  const save = async (): Promise<void> => {
    const current = file(); if (!current || !props.pane || props.readOnly || stale()) return;
    const target = scope(), submitted = text(); busy.set(true);
    try {
      const value = await requestFor<TextSaved>("fs/text", "PUT", { pane_id: props.pane.pane_id, path: current.path, revision: current.revision, text: submitted });
      if (active && target === scope()) {
        file.set({ ...current, ...value, text: submitted });
        fileIssue.set("");
        if (text() === submitted) await Storage.removeItem(draftKey(current.path));
        else await Storage.setItem(draftKey(current.path), JSON.stringify({ base: file(), text: text() }));
        props.clearError(); notice.set(() => t("file.saved"));
      }
    } catch (error) { if (active && target === scope()) { if (error instanceof StaleRevisionError) { stale.set(true); fileIssue.set(""); notice.set(""); } else fileIssue.set(() => messageOf(error)); } }
    finally { busy.set(false); }
  };
  const replaceDraft = async (): Promise<void> => {
    const current = file(); if (!current || !confirmingReplacement() || replacing()) return;
    const target = scope(), ticket = ++fileRequest, key = draftKey(current.path);
    replacing.set(true); busy.set(true); fileIssue.set("");
    try {
      const latest = await readFile(current.path);
      if (!active || target !== scope() || ticket !== fileRequest) return;
      await Storage.removeItem(key);
      if (!active || target !== scope() || ticket !== fileRequest) return;
      file.set(latest); text.set(latest.text); stale.set(false); confirmingReplacement.set(false); notice.set(() => t("file.reloaded"));
    } catch (error) { if (active && target === scope() && ticket === fileRequest) fileIssue.set(() => t("file.kept", {error:messageOf(error)})); }
    finally { if (active && target === scope() && ticket === fileRequest) {replacing.set(false); busy.set(false);} }
  };
  const answer = async (change: Omit<PromptAnswer, "pane_id" | "prompt_id">): Promise<void> => {
    const current = prompt(), pane = props.pane; if (!current || !pane || props.readOnly) return;
    busy.set(true);
    try {
      await requestFor("pane/prompt/answer", "POST", { pane_id: pane.pane_id, prompt_id: current.id, ...change });
      await load();
    } catch (error) { props.report(error); }
    finally { busy.set(false); }
  };
  let lastRead: string | undefined;
  let previousScope: string | undefined, previousConnection: Connection | null | undefined;
  effect(() => {
    const key = scope();
    if (key === previousScope && props.connection === previousConnection) return;
    previousScope = key; previousConnection = props.connection; lastRead = undefined;
    ++fileRequest; ++request; busy.set(false);
    feed?.close(); feed = undefined; height = 0; offset = 0; following.set(true);
    showDirectory.set(true);
    fileIssue.set(""); chatIssue.set("");
    stale.set(false); confirmingReplacement.set(false); replacing.set(false);
    listing.set(null); file.set(null); text.set(""); conversation.set(null); prompt.set(null); notice.set("");
    if (props.connection && props.pane) {
      const connection = props.connection, machine = props.machine, pane_id = props.pane.pane_id;
      const cache: PageCache<ConversationResponse> = {};
      feed = new TranscriptFeed(query => connection.request<ConversationResponse>(machinePath(machine, `pane/conversation?${new URLSearchParams({pane_id, ...query})}`), "GET", undefined, query.before ? undefined : cache), value => {
        if (conversation()?.history !== value.history) following.set(true);
        conversation.set(value);
      }, cause => chatIssue.set(() => messageOf(cause)), () => chatIssue.set(""));
    }
  });
  effect(() => {
    const connection = props.connection, view = props.active, visible = props.visible !== false;
    const key = connection && visible && view ? JSON.stringify([scope(), view, view === "files" ? 0 : props.revision]) : undefined;
    if (lastRead === key) return;
    lastRead = key;
    if (key) untracked(() => { void load(); });
  });

  return <View class="flex-1 min-h-0 bg-background" onLayout={({bounds}) => tight.set(bounds.size.width < 750)}>
    <View class="px-4 py-2 flex-row items-center gap-2 bg-muted border-b border-border">
      <Text class="flex-1 text-base font-semibold text-foreground">{props.active === "chat" ? t("tool.transcript") : props.active === "files" ? t("tool.fileTitle") : t("tool.prompt")}</Text>
      <If when={props.active === "chat" && !following()}><Action label={t("tool.latest")} press={jump}/></If>
      <Action label={t("tool.refresh")} tone="quiet" disabled={busy()} press={() => { if (props.active === "files" && listing()) void browse(folder()); else void load(); }}/>
      <Action label={t("shell.toTerminal")} tone="quiet" press={() => { if (dirty() || stale()) leaveDraft(); else props.close(); }}/>
    </View>
    <If when={notice() !== ""}><Notice text={show(notice())}/></If>
    <If when={props.active === "chat"}><Scroll class="flex-1 min-h-0" testID="chat-scroll" ref={ref => {scroll=ref;}} onLayout={({bounds}) => {viewport=bounds.size.height; align();}}
      onScroll={({offset:point, size, contentSize}) => {
        const atEnd = contentSize.height - size.height - point.y <= 8;
        if (point.y < offset || atEnd) following.set(atEnd);
        offset = point.y;
      }}><View class="px-5 py-4 gap-4" onLayout={({bounds}) => {height=bounds.size.height; align();}}>
      <If when={chatIssue()}><Notice error text={show(chatIssue())}/></If>
      <If when={!chatIssue() && conversation() === null}><Text class={ui.note}>{t("tool.reading")}</Text></If>
      <If when={conversation()?.turns.length === 0}><Text class={ui.note}>{t("tool.empty")}</Text></If>
      <Each of={conversation()?.turns ?? []} key={(turn,index) => `${conversation()?.history ?? ""}:${index}:${turn.role}:${turn.ts ?? ""}`}>{turn => <View class="gap-2 pb-4 border-b border-border"><Text class="text-sm font-semibold text-primary">{t(turn().role === "user" ? "tool.user" : "tool.assistant")}</Text>
        <Each of={turn().parts} key={(part,index) => part.kind === "tool" && part.call_id ? `call:${part.call_id}` : `${index}:${part.kind}`}>{part => { const textPart = computed(() => { const p = part(); return "text" in p ? p.text : null; }); const toolPart = computed(() => { const p = part(); return p.kind === "tool" ? p : null; }); return <View class="gap-2"><If when={textPart() !== null}><TextView markdown={textPart() ?? ""} selectable class="text-base text-foreground"/></If><If when={toolPart()}><Text class={ui.label}>{toolPart()?.name}: {toolPart()?.summary}</Text><Text class="rounded-md p-3 bg-muted font-mono text-sm text-foreground">{toolPart()?.output}</Text></If></View>; }}</Each>
      </View>}</Each>
    </View></Scroll></If>
    <If when={props.active === "prompt"}><View class="flex-1 min-h-0"><Scroll class="flex-1 min-h-0" contentClass="p-5 gap-3">
      <If when={prompt() === null}><Text class={ui.note}>{busy() ? t("prompt.reading") : t("prompt.empty")}</Text></If>
      <If when={prompt() !== null}><Text class={ui.title}>{prompt()?.title}</Text><Text class={ui.body}>{prompt()?.question}</Text><If when={prompt()?.body}><Text class={ui.note}>{prompt()?.body}</Text></If>
        <Each of={prompt()?.options ?? []}>{(option,index) => <Button class={checks().includes(index()) ? "p-3 bg-accent border border-ring rounded-md" : "p-3 bg-card border border-border rounded-md hover:bg-secondary focus-visible:border-ring disabled:opacity-45"} selected={checks().includes(index())} disabled={props.readOnly || busy()} onPress={() => { if(prompt()?.multi_select) checks.update(values => values.includes(index()) ? values.filter(value => value !== index()) : [...values,index()]); else void answer({option_index:index()}); }}><Text class={ui.label}>{checks().includes(index()) ? t("prompt.selected", {label:option().label}) : option().label}</Text><If when={option().description}><Text class={ui.note}>{option().description}</Text></If></Button>}</Each>
        <If when={prompt()?.multi_select}><Action tone="primary" label={t("prompt.submit")} disabled={props.readOnly || busy() || !checks().length} press={() => void answer({option_indices:checks(), ...(custom() ? {custom_text:custom()} : {})})}/></If>
      </If>
    </Scroll><If when={prompt() !== null}><CustomAnswerDock value={custom()} disabled={props.readOnly || busy()} visible={props.visible !== false} change={custom.set} submit={() => {if (!props.readOnly && !busy() && custom().trim()) void answer({custom_text:custom()});}}/></If></View></If>
    <If when={props.active === "files"}><View class="flex-1 flex-row min-h-0">
      <If when={!tight() || showDirectory() || !file()}><View style={{width:tight() ? undefined : 232}} class={tight() ? "flex-1 bg-card" : "bg-card border-r border-border"}>
        <View class="p-3 gap-2"><FieldLabel text={t("file.directory")}/><Input class={ui.field} value={folder()} onChange={({value}) => folder.set(value)} accessibilityLabel={t("file.path")} placeholder={t("file.path")}/><View class={ui.row}><Action label={t("file.go")} disabled={busy()} press={() => void browse(folder())}/><Action label={t("file.parent")} tone="quiet" disabled={!listing()?.parent || busy()} press={() => void browse(listing()!.parent!)}/><If when={tight() && file()}><Action label={t("file.editor")} press={() => showDirectory.set(false)}/></If></View></View>
        <Scroll class="flex-1" contentClass="px-2 pb-3 gap-1"><Each of={listing()?.directories ?? []}>{name => <Button class="rounded-md p-2 hover:bg-secondary focus-visible:bg-accent" disabled={busy()} onPress={() => void browse(`${listing()!.path.replace(/\/$/, "")}/${name()}`)}><Text class="text-sm font-semibold text-primary" style={{numberOfLines:1}}>{name()}/</Text></Button>}</Each>
          <Each of={listing()?.files ?? []}>{entry => <Button class={file()?.path.split("/").pop() === entry().name ? "rounded-md bg-accent p-2" : "rounded-md p-2 hover:bg-secondary focus-visible:bg-accent"} disabled={busy()} onPress={() => void openFile(entry().name)}><Text class="text-sm text-foreground" style={{numberOfLines:1}}>{entry().name}</Text></Button>}</Each>
          <If when={listing() && !listing()?.files?.length && !listing()?.directories.length}><Text class={ui.note}>{t("file.empty")}</Text></If><If when={listing()?.truncated}><Text class={ui.note}>{t("file.truncated")}</Text></If>
        </Scroll>
      </View></If>
      <If when={!tight() || (file() && !showDirectory())}><View class="flex-1 min-w-0">
        <If when={file() === null}><View class="flex-1 justify-center px-6 gap-2"><Text class={ui.title}>{t("file.select")}</Text><Text class={ui.note}>{t("file.selectHelp")}</Text></View></If>
        <If when={fileIssue()}><Notice error text={show(fileIssue())}/></If>
        <If when={stale()}><View class="m-2 rounded-md p-3 gap-1 bg-accent"><Text class={ui.label}>{confirmingReplacement() ? t("file.replaceTitle") : t("file.stale")}</Text><Text class={ui.note}>{confirmingReplacement() ? t("file.replaceHelp") : t("file.staleHelp")}</Text><View class={ui.row}>
          <If when={!confirmingReplacement()}><Action label={t("file.replace")} disabled={busy()} press={() => confirmingReplacement.set(true)}/></If>
          <If when={confirmingReplacement()}><Action label={t("file.keep")} disabled={replacing()} press={() => confirmingReplacement.set(false)}/><Action tone="danger" label={t("file.confirm")} disabled={replacing()} press={() => void replaceDraft()}/></If>
        </View></View></If>
        <If when={file() !== null}><View class="flex-1"><View class="px-3 py-2 border-b border-border gap-1"><Text class="text-sm font-semibold text-foreground" style={{numberOfLines:2}}>{file()?.path}</Text><View class={ui.row}><Text class="flex-1 text-sm text-muted-foreground">{dirty() || stale() ? t("file.unsaved") : t("file.revision")}</Text><If when={tight()}><Action label={t("file.directory")} tone="quiet" press={() => showDirectory.set(true)}/></If><Action tone="primary" label={t("file.save")} disabled={!dirty() || stale() || busy() || props.readOnly} press={() => void save()}/><If when={!stale()}><Action tone="quiet" label={t("file.discard")} disabled={!dirty() || busy()} press={() => {text.set(file()!.text); void Storage.removeItem(draftKey(file()!.path)).catch(props.report); notice.set(""); fileIssue.set("");}}/></If></View></View>
          <Input class="flex-1 p-4 bg-card text-foreground font-mono" disabled={replacing()} multiline value={text()} onChange={({value}) => {text.set(value); void Storage.setItem(draftKey(file()!.path),JSON.stringify({base:file(),text:value})).catch(props.report);}} accessibilityLabel={t("file.input")}/>
        </View></If>
      </View></If>
    </View></If>
  </View>;
}
