import { expect, open, test } from "nsh/test";
import { presets } from "./lib/theme.ts";

const roles = ["background", "foreground", "card", "card-foreground", "primary", "primary-foreground", "secondary", "secondary-foreground", "accent", "accent-foreground", "muted", "muted-foreground", "border", "input", "ring", "destructive", "sidebar", "sidebar-foreground", "sidebar-accent", "sidebar-muted", "marker", "terminal"];

const luminance = (hex: string): number => {
  const channels = [1, 3, 5].map((offset) => {
    const value = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
};
const contrast = (a: string, b: string): number => {
  const [high, low] = [luminance(a), luminance(b)].sort((left, right) => right - left);
  return (high + 0.05) / (low + 0.05);
};

test("every selectable preset has complete, readable light and dark palettes", () => {
  expect(new Set(presets.map(p => p.id)).size).toBe(presets.length);
  for (const preset of presets) {
    for (const palette of [preset.light, preset.dark]) {
      expect(Object.keys(palette).sort()).toEqual([...roles].sort());
      for (const value of Object.values(palette)) expect(value).toMatch(/^#[0-9A-F]{6}$/);
      expect(contrast(palette.background, palette.foreground)).toBeGreaterThan(4.5);
      expect(contrast(palette.primary, palette["primary-foreground"])).toBeGreaterThan(4.4);
      expect(contrast(palette.card, palette["card-foreground"])).toBeGreaterThan(4.5);
      // The terminal uses a dedicated surface, never the page background: ANSI black
      // (0) and white (15) must both stand apart from it, and its default text must read.
      expect(contrast(palette.terminal, palette.foreground)).toBeGreaterThanOrEqual(4.5);
      expect(palette.terminal.toUpperCase()).not.toBe("#000000");
      expect(palette.terminal.toUpperCase()).not.toBe("#FFFFFF");
    }
  }
});

test("appearance presets apply immediately, pin their mode, and persist per device", async () => {
  const app = await open("./App.tsx", { colorScheme: "light", width: 1280, height: 840 });
  await app.press("Settings");
  await app.waitFor("Light presets");
  expect(app.accessibility("label:Codex")?.selected).toBe(true);
  expect(app.accessibility("label:Swiss")?.selected).toBe(false);
  await app.press("label:Swiss");
  expect(app.storage()["ovis:appearance"]).toBe("swiss");
  expect(app.accessibility("label:Swiss")?.selected).toBe(true);
  expect(app.accessibility("label:Organic")?.selected).toBe(false);
  expect(app.viewStyle("id:shell-sidebar")?.backgroundColor).toBe("#f5f1e8ff");
  await app.press("label:Dashboard");
  expect(app.storage()["ovis:appearance"]).toBe("dashboard");
  expect(app.viewStyle("id:shell-sidebar")?.backgroundColor).toBe("#1e293bff");
  expect(app.accessibility("label:Dashboard")?.selected).toBe(true);
  expect(app.accessibility("label:Swiss")?.selected).toBe(false);
  const reopened = await open("./App.tsx", { colorScheme: "light", width: 800, height: 560, storage: app.storage() });
  await reopened.press("Settings");
  await reopened.waitFor("Dark presets");
  expect(reopened.accessibility("label:Dashboard")?.selected).toBe(true);
  expect(reopened.viewStyle("id:shell-sidebar")?.backgroundColor).toBe("#1e293bff");
});

test("turning off terminal ligatures survives reopening the workspace", async () => {
  const app = await open("./App.tsx", { width: 1280, height: 840 });
  await app.press("Settings");
  await app.press("label:Terminal");
  await app.press("label:Programming ligatures");
  expect(JSON.parse(app.storage()["ovis:settings"]!).terminalLigatures).toBe(false);
  const reopened = await open("./App.tsx", { width: 1280, height: 840, storage: app.storage() });
  await reopened.press("Settings");
  await reopened.press("label:Terminal");
  await reopened.press("label:Programming ligatures");
  expect(JSON.parse(reopened.storage()["ovis:settings"]!).terminalLigatures).toBe(true);
});
