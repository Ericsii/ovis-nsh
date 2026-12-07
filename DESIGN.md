---
name: Ovis NSH
description: A native terminal workspace with six appearance presets and one structural language.
colors:
  background: "#F8FAFC"
  foreground: "#1E293B"
  card: "#FFFFFF"
  card-foreground: "#1E293B"
  primary: "#7C3AED"
  primary-foreground: "#FFFFFF"
  secondary: "#F1F5F9"
  secondary-foreground: "#1E293B"
  accent: "#EDE9FE"
  accent-foreground: "#6D28D9"
  muted: "#F1F5F9"
  muted-foreground: "#475569"
  border: "#E2E8F0"
  input: "#64748B"
  ring: "#8B5CF6"
  destructive: "#953F32"
  sidebar: "#F1F5F9"
  sidebar-foreground: "#1E293B"
  sidebar-accent: "#E2E8F0"
  sidebar-muted: "#475569"
  marker: "#7C3AED"
  terminal: "#EDF1F7"
  dark-background: "#0F172A"
  dark-foreground: "#E2E8F0"
  dark-card: "#172033"
  dark-card-foreground: "#E2E8F0"
  dark-primary: "#A78BFA"
  dark-primary-foreground: "#1E1B4B"
  dark-secondary: "#1E293B"
  dark-secondary-foreground: "#E2E8F0"
  dark-accent: "#312E81"
  dark-accent-foreground: "#DDD6FE"
  dark-muted: "#1B2537"
  dark-muted-foreground: "#A5B4C8"
  dark-border: "#2C3A4F"
  dark-input: "#7C8AA0"
  dark-ring: "#A78BFA"
  dark-destructive: "#F0A698"
  dark-sidebar: "#131C2E"
  dark-sidebar-foreground: "#E2E8F0"
  dark-sidebar-accent: "#26334A"
  dark-sidebar-muted: "#A5B4C8"
  dark-marker: "#A78BFA"
  dark-terminal: "#0B1220"
typography:
  wordmark: {fontSize: "24px", fontWeight: 700}
  headline: {fontSize: "24px", fontWeight: 600}
  title: {fontSize: "18px", fontWeight: 600}
  body-large: {fontSize: "18px"}
  body: {fontSize: "16px"}
  action: {fontSize: "14px", fontWeight: 500}
  label: {fontSize: "14px", fontWeight: 600}
  note: {fontSize: "14px"}
  index-label: {fontSize: "12px", fontWeight: 600}
  status: {fontSize: "12px"}
  terminal-default: {fontFamily: monospace, fontSize: "14px", lineHeight: "19px"}
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
spacing:
  rule: "1px"
  marker: "4px"
  tight: "4px"
  related: "8px"
  group: "12px"
  inset: "16px"
  section: "24px"
  wide-inset: "32px"
motion:
  feedback: "160ms"
  reveal: "160ms"
  easing: "ease-out"
components:
  action-primary: {backgroundColor: "{colors.primary}", textColor: "{colors.primary-foreground}", typography: "{typography.label}", rounded: "{rounded.md}", padding: "8px 12px"}
  action-secondary: {backgroundColor: "{colors.card}", textColor: "{colors.foreground}", typography: "{typography.action}", rounded: "{rounded.md}", padding: "8px 12px"}
  action-quiet: {backgroundColor: transparent, textColor: "{colors.foreground}", typography: "{typography.action}", rounded: "{rounded.md}", padding: "8px 12px"}
  action-chosen: {backgroundColor: "{colors.accent}", textColor: "{colors.accent-foreground}", typography: "{typography.action}", rounded: "{rounded.md}", padding: "8px 12px"}
  action-danger: {backgroundColor: "{colors.destructive}", textColor: "{colors.background}", typography: "{typography.label}", rounded: "{rounded.md}", padding: "8px 12px"}
  field: {backgroundColor: "{colors.card}", textColor: "{colors.foreground}", typography: "{typography.body}", rounded: "{rounded.md}", padding: "8px 12px"}
  index-row: {rounded: "{rounded.md}", backgroundColor: transparent, textColor: "{colors.sidebar-foreground}", typography: "{typography.action}"}
  index-row-selected: {rounded: "{rounded.md}", backgroundColor: "{colors.accent}", textColor: "{colors.accent-foreground}", typography: "{typography.label}"}
  appearance-tile: {backgroundColor: "{colors.card}", textColor: "{colors.foreground}", rounded: "{rounded.lg}", padding: "{spacing.group}"}
  appearance-tile-selected: {backgroundColor: "{colors.card}", textColor: "{colors.foreground}", rounded: "{rounded.lg}", borderColor: "{colors.ring}"}
  context-header: {backgroundColor: "{colors.card}", textColor: "{colors.foreground}", typography: "{typography.headline}"}
  menu: {backgroundColor: "{colors.card}", textColor: "{colors.foreground}", typography: "{typography.body}", rounded: "{rounded.lg}", padding: "{spacing.tight}"}
  notice: {rounded: "{rounded.md}", backgroundColor: "{colors.accent}", textColor: "{colors.accent-foreground}", typography: "{typography.note}", padding: "8px 16px"}
  notice-error: {rounded: "{rounded.md}", textColor: "{colors.destructive}", padding: "8px 16px"}
  terminal: {backgroundColor: "{colors.terminal}", typography: "{typography.terminal-default}", padding: "12px 16px"}
  message-composer: {backgroundColor: "{colors.muted}", textColor: "{colors.foreground}", padding: "{spacing.related}"}
  custom-answer-dock: {backgroundColor: "{colors.muted}", textColor: "{colors.foreground}", padding: "8px 16px"}
  draft-recovery: {rounded: "{rounded.md}", backgroundColor: "{colors.accent}", textColor: "{colors.foreground}", padding: "8px 12px"}
---

# Design System: Ovis NSH

## Overview

**Creative North Star: "Workspace first"**

The shell is a native developer workspace: a quiet navigation rail, a single context bar, and a work area that owns the middle of the window. Identity comes from six appearance presets, not from one fixed palette. Every preset keeps the same structure, contrast discipline, and keyboard behavior; only the tokens change.

The old field-guide Atlas identity (pine index, sage header, ochre edge) is retired. The reference `.impeccable/mocks/decision/atlas.html` is an anti-reference: do not reintroduce its palette, its heavy header wash, or its decorative edge.

**Key Characteristics:**

- Six palettes: Swiss, Organic and AI-Native (light), OLED, Cyberpunk and Dashboard (dark), each with both appearance maps
- A navigation rail with a marker-ruled selected row and a flat card-colored context bar
- Flat surfaces and hairline divisions; elevation only through native menus and popups
- Native UI type, with monospace reserved for terminal output, file contents, tool output and pairing identities
- Fast native feedback: 160 ms color transitions, a 160 ms pane-tool entrance, and `LayoutAnimation` for the composer's frame change

The final component and token reference is `nsh.json`, `lib/theme.ts`, `lib/Atlas.tsx`, `App.tsx` and `lib/PaneTools.tsx`. The built light and dark values in the frontmatter are the default preset, AI-Native; every preset's full table lives in `lib/theme.ts`.

## Colors

Each preset defines all 21 roles for light and dark. NSH resolves the active map from `theme.cssVars`, and `showAppearance` replaces the whole palette at runtime with `setTheme` and pins the appearance with `setColorScheme`. The frontmatter shows the AI-Native preset, the bundled default.

### Presets

| Preset | Mode | Source style | Signal |
| --- | --- | --- | --- |
| Swiss | light | Minimalism / International Typographic | Black rule on paper white |
| Organic | light | Organic biophilic | Sage green on warm paper |
| AI-Native | light | AI product surfaces | Violet on slate |
| OLED | dark | Dark-mode OLED | Phosphor green and gold on true black |
| Cyberpunk | dark | Cyberpunk neon | Cyan and yellow on black |
| Dashboard | dark | Data-dense dashboard | Blue on deep navy |

### Primary

- `primary` fills the main commit action: Create workspace, Pair PC, Save file. `primary-foreground` is the ink over it. The same role marks transcript speaker labels and directory names.
- OLED and Cyberpunk use a high-chroma signal with black ink; the light presets use a deep fill with white ink.

### Selection

- `accent` and `accent-foreground` fill the selected index row, the chosen tab or tool, selected prompt options, the settings tile highlight and informational notices.
- `secondary` is the hover wash for secondary and quiet actions; `sidebar-accent` is the rail's hover wash.

### Marker

- `marker` is the preset's identity color: the 4-unit rule inside the selected index row, the appearance tile's selected rule, and the short rule beside the context heading. It is never decorative: it always marks a named selection or the active context.
- Swiss uses black, Organic sage, AI-Native violet, OLED gold, Cyberpunk yellow, Dashboard amber.

### Neutral

- `background` is the work surface; `foreground` carries text. `sidebar` carries navigation, with `sidebar-foreground` for rows and `sidebar-muted` for metadata and group labels.
- `card` serves fields, menus, the context bar, the file browser and appearance tiles; `muted` distinguishes the composer and tool headings; `muted-foreground` carries context, notes and status.
- `border` divides regions; `input` strokes editable fields; `ring` marks visible keyboard focus and the selected appearance tile.
- `terminal` is the terminal's own surface, never the page `background`: a preset's near-white paper for light presets and near-black for dark presets, chosen so the fixed ANSI palette keeps black and white distinguishable and command colors vivid.

### Destructive

- `destructive` marks errors and destructive actions. An error notice uses the token at 10% fill and 40% border opacity; the close confirmation uses the same 10% fill with a solid destructive action.

### Terminal surface

The native `Terminal` draws a program's own ANSI colors from a fixed VS Code 16-color palette. Its default text is the theme's `foreground` and its default background is the view's own, so the terminal must not reuse `background`: a pure-white light surface erases ANSI white and a pure-black dark surface erases ANSI black. Each preset therefore names a dedicated `terminal` surface, slightly tinted off the page background, and App.tsx paints the Terminal with `token("terminal")` (reactive across preset switches); the fixed class compiler does not generate a `bg-terminal` utility, so the token is applied through the style. Every preset keeps `terminal` vs `foreground` at 4.5:1 or better and neither pure black nor pure white; `Theme.test.tsx` asserts it for all six. The ANSI sample fixture and its screenshots are `.impeccable/review/terminal-*.png`.

**The Named Context Rule.** The context bar's short marker and its written heading always appear together: the rule marks the context, the heading names it. A colored rule without a name is not a status signal.

## Typography

The UI uses NSH's native default face and Tailwind's utility scale. Wordmark and heading are 24 semibold; forms and pane headings are 18. Body is 16, controls and helper text 14, section labels and footer text 12. Uppercase is limited to rail group labels.

NSH utility dimensions are logical points; the frontmatter expresses them in `px`. Terminal text defaults to 14 pt and Settings adjusts it from 10 to 24 pt, passing the size plus five as line height. Monospace is also used for file editing, transcript tool output and pairing verification.

## Layout

- The desktop window defaults to 1280 × 840 with a minimum of 800 × 560. The rail is 270 logical units wide. Private local is pinned above the scrolling machine, workspace and pane list; Remote PCs and Settings are pinned below it.
- Compact mode starts when the content root is below 1000 wide or below 650 high: the rail narrows to 178, the context bar tightens, and the tab/pane bands collapse to the tool row when a tool is open.
- Settings is a scrolling stack of bordered card groups: Appearance first, then Language, terminal text size, and Security. The Appearance group shows three light presets, then three dark presets, each tile 244 wide and wrapping at narrow widths.
- Text files shows a 232-unit directory beside the editor at 750 or wider; below that it shows directory or file.

## Elevation & Depth

Flat by design. Tone and hairlines separate the rail, context bar, work surface, inset cards and utility bands. Native menus and popups are the only overlaid surfaces. Presets define no shadows; selection is a tone change plus the marker rule and the focus ring.

## Shapes

The rail, context bar, terminal and pinned docks keep square structural edges. Buttons, fields, menu rows, notices, appearance tiles, file rows and prompt options use the 6-unit radius; menus and appearance tiles group at 8. The marker rule is a solid strip clipped inside its tile, and the same slot stays reserved on unselected index rows so labels stay aligned.

## Motion

Motion is native and short; it never delays content.

- **Appearance transition:** every shell surface (`shift()` in `lib/Atlas.tsx`) declares `transitionProperty: "background-color, border-color, color, opacity"` with a 160 ms ease-out duration, so a preset switch tweens instead of snapping. With reduced motion the duration is 0.
- **Selected-row and tool feedback:** buttons and index rows carry the same color transition; pressed states use Tailwind `active:` classes. No scale or bounce.
- **Pane/tool reveal:** `Reveal` creates a `createMotion` entrance (`opacity` 0→1, `translateY` 6→0, 160 ms) around pane tools. NSH lands the motion without moving when the user asks for less motion.
- **Composer frame change:** switching to Files or Agent prompt calls `LayoutAnimation.configureNext(LayoutAnimation.create(160, "easeInEaseOut"))` before the layout change, skipped under reduced motion.

No looping animation exists in the shell.

## Components

### Rail and context bar

The rail carries the Ovis wordmark with an NSH badge, a pinned This computer group, the scrolling machine/workspace/pane tree, and pinned Connections and Settings rows. The selected row uses the preset accent, semibold text, and the marker rule; the same slot is reserved on unselected rows.

The context bar is `card` with a hairline bottom. A 4 × 20 marker rule sits beside the one-line heading, followed by the source / machine context line. A connected session exposes the Connection actions menu at the end. The header never uses an accent wash: the work surface stays the brightest region.

### Actions, fields and menus

- `Action` wraps the native NSH button. Primary is solid `primary`; secondary is an outlined card surface; quiet is transparent; chosen is `accent`. Secondary and quiet hover on `secondary` and press on `accent`. Primary uses 90% opacity on hover and 80% while pressed; danger uses 90%. Disabled is 45% opacity; visible focus uses the `ring` border.
- Labeled `Input` fields use the card surface with the input stroke and the ring color on focus. The same field treatment appears in create, rename, connection and composer forms.
- Connection and Manage menus align to the end of their triggers, with a bordered card popup, compact padding, and accent row highlighting on hover or focus.

### Appearance tiles

Each tile shows a five-swatch strip (background, foreground, card, card-foreground, primary), the preset name and a one-line description. The selected tile is bordered by `ring` and marked by the preset marker rule; the native button exposes its selected state to accessibility. Choosing a tile calls `chooseAppearance`, which applies `setTheme` + `setColorScheme` immediately and stores `ovis:appearance`.

### Empty, notice and confirmation states

Private local's empty state pairs a clear ownership statement with Create workspace. Connection errors use inline notices beside the relevant field. Close confirmation sits above the pane body and names the object and machine before the destructive action and Keep open.

A file revision conflict keeps the editor draft visible, shows Unsaved and disables Save file. The recovery card offers Replace draft… and then an inline confirmation; Keep editing returns to the recovery message, and Discard draft and reload PC version reloads the PC file. A failed reload keeps the draft and reports the error inline.

### Terminal and pane tools

The native `Terminal` keeps its dedicated `terminal` surface with a 16 × 12 inset; the cursor uses foreground at 70% and stays visible on both light and dark terminal surfaces. Terminal output keeps its own emulator colors. The delivery composer keeps a visible Message label, Send message, Queue and Hold, and pending rows pair a written state with Send now and Discard.

Pane tools share the context bar. A muted tool heading names Chat transcript, Files or Agent prompt and carries Refresh view and Back to terminal. Chat separates turns with hairlines. Prompt options pair an accent fill and ring border with a written `Selected:` prefix. Files separate path, revision state and save controls from the editor.

### Native examples

```tsx
import { Input } from "nsh/base";
import { Action, FieldLabel, IndexRow, Notice, ThemeTile, ui } from "./lib/Atlas.tsx";

export function ShellExamples(props: {
  selected: boolean;
  label: string;
  colors: string[];
  press(): void;
  name: string;
  setName(value: string): void;
}) {
  return (
    <>
      <IndexRow label={props.label} selected={props.selected} press={props.press} />
      <Action tone="primary" label="Create workspace" press={props.press} />
      <ThemeTile label={props.label} detail="…" colors={props.colors} selected={props.selected} press={props.press} />
      <FieldLabel text="Workspace name" />
      <Input class={ui.field} value={props.name} onChange={({ value }) => props.setName(value)} accessibilityLabel="Workspace name" />
      <Notice error text="…" />
    </>
  );
}
```

## Do's and Don'ts

### Do:

- **Do** let the preset change every surface; never hard-map a preset color outside `lib/theme.ts`.
- **Do** keep the marker rule paired with a written selection or context.
- **Do** keep the work surface brighter than the rail and the context bar.
- **Do** check density at 1280 × 840 and 800 × 560 in light and dark presets.

### Don't:

- **Don't** reintroduce the pine/sage/ochre Atlas palette, the sage header wash, or the fixed ochre edge.
- **Don't** add color-based status without a written label.
- **Don't** add decorative or looping motion; motion is 160 ms and native only.
