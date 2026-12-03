---
name: Ovis NSH
description: A native terminal workspace with a pine index and a named ochre context edge.
colors:
  background: "#F2F3EA"
  foreground: "#1D302B"
  card: "#FAFBF4"
  card-foreground: "#1D302B"
  primary: "#335E45"
  primary-foreground: "#FFFFFF"
  secondary: "#E4EADF"
  secondary-foreground: "#1D302B"
  accent: "#DBE7D8"
  accent-foreground: "#193F36"
  muted: "#E7EBE1"
  muted-foreground: "#50625A"
  border: "#C0CEC1"
  input: "#879A8B"
  ring: "#47715B"
  destructive: "#953F32"
  sidebar: "#193F36"
  sidebar-foreground: "#EDF3DF"
  sidebar-accent: "#30574B"
  sidebar-muted: "#BECEC0"
  marker: "#E8C865"
  dark-background: "#1B2421"
  dark-foreground: "#E5EDE2"
  dark-card: "#222E29"
  dark-card-foreground: "#E5EDE2"
  dark-primary: "#A8CEB5"
  dark-primary-foreground: "#142D23"
  dark-secondary: "#304038"
  dark-secondary-foreground: "#E5EDE2"
  dark-accent: "#334C3D"
  dark-accent-foreground: "#E4EFDE"
  dark-muted: "#28372F"
  dark-muted-foreground: "#B6C6BA"
  dark-border: "#44584B"
  dark-input: "#6E8775"
  dark-ring: "#DCCC89"
  dark-destructive: "#F0A698"
  dark-sidebar: "#112F28"
  dark-sidebar-foreground: "#EDF3DF"
  dark-sidebar-accent: "#284C40"
  dark-sidebar-muted: "#B8CABA"
  dark-marker: "#DDBD68"
typography:
  wordmark: {fontSize: "30px", fontWeight: 700}
  headline: {fontSize: "30px", fontWeight: 600}
  title: {fontSize: "20px", fontWeight: 600}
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
spacing:
  rule: "1px"
  marker: "4px"
  tight: "4px"
  related: "8px"
  group: "12px"
  inset: "16px"
  section: "24px"
  wide-inset: "32px"
components:
  action-primary: {backgroundColor: "{colors.primary}", textColor: "{colors.primary-foreground}", typography: "{typography.label}", rounded: "{rounded.md}", padding: "8px 12px"}
  action-secondary: {backgroundColor: "{colors.card}", textColor: "{colors.foreground}", typography: "{typography.action}", rounded: "{rounded.md}", padding: "8px 12px"}
  action-quiet: {backgroundColor: transparent, textColor: "{colors.foreground}", typography: "{typography.action}", rounded: "{rounded.md}", padding: "8px 12px"}
  action-chosen: {backgroundColor: "{colors.accent}", textColor: "{colors.foreground}", typography: "{typography.action}", rounded: "{rounded.md}", padding: "8px 12px"}
  action-danger: {backgroundColor: "{colors.destructive}", textColor: "{colors.background}", typography: "{typography.label}", rounded: "{rounded.md}", padding: "8px 12px"}
  field: {backgroundColor: "{colors.card}", textColor: "{colors.foreground}", typography: "{typography.body}", rounded: "{rounded.md}", padding: "8px 12px"}
  index-row: {rounded: "{rounded.md}", backgroundColor: transparent, textColor: "{colors.sidebar-foreground}", typography: "{typography.action}"}
  index-row-selected: {rounded: "{rounded.md}", backgroundColor: "{colors.accent}", textColor: "{colors.accent-foreground}", typography: "{typography.label}"}
  context-header: {backgroundColor: "{colors.accent}", textColor: "{colors.accent-foreground}", typography: "{typography.headline}"}
  menu: {backgroundColor: "{colors.card}", textColor: "{colors.foreground}", typography: "{typography.body}", rounded: "{rounded.md}", padding: "{spacing.tight}"}
  notice: {rounded: "{rounded.md}", backgroundColor: "{colors.accent}", textColor: "{colors.accent-foreground}", typography: "{typography.note}", padding: "8px 16px"}
  notice-error: {rounded: "{rounded.md}", textColor: "{colors.destructive}", padding: "8px 16px"}
  terminal: {backgroundColor: "{colors.background}", typography: "{typography.terminal-default}", padding: "12px 16px"}
  message-composer: {backgroundColor: "{colors.muted}", textColor: "{colors.foreground}", padding: "{spacing.related}"}
  custom-answer-dock: {backgroundColor: "{colors.muted}", textColor: "{colors.foreground}", padding: "8px 16px"}
  draft-recovery: {rounded: "{rounded.md}", backgroundColor: "{colors.accent}", textColor: "{colors.foreground}", padding: "8px 12px"}
---

# Design System: Ovis NSH

## Overview

**Creative North Star: "图册边标 / Atlas"**

A pine field index and a sage header give the terminal workspace a stable frame. The ochre edge connects the selected index row to the named context above the work. The source and machine stay legible while the middle changes between a terminal, a pane tool and a form.

Warm paper, native type and thin rules keep the visual weight on the current task. The first private-local view explains whose session is empty and offers Create workspace. Once a pane is open, it gets the flexible middle while message delivery and input readiness stay below it.

**Key Characteristics:**

- Pine index with persistent Private local, Remote PCs and Settings rows
- Sage context header and a stationary ochre edge
- Paper-like surfaces with tone and hairline divisions
- Native UI type with monospace for terminal output, file contents, tool output and pairing verification

The approved direction lives in `.impeccable/mocks/decision/atlas.html`. The final component and token reference is `nsh.json`, `lib/Atlas.tsx`, `App.tsx` and `lib/PaneTools.tsx`. The second-round Linux GTK captures show the Atlas shell and pane states in both appearances at 1280 × 840 and 800 × 560. The final pinned rail, composer, prompt dock and conflict recovery are documented from source.

## Colors

Unprefixed colors in the frontmatter are the built light values. The `dark-` entries are the same named roles in the dark theme. NSH resolves both from `theme.cssVars` in `nsh.json`. The frontmatter component entries use light references as their base example. Each native component uses the corresponding adaptive role.

### Primary

- Pine action (`primary` and `primary-foreground`) fills the main commit action such as Create workspace, Pair PC or Save file. Dark mode raises its lightness and uses dark ink over the fill. The same `primary` role inks transcript speaker labels and directory names.

### Secondary

- Sage selection (`accent` and `accent-foreground`) colors the context header and selected index rows. The fill also marks selected toolbar actions, file rows, prompt options and informational notices, with foreground chosen for each component.
- Soft wash (`secondary`) appears on hovered secondary and quiet actions. `sidebar-accent` is the index hover wash and Settings divider.

### Tertiary

- Ochre edge (`marker`) is the 4-unit stripe on the context header and selected index rows. It is also the visible-focus border on an index row.
- Clay (`destructive`) marks errors and destructive actions. An error notice uses the token at 10% fill and 40% border opacity. The close confirmation uses the 10% fill and a solid destructive action.

### Neutral

- Paper (`background`) is the main surface, including the terminal background. `foreground` carries the main text. Pine (`sidebar`) carries navigation with `sidebar-foreground` for rows and `sidebar-muted` for metadata and group labels.
- The inset surface (`card`) serves fields, menus, the file browser and the editor. `muted` distinguishes the composer and pane-tool heading. `muted-foreground` carries context, notes and status details.
- Hairline (`border`) divides regions. The stronger `input` stroke defines editable fields. `ring` replaces the field border on focus and the action or menu-trigger border on visible keyboard focus.

**The Named Context Edge Rule.** Pair the fixed ochre stripe with the written context above the work. The stripe marks the context while the text names it. Keep the same edge geometry in both appearances.

## Typography

The UI uses NSH’s native default face and Tailwind utility scale. Normal text is 16 logical units. Use 30 semibold for the wide context heading and empty-state title, 30 bold for Ovis, and 20 semibold for form titles and the compact context heading. Empty-state supporting text uses 18. Controls and helper text use 14, with medium action labels and semibold emphasis for primary actions, field labels and selected index rows. Section labels, row details and footer text use 12. Uppercase is used for index section labels.

NSH treats utility dimensions as logical points. The frontmatter expresses these in the format’s `px` units. Terminal text defaults to 14 pt and Settings adjusts it in 1 pt steps from 10 to 24 pt. The terminal passes the selected size plus five as its line height. Monospace is also used for file editing, transcript tool output and verification details.

## Layout

- The desktop window defaults to 1280 × 840 and has a minimum of 800 × 560. The left index is 270 logical units wide. Private local is pinned above the scrolling machine, workspace and pane list. Remote PCs and Settings are pinned together under Connections below the list and its bottom rule. The right work area fills the remaining width.
- Compact mode starts when the content root’s width is below 1000 **or** its height is below 650. The index narrows to 178. The header uses a 20-unit title, 16 × 8 horizontal and vertical padding and a 64-unit minimum height. The wide header uses a 30-unit title, 32 × 16 padding and a 96-unit minimum height, rising to 128 for a connected empty session. The title is limited to one line in both modes. The context line is limited to two in compact and one in wide.
- Compact forms tighten their padding and gaps. The empty state stays vertically centered in the available workspace, with horizontal insets of 32 compact and 80 wide. Action rows wrap and tab and pane lists scroll horizontally. With a pane tool open in compact mode, the workspace tab and pane bands drop away while the Terminal, Chat, Agent prompt and Text files row remains.
- Text files measures the tool’s own width. At 750 logical units and above it uses a 232-unit directory beside the editor. Below 750 it shows the directory or the open file. Opening a file brings up the editor. Directory and Show editor switch between the two while a file is open.
- The composer and any pending message list sit below the terminal or chat. The footer keeps connection status at the left and, with a chosen pane in Terminal or Chat, shows Read only, Input enabled or Input paused at the right.

## Elevation & Depth

The Atlas shell is flat. Tone distinguishes the index, header, work surface, inset surfaces and utility bands. Hairlines delimit the toolbar, editor and footer. Native menu popups sit over the work, while form and pane-tool surfaces occupy the work area beneath the context header. Atlas defines no custom shadow or animation tokens. The context edge stays fixed as its text changes.

## Shapes

The rail, header, transcript separators, terminal and pinned utility docks retain square structural edges. Selected/hovered index and file tiles, pending-message rows, standalone cards (connection groups, language choices as a group, notices, pairing details, tool output and inline recovery/confirmation panels), buttons, fields, prompt options and menu popups share the modest medium radius (6 logical units). Menu rows use the smaller radius (4). The ochre edge is a solid strip clipped inside the selected tile, and the same slot stays reserved on unselected index rows to keep labels aligned.

## Components

### Named context header and index

The header combines a one-line heading, a written context line and, when connected, an end-aligned Connection actions menu. The context line shows `Private local`, `Direct server` or `Remote PC` followed by the machine name and, where applicable, the workspace name. A disconnected header says `Not connected`. Opening Connections can leave the current connection’s context visible while `Remote PCs` is selected in the index. The index can also mark the source or machine and the active pane at the same time. Its selected rows use a sage fill, semibold text and the same ochre edge as the header. Labels and optional row details each have a one-line limit. Pane rows indent beneath their workspace label.

### Actions, fields and menus

- `Action` wraps the native NSH button. Primary is solid pine or its dark counterpart. Secondary is an outlined inset surface. Quiet starts transparent. Secondary and quiet use `secondary` on hover and `accent` while pressed. Chosen uses `accent` at rest for the active tab, pane or tool. Danger is solid `destructive`, with foreground drawn from `background`. Primary uses 90% opacity on hover and 80% while pressed. Danger uses 90% on hover. The shared disabled opacity is 45% and visible focus uses the `ring` border.
- Labeled `Input` fields use the inset surface and input stroke, with the ring color on focus. The same field treatment appears in create, rename, connection and composer forms. The file editor is a separate multiline monospace surface.
- The native Connection actions and Manage menus align to the end of their triggers. The popup uses a bordered inset surface, compact padding, and sage row highlighting on hover or focus. Manage groups rename commands above a divider and destructive close commands below it.

### Empty, notice and confirmation states

Private local’s empty state pairs a clear ownership explanation with Create workspace. Connection errors use inline notices beside the relevant field. Close confirmation sits above the pane body and names the object and machine before offering the destructive action and Keep open.

A file revision conflict keeps the editor draft visible, shows Unsaved and disables Save file. The rounded sage recovery card first offers **Replace draft…**. This opens an inline confirmation in the same band. **Keep editing** returns to the recovery message, and **Discard draft and reload PC version** reloads the latest file and replaces the local draft. The confirmation explains that reloading deletes local edits without writing to the PC. A failed reload keeps the draft and reports the error in an inline notice.

### Terminal and pane tools

The native `Terminal` uses the shell background with a 16 × 12 inset. Its cursor uses foreground at 70% opacity. Terminal output retains its own emulator and program colors. The delivery composer keeps a visible **Message** label beside the multiline field whether the draft is empty or filled. Send message, Queue and Hold sit on the row below. Pending rows pair a written state and a capped preview with Send now and Discard.

Pane tools keep the same context header. A muted tool heading names Chat transcript, Files or Agent prompt and carries Refresh view and Back to terminal. Chat separates turns with hairlines. Prompts pair a selection fill and border with a written `Selected:` prefix for checked options. When a prompt is present, the **Custom answer** label, multiline field and **Submit custom answer** action dock in a muted band below the independent prompt scroll. Files separate path, revision state and save controls from the editor body.

### Native examples

These are NSH TSX usage examples for the shipped Atlas components. The sidecar’s HTML/CSS entries are visual translations for the documentation panel.

```tsx
import { Input } from "nsh/base";
import { Action, FieldLabel, IndexRow, Notice, ui } from "./lib/Atlas.tsx";

export function AtlasExamples(props: {
  openPrivate(): void;
  create(): void;
  canCreate: boolean;
  name: string;
  setName(value: string): void;
  connectionError: string;
}) {
  return (
    <>
      <IndexRow label="Private local" selected press={props.openPrivate} />
      <Action tone="primary" label="Create workspace" disabled={!props.canCreate} press={props.create} />
      <FieldLabel text="Workspace name" />
      <Input
        class={ui.field}
        value={props.name}
        onChange={({ value }) => props.setName(value)}
        accessibilityLabel="Workspace name"
      />
      <If when={props.connectionError !== ""}>
        <Notice error text={props.connectionError} />
      </If>
    </>
  );
}
```

## Do's and Don'ts

### Do:

- **Do** name the active source and machine beside the ochre context edge.
- **Do** keep the terminal and pane tools on the same adaptive paper surface and use tone and hairlines to separate regions.
- **Do** pair error or readiness color with written state near the affected work.
- **Do** check density at both the default and minimum desktop sizes in light and dark.

### Don't:

- **Don't** reuse the ochre edge as decoration or as an unlabeled connectivity cue.
- **Don't** add a Desktop session selector to the private-local empty state. Existing-session selection is a product requirement and is absent from this build.
- **Don't** substitute the mock's dark terminal inset for the built adaptive terminal background.
