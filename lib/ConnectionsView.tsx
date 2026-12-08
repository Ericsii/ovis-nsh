import { computed, effect, keymap, Scroll, signal, Text, View, type ScrollRef } from "nsh";
import { Input } from "nsh/base";
import type { RelayDevice } from "../vendor/ovis/shared/relay-device.ts";
import { Action, cardElevation, FieldLabel, IconButton, Notice, shift, ui } from "./Atlas.tsx";
import { Icon } from "./Icons.tsx";
import { show, t, type Copy } from "./i18n.ts";
import type { DiscoveredOrigin } from "./local.ts";

export interface ConnectionsViewProps {
  readonly compact: boolean;
  readonly connected: boolean;
  readonly working: boolean;
  readonly relayWorking: boolean;
  readonly paired: readonly RelayDevice[];
  readonly discovered?: readonly DiscoveredOrigin[];
  readonly code: string;
  readonly relay: string;
  readonly address: string;
  readonly localStatus: Copy;
  readonly connectionIssue: { kind: "relay" | "direct"; message: Copy } | null;
  readonly verification: { heading: Copy; detail: Copy } | null;
  readonly consentOpen: boolean;
  readonly onCodeChange: (value: string) => void;
  readonly onRelayChange: (value: string) => void;
  readonly onAddressChange: (value: string) => void;
  readonly onConnectRelay: (saved?: RelayDevice) => void;
  readonly onConnectDirect: () => void;
  readonly onForgetDevice: (serverId: string) => void;
  readonly onOpenLocal: (restart?: boolean) => void;
  readonly onResolveConsent: () => void;
  readonly onCancelPairing: () => void;
  readonly onBack: () => void;
}

export function ConnectionsView(props: ConnectionsViewProps) {
  const forget = signal<string | null>(null);
  const desktops = computed(() => props.discovered?.filter(pc => pc.ready && pc.kind === "ovis-desktop") ?? []);
  let body: ScrollRef | null = null;
  effect(() => { if (props.verification) body?.scrollTo({y: 0}); });
  const back = () => {
    if (props.relayWorking || props.verification) props.onCancelPairing();
    else if (forget()) forget.set(null);
    else if (props.connected && !props.working) props.onBack();
  };
  keymap.bind("escape", back);
  return (
    <View class="flex-1 min-h-0 bg-background" style={shift()}>
      <View class="flex-row items-center gap-3 px-4 py-3 border-b border-border bg-card">
        <Text class="flex-1 text-base font-semibold text-foreground">{t("shell.connections")}</Text>
        <If when={props.connected && !props.working}><IconButton icon="x" label={t("shell.back")} press={back} /></If>
      </View>
      <Scroll ref={ref => {body = ref;}} class="flex-1 min-h-0" contentClass={props.compact ? "items-center p-3" : "items-center p-6"}>
      <View class="w-full max-w-2xl gap-4">
        <If when={props.verification === null}>
          <View class={ui.group} style={cardElevation(false)}>
            <View class="flex-row items-center gap-2"><Icon name="monitor" size={17} tone="muted"/><Text class={ui.title}>{t("local.name")}</Text></View>
            <Text class={ui.note}>{show(props.localStatus)}</Text>
            <Text class={ui.body}>{t("local.help")}</Text>
            <View class={ui.row}>
              <Action tone="primary" label={t("local.open")} disabled={props.working} press={() => props.onOpenLocal(false)} />
              <Action tone="quiet" label={t("local.restart")} disabled={props.working} press={() => props.onOpenLocal(true)} />
            </View>
            <Each of={desktops()} key={pc => pc.origin}>{pc => (
              <View class="flex-row flex-wrap items-center gap-2 border-t border-border pt-2">
                <View class="flex-1 min-w-0"><Text class={ui.label}>{t("shell.ovisDesktop", {port:pc().port})}</Text><Text class="font-mono text-xs text-muted-foreground">{pc().origin}</Text></View>
                <Action label={t("pair.open")} disabled={props.working} press={() => {props.onAddressChange(pc().origin); props.onConnectDirect();}} />
              </View>
            )}</Each>
          </View>

          {/* Direct Ovis Server Card */}
          <View class={ui.group} style={cardElevation(false)}>
            <View class="flex-row items-center gap-2"><Icon name="server" size={17} tone="muted"/><Text class={ui.title}>{t("pair.direct")}</Text></View>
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

          {/* Remote PCs (Relay Pairing) Card */}
          <View class={ui.group} style={cardElevation(false)}>
            <View class="flex-row items-center gap-2"><Icon name="laptop" size={17} tone="muted"/><Text class={ui.title}>{t("pair.optional")}</Text></View>
            <Each of={props.paired} key={(item) => item.server_id}>
              {(pc) => (
                <View class="flex-row flex-wrap items-center gap-2 border-b border-border/60 py-2">
                  <View class="flex-1 min-w-0">
                    <Text class={ui.label}>{pc().name ?? pc().server_id}</Text>
                    <Text class={ui.note}>{pc().relay}</Text>
                  </View>
                  <If when={forget() === pc().server_id} else={<View class={ui.row}>
                    <Action label={t("pair.open")} disabled={props.working} press={() => props.onConnectRelay(pc())} />
                    <IconButton icon="trash" label={`${t("pair.forget")} · ${pc().name ?? pc().server_id}`} disabled={props.working} press={() => forget.set(pc().server_id)} />
                  </View>}>
                    <View class={ui.row}><Action tone="quiet" label={t("shell.cancel")} press={() => forget.set(null)} />
                      <Action tone="danger" label={t("pair.forget")} disabled={props.working} press={() => { forget.set(null); props.onForgetDevice(pc().server_id); }} />
                    </View>
                  </If>
                </View>
              )}
            </Each>
            <Text class={ui.note}>{t("pair.help")}</Text>
            <FieldLabel text={t("pair.code")} />
            <Input
              class={ui.field}
              value={props.code}
              autoCapitalize="none" autoCorrect={false} readonly={props.working}
              onSubmit={() => { if (!props.working && props.code.trim()) props.onConnectRelay(); }}
              onChange={({ value }) => props.onCodeChange(value)}
              accessibilityLabel={t("pair.code")}
              placeholder={t("pair.placeholder")}
            />
            <If when={props.connectionIssue?.kind === "relay"}>
              <Notice error text={show(props.connectionIssue?.message ?? "")} />
            </If>
            <FieldLabel text={t("pair.relay")} />
            <Input
              class={ui.field}
              value={props.relay}
              autoCapitalize="none" autoCorrect={false} readonly={props.working}
              onChange={({ value }) => props.onRelayChange(value)}
              accessibilityLabel={t("pair.relay")}
              placeholder="wss://relay.ovis.sh"
            />
            <View class={ui.row}>
              <Action
                tone="primary"
                label={props.relayWorking ? t("pair.connecting") : t("pair.start")}
                disabled={props.working || !props.code.trim()}
                press={() => props.onConnectRelay()}
              />
              <If when={props.relayWorking}>
                <Action label={t("shell.cancel")} press={props.onCancelPairing} />
              </If>
            </View>
          </View>
        </If>

        {/* Active Relay SAS / Fingerprint Verification */}
        <If when={props.verification !== null}>
          <View class="rounded-xl border border-border bg-card p-5 gap-4" style={cardElevation(true)}>
            <View class="flex-row items-center gap-2"><Icon name="shieldCheck" size={20} tone="primary"/><Text class={`flex-1 ${ui.title}`}>{show(props.verification?.heading ?? "")}</Text></View>
            <Text class="rounded-lg p-3 bg-secondary border border-border text-foreground font-mono text-base" style={{userSelect:"text"}}>{show(props.verification?.detail ?? "").split("\n")[0]}</Text>
            <Text class={ui.body}>{show(props.verification?.detail ?? "").split("\n").slice(1).join("\n")}</Text>
            <View class={ui.row}>
              <If when={props.consentOpen}>
                <Action tone="primary" label={t("pair.matches")} press={props.onResolveConsent} />
              </If>
              <Action label={t("pair.cancel")} press={props.onCancelPairing} />
            </View>
          </View>
        </If>

      </View>
    </Scroll>
    </View>
  );
}
