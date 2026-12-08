import { cleanup, computed, effect, Scroll, signal, Storage, Text, untracked, View } from "nsh";
import { Button, DiffView, Input, TextView } from "nsh/base";
import type { Connection } from "./client.ts";
import { machinePath, messageOf, StaleRevisionError } from "./client.ts";
import type { DirectoryListing } from "../vendor/ovis/shared/directories.ts";
import type { EditableText, PaneDocuments, TextSaved } from "../vendor/ovis/shared/files.ts";
import type { HerdrPane } from "../vendor/ovis/shared/protocol.ts";
import type { PullRequestView } from "../vendor/ovis/shared/pull-request.ts";
import type { RepoDiffFile, RepoDiffFileList, RepoDiffFilePatch } from "../vendor/ovis/shared/repo-diff.ts";
import { Action, cardElevation, IconButton, Notice, SegmentedControl, shift, ui } from "./Atlas.tsx";
import { Icon } from "./Icons.tsx";
import { AppError, language, show, t, type Copy } from "./i18n.ts";
import { appSettings, updateAppSettings } from "./settings.ts";

export interface FilesPanelProps {
  readonly connection: Connection | null;
  readonly machine: string;
  readonly pane: HerdrPane | undefined;
  readonly readOnly: boolean;
  readonly docked: boolean;
  readonly report: (error: unknown) => void;
  readonly clearError: () => void;
  readonly onClose: () => void;
}

type FilesTab = "browse" | "changes" | "pr" | "docs";

const isMarkdownPath = (path: string): boolean => /\.(md|markdown|mdx)$/i.test(path);

export function FilesPanel(props: FilesPanelProps) {
  const tab = signal<FilesTab>("browse");
  const busy = signal(false);
  const tight = signal(false);

  // File edits are kept against the revision the user opened.
  const listing = signal<DirectoryListing | null>(null);
  const folder = signal("");
  const file = signal<EditableText | null>(null);
  const text = signal("");
  const previewMarkdown = signal(false);
  const notice = signal<Copy>("");
  const fileIssue = signal<Copy>("");
  const stale = signal(false);
  const confirmingReplacement = signal(false);
  const replacing = signal(false);
  const showDirectory = signal(true);

  // Changes (Git Diff) state
  const diffScope = signal<"workspace" | "staged">("workspace");
  const diffList = signal<RepoDiffFileList | null>(null);
  const diffError = signal<Copy>("");
  const selectedDiffFile = signal<RepoDiffFile | null>(null);
  const diffPatch = signal<RepoDiffFilePatch | null>(null);

  // Pull Request state
  const prView = signal<PullRequestView | null>(null);
  const prError = signal<Copy>("");

  // Documents state
  const docs = signal<PaneDocuments | null>(null);
  const docsError = signal<Copy>("");

  const draftKey = (path: string): string => `ovis:file-draft:${JSON.stringify([props.connection?.id, props.machine, path])}`;
  const dirty = computed(() => file() !== null && text() !== file()!.text);
  const scope = computed(() => [props.connection?.id, props.machine, props.pane?.pane_id, props.pane?.terminal_id, props.readOnly].join("\0"));

  let alive = true;
  let fileRequest = 0;
  let auxRequest = 0;
  cleanup(() => { alive = false; ++fileRequest; ++auxRequest; });

  const requestFor = <T,>(path: string, method = "GET", body?: unknown): Promise<T> => {
    if (!props.connection || !props.pane) return Promise.reject(new AppError(() => t("error.selectPane")));
    return props.connection.request<T>(machinePath(props.machine, path), method, body);
  };

  const leaveDraft = (): void => notice.set(stale() ? () => t("file.leaveStale") : () => t("file.leaveDirty"));
  const readFile = (path: string): Promise<EditableText> =>
    requestFor<EditableText>(`fs/text?${new URLSearchParams({ path, pane_id: props.pane!.pane_id })}`);

  const browse = async (path: string): Promise<void> => {
    if (!props.pane || !props.connection || props.readOnly) return;
    if (dirty() || stale()) { leaveDraft(); return; }
    const target = scope(), ticket = ++fileRequest;
    busy.set(true);
    try {
      const value = await requestFor<DirectoryListing>(`workspace/directories?${new URLSearchParams({ path, files: "1", pane_id: props.pane!.pane_id })}`);
      if (alive && ticket === fileRequest && target === scope()) {
        listing.set(value);
        folder.set(value.path);
        file.set(null);
      }
    } catch (error) {
      if (alive && ticket === fileRequest) props.report(error);
    } finally {
      if (alive && ticket === fileRequest) busy.set(false);
    }
  };

  const openFilePath = async (fullPath: string): Promise<void> => {
    if (!props.pane || !props.connection || props.readOnly || busy()) return;
    if (dirty() || stale()) { tab.set("browse"); showDirectory.set(false); leaveDraft(); return; }
    const target = scope(), ticket = ++fileRequest;
    busy.set(true);
    try {
      const value = await readFile(fullPath);
      if (!alive || ticket !== fileRequest || target !== scope()) return;
      const saved = await Storage.getItem(draftKey(value.path));
      if (alive && ticket === fileRequest && target === scope()) {
        fileIssue.set("");
        stale.set(false);
        confirmingReplacement.set(false);
        showDirectory.set(false);
        previewMarkdown.set(isMarkdownPath(value.path) && !appSettings().editTextFiles);
        tab.set("browse");
        if (saved === null) {
          file.set(value);
          text.set(value.text);
          notice.set("");
        } else {
          const draft = JSON.parse(saved) as { base: EditableText; text: string };
          if (draft.base?.path !== value.path || typeof draft.text !== "string" || typeof draft.base.revision !== "string") {
            throw new Error(language() === "zh" ? "无法读取此文件的本地草稿。草稿已保留。" : "Could not read the local draft for this file. The draft was kept.");
          }
          file.set(draft.base);
          text.set(draft.text);
          stale.set(draft.base.revision !== value.revision);
          notice.set(stale() ? "" : () => t("file.restored"));
        }
      }
    } catch (error) {
      if (alive && ticket === fileRequest) props.report(error);
    } finally {
      if (alive && ticket === fileRequest) busy.set(false);
    }
  };

  const save = async (): Promise<void> => {
    const current = file();
    if (!current || !props.pane || props.readOnly || stale() || busy()) return;
    const target = scope(), submitted = text(), ticket = ++fileRequest;
    busy.set(true);
    try {
      const value = await requestFor<TextSaved>("fs/text", "PUT", {
        pane_id: props.pane.pane_id,
        path: current.path,
        revision: current.revision,
        text: submitted,
      });
      if (alive && target === scope() && ticket === fileRequest) {
        file.set({ ...current, ...value, text: submitted });
        fileIssue.set("");
        if (text() === submitted) await Storage.removeItem(draftKey(current.path));
        else await Storage.setItem(draftKey(current.path), JSON.stringify({ base: file(), text: text() }));
        if (!alive || target !== scope() || ticket !== fileRequest) return;
        props.clearError();
        notice.set(() => t("file.saved"));
      }
    } catch (error) {
      if (alive && target === scope() && ticket === fileRequest) {
        if (error instanceof StaleRevisionError) {
          stale.set(true);
          fileIssue.set("");
          notice.set("");
        } else {
          fileIssue.set(() => messageOf(error));
        }
      }
    } finally {
      if (alive && target === scope() && ticket === fileRequest) busy.set(false);
    }
  };

  const replaceDraft = async (): Promise<void> => {
    const current = file();
    if (!current || !confirmingReplacement() || replacing()) return;
    const target = scope(), ticket = ++fileRequest, key = draftKey(current.path);
    replacing.set(true);
    busy.set(true);
    fileIssue.set("");
    try {
      const latest = await readFile(current.path);
      if (!alive || target !== scope() || ticket !== fileRequest) return;
      await Storage.removeItem(key);
      if (!alive || target !== scope() || ticket !== fileRequest) return;
      file.set(latest);
      text.set(latest.text);
      stale.set(false);
      confirmingReplacement.set(false);
      notice.set(() => t("file.reloaded"));
    } catch (error) {
      if (alive && target === scope() && ticket === fileRequest) fileIssue.set(() => t("file.kept", { error: messageOf(error) }));
    } finally {
      if (alive && target === scope() && ticket === fileRequest) { replacing.set(false); busy.set(false); }
    }
  };

  const loadChanges = async (sc: "workspace" | "staged" = diffScope()): Promise<void> => {
    if (!props.connection || !props.pane) return;
    const ticket = ++auxRequest;
    busy.set(true);
    diffError.set("");
    try {
      const result = await requestFor<RepoDiffFileList>(`workspace/diff/files?${new URLSearchParams({
        pane_id: props.pane.pane_id,
        scope: sc,
      })}`);
      if (!alive || ticket !== auxRequest) return;
      diffList.set(result);
      if (result.files.length > 0) {
        const keep = selectedDiffFile() && result.files.find((f) => f.path === selectedDiffFile()!.path);
        await loadDiffPatch(keep ?? result.files[0]!, sc);
      } else {
        selectedDiffFile.set(null);
        diffPatch.set(null);
      }
    } catch (error) {
      if (alive && ticket === auxRequest) {
        diffList.set(null);
        diffError.set(() => messageOf(error));
      }
    } finally {
      if (alive && ticket === auxRequest) busy.set(false);
    }
  };

  const loadDiffPatch = async (entry: RepoDiffFile, sc: "workspace" | "staged" = diffScope()): Promise<void> => {
    if (!props.connection || !props.pane) return;
    selectedDiffFile.set(entry);
    diffPatch.set(null);
    busy.set(true);
    diffError.set("");
    const ticket = ++auxRequest;
    try {
      const params = new URLSearchParams({
        pane_id: props.pane.pane_id,
        scope: sc,
        path: entry.path,
      });
      if (entry.old_path) params.set("old_path", entry.old_path);
      const patch = await requestFor<RepoDiffFilePatch>(`workspace/diff/file?${params}`);
      if (alive && ticket === auxRequest) diffPatch.set(patch);
    } catch (error) {
      if (alive && ticket === auxRequest) diffError.set(() => messageOf(error));
    } finally {
      if (alive && ticket === auxRequest) busy.set(false);
    }
  };

  const loadPr = async (): Promise<void> => {
    if (!props.connection || !props.pane) return;
    const ticket = ++auxRequest;
    busy.set(true);
    prError.set("");
    try {
      const result = await requestFor<PullRequestView>(`workspace/pr?${new URLSearchParams({ pane_id: props.pane.pane_id })}`);
      if (alive && ticket === auxRequest) prView.set(result);
    } catch (error) {
      if (alive && ticket === auxRequest) {
        prView.set(null);
        prError.set(() => messageOf(error));
      }
    } finally {
      if (alive && ticket === auxRequest) busy.set(false);
    }
  };

  const loadDocs = async (): Promise<void> => {
    if (!props.connection || !props.pane) return;
    const ticket = ++auxRequest;
    busy.set(true);
    docsError.set("");
    try {
      const result = await requestFor<PaneDocuments>(`pane/docs?${new URLSearchParams({ pane_id: props.pane.pane_id })}`);
      if (alive && ticket === auxRequest) docs.set(result);
    } catch (error) {
      if (alive && ticket === auxRequest) {
        docs.set(null);
        docsError.set(() => messageOf(error));
      }
    } finally {
      if (alive && ticket === auxRequest) busy.set(false);
    }
  };

  let lastScope: string | undefined;
  let lastConnection: Connection | null | undefined;
  effect(() => {
    const current = scope();
    if (current === lastScope && props.connection === lastConnection) return;
    lastScope = current;
    lastConnection = props.connection;
    ++fileRequest;
    ++auxRequest;
    tab.set("browse");
    busy.set(false);
    stale.set(false);
    confirmingReplacement.set(false);
    replacing.set(false);
    showDirectory.set(true);
    folder.set("");
    diffError.set("");
    prError.set("");
    docsError.set("");
    listing.set(null);
    file.set(null);
    text.set("");
    diffList.set(null);
    diffPatch.set(null);
    selectedDiffFile.set(null);
    prView.set(null);
    docs.set(null);
    notice.set("");
    fileIssue.set("");
    if (props.connection && props.pane && !props.readOnly) {
      const start = props.pane.foreground_cwd ?? props.pane.cwd ?? "~";
      untracked(() => { void browse(start); });
    }
  });

  const switchTab = (next: FilesTab): void => {
    if (busy() || !props.connection || !props.pane || props.readOnly) return;
    tab.set(next);
    if (next === "browse" && !listing() && props.pane) {
      void browse(props.pane.foreground_cwd ?? props.pane.cwd ?? "~");
    } else if (next === "changes" && !diffList()) {
      void loadChanges();
    } else if (next === "pr" && !prView() && prError() === "") {
      void loadPr();
    } else if (next === "docs" && !docs()) {
      void loadDocs();
    }
  };

  const refreshActive = (): void => {
    if (busy() || !props.connection || !props.pane || props.readOnly) return;
    if (tab() === "browse") void browse(folder() || props.pane?.foreground_cwd || props.pane?.cwd || "~");
    else if (tab() === "changes") void loadChanges();
    else if (tab() === "pr") void loadPr();
    else void loadDocs();
  };

  return (
    <View
      testID="files-panel"
      class={`flex-1 min-h-0 bg-background ${props.docked ? "border-l border-border" : ""}`}
      style={shift()}
      onLayout={({ bounds }) => tight.set(bounds.size.width < 620)}
    >
      {/* Header Bar: Title + Segmented Tabs (Browse | Changes | PR | Docs) + Refresh + Close */}
      <View class="px-3 py-2 flex-row flex-wrap items-center justify-between gap-2 bg-sidebar border-b border-border">
        <View class="flex-row items-center gap-2 min-w-0">
          <Icon name="folderOpen" size={14} tone="muted" />
          <Text class="text-xs font-semibold text-foreground">{t("tool.fileTitle")}</Text>
        </View>
        <If when={!tight() && !props.readOnly}><SegmentedControl
          label={t("tool.fileTitle")}
          value={tab()}
          options={[
            { id: "browse", label: t("tool.browse") },
            { id: "changes", label: t("tool.changes") },
            { id: "pr", label: t("tool.pr") },
            { id: "docs", label: t("tool.docs") },
          ]}
          change={switchTab}
        /></If>
        <View class="flex-row items-center gap-1">
          <IconButton icon="refresh" label={t("tool.refresh")} disabled={busy() || !props.pane || props.readOnly} press={refreshActive} />
          <IconButton
            icon="x"
            label={t("shell.close")}
            press={() => {
              if (dirty() || stale()) leaveDraft();
              else props.onClose();
            }}
          />
        </View>
      </View>
      <If when={tight() && !props.readOnly}><Scroll horizontal scrollbar={false} class="shrink-0" contentClass="px-2 py-1">
        <SegmentedControl label={t("tool.fileTitle")} value={tab()} change={switchTab} options={[
          { id: "browse", label: t("tool.browse") }, { id: "changes", label: t("tool.changes") },
          { id: "pr", label: t("tool.pr") }, { id: "docs", label: t("tool.docs") },
        ]} />
      </Scroll></If>
      <If when={props.readOnly}><Text class={`${ui.note} p-4`}>{language() === "zh" ? "文件面板仅对有控制权的连接开放。" : "Take control of this PC to open its files."}</Text></If>

      <If when={notice() !== ""}><Notice text={show(notice())} onDismiss={() => notice.set("")} /></If>

      {/* TAB 1: BROWSE & FILE EDITOR */}
      <If when={tab() === "browse" && !props.readOnly}>
        <View class="flex-1 flex-row min-h-0">
          <If when={!tight() || showDirectory() || !file()}>
            <View
              style={{ width: tight() ? undefined : 230 }}
              class={tight() ? "flex-1 bg-card" : "bg-card border-r border-border"}
            >
              <View class="p-2.5 gap-1.5 border-b border-border/60">
                <View class="flex-row items-center gap-1.5">
                  <Input
                    class="flex-1 min-w-0 rounded-lg border border-border bg-background px-2 py-1 text-xs text-foreground focus:border-ring"
                    value={folder()}
                    onChange={({ value }) => folder.set(value)}
                    accessibilityLabel={t("file.path")}
                    placeholder={t("file.path")}
                    onSubmit={() => { if (!busy()) void browse(folder()); }}
                  />
                  <Action label={t("file.go")} disabled={busy()} press={() => void browse(folder())} />
                </View>
                <View class="flex-row items-center gap-1.5">
                  <Action
                    icon="cornerLeftUp"
                    label={t("file.parent")}
                    tone="quiet"
                    disabled={!listing()?.parent || busy()}
                    press={() => void browse(listing()!.parent!)}
                  />
                  <If when={tight() && file() !== null}>
                    <Action label={t("file.editor")} tone="quiet" press={() => showDirectory.set(false)} />
                  </If>
                </View>
              </View>

              <Scroll class="flex-1 min-h-0" contentClass="p-2 gap-0.5">
                <Each of={listing()?.directories ?? []}>
                  {(name) => (
                    <Button
                      class="flex-row items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-secondary text-left"
                      disabled={busy()}
                      onPress={() => void browse(`${listing()!.path.replace(/\/$/, "")}/${name()}`)}
                    >
                      <Icon name="folder" size={13} tone="primary" />
                      <Text class="flex-1 text-xs font-medium text-foreground" style={{ numberOfLines: 1 }}>{name()}</Text>
                    </Button>
                  )}
                </Each>
                <Each of={listing()?.files ?? []}>
                  {(entry) => {
                    const active = () => file()?.path.split(/[\\/]/).pop() === entry().name;
                    return (
                      <Button
                        class={`flex-row items-center gap-2 rounded-lg px-2 py-1.5 text-left ${
                          active() ? "bg-accent" : "hover:bg-secondary"
                        }`}
                        disabled={busy()}
                        onPress={() => void openFilePath(`${listing()!.path.replace(/\/$/, "")}/${entry().name}`)}
                      >
                        <Icon name="fileText" size={13} tone="muted" />
                        <Text class="flex-1 text-xs text-foreground" style={{ numberOfLines: 1 }}>{entry().name}</Text>
                      </Button>
                    );
                  }}
                </Each>
                <If when={listing() !== null && !listing()?.files?.length && !listing()?.directories.length}>
                  <Text class={`${ui.note} px-2 py-4`}>{t("file.empty")}</Text>
                </If>
                <If when={Boolean(listing()?.truncated)}>
                  <Text class={`${ui.note} px-2 py-1`}>{t("file.truncated")}</Text>
                </If>
              </Scroll>
            </View>
          </If>

          <If when={!tight() || (file() !== null && !showDirectory())}>
            <View class="flex-1 min-w-0 min-h-0">
              <If when={file() === null}>
                <View class="flex-1 items-center justify-center px-6 gap-2">
                  <Icon name="fileText" size={20} tone="muted" />
                  <Text class="text-sm font-semibold text-foreground">{t("file.select")}</Text>
                  <Text class={ui.note}>{t("file.selectHelp")}</Text>
                </View>
              </If>

              <If when={fileIssue() !== ""}><Notice error text={show(fileIssue())} /></If>

              <If when={stale()}>
                <View class="m-2.5 rounded-xl p-3 gap-2 bg-secondary border border-border">
                  <Text class={ui.label}>{confirmingReplacement() ? t("file.replaceTitle") : t("file.stale")}</Text>
                  <Text class={ui.note}>{confirmingReplacement() ? t("file.replaceHelp") : t("file.staleHelp")}</Text>
                  <View class={ui.row}>
                    <If when={!confirmingReplacement()}>
                      <Action label={t("file.replace")} disabled={busy()} press={() => confirmingReplacement.set(true)} />
                    </If>
                    <If when={confirmingReplacement()}>
                      <Action label={t("file.keep")} disabled={replacing()} press={() => confirmingReplacement.set(false)} />
                      <Action tone="danger" label={t("file.confirm")} disabled={replacing()} press={() => void replaceDraft()} />
                    </If>
                  </View>
                </View>
              </If>

              <If when={file() !== null}>
                <View class="flex-1 min-h-0">
                  <View class={`px-3 py-2 border-b border-border bg-card gap-2 ${tight() ? "" : "flex-row items-center justify-between"}`}>
                    <View class={tight() ? "min-w-0" : "flex-1 min-w-0"}>
                      <Text class="text-xs font-semibold text-foreground" style={{ numberOfLines: 1 }}>{file()?.path}</Text>
                      <Text class="text-xs text-muted-foreground">{dirty() || stale() ? t("file.unsaved") : t("file.revision")}</Text>
                    </View>
                    <View class="flex-row flex-wrap items-center gap-1.5">
                      <If when={tight()}>
                        <Action label={t("file.directory")} tone="quiet" press={() => showDirectory.set(true)} />
                      </If>
                      <If when={Boolean(file() && isMarkdownPath(file()!.path))}>
                        <Action
                          tone="quiet"
                          label={previewMarkdown() ? t("file.edit") : t("file.preview")}
                          press={() => previewMarkdown.set(!previewMarkdown())}
                        />
                      </If>
                      <If when={!stale() && dirty()}>
                        <Action
                          tone="quiet"
                          label={t("file.discard")}
                          disabled={busy()}
                          press={() => {
                            text.set(file()!.text);
                            void Storage.removeItem(draftKey(file()!.path)).catch(props.report);
                            notice.set("");
                            fileIssue.set("");
                          }}
                        />
                      </If>
                      <Action
                        tone="primary"
                        label={t("file.save")}
                        disabled={!dirty() || stale() || busy() || props.readOnly}
                        press={() => void save()}
                      />
                    </View>
                  </View>

                  <If when={previewMarkdown()}>
                    <Scroll class="flex-1 min-h-0" contentClass="p-5">
                      <TextView markdown={text()} selectable codeBlockActions={[{ id: "copy" }]} class="text-sm text-foreground" />
                    </Scroll>
                  </If>
                  <If when={!previewMarkdown()}>
                    <Input
                      class="flex-1 p-3.5 bg-card text-foreground font-mono text-xs"
                      readonly={replacing() || props.readOnly}
                      multiline
                      value={text()}
                      onChange={({ value }) => {
                        text.set(value);
                        void Storage.setItem(draftKey(file()!.path), JSON.stringify({ base: file(), text: value })).catch(props.report);
                      }}
                      accessibilityLabel={t("file.input")}
                    />
                  </If>
                </View>
              </If>
            </View>
          </If>
        </View>
      </If>

      {/* TAB 2: GIT CHANGES + NATIVE DIFFVIEW */}
      <If when={tab() === "changes"}>
        <View class="flex-1 min-h-0">
          <View class="px-3 py-2 border-b border-border bg-card flex-row flex-wrap items-center justify-between gap-2">
            <SegmentedControl
              label={t("tool.changes")}
              value={diffScope()}
              options={[
                { id: "workspace", label: t("diff.workingTree") },
                { id: "staged", label: t("diff.staged") },
              ]}
              change={(next) => { diffScope.set(next); void loadChanges(next); }}
            />
            <If when={!tight()}><SegmentedControl
              label={t("settings.diffStyle")}
              value={appSettings().diffStyle}
              options={[
                { id: "unified", label: t("settings.diffUnified") },
                { id: "split", label: t("settings.diffSplit") },
              ]}
              change={(next) => void updateAppSettings({ diffStyle: next })}
            /></If>
          </View>

          <If when={diffError() !== ""}><Notice error text={show(diffError())} /></If>

          <View class={tight() ? "flex-1 min-h-0" : "flex-1 flex-row min-h-0"}>
            <View style={tight() ? { height: 100 } : { width: 220 }} class={`bg-card ${tight() ? "border-b" : "border-r"} border-border`}>
              <Scroll class="flex-1 min-h-0" contentClass="p-2 gap-0.5">
                <If when={diffList() !== null && diffList()!.files.length === 0}>
                  <Text class={`${ui.note} px-2 py-4`}>{t("diff.empty")}</Text>
                </If>
                <Each of={diffList()?.files ?? []} key={(f) => f.path}>
                  {(entry) => {
                    const isActive = () => selectedDiffFile()?.path === entry().path;
                    return (
                      <Button
                        class={`flex-row items-center justify-between gap-1.5 rounded-lg px-2 py-1.5 text-left ${
                          isActive() ? "bg-accent" : "hover:bg-secondary"
                        }`}
                        onPress={() => void loadDiffPatch(entry())}
                      >
                        <Text class="flex-1 text-xs text-foreground" style={{ numberOfLines: 1 }}>{entry().path}</Text>
                        <Text class="text-xs font-mono text-muted-foreground">
                          {entry().additions !== null ? `+${entry().additions}` : entry().status[0]?.toUpperCase()}
                        </Text>
                      </Button>
                    );
                  }}
                </Each>
              </Scroll>
            </View>

            <View class="flex-1 min-w-0 min-h-0 bg-background">
              <If when={selectedDiffFile() === null}>
                <View class="flex-1 items-center justify-center p-6">
                  <Text class={ui.note}>{t("diff.selectFile")}</Text>
                </View>
              </If>
              <If when={diffPatch() !== null && diffPatch()!.patch === null}>
                <View class="flex-1 items-center justify-center p-6">
                  <Text class={ui.note}>{t("diff.binary")}</Text>
                </View>
              </If>
              <If when={Boolean(diffPatch()?.patch)}>
                <DiffView
                  class="flex-1"
                  patch={diffPatch()!.patch!}
                  layout={tight() ? "unified" : appSettings().diffStyle}
                  softWrap={appSettings().wrapCode}
                  fontSize={12}
                  lineHeight={18}
                />
              </If>
            </View>
          </View>
        </View>
      </If>

      {/* TAB 3: PULL REQUEST */}
      <If when={tab() === "pr"}>
        <Scroll class="flex-1 min-h-0" contentClass="p-4 gap-3">
          <If when={prError() !== ""}><Notice error text={show(prError())} /></If>
          <If when={prView() === null && prError() === "" && !busy()}>
            <Text class={ui.note}>{t("pr.empty")}</Text>
          </If>
          <If when={prView() !== null}>
            <View class={ui.group} style={cardElevation(false)}>
              <View class="flex-row items-center gap-2">
                <Icon name="gitPullRequest" size={16} tone="primary" />
                <Text class="flex-1 text-sm font-semibold text-foreground">
                  #{prView()!.number} {prView()!.title}
                </Text>
                <Text class={ui.badge}>{prView()!.state}</Text>
              </View>
              <Text class="text-xs font-mono text-muted-foreground">
                {prView()!.head_ref} → {prView()!.base_ref}
              </Text>
            </View>

            <If when={prView()!.checks.length > 0}>
              <View class={ui.group} style={cardElevation(false)}>
                <Text class={ui.label}>{t("pr.checks")} ({prView()!.checks.length})</Text>
                <Each of={prView()!.checks} key={(c, i) => `${c.name}:${i}`}>
                  {(check) => (
                    <View class="flex-row items-center justify-between gap-2 py-1 border-b border-border/50">
                      <Text class="flex-1 text-xs text-foreground" style={{ numberOfLines: 1 }}>{check().name}</Text>
                      <Text class={ui.badge}>{check().state}</Text>
                    </View>
                  )}
                </Each>
              </View>
            </If>
          </If>
        </Scroll>
      </If>

      {/* TAB 4: MARKDOWN DOCUMENTS */}
      <If when={tab() === "docs"}>
        <Scroll class="flex-1 min-h-0" contentClass="p-3 gap-1">
          <If when={docsError() !== ""}><Notice error text={show(docsError())} /></If>
          <If when={docs() !== null && docs()!.documents.length === 0}>
            <Text class={`${ui.note} p-3`}>{t("docs.empty")}</Text>
          </If>
          <Each of={docs()?.documents ?? []} key={(doc) => doc.path}>
            {(doc) => (
              <Button
                class="flex-row items-center justify-between gap-2 rounded-lg border border-border/60 bg-card hover:bg-secondary px-3 py-2 text-left"
                style={shift()}
                onPress={() => {
                  const root = docs()!.root.replace(/\/$/, "");
                  void openFilePath(`${root}/${doc().path}`);
                }}
              >
                <View class="flex-row items-center gap-2 flex-1 min-w-0">
                  <Icon name="fileText" size={14} tone="primary" />
                  <Text class="flex-1 text-xs font-medium text-foreground" style={{ numberOfLines: 1 }}>{doc().path}</Text>
                </View>
                <Text class="text-xs text-muted-foreground">{doc().size < 1024 ? `${doc().size} B` : `${Math.round(doc().size / 1024)} KB`}</Text>
              </Button>
            )}
          </Each>
          <If when={docs()?.truncated}><Text class={ui.note}>{t("file.truncated")}</Text></If>
        </Scroll>
      </If>
    </View>
  );
}
