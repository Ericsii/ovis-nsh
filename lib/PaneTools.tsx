import { cleanup, computed, effect, signal, Text, untracked, View } from "nsh";
import type { InteractivePrompt, PanePromptResponse, PromptAnswer, SessionSnapshot } from "../vendor/ovis/shared/protocol.ts";
import { Action, Notice, ui } from "./Atlas.tsx";
import { ChatPane } from "./ChatPane.tsx";
import { DockedPromptCard } from "./ComposerBar.tsx";
import { FilesPanel } from "./FilesPanel.tsx";
import { machinePath, messageOf, type Connection } from "./client.ts";
import { show, t, type Copy } from "./i18n.ts";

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

function PromptTool(props: PaneToolsProps) {
  const prompt = signal<InteractivePrompt | null>(null);
  const issue = signal<Copy>("");
  const reading = signal(false), sending = signal(false), refresh = signal(0);
  const busy = computed(() => reading() || sending());
  const scope = computed(() => [props.machine, props.pane?.pane_id, props.pane?.terminal_id,
    props.pane?.agent_session?.agent, props.pane?.agent_session?.value].join("\0"));
  let epoch = 0, lastScope: string | undefined, lastConnection: Connection | null | undefined;
  cleanup(() => { ++epoch; });

  effect(() => {
    const connection = props.connection, key = scope(), pane_id = untracked(() => props.pane?.pane_id);
    if (key !== lastScope || connection !== lastConnection) {
      ++epoch;
      prompt.set(null);
      issue.set("");
      sending.set(false);
      reading.set(false);
      lastScope = key;
      lastConnection = connection;
    }
    // Immutable pane snapshots alone do not invalidate the active read.
    void props.revision;
    refresh();
    if (!connection || !pane_id || props.visible === false) return;
    let current = true;
    cleanup(() => { current = false; });
    reading.set(true);
    const path = machinePath(props.machine, `pane/prompt?${new URLSearchParams({ pane_id })}`);
    void connection.request<PanePromptResponse>(path).then(value => {
      if (current) { prompt.set(value.prompt); issue.set(""); }
    }, cause => {
      if (current) { prompt.set(null); issue.set(() => messageOf(cause)); }
    }).finally(() => { if (current) reading.set(false); });
  });

  const answer = async (change: Omit<PromptAnswer, "pane_id" | "prompt_id">): Promise<void> => {
    const connection = props.connection, pane = props.pane, current = prompt();
    if (!connection || !pane || !current || props.readOnly || busy() || props.visible === false) return;
    const at = epoch;
    sending.set(true);
    try {
      await connection.request(machinePath(props.machine, "pane/prompt/answer"), "POST", {
        pane_id: pane.pane_id, prompt_id: current.id, ...change,
      });
      if (at === epoch) { props.clearError(); refresh.update(n => n + 1); }
    } catch (cause) {
      if (at === epoch) { props.report(cause); refresh.update(n => n + 1); }
    } finally { if (at === epoch) sending.set(false); }
  };

  return <View class="flex-1 min-h-0 bg-background">
    <View class="px-3 py-1.5 flex-row flex-wrap items-center gap-2 border-b border-border">
      <Text class="flex-1 text-sm font-semibold text-foreground">{t("tool.prompt")}</Text>
      <Action label={t("tool.refresh")} tone="quiet" disabled={busy() || !props.connection || !props.pane} press={() => refresh.update(n => n + 1)} />
      <Action label={t("shell.toTerminal")} tone="quiet" press={props.close} />
    </View>
    <If when={issue()}><Notice error text={show(issue())} /></If>
    <If when={!issue() && prompt() === null}><Text class={`${ui.note} p-4`}>{reading() ? t("prompt.reading") : t("prompt.empty")}</Text></If>
    <If when={prompt() !== null}><DockedPromptCard standalone prompt={prompt()!} readOnly={props.readOnly} busy={busy()} onAnswer={answer} /></If>
  </View>;
}

export function PaneTools(props: PaneToolsProps) {
  return <View class="flex-1 min-h-0 bg-background">
    <If when={props.active === "chat"}><ChatPane connection={props.connection} machine={props.machine} pane={props.pane}
      visible={props.visible !== false} revision={props.revision} onOpenTerminal={props.close} /></If>
    <If when={props.visible !== false && props.active === "files"}><FilesPanel connection={props.connection} machine={props.machine}
      pane={props.pane} docked={false} readOnly={props.readOnly} report={props.report} clearError={props.clearError} onClose={props.close} /></If>
    <If when={props.visible !== false && props.active === "prompt"}><PromptTool connection={props.connection} machine={props.machine} pane={props.pane}
      revision={props.revision} readOnly={props.readOnly} active="prompt" report={props.report} clearError={props.clearError} close={props.close} /></If>
  </View>;
}
