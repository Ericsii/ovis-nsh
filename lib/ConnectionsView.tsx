import { computed, keymap, Scroll, Text, View } from "nsh";
import { Input } from "nsh/base";
import { Action, cardElevation, FieldLabel, IconButton, Notice, shift, ui } from "./Atlas.tsx";
import { Icon } from "./Icons.tsx";
import { show, t, type Copy } from "./i18n.ts";
import type { DiscoveredOrigin } from "./local.ts";

export interface ConnectionsViewProps {
  readonly compact: boolean;
  readonly connected: boolean;
  readonly working: boolean;
  readonly discovered?: readonly DiscoveredOrigin[];
  readonly address: string;
  readonly localStatus: Copy;
  readonly connectionIssue: { kind: "direct"; message: Copy } | null;
  readonly onAddressChange: (value: string) => void;
  readonly onConnectDirect: () => void;
  readonly onOpenLocal: (restart?: boolean) => void;
  readonly onBack: () => void;
}

export function ConnectionsView(props: ConnectionsViewProps) {
  const desktops = computed(() => props.discovered?.filter(pc => pc.ready && pc.kind === "ovis-desktop") ?? []);
  const back = () => {
    if (props.connected && !props.working) props.onBack();
  };
  keymap.bind("escape", back);
  return (
    <View class="flex-1 min-h-0 bg-background" style={shift()}>
      <View class="flex-row items-center gap-3 px-4 py-3 border-b border-border bg-card">
        <Text class="flex-1 text-base font-semibold text-foreground">{t("shell.connections")}</Text>
        <If when={props.connected && !props.working}><IconButton icon="x" label={t("shell.back")} press={back} /></If>
      </View>
      <Scroll class="flex-1 min-h-0" contentClass={props.compact ? "items-center p-3" : "items-center p-6"}>
        <View class="w-full max-w-2xl gap-4">
          <View class={ui.group} style={cardElevation(false)}>
            <View class="flex-row items-center gap-2"><Icon name="monitor" size={17} tone="muted" /><Text class={ui.title}>{t("local.name")}</Text></View>
            <Text class={ui.note}>{show(props.localStatus)}</Text>
            <Text class={ui.body}>{t("local.help")}</Text>
            <View class={ui.row}>
              <Action tone="primary" label={t("local.open")} disabled={props.working} press={() => props.onOpenLocal(false)} />
              <Action tone="quiet" label={t("local.restart")} disabled={props.working} press={() => props.onOpenLocal(true)} />
            </View>
            <Each of={desktops()} key={pc => pc.origin}>{pc => (
              <View class="flex-row flex-wrap items-center gap-2 border-t border-border pt-2">
                <View class="flex-1 min-w-0"><Text class={ui.label}>{t("shell.ovisDesktop", { port: pc().port })}</Text><Text class="font-mono text-xs text-muted-foreground">{pc().origin}</Text></View>
                <Action label={t("pair.open")} disabled={props.working} press={() => { props.onAddressChange(pc().origin); props.onConnectDirect(); }} />
              </View>
            )}</Each>
          </View>

          {/* Direct Ovis Server Card */}
          <View class={ui.group} style={cardElevation(false)}>
            <View class="flex-row items-center gap-2"><Icon name="server" size={17} tone="muted" /><Text class={ui.title}>{t("pair.direct")}</Text></View>
            <Text class={ui.note}>{t("pair.directHelp")}</Text>
            <FieldLabel text={t("pair.address")} />
            <Input
              class={ui.field}
              value={props.address}
              autoCapitalize="none" autoCorrect={false} readonly={props.working}
              onSubmit={() => { if (!props.working && props.address.trim()) props.onConnectDirect(); }}
              onChange={({ value }) => props.onAddressChange(value)}
              accessibilityLabel={t("pair.address")}
            />
            <If when={props.connectionIssue?.kind === "direct"}>
              <Notice error text={show(props.connectionIssue?.message ?? "")} />
            </If>
            <Action label={t("pair.connect")} disabled={props.working || !props.address.trim()} press={props.onConnectDirect} />
          </View>
        </View>
      </Scroll>
    </View>
  );
}
