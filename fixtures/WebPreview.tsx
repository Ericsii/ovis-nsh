import { mount, Scroll, Text, View } from "nsh";
import { IndexRow, ThemeTile, ui } from "../lib/Atlas.tsx";
import { appearance, presets, showAppearance } from "../lib/theme.ts";
import { en } from "../lib/locales/en.ts";

// ANSI-equivalent foregrounds for the static sample on light and dark backgrounds.
const inks = {
  light: { red: "#A11D2A", green: "#126633", yellow: "#805500", blue: "#174FA5", magenta: "#872087", cyan: "#00686C" },
  dark: { red: "#FF8589", green: "#86E996", yellow: "#F7CE68", blue: "#86B6FF", magenta: "#F3A0ED", cyan: "#79E3E8" },
};

function ShellSample() {
  const ink = () => inks[presets.find((preset) => preset.id === appearance())?.mode ?? "light"];
  return <View class="flex-1 gap-1 px-4 py-3">
    <View class="flex-row gap-2">
      <Text class="font-mono text-sm" style={{ color: ink().magenta }}>dev@ovis</Text>
      <Text class="font-mono text-sm" style={{ color: ink().cyan }}>~/work $</Text>
      <Text class="font-mono text-sm text-foreground">git status --short</Text>
    </View>
    <Text class="font-mono text-sm" style={{ color: ink().red }}> M README.md</Text>
    <Text class="font-mono text-sm" style={{ color: ink().green }}>A  fixtures/demo.ts</Text>
    <Text class="font-mono text-sm text-foreground">$ ls --color</Text>
    <View class="flex-row gap-3">
      <Text class="font-mono text-sm" style={{ color: ink().blue }}>fixtures/</Text>
      <Text class="font-mono text-sm" style={{ color: ink().yellow }}>device</Text>
      <Text class="font-mono text-sm" style={{ color: ink().cyan }}>latest@</Text>
    </View>
  </View>;
}

function WebPreview() {
  return (
    <View class="flex-1 min-h-0 bg-background">
      <Scroll class="flex-1">
        <View class="gap-4 p-4">
          <View class="gap-1">
            <Text class={ui.title}>Ovis appearance preview</Text>
            <Text class={ui.note}>Choose a preset to recolor the sample workspace.</Text>
          </View>
          <View class={ui.row}>
            {presets.map((preset) => {
              const palette = preset[preset.mode];
              return (
                <ThemeTile
                  label={en[preset.label]}
                  detail={en[preset.detail]}
                  colors={[palette.sidebar, palette.background, palette.card, palette.primary, palette.marker]}
                  selected={appearance() === preset.id}
                  press={() => showAppearance(preset.id)}
                />
              );
            })}
          </View>
          <View class="flex-row min-h-64 overflow-hidden rounded-lg border border-border">
            <View class="w-40 shrink-0 gap-2 bg-sidebar p-3">
              <Text class="text-lg font-semibold text-sidebar-foreground">Ovis</Text>
              <Text class={ui.railLabel}>Workspaces</Text>
              <IndexRow label="Ovis NSH" detail="Local workspace" selected disabled press={() => {}} />
            </View>
            <View class="flex-1 min-w-0">
              <View class="flex-row bg-accent">
                <View class="w-1 bg-marker" />
                <View class="gap-1 px-4 py-3">
                  <Text class="text-lg font-semibold text-accent-foreground">Terminal</Text>
                  <Text class={ui.note}>Private local / Ovis NSH</Text>
                </View>
              </View>
              <ShellSample />
              <Text class="border-t border-border bg-card px-4 py-2 text-xs text-muted-foreground">Static ANSI color sample</Text>
            </View>
          </View>
        </View>
      </Scroll>
    </View>
  );
}

showAppearance("ai-native");
mount(WebPreview);
