import { cleanup, createMotion, effect, keymap, reduceMotion, Scroll, signal, Text, token, View, type InputRef, type ViewRef } from "nsh";
import { Button, Input, Menu, MenuItem } from "nsh/base";
import type { HerdrPane, InteractivePrompt, PendingMessage, SlashCommand } from "../vendor/ovis/shared/protocol.ts";
import type { PaneModelState } from "../vendor/ovis/shared/pane-model.ts";
import { agentDisplayName } from "../vendor/ovis/shared/agent-names.ts";
import { Action, cardElevation, IconButton, Reveal, shift, ui } from "./Atlas.tsx";
import { Icon } from "./Icons.tsx";
import { t } from "./i18n.ts";
import { appSettings } from "./settings.ts";
import { displayPaneLabel } from "./Sidebar.tsx";
import { chatLaneWidth } from "./ChatPane.tsx";

export interface DockedPromptCardProps {
  readonly standalone?: boolean;
  readonly prompt: InteractivePrompt;
  readonly readOnly: boolean;
  readonly busy: boolean;
  readonly onAnswer: (payload: { option_index?: number; option_indices?: number[]; custom_text?: string }) => void;
}

export function DockedPromptCard(props: DockedPromptCardProps) {
  const checks = signal<number[]>([]);
  const custom = signal("");
  const folded = signal(false);
  let previousId: string | undefined;
  effect(() => {
    if (props.prompt.id === previousId) return;
    previousId = props.prompt.id;
    checks.set(props.prompt.default_option_indices ?? []);
    custom.set(props.prompt.default_custom_text ?? "");
    folded.set(false);
  });
  const combined = () => props.prompt.multi_select && !props.prompt.fallback && (props.prompt.checks_with_text || props.prompt.agent === "opencode");
  let field: InputRef | undefined, submitButton: ViewRef | undefined;
  const fieldFocused = signal(false), submitFocused = signal(false);
  const submitCustom = (): void => {
    const text = custom().trim();
    if (!text || props.busy || props.readOnly || props.prompt.custom_option_index == null) return;
    props.onAnswer({ custom_text: text, ...(combined() ? { option_indices: [...checks()].sort((a, b) => a - b) } : {}) });
  };
  effect(() => {
    if (folded() || props.prompt.custom_option_index == null || props.readOnly) return;
    cleanup(keymap.bind("alt+shift+a", () => field?.focus(), { when: "always" }));
    if (fieldFocused() && custom().trim() && !props.busy) {
      cleanup(keymap.bind("mod+enter", submitCustom, { when: "always", forFocus: true, overFocused: true }));
      cleanup(keymap.bind("tab", () => submitButton?.focus(), { when: "always", forFocus: true, overFocused: true }));
    }
    if (submitFocused()) cleanup(keymap.bind("shift+tab", () => field?.focus(), { forFocus: true, overFocused: true }));
  });

  const toggleCheck = (idx: number): void => {
    checks.update((list) => (list.includes(idx) ? list.filter((i) => i !== idx) : [...list, idx]));
  };

  return (
    <Reveal class={props.standalone ? "flex-1 min-h-0" : "mb-1 rounded-xl border border-border bg-card overflow-hidden"}>
      <View class="px-3.5 py-2.5 flex-row items-center justify-between gap-2 bg-secondary/50 border-b border-border">
        <View class="flex-1 min-w-0 flex-row items-center gap-2">
          <Icon name="sparkles" size={14} tone="primary" />
          <Text class="flex-1 text-xs font-semibold text-foreground" style={{ numberOfLines: 1 }}>
            {props.prompt.title || t("tool.prompt")}
          </Text>
        </View>
        <IconButton
          icon={folded() ? "chevronUp" : "chevronDown"}
          size={13}
          label={props.prompt.title || t("tool.prompt")}
          press={() => folded.set(!folded())}
        />
      </View>

      <If when={!folded()}>
        <Scroll class={props.standalone ? "flex-1 min-h-0" : "max-h-48"} contentClass="p-3 gap-2">
          <Text class="text-sm font-medium text-foreground">{props.prompt.question}</Text>
          <If when={Boolean(props.prompt.body)}>
            <Text class="text-xs text-muted-foreground">{props.prompt.body}</Text>
          </If>

          <View class="gap-1.5">
            <Each of={props.prompt.options}>
              {(option, index) => {
                const isSelected = () => checks().includes(index());
                return (
                  <If when={index() !== props.prompt.custom_option_index}><Button
                    selected={isSelected()}
                    disabled={props.readOnly || props.busy}
                    onPress={() => {
                      if (props.prompt.multi_select && option().action !== "terminal") toggleCheck(index());
                      else props.onAnswer({ option_index: index() });
                    }}
                    style={shift()}
                    class={`flex-row items-start gap-2.5 rounded-lg border px-3 py-2 text-left focus-visible:border-ring disabled:opacity-45 ${
                      isSelected() ? "bg-accent border-ring" : "bg-background border-border hover:bg-secondary"
                    }`}
                  >
                    <View class="size-5 rounded-md bg-secondary items-center justify-center shrink-0">
                      <Text class="text-xs font-semibold text-muted-foreground">{index() + 1}</Text>
                    </View>
                    <View class="flex-1 min-w-0 gap-0.5">
                      <Text class="text-xs font-semibold text-foreground">
                        {isSelected() ? t("prompt.selected", { label: option().label }) : option().label}
                      </Text>
                      <If when={Boolean(option().description)}>
                        <Text class="text-xs text-muted-foreground">{option().description}</Text>
                      </If>
                    </View>
                  </Button></If>
                );
              }}
            </Each>
          </View>

          <If when={Boolean(props.prompt.multi_select)}>
            <Action
              tone="primary"
              label={t("prompt.submit")}
              disabled={props.readOnly || props.busy || (!checks().length && !props.prompt.optional && !(combined() && custom().trim()))}
              press={() => props.onAnswer({
                option_indices: [...checks()].sort((a, b) => a - b),
                ...(combined() && custom().trim() ? { custom_text: custom().trim() } : {}),
              })}
            />
          </If>

          <If when={props.prompt.custom_option_index != null}><View class="flex-row items-center gap-2 pt-1 border-t border-border/70">
            <Input
              multiline ref={ref => { field = ref; }} onFocus={() => fieldFocused.set(true)} onBlur={() => fieldFocused.set(false)}
              accessibilityHint={t("prompt.hint")}
              class="flex-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-ring"
              value={custom()}
              disabled={props.readOnly || props.busy}
              placeholder={t("prompt.custom")}
              accessibilityLabel={t("prompt.answerLabel")}
              onChange={({ value }) => custom.set(value)}
            />
            <View ref={ref => { submitButton = ref; }} focusable role="button" accessibilityLabel={t("prompt.submitCustom")}
              onFocus={() => submitFocused.set(true)} onBlur={() => submitFocused.set(false)}
              disabled={props.readOnly || props.busy || !custom().trim()} onPress={submitCustom}
              class="rounded-md px-2 py-1.5 bg-secondary focus:bg-accent disabled:opacity-45">
              <Text class="text-xs text-foreground">{t("prompt.submitCustom")}</Text>
            </View>
          </View></If>
        </Scroll>
      </If>
    </Reveal>
  );
}

export interface ComposerBarProps {
  readonly pane: HerdrPane;
  readonly draft: string;
  readonly lens: "chat" | "terminal";
  readonly paneWidth: number;
  readonly inputReady: boolean;
  readonly canManage: boolean;
  readonly working: boolean;
  readonly submitting?: boolean;
  readonly canQueue?: boolean;
  readonly pending: readonly PendingMessage[];
  readonly commands: readonly SlashCommand[];
  readonly modelState: PaneModelState | null;
  readonly activePrompt: InteractivePrompt | null;
  readonly promptBusy: boolean;
  readonly onDraftChange: (value: string) => void;
  readonly onSubmit: (delivery: "immediate" | "queue" | "hold") => void;
  readonly onInterrupt?: () => void;
  readonly onPendingAction: (id: string, action: "steer" | "discard") => void;
  readonly onQuickReply?: (text: string) => void;
  readonly onAnswerPrompt?: (payload: { option_index?: number; option_indices?: number[]; custom_text?: string }) => void;
  readonly onSelectModel?: (change: { model?: string; effort?: string }) => void;
}

export function ComposerBar(props: ComposerBarProps) {
  const focused = signal(false);
  const dockMotion = createMotion({
    enter: {
      keyframes: { opacity: [0, 1], translateY: [28, 0] },
      spring: { stiffness: 340, damping: 32, mass: 0.9 },
    },
  });

  const matchingSlashCommands = () => {
    const text = props.draft;
    if (!/^[/$@][^\s]*$/.test(text)) return [];
    const q = text.slice(1).toLowerCase();
    return props.commands
      .filter(cmd => (cmd.trigger ?? "/") === text[0] && cmd.name.toLowerCase().startsWith(q)
        && !cmd.chatPaletteHidden && cmd.visibility !== "agent-hidden" && !(props.lens === "chat" && cmd.visibility === "terminal"))
      .slice(0, 6);
  };

  const composerTarget = () => {
    const agent = props.pane.display_agent || props.pane.agent || props.pane.agent_kind || props.pane.agent_session?.agent || "";
    return agent ? agentDisplayName(agent) : displayPaneLabel(props.pane);
  };
  const canSend = () =>
    props.inputReady
    && props.canManage
    && !props.working
    && (!props.submitting || Boolean(props.canQueue))
    && Boolean(props.draft.trim())
    && props.activePrompt?.queued !== "open";
  const showControlsRow = () =>
    props.lens === "chat"
    || Boolean(props.draft.trim())
    || focused()
    || props.modelState !== null
    || props.pane.agent_status === "working";

  return (
    <View
      testID="composer-dock"
      class="w-full self-center bg-background pt-1 pb-3.5 px-4 gap-1.5"
      style={reduceMotion() ? { maxWidth: chatLaneWidth(props.paneWidth) } : [dockMotion.style, { maxWidth: chatLaneWidth(props.paneWidth) }]}
    >
      {/* Interactive Prompt Card docked above Composer when agent asks a question/approval */}
      <If when={props.activePrompt !== null && props.onAnswerPrompt}>
        <DockedPromptCard
          prompt={props.activePrompt!}
          readOnly={!props.canManage}
          busy={props.promptBusy}
          onAnswer={(answer) => props.onAnswerPrompt?.(answer)}
        />
      </If>

      {/* Pending / Queued / Held Messages Stack */}
      <If when={props.pending.length > 0}>
        <Scroll class="max-h-24" contentClass="gap-1 pb-1">
          <Each of={props.pending} key={(item) => item.id}>
            {(msg) => (
              <View class="flex-row items-center gap-2 rounded-xl border border-border bg-card px-3 py-1.5" style={cardElevation(false)}>
                <View class="rounded-md bg-secondary px-1.5 py-0.5">
                  <Text class="text-xs font-semibold text-muted-foreground">{t(`message.${msg().state}`)}</Text>
                </View>
                <Text class="flex-1 text-xs text-foreground" style={{ numberOfLines: 2 }}>{msg().text}</Text>
                <Action
                  label={t("message.sendNow")}
                  disabled={props.working || !props.inputReady || !props.canManage || msg().state === "sending" || msg().state === "uncertain"}
                  press={() => props.onPendingAction(msg().id, "steer")}
                />
                <Action
                  tone="quiet"
                  label={t("message.discard")}
                  disabled={props.working || !props.canManage || msg().state === "sending"}
                  press={() => props.onPendingAction(msg().id, "discard")}
                />
              </View>
            )}
          </Each>
        </Scroll>
      </If>

      {/* Optional Quick Replies Chips */}
      <If when={props.onQuickReply && appSettings().showQuickReplies && appSettings().quickReplies.length > 0}>
        <Scroll horizontal scrollbar={false} contentClass="flex-row items-center gap-1.5 pb-0.5">
          <Each of={appSettings().quickReplies} key={(item) => item}>
            {(reply) => (
              <Button
                disabled={props.working || (Boolean(props.submitting) && !props.canQueue) || !props.inputReady || !props.canManage || props.activePrompt?.queued === "open"}
                onPress={() => props.onQuickReply?.(reply())}
                style={shift()}
                class="rounded-full border border-border bg-card hover:bg-secondary px-2.5 py-1 disabled:opacity-45"
              >
                <Text class="text-xs text-muted-foreground">{reply()}</Text>
              </Button>
            )}
          </Each>
        </Scroll>
      </If>

      {/* Slash Command Suggestions Popover Strip */}
      <If when={matchingSlashCommands().length > 0}>
        <Reveal class="rounded-xl border border-border bg-card p-1.5 gap-0.5" style={cardElevation(true)}>
          <Each of={matchingSlashCommands()} key={cmd => cmd.id ?? `${cmd.source}:${cmd.name}`}>
            {(cmd) => (
              <Button
                onPress={() => props.onDraftChange(`${cmd().trigger ?? "/"}${cmd().name} `)}
                class="flex-row items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 hover:bg-secondary text-left"
              >
                <Text class="text-xs font-mono font-semibold text-foreground">{cmd().trigger ?? "/"}{cmd().name}</Text>
                <If when={Boolean(cmd().description)}>
                  <Text class="flex-1 text-xs text-muted-foreground" style={{ numberOfLines: 1 }}>{cmd().description}</Text>
                </If>
              </Button>
            )}
          </Each>
        </Reveal>
      </If>

      {/* Input and delivery controls share the transcript column. */}
      <View
        testID="composer-card"
        class="rounded-[22px] bg-card px-3.5 py-2.5 gap-1.5"
        style={cardElevation(true)}
      >
        <View class="flex-row items-center gap-2">
          <Input
            testID="composer-input"
            class="flex-1 min-w-0 max-h-28 text-sm text-foreground bg-transparent py-0.5"
            multiline
            value={props.draft}
            placeholder={t("message.placeholder", { target: composerTarget() })}
            accessibilityLabel={t("message.draft")}
            onFocus={() => focused.set(true)}
            onBlur={() => focused.set(false)}
            submitBehavior={appSettings().enterSends ? "submit" : "newline"}
            onSubmit={() => { if (canSend()) props.onSubmit("immediate"); }}
            onChange={({ value }) => props.onDraftChange(value)}
          />

        </View>

        {/* Secondary Composer Action Bar (shown in Chat mode, when typing, or when model/working controls apply) */}
        <If when={showControlsRow()}>
          <View class="flex-row items-center gap-2">
            <Menu placement="top" align="start" accessibilityLabel={`${t("message.queue")} / ${t("message.hold")}`} popupClass={ui.menuSurface}
              trigger={<View class="size-7 items-center justify-center rounded-full hover:bg-secondary"><Icon name="plus" size={15} tone="muted" /></View>}>
              <Each of={["queue", "hold"] as const}>{mode => <MenuItem class={ui.menuRow} disabled={!canSend()} onSelect={() => { if (canSend()) props.onSubmit(mode()); }}>
                <Text class="text-xs text-foreground">{t(`message.${mode()}`)}</Text>
              </MenuItem>}</Each>
            </Menu>
            <View class="flex-1" />
            <View class="min-w-0 shrink flex-row items-center gap-1.5">
              {/* Model Switcher Pill when pane reports live model choices */}
              <If when={props.onSelectModel && props.canManage && props.modelState && (props.modelState.models.length || props.modelState.efforts.length)}>
                <Menu placement="top"
                  align="end"
                  popupClass={ui.menuSurface}
                  accessibilityLabel={t("message.model")}
                  trigger={
                    <View class="max-w-40 flex-row items-center gap-1 rounded-md px-1.5 py-1 hover:bg-secondary">
                      <Icon name="cpu" size={11} tone="muted" />
                      <Text class="text-xs font-medium text-muted-foreground" style={{ numberOfLines: 1 }}>
                        {props.modelState?.models.find((m) => m.id === props.modelState?.current.model)?.label
                          ?? props.modelState?.current.model
                          ?? t("message.model")}
                      </Text>
                      <Icon name="chevronDown" size={11} tone="muted" />
                    </View>
                  }
                >
                  <Each of={props.modelState?.models ?? []} key={(m) => m.id}>
                    {(model) => (
                      <MenuItem
                        class={ui.menuRow}
                        checked={props.modelState?.current.model === model().id}
                        accessibilityLabel={model().label}
                        disabled={!props.canManage || props.working}
                        onSelect={() => { if (props.canManage && !props.working) props.onSelectModel?.({ model: model().id }); }}
                      >
                        <Text class="text-xs text-foreground">{model().label}</Text>
                      </MenuItem>
                    )}
                  </Each>
                  <Each of={props.modelState?.efforts ?? []} key={effort => effort.id}>{effort => <MenuItem class={ui.menuRow}
                    checked={props.modelState?.current.effort === effort().id} disabled={!props.canManage || props.working}
                    onSelect={() => { if (props.canManage && !props.working) props.onSelectModel?.({ effort: effort().id }); }}>
                    <Text class="text-xs text-foreground">{effort().label}</Text>
                  </MenuItem>}</Each>
                </Menu>
              </If>
              <If when={Boolean(props.modelState?.current.model) && !(props.onSelectModel && props.canManage && props.modelState && (props.modelState.models.length || props.modelState.efforts.length))}>
                <Text class="max-w-40 text-xs text-muted-foreground" style={{ numberOfLines: 1 }}>{props.modelState?.current.model}</Text>
              </If>

              {/* Context usage badge if reported by herdr */}
              <If when={Boolean(props.pane.context)}>
                <View class="rounded-md bg-secondary/70 px-1.5 py-0.5">
                  <Text class="text-xs text-muted-foreground">
                    {props.pane.context?.window
                      ? `${Math.round(((props.pane.context.used ?? 0) / props.pane.context.window) * 100)}% ctx`
                      : `${Math.round((props.pane.context?.used ?? 0) / 1000)}k tok`}
                  </Text>
                </View>
              </If>
            </View>

            <View class="flex-row items-center gap-1.5">
              <If when={Boolean(props.submitting)}>
                <Text class="text-xs text-muted-foreground">{t("message.sending")}</Text>
              </If>
              <If when={props.onInterrupt && props.inputReady && (props.pane.agent_status === "working" || Boolean(props.submitting)) && props.canManage}>
                <IconButton icon="square" label={t("message.stop")} disabled={props.working} press={() => props.onInterrupt?.()} />
              </If>
              <Button testID="composer-send" accessibilityLabel={t("message.send")} disabled={!canSend()}
                onPress={() => { if (canSend()) props.onSubmit("immediate"); }}
                class="size-7 rounded-full bg-foreground items-center justify-center disabled:opacity-35 focus-visible:border-ring">
                <Icon name="arrowUp" size={15} tone={token("background")} />
              </Button>
            </View>
          </View>
        </If>
      </View>
    </View>
  );
}
