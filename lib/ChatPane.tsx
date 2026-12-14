import { cleanup, computed, effect, Scroll, signal, Text, untracked, View, type ScrollRef } from "nsh";
import { Button, TextView } from "nsh/base";
import type { Connection, PageCache } from "./client.ts";
import { machinePath, messageOf } from "./client.ts";
import type { ConversationPart, ConversationResponse, HerdrPane, PaneReadResult } from "../vendor/ovis/shared/protocol.ts";
import { agentDisplayName } from "../vendor/ovis/shared/agent-names.ts";
import { cardElevation, Notice, Reveal, shift, ui } from "./Atlas.tsx";
import { Icon, StatusDot } from "./Icons.tsx";
import { language, show, t, type Copy } from "./i18n.ts";
import { appSettings } from "./settings.ts";
import { terminalFont } from "./terminalFont.ts";
import { TranscriptFeed, type Transcript } from "./transcript.ts";

export interface ChatPaneProps {
  readonly connection: Connection | null;
  readonly machine: string;
  readonly pane: HerdrPane | undefined;
  readonly visible: boolean;
  readonly revision: number;
  readonly onOpenTerminal?: () => void;
  readonly onTitle?: (paneId: string, title: string) => void;
}

function firstUserTitle(transcript: Transcript): string | null {
  for (const turn of transcript.turns) {
    if (turn.role !== "user") continue;
    for (const part of turn.parts) {
      if (part.kind !== "text") continue;
      const line = part.text.replace(/\s+/g, " ").trim();
      if (!line) continue;
      return line.length > 42 ? `${line.slice(0, 41)}…` : line;
    }
  }
  return null;
}

interface CachedConversation {
  readonly transcript: Transcript;
  readonly fallback: boolean;
  readonly reason: ConversationResponse["unavailable"];
}

const conversationCache = new Map<string, CachedConversation>();
function rememberConversation(key: string, entry: CachedConversation): void {
  conversationCache.delete(key);
  conversationCache.set(key, entry);
  if (conversationCache.size > 32) {
    const oldest = conversationCache.keys().next().value;
    if (oldest !== undefined) conversationCache.delete(oldest);
  }
}

function ToolRunCard(props: { part: Extract<ConversationPart, { kind: "tool" }> }) {
  const expanded = signal(!appSettings().foldWork);
  return (
    <View class="rounded-xl border border-border bg-card overflow-hidden" style={shift()}>
      <Button
        disabled={!props.part.input && !props.part.output}
        onPress={() => expanded.set(!expanded())}
        class="w-full flex-row items-center justify-between gap-2 px-3 py-2 hover:bg-secondary/60 text-left"
      >
        <View class="flex-1 min-w-0 flex-row items-center gap-2">
          <Icon name={props.part.error ? "alertTriangle" : "terminal"} size={13} tone={props.part.error ? "destructive" : "muted"} />
          <Text class="text-xs font-semibold text-foreground" style={{ numberOfLines: 1 }}>{props.part.name}</Text>
          <If when={Boolean(props.part.summary)}>
            <Text class="flex-1 text-xs text-muted-foreground" style={{ numberOfLines: 1 }}>{props.part.summary}</Text>
          </If>
        </View>
        <If when={props.part.input || props.part.output}><Icon name={expanded() ? "chevronUp" : "chevronDown"} size={13} tone="muted" /></If>
      </Button>
      <If when={expanded() && Boolean(props.part.input || props.part.output)}>
        <View class="px-3 pb-2.5 pt-1 gap-2 border-t border-border/60 bg-muted/50">
          <If when={props.part.input}><Text class="font-mono text-xs text-muted-foreground" style={{userSelect:"text"}}>{props.part.input}</Text></If>
          <If when={props.part.output}><Text class="font-mono text-xs text-foreground" style={{userSelect:"text"}}>{props.part.output}</Text></If>
        </View>
      </If>
    </View>
  );
}

function ThinkingBlock(props: { text: string }) {
  const expanded = signal(false);
  return (
    <View class="rounded-lg border border-border/70 bg-secondary/40 overflow-hidden" style={shift()}>
      <Button
        onPress={() => expanded.set(!expanded())}
        class="w-full flex-row items-center justify-between gap-2 px-3 py-1.5 hover:bg-secondary/80 text-left"
      >
        <View class="flex-row items-center gap-1.5">
          <Icon name="sparkles" size={12} tone="muted" />
          <Text class="text-xs font-medium text-muted-foreground">{t("tool.thinking")}</Text>
        </View>
        <Icon name={expanded() ? "chevronUp" : "chevronDown"} size={12} tone="muted" />
      </Button>
      <If when={expanded()}>
        <View class="px-3 pb-2.5 pt-1 border-t border-border/50">
          <Text class="text-xs text-muted-foreground" style={{userSelect:"text"}}>{props.text}</Text>
        </View>
      </If>
    </View>
  );
}

const words = (en: string, zh: string): string => language() === "zh" ? zh : en;

function unavailableReason(reason: ConversationResponse["unavailable"], agent: string): string {
  switch (reason) {
    case "not_found": return words(`${agent} has not recorded a conversation Ovis can find for this pane yet. Before the first message this is normal; if it stays, use the terminal.`, `${agent} 尚未记录 Ovis 能为此窗格找到的对话。在第一条消息之前这是正常的；如果一直如此，请使用终端。`);
    case "no_reader": return words(`Ovis can't read ${agent} conversations yet. Use the terminal to work with it.`, `Ovis 暂时无法读取 ${agent} 的对话。请使用终端。`);
    case "no_folder": return words("Ovis hasn't received this pane’s folder and can't locate the conversation.", "Ovis 尚未收到此窗格的目录，无法找到对话。");
    case "no_integration": return words(`${agent} chat requires its herdr integration on this PC.`, `${agent} 聊天需要在此 PC 上安装对应的 herdr 集成。`);
    case "unreadable": return words(`Ovis couldn't find or read the file ${agent} keeps this conversation in. Use the terminal.`, `Ovis 无法找到或读取 ${agent} 保存此对话的文件。请使用终端。`);
    default: return t("tool.empty");
  }
}

function TerminalPreview(p: { connection: Connection; machine: string; paneId: string; visible: boolean; shell: boolean }) {
  const open = signal(false), text = signal<string | null>(null), error = signal<Copy>("");
  const identity = computed(() => `${p.machine}\0${p.paneId}`);
  effect(() => {
    void p.connection; identity();
    open.set(false); text.set(null); error.set("");
  });
  effect(() => {
    const conn = p.connection;
    identity();
    const machine = untracked(() => p.machine), pane_id = untracked(() => p.paneId);
    if (!p.visible || !(p.shell || open())) return;
    let live = true, timer: number | undefined;
    const read = async (): Promise<void> => {
      try {
        const query = new URLSearchParams({ pane_id, source: "recent_unwrapped", format: "text", lines: "400" });
        const result = await conn.request<{ read: PaneReadResult }>(machinePath(machine, `pane/read?${query}`));
        if (live) { text.set(result.read.text); error.set(""); }
      } catch (cause) { if (live) error.set(() => messageOf(cause)); }
      finally { if (live) timer = setTimeout(read, 2000); }
    };
    void read();
    cleanup(() => { live = false; clearTimeout(timer); });
  });
  return <View class="gap-1.5">
    <If when={!p.shell}><Button selected={open()} class="self-start flex-row items-center gap-1 rounded px-1 py-1 hover:bg-secondary" onPress={() => open.set(!open())}>
      <Icon name={open() ? "chevronDown" : "chevronRight"} size={12} tone="muted" />
      <Text class="text-xs text-muted-foreground">{words("Show a terminal output preview", "打开终端输出预览")}</Text>
    </Button></If>
    <If when={open() || p.shell}>
      <If when={text() !== null}><View class="rounded-lg bg-card p-3 gap-2"><Text class={ui.label}>{t("tool.terminal")}</Text>
        <Text style={{userSelect:"text", fontFamily:terminalFont(appSettings().terminalLigatures)}} class="font-mono text-xs text-foreground">{text() || words("No terminal output yet.", "终端暂无输出。")}</Text>
      </View></If>
      <If when={text() === null && !error()}><Text class={ui.note}>{words("Reading terminal output…", "正在读取终端输出…")}</Text></If>
      <If when={error()}><Notice error text={show(error())} /></If>
    </If>
  </View>;
}

export function chatLaneWidth(paneWidth: number): number | undefined {
  switch (appSettings().chatWidth) {
    case "narrow": return 852;
    case "default": return 32 + Math.min(960, Math.max(820, Math.round(paneWidth * 0.7143)));
    case "wide": return 1184;
    case "full": return undefined;
  }
}

export function ChatPane(props: ChatPaneProps) {
  const conversation = signal<Transcript | null>(null);
  const paneWidth = signal(0);
  const chatIssue = signal<Copy>("");
  const following = signal(true);
  const fallback = signal(false);
  const reason = signal<ConversationResponse["unavailable"]>(undefined);
  const agent = () => agentDisplayName(props.pane?.display_agent || props.pane?.agent || props.pane?.agent_kind || props.pane?.agent_session?.agent || "");
  let feed: TranscriptFeed | undefined;
  let scroll: ScrollRef | undefined;
  let height = 0, viewport = 0, offset = 0;

  const align = (): void => {
    if (following() && viewport && height) {
      scroll?.scrollTo({ y: Math.max(0, height - viewport), animated: false });
    }
  };
  const jump = (): void => { following.set(true); align(); };

  const scope = computed(() => [
    props.connection?.id,
    props.machine,
    props.pane?.pane_id,
    props.pane?.terminal_id,
    props.pane?.agent,
    props.pane?.display_agent,
    props.pane?.agent_kind,
    props.pane?.agent_session?.agent,
    props.pane?.agent_session?.value,
  ].join("\0"));

  cleanup(() => feed?.close());

  let previousScope: string | undefined;
  let previousConnection: Connection | null | undefined;
  let lastRead: string | undefined;

  effect(() => {
    const key = scope();
    if (key === previousScope && props.connection === previousConnection) return;
    previousScope = key;
    previousConnection = props.connection;
    lastRead = undefined;
    feed?.close();
    feed = undefined;
    height = 0;
    offset = 0;
    following.set(true);
    chatIssue.set("");
    const cached = conversationCache.get(key);
    conversation.set(cached?.transcript ?? null);
    fallback.set(cached?.fallback ?? false);
    reason.set(cached?.reason);
    if (cached && props.pane) {
      const learned = firstUserTitle(cached.transcript);
      if (learned) props.onTitle?.(props.pane.pane_id, learned);
    }
    if (props.connection && props.pane) {
      const conn = props.connection, machine = props.machine, pane_id = props.pane.pane_id;
      const cache: PageCache<ConversationResponse> = {};
      let metadata: ConversationResponse | undefined;
      feed = new TranscriptFeed(
        async (query) => {
          const page = await conn.request<ConversationResponse>(
            machinePath(machine, `pane/conversation?${new URLSearchParams({ pane_id, ...query })}`),
            "GET", undefined, query.before ? undefined : cache,
          );
          if (!query.before) metadata = page;
          return page;
        },
        (value) => {
          if (conversation()?.history !== value.history) following.set(true);
          const nextFallback = metadata?.source === "scrollback";
          const nextReason = metadata?.unavailable;
          fallback.set(nextFallback);
          reason.set(nextReason);
          conversation.set(value);
          rememberConversation(key, { transcript: value, fallback: nextFallback, reason: nextReason });
          const learned = firstUserTitle(value);
          if (learned) props.onTitle?.(pane_id, learned);
        },
        (cause) => chatIssue.set(() => messageOf(cause)),
        () => chatIssue.set(""),
      );
    }
  });

  effect(() => {
    const conn = props.connection, visible = props.visible;
    const key = conn && visible && props.pane ? JSON.stringify([scope(), props.revision]) : undefined;
    if (lastRead === key) return;
    lastRead = key;
    if (key) untracked(() => { void feed?.refresh(); });
  });


  return (
    <View testID="chat-pane" class="flex-1 min-h-0 bg-background relative" style={shift()}>
      <Scroll
        class="flex-1 min-h-0"
        testID="chat-scroll"
        ref={(ref) => { scroll = ref; }}
        onLayout={({ bounds }) => { paneWidth.set(bounds.size.width); viewport = bounds.size.height; align(); }}
        onScroll={({ offset: point, size, contentSize }) => {
          const atEnd = contentSize.height - size.height - point.y <= 8;
          if (point.y < offset || atEnd) following.set(atEnd);
          offset = point.y;
        }}
      >
        <View
          class="w-full self-center px-4 py-3 gap-3"
          style={{ maxWidth: chatLaneWidth(paneWidth()) }}
          onLayout={({ bounds }) => { height = bounds.size.height; align(); }}
        >
          <If when={chatIssue() !== ""}>
            <Notice error text={show(chatIssue())} />
            <Button class="self-center rounded px-2 py-1 hover:bg-secondary" onPress={() => { if (props.visible) void feed?.refresh(); }}>
              <Text class={ui.note}>{t("tool.refresh")}</Text>
            </Button>
          </If>

          <If when={props.connection && props.pane && chatIssue() === "" && conversation() === null}>
            <Text class={`${ui.note} self-center`}>{t("tool.reading")}</Text>
          </If>

          <If when={conversation()?.turns.length === 0 && (!fallback() || Boolean(agent()))}>
            <View class={paneWidth() < 800 ? "w-full items-center gap-1" : "flex-row items-center justify-center gap-1"}>
              <Text class={paneWidth() < 800 ? "w-full text-xs text-muted-foreground text-center" : "min-w-0 shrink text-xs text-muted-foreground text-center"}>{unavailableReason(reason(), agent())}</Text>
              <If when={Boolean(props.onOpenTerminal)}><Button onPress={() => props.onOpenTerminal?.()} class="rounded px-1 py-0.5 hover:bg-secondary">
                <Text class="text-xs font-medium text-foreground">{words("Open Terminal", "打开终端")}</Text>
              </Button></If>
            </View>
          </If>
          <If when={fallback() && props.connection && props.pane}>
            <TerminalPreview connection={props.connection!} machine={props.machine} paneId={props.pane!.pane_id} visible={props.visible} shell={!agent()} />
          </If>

          <Each
            of={conversation()?.turns ?? []}
            key={(turn, index) => `${conversation()?.history ?? ""}:${index}:${turn.role}:${turn.ts ?? ""}`}
          >
            {(turn) => {
              const isUser = () => turn().role === "user";
              return (
                <View class={isUser() ? "items-end" : "items-start gap-2.5"}>
                  <If when={isUser()}>
                    <View
                      class="max-w-[82%] rounded-2xl bg-secondary border border-border/80 px-4 py-2.5 gap-1.5"
                      style={cardElevation(false)}
                    >
                      <Each
                        of={turn().parts}
                        key={(part, idx) => `${idx}:${part.kind}`}
                      >
                        {(part) => {
                          const txt = () => { const value = part(); return "text" in value ? value.text : ""; };
                          return (
                            <If when={txt().length > 0}>
                              <Text
                                class="text-foreground"
                                style={{ userSelect:"text", fontSize: appSettings().chatFontSize, lineHeight: appSettings().chatFontSize + 7 }}
                              >
                                {txt()}
                              </Text>
                            </If>
                          );
                        }}
                      </Each>
                    </View>
                  </If>

                  <If when={!isUser()}>
                    <View class="w-full gap-2.5">
                      <View class="flex-row items-center gap-1.5">
                        <Icon name="bot" size={13} tone="primary" />
                        <Text class="text-xs font-semibold text-muted-foreground">
                          {props.pane?.display_agent || props.pane?.agent || t("tool.assistant")}
                        </Text>
                      </View>
                      <Each
                        of={turn().parts}
                        key={(part, index) => (part.kind === "tool" && part.call_id ? `call:${part.call_id}` : `${index}:${part.kind}`)}
                      >
                        {(part) => {
                          const text = () => { const value = part(); return "text" in value ? value.text : ""; };
                          if (part().kind === "thinking") {
                            return (
                              <If when={appSettings().showThinking}>
                                <ThinkingBlock text={text()} />
                              </If>
                            );
                          }
                          if (part().kind === "tool") {
                            return <ToolRunCard part={part() as Extract<ConversationPart, { kind: "tool" }>} />;
                          }
                          if (part().kind === "text") {
                            return (
                              <TextView
                                markdown={text()}
                                selectable
                                codeBlockActions={[{ id: "copy" }]}
                                class="text-foreground"
                                styles={{root:{fontSize:appSettings().chatFontSize}}}
                              />
                            );
                          }
                          return <View />;
                        }}
                      </Each>
                    </View>
                  </If>
                </View>
              );
            }}
          </Each>

          {/* Live working indicator when agent is actively running */}
          <If when={props.pane?.agent_status === "working"}>
            <View class="flex-row items-center gap-2 py-2">
              <StatusDot status="working" size={8} pulse />
              <Text class="text-xs font-medium text-muted-foreground">{t("state.working")}…</Text>
            </View>
          </If>
        </View>
      </Scroll>

      {/* Floating Jump to Latest Pill */}
      <If when={!following()}>
        <Reveal class="absolute bottom-4 right-5 z-10">
          <Button
            onPress={jump}
            accessibilityLabel={t("tool.latest")}
            style={cardElevation(true)}
            class="flex-row items-center gap-1.5 rounded-full border border-border bg-card hover:bg-secondary px-3 py-1.5"
          >
            <Icon name="arrowDown" size={13} tone="foreground" />
            <Text class="text-xs font-semibold text-foreground">{t("tool.latest")}</Text>
          </Button>
        </Reveal>
      </If>
    </View>
  );
}
