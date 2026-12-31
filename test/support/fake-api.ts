// A stand-in Safelight API for unit tests, over real React and zustand and
// core's own naming. It has only what this extension uses: reading any other
// member throws, naming it.

import * as React from "react";
import { create } from "zustand";
import { NAME_TOKENS, expandName, renderFolder, renderName, unknownTokens } from "../../../../SafeLight/src/catalog/naming";
import type {
  ButtonProps,
  CatalogPhoto,
  DevelopParams,
  FieldProps,
  FileMetadata,
  IngestFile,
  IngestOptions,
  IngestResult,
  MemoryCard,
  NoticeOptions,
  NumberInputProps,
  PanelContribution,
  SettingsContribution,
  ProgressBarProps,
  RowProps,
  SafelightAPI,
  SectionProps,
  SelectProps,
  StackProps,
  TextInputProps,
  TextProps,
  ToggleProps,
} from "../../src/safelight";
import { EXTENSION_ID } from "../../src/session";
import english from "../../locales/en.json";
import { FILE_INFO, fakeDir, type FakeDir } from "./fake-fs";

export interface Notice {
  message: string;
  tone?: string;
  progress?: number | null;
  closed: boolean;
}

export interface Rig {
  api: SafelightAPI;
  panels: PanelContribution[];
  /** What registerSettings was given: the extension's Preferences section. */
  preferences: SettingsContribution[];
  settings: Record<string, unknown>;
  notices: Notice[];
  /** The project's files by path, as importFiles with `unique` lands them. */
  project: Map<string, Uint8Array>;
  /** The project folder on disk, which importFiles writes into too. */
  projectDir: FakeDir;
  imports: { names: string[]; options: IngestOptions }[];
  /** Put the cards in the computer now; the first call is the first check. */
  setCards(cards: { id: string; name: string; dir: FakeDir }[]): void;
  /** What the folder pickers answer next. */
  pick: { directory: FakeDir | null; kept: { token: string; dir: FakeDir } | null };
  kept: Map<string, FakeDir | "gone">;
  forgotten: string[];
  /** Each question put to api.project.holds. */
  holdsCalls: { name: string; options: { caseInsensitive?: boolean } | undefined }[];
  setProjectOpen(open: boolean): void;
  /** Open the project folder `dir` in place of the one open now. */
  openProject(dir: FakeDir): void;
  /** Unplug the open project's folder, or put it back. */
  setFolderAway(away: boolean): void;
  /** Each photo's stored edit, by id. */
  edits: Map<string, { params: Partial<DevelopParams>; paramBag: Record<string, unknown>; at: number; label?: string }>;
  presets: { id: string; name: string; group?: string; params: Partial<DevelopParams>; paramBag?: Record<string, unknown> }[];
  /** The ids shown, in turn. */
  selected: string[];
  /** Refuse every import of this name with an error. */
  refuse: Set<string>;
  variables: Map<string, unknown>;
  /** Open or close a session: what Sessions publishes as sessions.folders. */
  setSession(folders: { capture: string; selects: string; output: string; trash: string } | null): void;
  /** Hold every importFiles call after the first `after` until the returned
   *  function is called. */
  pauseImports(after: number): () => void;
  /** Every key the extension asked api.i18n for, in any language. */
  asked: Set<string>;
}

/** A locale file's entry: text, or text per plural category. */
export type Message = string | ({ other: string } & Partial<Record<Intl.LDMLPluralRule, string>>);

/** Picks the plural form and fills `{name}` placeholders the way core does. */
function format(message: Message, values: Readonly<Record<string, string | number>> | undefined, language: string): string {
  const count = values?.count;
  const text =
    typeof message === "string"
      ? message
      : typeof count === "number"
        ? (message[new Intl.PluralRules(language).select(count)] ?? message.other)
        : message.other;
  return text.replace(/\{(\w+)\}/g, (token, name: string) => (values?.[name] === undefined ? token : String(values[name])));
}

/** Each file's metadata: dated by `exif` when its name says (a.NEF → the
 *  `dates` entry for "a"), else undated. */
export type Dates = Record<string, string>;

export function fakeApi(
  options: {
    dates?: Dates;
    project?: Record<string, Uint8Array | number>;
    language?: string;
    messages?: Readonly<Record<string, Message>>;
  } = {},
): Rig {
  const language = options.language ?? "en";
  const messages: Readonly<Record<string, Message>> = options.messages ?? english;
  const asked = new Set<string>();
  const t = (key: string, values?: Readonly<Record<string, string | number>>): string => {
    asked.add(key);
    return format(Object.hasOwn(messages, key) ? messages[key] : key, values, language);
  };
  const panels: PanelContribution[] = [];
  const preferences: SettingsContribution[] = [];
  let gate: { after: number; open: Promise<void> } | null = null;
  const settings: Record<string, unknown> = {};
  const notices: Notice[] = [];
  let projectDir = fakeDir("Project", options.project);
  const project = new Map<string, Uint8Array>(projectDir.files());
  const imports: Rig["imports"] = [];
  const kept = new Map<string, FakeDir | "gone">();
  const forgotten: string[] = [];
  const holdsCalls: Rig["holdsCalls"] = [];
  const pick: Rig["pick"] = { directory: null, kept: null };
  const cardListeners = new Set<(cards: MemoryCard[]) => void>();
  let cards: MemoryCard[] = [];
  const sessionListeners = new Set<(s: { value: unknown }) => void>();
  let session: unknown;

  const selected: string[] = [];
  const catalog = create<{ photos: CatalogPhoto[]; activePhotoId: string | null; select(id: string): void }>()((set) => ({
    photos: [],
    activePhotoId: null,
    select(id) {
      selected.push(id);
      set({ activePhotoId: id });
    },
  }));
  const projectStore = create<{ root: FileSystemDirectoryHandle | null; folderAway: boolean }>()(() => ({
    root: projectDir.handle,
    folderAway: false,
  }));
  const edits: Rig["edits"] = new Map();
  const presets: Rig["presets"] = [];
  const presetsStore = create<{ presets: Rig["presets"] }>()(() => ({ presets }));
  const refuse = new Set<string>();
  const settingsListeners = new Set<(key: string, value: unknown) => void>();
  const variables = new Map<string, unknown>();
  const variableListeners = new Map<string, Set<(s: { value: unknown }) => void>>();
  const tell = (name: string) => variableListeners.get(name)?.forEach((listener) => listener({ value: variables.get(name) }));

  const readMetadata = async (handle: FileSystemFileHandle | Blob): Promise<FileMetadata | null> => {
    if (handle instanceof Blob) return null;
    const file = await handle.getFile();
    const base = file.name.replace(/\.[^.]+$/, "");
    const date = options.dates?.[base];
    const m = date?.match(/^(\d+):(\d+):(\d+) (\d+):(\d+):(\d+)/);
    return {
      exif: date ? { dateTimeOriginal: date, cameraModel: "Z8" } : {},
      dateCreated: m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime() : file.lastModified,
      keywords: [],
      size: file.size,
    };
  };

  const writeProjectFile = async (folder: string, name: string, bytes: Uint8Array) => {
    let dir = projectDir.handle;
    for (const segment of folder.split("/").filter(Boolean)) dir = await dir.getDirectoryHandle(segment, { create: true });
    const writable = await (await dir.getFileHandle(name, { create: true })).createWritable();
    await writable.write(bytes.slice());
    await writable.close();
  };

  /** Paths of folders that aren't at the top of the D: drive. */
  const paths = new Map<FileSystemDirectoryHandle, string>();
  let ids = 0;
  const importFiles = async (batch: readonly IngestFile[], opts: IngestOptions = {}): Promise<IngestResult[]> => {
    imports.push({ names: batch.map((f) => f.name), options: opts });
    if (gate && imports.length > gate.after) await gate.open;
    if (!projectStore.getState().root) return batch.map((f) => ({ name: f.name, error: "No project is open." }));
    const folder = opts.folder ? `${opts.folder}/` : "";
    if (!opts.unique) {
      const taken = batch.filter((f) => project.has(folder + f.name));
      if (taken.length > 0) return batch.map((f) => ({ name: f.name, error: `“${f.name}” already exists in this folder.` }));
    }
    let n = 1;
    const named = (name: string) => (n === 1 ? name : name.replace(/(\.[^.]+)$/, `-${n}$1`));
    const sidecar = (name: string) => name.replace(/\.[^.]+$/, ".xmp");
    while (batch.some((f) => project.has(folder + named(f.name)) || (opts.unique && project.has(folder + sidecar(named(f.name)))))) n++;
    const out: IngestResult[] = [];
    for (const f of batch) {
      if (refuse.has(f.name)) {
        out.push({ name: f.name, error: "The disk is full." });
        continue;
      }
      const savedAs = named(f.name);
      const bytes = new Uint8Array(await f.data.arrayBuffer());
      project.set(folder + savedAs, bytes);
      await writeProjectFile(opts.folder ?? "", savedAs, bytes);
      const id = `p${++ids}`;
      const fileHandle = { getFile: async () => new File([bytes.slice()], savedAs) } as unknown as FileSystemFileHandle;
      catalog.setState((s) => ({ photos: [...s.photos, { id, filename: savedAs, fileHandle, exif: { colorTemperature: 5000 } } as unknown as CatalogPhoto] }));
      out.push(opts.unique ? { name: f.name, id, savedAs } : { name: f.name, id });
    }
    return out;
  };

  const notify = (notice: string | NoticeOptions) => {
    const entry: Notice = { ...(typeof notice === "string" ? { message: notice } : notice), closed: false };
    notices.push(entry);
    return {
      update: (next: Partial<NoticeOptions>) => void Object.assign(entry, next),
      close: () => void (entry.closed = true),
    };
  };

  const el = React.createElement;
  const Button = ({ variant, size: _s, active: _a, full: _f, children, ...rest }: ButtonProps) =>
    el("button", { ...rest, "data-variant": variant }, children);
  const Toggle = ({ checked, onChange, label, ariaLabel, title, disabled }: ToggleProps) =>
    el(
      "label",
      { title },
      el("input", { type: "checkbox", checked, disabled, "aria-label": ariaLabel, onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.checked) }),
      label,
    );
  const Select = ({ value, onChange, options: flat, groups, placeholder, disabled, ariaLabel, title }: SelectProps) =>
    el(
      "select",
      { value, disabled, "aria-label": ariaLabel, title, "data-placeholder": placeholder, onChange: (e: React.ChangeEvent<HTMLSelectElement>) => onChange(e.target.value) },
      [...(flat ?? []), ...(groups ?? []).flatMap((g) => g.items)].map((o) => el("option", { key: o.value, value: o.value }, o.label)),
    );
  const TextInput = ({ value, onChange, ...rest }: TextInputProps) =>
    el("input", { ...rest, value, onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.value) });
  const NumberInput = ({ value, onChange, width: _w, ...rest }: NumberInputProps) =>
    el("input", { ...rest, type: "number", value, onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange(Number(e.target.value)) });
  const Field = ({ label, children }: FieldProps) => el("label", null, label, children);
  const Section = ({ title, right, children }: SectionProps) => el("section", { "aria-label": typeof title === "string" ? title : undefined }, el("h3", null, title), right, children);
  const ProgressBar = ({ value, label }: ProgressBarProps) => el("progress", { value, "aria-label": label }, null);
  const Row = ({ children, wrap }: RowProps) => el("div", { "data-wrap": wrap ? "" : undefined }, children);
  const Stack = ({ children, gap, style }: StackProps) => el("div", { style, "data-gap": gap }, children);
  const Text = ({ tone = "primary", size = "sm", truncate, role, title, children }: TextProps) =>
    el("span", { "data-tone": tone, "data-size": size, "data-truncate": truncate ? "" : undefined, role, title }, children);

  const members = {
    version: 1,
    extensionId: EXTENSION_ID,
    react: React,
    registerPanel: (c: PanelContribution) => void panels.push(c),
    registerSettings: (c: SettingsContribution) => void preferences.push(c),
    i18n: {
      t,
      useT: () => t,
      language: () => language,
      useLanguage: () => language,
      onChange: () => () => {},
    },
    settings: {
      get: <T>(key: string, fallback: T): T => (key in settings ? (structuredClone(settings[key]) as T) : fallback),
      set: (key: string, value: unknown) => {
        settings[key] = structuredClone(value);
        for (const listener of settingsListeners) listener(key, value);
      },
      onChange: (listener: (key: string, value: unknown) => void) => {
        settingsListeners.add(listener);
        return () => void settingsListeners.delete(listener);
      },
    },
    stores: { useCatalogStore: catalog, useProjectStore: projectStore, usePresetsStore: presetsStore, create },
    catalog: {
      editedAt: (id: string) => edits.get(id)?.at,
      getLook: async (id: string) => ({
        params: { temperature: 5000, exposure: 0, crop: "whole", ...edits.get(id)?.params },
        paramBag: { ...edits.get(id)?.paramBag },
      }),
      applyParamPatches: async (patches: { photoId: string; params?: Partial<DevelopParams>; paramBag?: Record<string, unknown> }[], label: string) => {
        for (const { photoId, params, paramBag } of patches) edits.set(photoId, { params: { ...params }, paramBag: { ...paramBag }, at: 1, label });
        return patches.length;
      },
    },
    presets: {
      fields: (params: Record<string, unknown>, bag: Record<string, unknown>) => [
        { id: "temperature", label: "Temp", keys: ["temperature"], changed: params.temperature !== 6500 },
        { id: "exposure", label: "Exposure", keys: ["exposure"], changed: params.exposure !== 0 },
        { id: "geometry", label: "Crop", keys: ["crop"], changed: params.crop !== "whole", scope: "per-image" },
        ...Object.keys(bag).map((key) => ({ id: `ext:${key}`, label: key, keys: [], bagKeys: [key], changed: true })),
      ],
    },
    library: {
      importFiles,
      readMetadata,
      isRawName: (name: string) => /\.(nef|cr3)$/i.test(name),
      isSupportedName: (name: string) => /\.(nef|jpe?g|cr3)$/i.test(name),
      onMemoryCards: (listener: (cards: MemoryCard[]) => void) => {
        cardListeners.add(listener);
        return () => void cardListeners.delete(listener);
      },
    },
    naming: { tokens: NAME_TOKENS, render: renderName, renderFolder, expand: expandName, unknownTokens },
    project: {
      pathOf: (handle: FileSystemDirectoryHandle) => (paths.has(handle) ? paths.get(handle)! : `D:\\${handle.name}`),
      fileInfo: async (dir: FileSystemDirectoryHandle, name: string) =>
        (dir as unknown as { [FILE_INFO](name: string): { size: number; modified: number } | null })[FILE_INFO](name),
      pickDirectory: async () => pick.directory?.handle ?? null,
      pickKeptDirectory: async () => {
        if (!pick.kept) return null;
        kept.set(pick.kept.token, pick.kept.dir);
        return { token: pick.kept.token, folder: pick.kept.dir.handle };
      },
      openKeptDirectory: async (token: string) => {
        const dir = kept.get(token);
        if (!dir) return { problem: "unknown" as const };
        return dir === "gone" ? { problem: "gone" as const } : { folder: dir.handle };
      },
      forgetKeptDirectory: async (token: string) => void forgotten.push(token),
      holds: async (dir: FileSystemDirectoryHandle, name: string, opts?: { caseInsensitive?: boolean }) => {
        holdsCalls.push({ name, options: opts });
        const fold = (n: string) => (opts?.caseInsensitive ? n.normalize("NFC").toLowerCase() : n);
        for await (const key of dir.keys()) if (fold(key) === fold(name)) return true;
        return false;
      },
    },
    variables: {
      register: (name: string, init: { initial: unknown }) => {
        if (!variables.has(name)) variables.set(name, init.initial);
        return { value: variables.get(name) };
      },
      update: (name: string, fn: (current: unknown) => unknown) => {
        variables.set(name, fn(variables.get(name)));
        tell(name);
        return { ok: true };
      },
      get: (name: string) => (name === "sessions.folders" && session !== undefined ? { value: session } : undefined),
      subscribe: (name: string, listener: (s: { value: unknown }) => void) => {
        if (name === "card-ingest.watch") {
          const listeners = variableListeners.get(name) ?? new Set();
          variableListeners.set(name, listeners.add(listener));
          if (variables.has(name)) listener({ value: variables.get(name) });
          return () => void listeners.delete(listener);
        }
        if (name !== "sessions.folders") throw new Error(`fake API has no variable ${name}`);
        sessionListeners.add(listener);
        if (session !== undefined) listener({ value: session });
        return () => void sessionListeners.delete(listener);
      },
    },
    ui: {
      notify,
      Button,
      Toggle,
      Select,
      TextInput,
      NumberInput,
      Field,
      Section,
      ProgressBar,
      Row,
      Stack,
      Text,
      tokens: { textSecondary: "var(--color-text-secondary)", textSm: "var(--sl-text-sm)" },
    },
  };

  const strict = <T extends object>(target: T, path: string): T =>
    new Proxy(target, {
      get(t, key, receiver) {
        if (typeof key === "symbol" || key in t) {
          const value = Reflect.get(t, key, receiver);
          return value && typeof value === "object" && !React.isValidElement(value) && key !== "react" && !Array.isArray(value)
            ? strict(value as object, `${path}.${String(key)}`)
            : value;
        }
        if (key === "then") return undefined;
        throw new Error(`fake API has no ${path}.${key}`);
      },
    });

  return {
    api: strict(members, "api") as unknown as SafelightAPI,
    panels,
    preferences,
    settings,
    asked,
    notices,
    project,
    get projectDir() {
      return projectDir;
    },
    imports,
    kept,
    forgotten,
    holdsCalls,
    pick,
    edits,
    presets,
    selected,
    refuse,
    variables,
    openProject(dir) {
      projectDir = dir;
      project.clear();
      for (const [path, bytes] of dir.files()) project.set(path, bytes);
      projectStore.setState({ root: dir.handle });
    },
    setFolderAway: (folderAway) => projectStore.setState({ folderAway }),
    setCards(next) {
      cards = next.map((c) => ({ id: c.id, name: c.name, path: `${c.name}\\`, folder: c.dir.handle }));
      for (const listener of cardListeners) listener(cards);
    },
    setSession(folders) {
      session = folders;
      for (const listener of sessionListeners) listener({ value: folders });
    },
    pauseImports(after) {
      let release!: () => void;
      gate = { after, open: new Promise<void>((resolve) => (release = resolve)) };
      return () => {
        gate = null;
        release();
      };
    },
    setProjectOpen(open) {
      if (open) projectDir = fakeDir("Project");
      projectStore.setState({ root: open ? projectDir.handle : null });
    },
  };
}
