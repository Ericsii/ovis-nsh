import { cleanup, effect, token } from "nsh";
import { Terminal, type TerminalRef } from "nsh/base";
import type { HerdrPane } from "../vendor/ovis/shared/protocol.ts";
import type { Connection, Socket } from "./client.ts";
import { t } from "./i18n.ts";
import { appSettings } from "./settings.ts";
import { terminalFont } from "./terminalFont.ts";

export function InactiveTerminalView(props: {
  readonly connection: Connection | null;
  readonly machine: string;
  readonly pane: HerdrPane;
  readonly visible: boolean;
}) {
  let termRef: TerminalRef | undefined;
  let grid = { cols: 120, rows: 30 };

  effect(() => {
    const conn = props.connection;
    const machine = props.machine;
    const paneId = props.pane.pane_id;
    if (!conn || !props.visible) return;
    let live = true;
    const socket: Socket = conn.socket(machine);
    const buffered: string[] = [];

    socket.onOpen = () => {
      if (!live) return;
      try {
        socket.send({ type: "role", mode: "observe" });
        socket.send({ type: "attach", pane_id: paneId, cols: grid.cols, rows: grid.rows, keep_size: true });
      } catch {}
    };
    socket.onMessage = (message) => {
      if (!live) return;
      if (message.type === "pty-data" && message.pane_id === paneId) {
        if (termRef) {
          if (buffered.length > 0) {
            termRef.write(buffered.splice(0).join(""));
          }
          termRef.write(message.data);
        } else {
          buffered.push(message.data);
        }
      }
    };

    cleanup(() => {
      live = false;
      try { socket.send({ type: "detach", pane_id: paneId }); } catch {}
      socket.close();
    });
  });

  const fontSize = () => appSettings().terminalFontSize;

  return (
    <Terminal
      ref={(ref) => { termRef = ref; }}
      class="flex-1 px-3 py-2"
      style={{ backgroundColor: token("terminal") }}
      scrollback={4000}
      fontFamily={terminalFont(appSettings().terminalLigatures)}
      fontSize={fontSize()}
      lineHeight={fontSize() + 5}
      cursorClass="bg-transparent"
      accessibilityLabel={t("tool.terminalLabel")}
      onResize={({ cols, rows }) => {
        if (cols > 1 && rows > 1) grid = { cols, rows };
      }}
    />
  );
}
