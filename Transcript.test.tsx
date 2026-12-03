import "./lib/runtime.ts";
import { expect, test } from "nsh/test";
import { TranscriptFeed } from "./lib/transcript.ts";
import { HistoryChanged, PaneSession, type Connection, type Socket } from "./lib/client.ts";
import type { ClientMessage, ConversationResponse as Page, ServerMessage } from "./vendor/ovis/shared/protocol.ts";
const firstText = (turn: Page["turns"][number]): string => { const part = turn.parts[0]; return part?.kind === "text" ? part.text : ""; };
const page = (cursor:string | null, ...texts:string[]): Page => ({source:"omp-transcript",history_id:"one",cursor,turns:texts.map(text => ({role:"assistant",ts:null,parts:[{kind:"text",text}]}))});

test("invalidations during a read coalesce without losing the latest edge, and a moving tail retains older turns", async () => {
  const gate = Promise.withResolvers<Page>(), queries: object[] = [], seen: string[][] = [];
  const feed = new TranscriptFeed(async query => {
    queries.push(query);
    if (queries.length === 1) return gate.promise;
    if (query.before) return page("a", "first", "in between");
    return page("b", "newest");
  }, value => seen.push(value.turns.map(firstText)), cause => {throw cause;});
  const drain = feed.refresh();
  for (let i=0; i<15; ++i) void feed.refresh();
  expect(queries).toEqual([{}]); gate.resolve(page("a", "first")); await drain;
  expect(queries).toEqual([{}, {from:"a",history_id:"one"}, {before:"b",since:"a",history_id:"one"}]);
  expect(seen).toEqual([["first"],["first","in between","newest"]]);
});

test("a history conflict replaces, recovery retains, and an old selection cannot publish after reselect", async () => {
  const pending = Promise.withResolvers<Page>(); let count=0;
  const replies = [page(null,"old"), {...page(null),recovery:"waiting" as const}, new HistoryChanged(), {...page(null,"fresh"),history_id:"two"},pending.promise];
  const shown:string[] = [];
  const read = new TranscriptFeed(async () => {const result = replies[count++]!; if (result instanceof Error) throw result; return result;}, value => shown.push(firstText(value.turns[0]!)), error => {throw error;});
  await read.refresh(); await read.refresh(); expect(shown).toEqual(["old"]);
  await read.refresh(); expect(shown).toEqual(["old","fresh"]);
  const waiting = read.refresh(); read.close();
  const next = new TranscriptFeed(async () => page(null,"reselected"), value => shown.push(firstText(value.turns[0]!)), error => {throw error;});
  await next.refresh(); pending.resolve(page(null,"stale")); await waiting;
  expect(shown).toEqual(["old","fresh","reselected"]);
});

test("observer chat watch is enabled once, scoped across pane changes, hidden tools and reconnects", () => {
  const sent:ClientMessage[] = [], edges:string[] = [];
  let ws:Socket;
  const conn:Connection = {id:"fixture", name:"fixture", role:"watch", close(){}, request:async<T,>()=>({} as T), socket:()=>ws={send:v=>sent.push(v),close(){}}};
  const session = new PaneSession(conn,{changed:kind=>edges.push(kind), role(){},pending(){},reset(){},state(){},output(){},snapshot(){}});
  const receive = (m:ServerMessage) => ws.onMessage?.(m);
  session.showTool("chat"); session.connect("local"); ws!.onOpen?.(); session.select("a");
  receive({type:"features",connection:"fixture",features:["conversation-watch"]}); session.resize(80,24);
  session.select("a"); session.showTool("chat");
  receive({type:"conversation-changed",pane_id:"a",signature:"1"}); receive({type:"conversation-changed",pane_id:"a",signature:"1"});
  session.select("b"); receive({type:"conversation-changed",pane_id:"a",signature:"2"});
  receive({type:"conversation-changed",pane_id:"b",signature:"1"}); session.showTool(null);
  session.connect("local"); ws!.onOpen?.(); session.showTool("chat"); session.select("b");
  receive({type:"features",connection:"fixture",features:["conversation-watch"]});
  expect(edges).toEqual(["chat","chat"]);
  expect(sent.filter(v=>v.type === "conversation-watch").map(v=>[v.pane_id,v.enabled])).toEqual([["a",true],["a",false],["b",true],["b",false],["b",true]]);
});
