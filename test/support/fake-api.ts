// A stand-in Safelight API for unit tests, over real React and zustand and
// core's own naming. It has only what this extension uses: reading any other
// member throws, naming it.

import * as React from "react";
import { create } from "zustand";
import { NAME_TOKENS, expandName, renderFolder, renderName, unknownTokens } from "../../../../SafeLight/src/catalog/naming";
import type {
  ButtonProps,
  CatalogPhoto,
  FieldProps,
  FileMetadata,
  IngestFile,
  IngestOptions,
  IngestResult,
  MemoryCard,
  NoticeOptions,
  NumberInputProps,
  PanelContribution,
  ProgressBarProps,
  RowProps,
  SafelightAPI,
  SectionProps,
  SelectProps,
  StackProps,
  TextInputProps,
  ToggleProps,
} from "../../src/safelight";
import { EXTENSION_ID } from "../../src/session";
import { fakeDir, type FakeDir } from "./fake-fs";

export interface Notice {
  message: string;
  tone?: string;
  progress?: number | null;
  closed: boolean;
}

export interface Rig {
  api: SafelightAPI;
  panels: PanelContribution[];
  settings: Record<string, unknown>;
  notices: Notice[];
  /** The project's files by path, as importFiles with `unique` lands them. */
  project: Map<string, Uint8Array>;
  imports: { names: string[]; options: IngestOptions }[];
  /** Put the cards in the computer now; the first call is the first check. */
  setCards(cards: { id: string; name: string; dir: FakeDir }[]): void;
  /** What the folder pickers answer next. */
  pick: { directory: FakeDir | null; kept: { token: string; dir: FakeDir } | null };
  kept: Map<string, FakeDir | "gone">;
  forgotten: string[];
  setProjectOpen(open: boolean): void;
}

/** Each file's metadata: dated by `exif` when its name says (a.NEF → the
 *  `dates` entry for "a"), else undated. */
export type Dates = Record<string, string>;

export function fakeApi(options: { dates?: Dates } = {}): Rig {
  const panels: PanelContribution[] = [];
  const settings: Record<string, unknown> = {};
  const notices: Notice[] = [];
  const project = new Map<string, Uint8Array>();
  const imports: Rig["imports"] = [];
  const kept = new Map<string, FakeDir | "gone">();
  const forgotten: string[] = [];
  const pick: Rig["pick"] = { directory: null, kept: null };
  const cardListeners = new Set<(cards: MemoryCard[]) => void>();
  let cards: MemoryCard[] = [];

  const catalog = create<{ photos: CatalogPhoto[] }>()(() => ({ photos: [] }));
  const projectStore = create<{ root: FileSystemDirectoryHandle | null }>()(() => ({
    root: fakeDir("Project").handle,
  }));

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

  let ids = 0;
  const importFiles = async (batch: readonly IngestFile[], opts: IngestOptions = {}): Promise<IngestResult[]> => {
    imports.push({ names: batch.map((f) => f.name), options: opts });
    if (!projectStore.getState().root) return batch.map((f) => ({ name: f.name, error: "No project is open." }));
    const folder = opts.folder ? `${opts.folder}/` : "";
    let n = 1;
    const named = (name: string) => (n === 1 ? name : name.replace(/(\.[^.]+)$/, `-${n}$1`));
    while (batch.some((f) => project.has(folder + named(f.name)))) n++;
    const out: IngestResult[] = [];
    for (const f of batch) {
      const savedAs = named(f.name);
      const bytes = new Uint8Array(await f.data.arrayBuffer());
      project.set(folder + savedAs, bytes);
      const id = `p${++ids}`;
      const fileHandle = { getFile: async () => new File([bytes.slice()], savedAs) } as unknown as FileSystemFileHandle;
      catalog.setState((s) => ({ photos: [...s.photos, { id, filename: savedAs, fileHandle } as unknown as CatalogPhoto] }));
      out.push({ name: f.name, id, savedAs });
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
  const Toggle = ({ checked, onChange, label, ariaLabel }: ToggleProps) =>
    el(
      "label",
      null,
      el("input", { type: "checkbox", checked, "aria-label": ariaLabel, onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.checked) }),
      label,
    );
  const Select = ({ value, onChange, options: flat, groups, disabled, ariaLabel, title }: SelectProps) =>
    el(
      "select",
      { value, disabled, "aria-label": ariaLabel, title, onChange: (e: React.ChangeEvent<HTMLSelectElement>) => onChange(e.target.value) },
      [...(flat ?? []), ...(groups ?? []).flatMap((g) => g.items)].map((o) => el("option", { key: o.value, value: o.value }, o.label)),
    );
  const TextInput = ({ value, onChange, ...rest }: TextInputProps) =>
    el("input", { ...rest, value, onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange(e.target.value) });
  const NumberInput = ({ value, onChange, width: _w, ...rest }: NumberInputProps) =>
    el("input", { ...rest, type: "number", value, onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange(Number(e.target.value)) });
  const Field = ({ label, children }: FieldProps) => el("label", null, label, children);
  const Section = ({ title, right, children }: SectionProps) => el("section", { "aria-label": typeof title === "string" ? title : undefined }, el("h3", null, title), right, children);
  const ProgressBar = ({ value, label }: ProgressBarProps) => el("progress", { value, "aria-label": label }, null);
  const Row = ({ children }: RowProps) => el("div", null, children);
  const Stack = ({ children, style }: StackProps) => el("div", { style }, children);

  const members = {
    version: 1,
    extensionId: EXTENSION_ID,
    react: React,
    registerPanel: (c: PanelContribution) => void panels.push(c),
    settings: {
      get: <T>(key: string, fallback: T): T => (key in settings ? (structuredClone(settings[key]) as T) : fallback),
      set: (key: string, value: unknown) => void (settings[key] = structuredClone(value)),
    },
    stores: { useCatalogStore: catalog, useProjectStore: projectStore, create },
    library: {
      importFiles,
      readMetadata,
      isSupportedName: (name: string) => /\.(nef|jpe?g|cr3)$/i.test(name),
      onMemoryCards: (listener: (cards: MemoryCard[]) => void) => {
        cardListeners.add(listener);
        return () => void cardListeners.delete(listener);
      },
    },
    naming: { tokens: NAME_TOKENS, render: renderName, renderFolder, expand: expandName, unknownTokens },
    project: {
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
    },
    ui: { notify, Button, Toggle, Select, TextInput, NumberInput, Field, Section, ProgressBar, Row, Stack, tokens: { textMuted: "var(--color-text-muted)", textSecondary: "var(--color-text-secondary)", textPrimary: "var(--color-text-primary)" } },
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
    settings,
    notices,
    project,
    imports,
    kept,
    forgotten,
    pick,
    setCards(next) {
      cards = next.map((c) => ({ id: c.id, name: c.name, path: `${c.name}\\`, folder: c.dir.handle }));
      for (const listener of cardListeners) listener(cards);
    },
    setProjectOpen(open) {
      projectStore.setState({ root: open ? fakeDir("Project").handle : null });
    },
  };
}
