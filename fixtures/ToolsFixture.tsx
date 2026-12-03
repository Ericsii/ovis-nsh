import "../lib/runtime.ts";
import { mount, signal, Text, View } from "nsh";
import { Button } from "nsh/base";
import { PaneTools } from "../lib/PaneTools.tsx";
import { directConnection, type Connection } from "../lib/client.ts";
import type { HerdrPane } from "../vendor/ovis/shared/protocol.ts";

const first: HerdrPane = { pane_id: "pane-one", workspace_id: "work-one", tab_id: "tab-one", terminal_id: "term-one", revision: 1, focused: true, agent_status: "blocked", cwd: "/fixture", label: "Fixture pane" };
function ToolsFixture() {
  const pane = signal(first), view = signal<"chat" | "files" | "prompt" | null>("files"), revision = signal(0), error = signal("");
  const connection: Connection = directConnection("http://fixture.test");
  return <View class="flex-1">
    <View class="flex-row gap-2"><Button onPress={() => view.set("chat")}><Text>Show chat</Text></Button><Button onPress={() => pane.set({...pane(), revision:pane().revision+1})}><Text>Snapshot</Text></Button><Button onPress={() => view.set("files")}><Text>Show files</Text></Button><Button onPress={() => view.set("prompt")}><Text>Show prompt</Text></Button><Button onPress={() => { pane.set(pane().pane_id === "pane-one" ? { ...first, pane_id: "pane-two" } : first); }}><Text>Switch fixture pane</Text></Button><Button onPress={() => revision.update((value) => value + 1)}><Text>Invalidate fixture</Text></Button></View>
    <Text>{error()}</Text>
    <PaneTools connection={connection} pane={pane()} machine="local" active={view()} readOnly={false} revision={revision()} report={(cause) => error.set(String(cause))} clearError={() => error.set("")} close={() => view.set(null)} />
  </View>;
}
mount(ToolsFixture);
