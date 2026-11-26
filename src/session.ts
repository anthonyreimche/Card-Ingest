// Card Ingest, a Safelight extension (GPL-3.0-or-later).
//
// The running extension: its options and state in one store, and its ties to
// Safelight (the cards in the computer, the project, the backup folder, the
// notices). The panel only reads the store and calls this.

import { copyShots, type CopyFailure, type CopyProgress } from "./copy";
import { createLedger, type Ledger } from "./ledger";
import { groupShots, listCardFiles, planIngest, readCardFiles, type PlannedShot, type Shot } from "./plan";
import type { AppStore, MemoryCard, NoticeHandle, SafelightAPI } from "./safelight";

export const EXTENSION_ID = "card-ingest";

export interface Options {
  folderTemplate: string;
  nameTemplate: string;
  seqStart: number;
  continueNumbering: boolean;
  verify: boolean;
  skipIngested: boolean;
  offerOnInsert: boolean;
  backupToken: string | null;
  backupName: string | null;
}

export const DEFAULT_OPTIONS: Options = {
  folderTemplate: "{yyyy}/{yyyy}-{mon}-{day}",
  nameTemplate: "{name}",
  seqStart: 1,
  continueNumbering: true,
  verify: false,
  skipIngested: true,
  offerOnInsert: true,
  backupToken: null,
  backupName: null,
};

export type Source =
  | { kind: "card"; id: string; name: string; folder: FileSystemDirectoryHandle }
  | { kind: "folder"; name: string; folder: FileSystemDirectoryHandle };

export interface IngestState {
  options: Options;
  cards: MemoryCard[];
  source: Source | null;
  phase: "idle" | "reading" | "copying";
  read: { done: number; total: number } | null;
  shots: Shot[] | null;
  /** Files whose metadata couldn't be read; they are left out. */
  unreadable: number;
  copy: CopyProgress | null;
  status: string;
  failures: CopyFailure[];
  /** Bumped when the ledger changes, so the plan is worked out again. */
  ledgerVersion: number;
}

export interface Session {
  store: AppStore<IngestState>;
  plan(state?: IngestState): PlannedShot[];
  chooseCard(id: string): void;
  chooseFolder(): Promise<void>;
  rescan(): void;
  start(): Promise<void>;
  cancel(): void;
  setOption<K extends keyof Options>(key: K, value: Options[K]): void;
  chooseBackup(): Promise<void>;
  clearBackup(): Promise<void>;
  forgetIngested(): void;
  ingestedCount(): number;
  dispose(): void;
}

const OPTIONS_KEY = "options";

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

function loadOptions(api: SafelightAPI): Options {
  const stored = api.settings.get<Partial<Options>>(OPTIONS_KEY, {});
  return { ...DEFAULT_OPTIONS, ...(typeof stored === "object" && stored !== null ? stored : {}) };
}

function summary(copied: number, failures: number, cancelled: boolean): string {
  const parts = [copied === 0 ? "Nothing was copied." : `Copied ${plural(copied, "file")}.`];
  if (failures > 0) parts.push(`${plural(failures, "file")} couldn't be copied.`);
  if (cancelled) parts.push("Stopped before the rest.");
  return parts.join(" ");
}

export function createSession(api: SafelightAPI): Session {
  const ledger: Ledger = createLedger(api.settings);
  const store = api.stores.create<IngestState>()(() => ({
    options: loadOptions(api),
    cards: [],
    source: null,
    phase: "idle",
    read: null,
    shots: null,
    unreadable: 0,
    copy: null,
    status: "",
    failures: [],
    ledgerVersion: 0,
  }));
  let reading: AbortController | null = null;
  let copying: AbortController | null = null;
  let known: Set<string> | null = null;

  const saveOptions = (options: Options) => {
    store.setState({ options });
    api.settings.set(OPTIONS_KEY, options);
  };

  async function scan(source: Source): Promise<void> {
    reading?.abort();
    const controller = new AbortController();
    reading = controller;
    store.setState({ source, phase: "reading", read: null, shots: null, unreadable: 0, status: "", failures: [] });
    try {
      const files = await listCardFiles(source.folder, { isSupported: api.library.isSupportedName, dcim: true });
      if (controller.signal.aborted) return;
      store.setState({ read: { done: 0, total: files.length } });
      const result = await readCardFiles(
        files,
        (handle) => api.library.readMetadata(handle),
        (done) => store.setState({ read: { done, total: files.length } }),
        controller.signal,
      );
      if (controller.signal.aborted) return;
      store.setState({ shots: groupShots(result.read), unreadable: result.unreadable.length, phase: "idle", read: null });
    } catch (error) {
      if (controller.signal.aborted) return;
      const reason = error instanceof Error ? error.message : String(error);
      store.setState({ phase: "idle", read: null, shots: null, status: `Couldn't read ${source.name}: ${reason}` });
    } finally {
      if (reading === controller) reading = null;
    }
  }

  function chooseCard(id: string): void {
    if (store.getState().phase === "copying") return;
    const card = store.getState().cards.find((c) => c.id === id);
    if (card) void scan({ kind: "card", id: card.id, name: card.name, folder: card.folder });
  }

  function onCards(cards: MemoryCard[]): void {
    store.setState({ cards });
    const { source, phase, options } = store.getState();
    if (known === null) {
      known = new Set(cards.map((c) => c.id));
      if (!source && cards.length > 0) chooseCard(cards[0].id);
      return;
    }
    const inserted = cards.filter((c) => !known!.has(c.id));
    known = new Set(cards.map((c) => c.id));
    if (source?.kind === "card" && !cards.some((c) => c.id === source.id) && phase !== "copying") {
      reading?.abort();
      store.setState({ source: null, shots: null, phase: "idle", read: null, unreadable: 0 });
    }
    const card = inserted[inserted.length - 1];
    if (!card || !options.offerOnInsert || phase === "copying") return;
    chooseCard(card.id);
    api.ui.notify({ message: `Card ${card.name} is in. Its photos are ready to copy in the Ingest panel.`, tone: "info" });
  }

  const unsubscribe = api.library.onMemoryCards(onCards);

  function plan(state = store.getState()): PlannedShot[] {
    if (!state.shots) return [];
    const { folderTemplate, nameTemplate, seqStart, skipIngested } = state.options;
    return planIngest(
      state.shots,
      { folderTemplate, nameTemplate, seqStart },
      api.naming,
      skipIngested ? (key) => ledger.has(key) : () => false,
    );
  }

  async function openBackup(): Promise<FileSystemDirectoryHandle | null | string> {
    const { backupToken, backupName } = store.getState().options;
    if (!backupToken) return null;
    const kept = await api.project.openKeptDirectory(backupToken);
    if ("folder" in kept) return kept.folder;
    const name = backupName ?? "The backup folder";
    return kept.problem === "unwritable" ? `${name} can't be written to.` : `${name} can't be found. Is its drive connected?`;
  }

  async function readImported(id: string): Promise<Blob | null> {
    const photo = api.stores.useCatalogStore.getState().photos.find((p) => p.id === id);
    return photo?.fileHandle ? photo.fileHandle.getFile() : null;
  }

  async function start(): Promise<void> {
    const state = store.getState();
    if (state.phase !== "idle" || !state.source) return;
    if (!api.stores.useProjectStore.getState().root) {
      store.setState({ status: "Open a project folder to copy the photos into." });
      return;
    }
    const planned = plan(state).filter((p) => p.files.length > 0);
    if (planned.length === 0) {
      store.setState({ status: "Everything on this card has been copied already." });
      return;
    }
    let backup: FileSystemDirectoryHandle | null;
    try {
      const opened = await openBackup();
      if (typeof opened === "string") {
        store.setState({ status: opened });
        return;
      }
      backup = opened;
    } catch {
      store.setState({ status: "The backup folder can't be opened just now. Try again in a moment." });
      return;
    }

    const controller = new AbortController();
    copying = controller;
    store.setState({ phase: "copying", copy: null, status: "", failures: [] });
    let notice: NoticeHandle | null = api.ui.notify({ message: `Copying from ${state.source.name}…`, progress: 0 });
    try {
      const report = await copyShots(planned, {
        importFiles: api.library.importFiles,
        readImported,
        backup,
        verify: state.options.verify,
        remember: (keys) => {
          ledger.add(keys);
          store.setState((s) => ({ ledgerVersion: s.ledgerVersion + 1 }));
        },
        onProgress: (copy) => {
          store.setState({ copy });
          notice?.update({ progress: copy.bytesTotal > 0 ? copy.bytesDone / copy.bytesTotal : 1 });
        },
        signal: controller.signal,
      });
      const options = store.getState().options;
      if (options.continueNumbering && report.shotsDone > 0) {
        saveOptions({ ...options, seqStart: options.seqStart + report.shotsDone });
      }
      const status = summary(report.copied, report.failures.length, report.cancelled);
      store.setState({ status, failures: report.failures });
      notice.close();
      notice = null;
      api.ui.notify({ message: status, tone: report.failures.length > 0 ? "warning" : "success" });
    } finally {
      notice?.close();
      copying = null;
      store.setState({ phase: "idle", copy: null });
    }
  }

  return {
    store,
    plan,
    chooseCard,
    async chooseFolder() {
      if (store.getState().phase === "copying") return;
      const folder = await api.project.pickDirectory(`${EXTENSION_ID}.source`);
      if (folder) await scan({ kind: "folder", name: folder.name, folder });
    },
    rescan() {
      const { source, phase } = store.getState();
      if (source && phase !== "copying") void scan(source);
    },
    start,
    cancel() {
      copying?.abort();
      if (reading) {
        reading.abort();
        store.setState({ phase: "idle", read: null });
      }
    },
    setOption(key, value) {
      saveOptions({ ...store.getState().options, [key]: value });
    },
    async chooseBackup() {
      const { backupToken } = store.getState().options;
      const picked = await api.project.pickKeptDirectory(`${EXTENSION_ID}.backup`, backupToken);
      if (!picked) return;
      saveOptions({ ...store.getState().options, backupToken: picked.token, backupName: picked.folder.name });
      if (backupToken && backupToken !== picked.token) await api.project.forgetKeptDirectory(backupToken);
    },
    async clearBackup() {
      const { backupToken } = store.getState().options;
      saveOptions({ ...store.getState().options, backupToken: null, backupName: null });
      if (backupToken) await api.project.forgetKeptDirectory(backupToken);
    },
    forgetIngested() {
      ledger.clear();
      store.setState((s) => ({ ledgerVersion: s.ledgerVersion + 1 }));
    },
    ingestedCount: () => ledger.size(),
    dispose() {
      unsubscribe();
      reading?.abort();
      copying?.abort();
    },
  };
}
