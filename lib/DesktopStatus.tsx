import { computed, effect, signal, Text, View } from "nsh";
import type { Machine } from "../vendor/ovis/shared/machines.ts";
import type { SystemReport } from "../vendor/ovis/shared/system.ts";
import { machinePath, type Connection } from "./client.ts";
import { Icon } from "./Icons.tsx";
import { t } from "./i18n.ts";

export function DesktopStatus(p: { connection: Connection | null; machine: Machine | undefined; name: string; workspace: string; status: string; ready: boolean; compact: boolean }) {
  const sample = signal<SystemReport | null>(null);
  const target = computed(() => p.machine?.state === "connected" && p.machine.kind !== "hc" ? p.machine.id : null);
  effect(() => {
    const active = p.connection, id = target();
    let current = true, timer: number | undefined;
    sample.set(null);
    if (!active || !id || p.compact) return;
    const load = async () => {
      try {
        const value = await active.request<SystemReport>(machinePath(id, "system"));
        if (!current || !Array.isArray(value?.disks)) return;
        sample.set(value);
        timer = setTimeout(load, 5000);
      } catch { if (current) sample.set(null); }
    };
    void load();
    return () => { current = false; clearTimeout(timer); };
  });
  const loadText = computed(() => {
    const value = sample();
    if (!value) return "";
    const disk = Math.max(-1, ...value.disks.map(d => d.percent));
    return [["CPU", value.cpu_percent], [t("status.memory"), value.memory?.percent], [t("status.disk"), disk]]
      .flatMap(([name, percent]) => typeof percent === "number" && percent >= 0 && percent <= 100 ? [`${name} ${Math.round(percent)}%`] : []).join(" · ");
  });
  return <View class="h-7 flex-row items-center gap-2 px-3 bg-muted border-t border-border">
    <Icon name="monitor" size={13} tone="muted"/>
    <Text class="text-xs text-foreground" style={{numberOfLines:1, maxWidth:"45%"}}>{p.name}{p.workspace ? ` › ${p.workspace}` : ""}</Text>
    <Text class="flex-1 text-xs text-muted-foreground" style={{numberOfLines:1}}>{loadText()}</Text>
    <View class={`size-1.5 rounded-full ${p.ready ? "bg-marker" : "bg-sidebar-muted"}`}/>
    <Text class="text-xs text-muted-foreground" style={{numberOfLines:1, maxWidth:"45%"}}>{p.status}</Text>
  </View>;
}
