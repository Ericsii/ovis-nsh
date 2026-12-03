import { computed, locale, localeSettings, signal, Storage } from "nsh";
import { setLocale } from "nsh/i18n";
import { en } from "./locales/en.ts";
import { zh } from "./locales/zh.ts";

export type Key = keyof typeof en;
export type Catalog = Record<Key, string>;
export const languages = { en: { name: "English", catalog: en }, zh: { name: "简体中文", catalog: zh } } satisfies Record<string, {name: string; catalog: Catalog}>;
export type Language = keyof typeof languages;
export type Preference = "system" | Language;
export const languageOptions: Preference[] = ["system", ...Object.keys(languages) as Language[]];
export function resolveLanguage(preference: Preference, preferred: readonly string[]): Language {
  if (preference !== "system") return preference;
  for (const tag of preferred) {
    let candidate = tag.toLowerCase().replace(/_/g, "-");
    while (candidate) {
      const match = Object.keys(languages).find(code => code.toLowerCase() === candidate);
      if (match) return match as Language;
      const end = candidate.lastIndexOf("-");
      if (end < 0) break;
      candidate = candidate.slice(0, end);
    }
  }
  return "en";
}
export const preference = signal<Preference>("system");
export const language = computed(() => resolveLanguage(preference(), [...localeSettings().languages, locale()]));
const storageKey = "ovis:language";
let selection = 0;
function apply(value: Preference): void { preference.set(value); setLocale(value === "system" ? null : value); }
export async function restoreLanguage(): Promise<void> {
  const before = selection, saved = await Storage.getItem(storageKey);
  if (before === selection && languageOptions.includes(saved as Preference)) apply(saved as Preference);
}
export async function chooseLanguage(value: Preference): Promise<void> { ++selection; apply(value); await Storage.setItem(storageKey, value); }

type Slots<S> = S extends `${string}%{${infer N}}${infer Rest}` ? N | Slots<Rest> : never;
type Args<K extends Key> = [Slots<(typeof en)[K]>] extends [never] ? [] : [Record<Slots<(typeof en)[K]>, string | number>];
export function t<K extends Key>(key: K, ...args: Args<K>): string {
  const message = languages[language()].catalog[key] ?? en[key];
  const params = args[0] as Record<string, string | number> | undefined;
  return params ? message.replace(/%\{(\w+)\}/g, (_, name: string) => String(params[name])) : message;
}
// Keep authored messages lazy: an existing warning or connection status changes language in place.
export type Copy = string | (() => string);
export const show = (copy: Copy): string => typeof copy === "function" ? copy() : copy;
export class AppError extends Error {
  constructor(readonly copy: () => string) { super(copy()); }
}
