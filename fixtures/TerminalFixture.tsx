import "../lib/runtime.ts";
import { effect, mount, signal, Text, token, View } from "nsh";
import { Button } from "nsh/base";
import { Terminal, type TerminalRef } from "nsh/base";
import { presets, showAppearance, type PresetId } from "../lib/theme.ts";

/**
 * The evidence path for the terminal surface: a live ANSI sample on a native
 * Terminal over each appearance preset. The terminal paints its own surface
 * with `token("terminal")`, so ANSI black and white both stand apart from it.
 */
const ansi = "\u001b[0mNormal: \u001b[30m■0\u001b[0m \u001b[31m■1\u001b[0m \u001b[32m■2\u001b[0m \u001b[33m■3\u001b[0m \u001b[34m■4\u001b[0m \u001b[35m■5\u001b[0m \u001b[36m■6\u001b[0m \u001b[37m■7\u001b[0m\r\nBright: \u001b[90m■8\u001b[0m \u001b[91m■9\u001b[0m \u001b[92m■10\u001b[0m \u001b[93m■11\u001b[0m \u001b[94m■12\u001b[0m \u001b[95m■13\u001b[0m \u001b[96m■14\u001b[0m \u001b[97m■15\u001b[0m\r\n\u001b[32muser@ovis\u001b[0m:\u001b[34m~/workspace\u001b[0m$ \u001b[33mgit\u001b[0m \u001b[36mstatus\u001b[0m\r\n\u001b[31mmodified:\u001b[0m   \u001b[33msrc/App.tsx\u001b[0m\r\n";

function TerminalFixture() {
  let terminal: TerminalRef | undefined;
  const active = signal<PresetId>("ai-native");
  const choose = (id: PresetId): void => { showAppearance(id); active.set(id); terminal?.write("\u001b[2J\u001b[H" + ansi); };
  effect(() => { if (terminal) terminal.write(ansi); });
  return <View class="flex-1 bg-background p-3 gap-2">
    <View class="flex-row flex-wrap gap-1">
      {presets.map((preset) => <Button onPress={() => choose(preset.id)}><Text>{preset.id}</Text></Button>)}
    </View>
    <Text class="text-sm font-semibold text-foreground">Terminal: {active()}</Text>
    <Terminal ref={(ref) => { terminal = ref; if (ref) ref.write(ansi); }} testID="terminal-surface" class="flex-1 px-4 py-3" style={{ backgroundColor: token("terminal") }} scrollback={2000} fontSize={14} lineHeight={19} cursorClass="bg-foreground/70" accessibilityLabel="ANSI sample" />
  </View>;
}
mount(TerminalFixture);
