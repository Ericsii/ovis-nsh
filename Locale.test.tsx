import { expect, open, test } from "nsh/test";
import { languages, resolveLanguage } from "./lib/i18n.ts";

test("regional preference matching falls back to a supported language, then English", () => {
  expect(resolveLanguage("system", ["fr-CA", "ZH_hans_CN", "en-US"])).toBe("zh");
  expect(resolveLanguage("system", ["fr", "de"])).toBe("en");
  expect(resolveLanguage("en", ["zh-CN"])).toBe("en");
  const slots = (text:string) => (text.match(/%\{\w+\}/g) ?? []).sort();
  for (const {catalog} of Object.values(languages)) {
    expect(Object.keys(catalog).sort()).toEqual(Object.keys(languages.en.catalog).sort());
    for (const key of Object.keys(catalog) as (keyof typeof catalog)[]) expect(slots(catalog[key])).toEqual(slots(languages.en.catalog[key]));
  }
});

test("changing language updates a visible parameter, controls and existing errors, and survives reopening", async () => {
  const opts = {locale:"zh-Hans-CN", width:1100,height:800,storage:{"ovis:last-address":"file:///invalid"}};
  const app = await open("./App.tsx", opts);
  await app.press("直接连接");
  await app.waitFor("请输入电脑的服务器地址，例如 http://127.0.0.1:7317。");
  await app.press("设置");
  expect(app.shows("浅色预设")).toBe(true);
  await app.press("English");
  expect(app.shows("Light presets")).toBe(true);
  expect(app.storage()["ovis:language"]).toBe("en");
  await app.press("label:Close");
  await app.press("Remote PCs");
  expect(app.texts().join(" ")).toContain("Use a PC origin");
  const reopened = await open("./App.tsx", {...opts,storage:app.storage()});
  await reopened.press("Settings");
  await reopened.press("id:language-system");
  expect(reopened.shows("浅色预设")).toBe(true);
  expect(reopened.storage()["ovis:language"]).toBe("system");
});
