import type { ConversationResponse, ConversationTurn } from "../vendor/ovis/shared/protocol.ts";
import { HistoryChanged } from "./client.ts";

type Query = {from?: string; before?: string; since?: string; history_id?: string};
type Page = ConversationResponse;
export interface Transcript { turns: ConversationTurn[]; history?: string; }

/** One reader per visible selection. Edges during any read guarantee one newer read. */
export class TranscriptFeed {
  private live = true;
  private pending = false;
  private running = false;
  private latest?: Page;
  private prefix: ConversationTurn[] = [];
  constructor(private read: (query: Query) => Promise<Page>, private publish: (value: Transcript) => void, private fail: (cause: unknown) => void, private recovered?: () => void) {}
  close(): void { this.live = false; }
  async refresh(): Promise<void> {
    if (!this.live) return;
    this.pending = true;
    if (this.running) return;
    this.running = true;
    try {
      while (this.live && this.pending) {
        this.pending = false;
        try { await this.update(); if (this.live) this.recovered?.(); } catch (cause) { if (this.live) this.fail(cause); }
      }
    } finally { this.running = false; }
  }
  private async update(): Promise<void> {
    const last = this.latest;
    let next: Page, prefix = this.prefix;
    try {
      next = await this.read({...(last?.cursor ? {from:last.cursor} : {}), ...(last?.history_id ? {history_id:last.history_id} : {})});
      if (!this.live || next.recovery === "waiting" || next === last) return;
      if (!last || next.history_id !== last.history_id || next.source !== last.source || next.cursor === undefined || next.cursor === null) prefix = [];
      else if (last.cursor !== undefined && next.cursor !== last.cursor) {
        // 'from' is a bounded newest page, not a delta. Recover the intervening pages before publishing.
        const between: ConversationTurn[][] = [], seen = new Set<string>();
        let before: string | null | undefined = next.cursor;
        while (before !== last.cursor) {
          if (!before || seen.has(before)) throw new HistoryChanged();
          seen.add(before);
          const part = await this.read({before, ...(last.cursor ? {since:last.cursor} : {}), ...(next.history_id ? {history_id:next.history_id} : {})});
          if (!this.live || part.recovery === "waiting") return;
          if (part.history_id !== next.history_id || part.source !== next.source) throw new HistoryChanged();
          between.push(part.turns); before = part.cursor;
        }
        prefix = prefix.concat(...between.reverse());
      }
    } catch (cause) {
      if (!this.live || !(cause instanceof HistoryChanged) || !last) throw cause;
      next = await this.read({}); prefix = [];
      if (!this.live || next.recovery === "waiting") return;
    }
    this.latest = next; this.prefix = prefix;
    this.publish({turns:prefix.length ? prefix.concat(next.turns) : next.turns, history:next.history_id});
  }
}
