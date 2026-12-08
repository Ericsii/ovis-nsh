import joined from "../fixtures/assets/fonts/OvisTerminalMono-Regular.ttf";
import plain from "../fixtures/assets/fonts/OvisTerminalMonoPlain-Regular.ttf";

/** NSH registers imported faces before mount. Both have identical cell metrics. */
export function terminalFont(ligatures: boolean): string {
  return ligatures ? joined : plain;
}
