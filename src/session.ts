// Card Ingest, a Safelight extension (GPL-3.0-or-later).
//
// The running extension: its options and state in one store, and its ties to
// Safelight (the cards in the computer, the project, the backup folder, the
// notices). The panel only reads the store and calls this.

import { copyShots, type CopyFailure, type CopyProgress } from "./copy";
import { createLedger, LEDGER_KEY, type Ledger } from "./ledger";
import { alone } from "./lock";
import { groupShots, landingNames, listCardFiles, planIngest, readCardFiles, usesSequence, type PlannedShot, type Shot } from "./plan";
import type { AppStore, MemoryCard, NoticeHandle, NoticeOptions, SafelightAPI } from "./safelight";
import type { Translate } from "./text";
import { createWatcher, DEFAULT_WATCH, WATCH_KEY, WATCH_OFF, WATCH_VARIABLE, type WatchDeps, type Watcher, type WatchOptions, type WatchStatus } from "./watch";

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
  /** The plan a copy is working through, fixed when it starts; null between
   *  copies. */
  running: PlannedShot[] | null;
  /** Stop was asked for; the copy ends after the photo it is on. */
  stopping: boolean;
  status: string;
  failures: CopyFailure[];
  /** Bumped when the ledger changes, so the plan is worked out again. */
  ledgerVersion: number;
  /** The open session's Capture folder (the Sessions extension), else null. */
  captureFolder: string | null;
  watch: WatchOptions;
  watchStatus: WatchStatus;
}

export interface Session {
  store: AppStore<IngestState>;
  watcher: Watcher;
  plan(state?: IngestState): PlannedShot[];
  /** The names a planned shot's files would be saved as in the project now,
   *  numbered past names its folder already holds. */
  landingNames(planned: PlannedShot): Promise<string[]>;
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

/** What the Sessions extension publishes while a session is open: its folders,
 *  relative to the project root. */
const SESSION_VARIABLE = "sessions.folders";
type SessionFolders = { capture: string; selects: string; output: string; trash: string } | null;

function loadOptions(api: SafelightAPI): Options {
  const stored = api.settings.get<Partial<Options>>(OPTIONS_KEY, {});
  return { ...DEFAULT_OPTIONS, ...(typeof stored === "object" && stored !== null ? stored : {}) };
}

function summary(t: Translate, copied: number, failures: number, notBackedUp: number, cancelled: boolean): string {
  const parts = [copied === 0 ? t("Nothing was copied.") : t("Copied {count} files.", { count: copied })];
  if (failures > 0) parts.push(t("{count} files couldn't be copied.", { count: failures }));
  if (notBackedUp > 0) parts.push(t("{count} files weren't backed up.", { count: notBackedUp }));
  if (cancelled) parts.push(t("Stopped before the rest."));
  return parts.join(" ");
}

export function createSession(api: SafelightAPI, runAlone: WatchDeps["alone"] = alone): Session {
  const t: Translate = (key, values) => api.i18n.t(key, values);
  // Its own writes come back through settings.onChange; only another window's
  // need reading again.
  let savingLedger = false;
  const ledger: Ledger = createLedger({
    get: api.settings.get,
    set: (key, value) => {
      savingLedger = true;
      api.settings.set(key, value);
      savingLedger = false;
    },
  });
  const store = api.stores.create<IngestState>()(() => ({
    options: loadOptions(api),
    cards: [],
    source: null,
    phase: "idle",
    read: null,
    shots: null,
    unreadable: 0,
    copy: null,
    running: null,
    stopping: false,
    status: "",
    failures: [],
    ledgerVersion: 0,
    captureFolder: api.variables.get<SessionFolders>(SESSION_VARIABLE)?.value?.capture ?? null,
    watch: DEFAULT_WATCH,
    watchStatus: WATCH_OFF,
  }));
  let reading: AbortController | null = null;
  let copying: AbortController | null = null;
  let known: Set<string> | null = null;
  /** A card put in during a copy, offered once the copy ends. */
  let waiting: string | null = null;
  // Core keeps a warning up until it is dismissed, so each new notice closes
  // the last one rather than stacking a stale result above newer ones.
  let lastNotice: NoticeHandle | null = null;
  const notify = (options: NoticeOptions): NoticeHandle => {
    lastNotice?.close();
    lastNotice = api.ui.notify(options);
    return lastNotice;
  };

  const ledgerChanged = () => store.setState((s) => ({ ledgerVersion: s.ledgerVersion + 1 }));

  const saveOptions = (options: Options) => {
    store.setState({ options });
    api.settings.set(OPTIONS_KEY, options);
  };

  async function scan(source: Source, keepResult = false): Promise<void> {
    reading?.abort();
    const controller = new AbortController();
    reading = controller;
    store.setState({ source, phase: "reading", read: null, shots: null, unreadable: 0, ...(keepResult ? {} : { status: "", failures: [] }) });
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
      store.setState({ phase: "idle", read: null, shots: null, status: t("{name} couldn't be read: {reason}", { name: source.name, reason }) });
    } finally {
      if (reading === controller) reading = null;
    }
  }

  function chooseCard(id: string, keepResult = false): void {
    if (store.getState().phase === "copying") return;
    const card = store.getState().cards.find((c) => c.id === id);
    if (card) void scan({ kind: "card", id: card.id, name: card.name, folder: card.folder }, keepResult);
  }

  const offerMessage = (card: MemoryCard) => t("Card {name} is in. Its photos are ready to copy in the Card Ingest panel.", { name: card.name });

  // The copy that just ended is newer than the card, so its result stays in the
  // panel and its notice stays up beside the offer.
  function offerWaitingCard(): void {
    const id = waiting;
    waiting = null;
    const { cards, options } = store.getState();
    const card = cards.find((c) => c.id === id);
    if (!card || !options.offerOnInsert) return;
    chooseCard(card.id, true);
    api.ui.notify({ message: offerMessage(card), tone: "info" });
  }

  // A copy keeps its source until it ends, so a card taken out mid-copy is let
  // go of then rather than when it leaves.
  function releaseMissingCard(): void {
    const { source, cards, phase } = store.getState();
    if (phase === "copying" || source?.kind !== "card" || cards.some((c) => c.id === source.id)) return;
    reading?.abort();
    store.setState({ source: null, shots: null, phase: "idle", read: null, unreadable: 0 });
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
    releaseMissingCard();
    if (waiting !== null && !cards.some((c) => c.id === waiting)) waiting = null;
    const card = inserted[inserted.length - 1];
    if (!card || !options.offerOnInsert) return;
    if (phase === "copying") {
      waiting = card.id;
      return;
    }
    chooseCard(card.id);
    notify({ message: offerMessage(card), tone: "info" });
  }

  const unsubscribe = api.library.onMemoryCards(onCards);
  const unsubscribeSession = api.variables.subscribe<SessionFolders>(SESSION_VARIABLE, (s) =>
    store.setState({ captureFolder: s.value?.capture ?? null }),
  );

  const watcher = createWatcher(api, {
    ledger,
    options: () => store.getState().options,
    captureFolder: () => store.getState().captureFolder,
    copying: () => store.getState().phase === "copying",
    countShot: () => {
      const { options } = store.getState();
      saveOptions({ ...options, seqStart: options.seqStart + 1 });
    },
    openBackup,
    readImported,
    ledgerChanged,
    t,
    alone: runAlone,
  });
  store.setState({ watch: watcher.options() });
  const unsubscribeWatch = api.variables.subscribe<WatchStatus>(WATCH_VARIABLE, (s) => store.setState({ watchStatus: s.value }));
  // Another window's panel, or its watched folder, changes these too.
  const unsubscribeSettings = api.settings.onChange((key) => {
    if (key === WATCH_KEY) store.setState({ watch: watcher.options() });
    else if (key === OPTIONS_KEY) store.setState({ options: loadOptions(api) });
    else if (key === LEDGER_KEY && !savingLedger) {
      ledger.reload();
      ledgerChanged();
    }
  });

  function plan(state = store.getState()): PlannedShot[] {
    if (!state.shots) return [];
    const { folderTemplate, nameTemplate, seqStart, skipIngested } = state.options;
    return planIngest(
      state.shots,
      { folderTemplate, nameTemplate, seqStart, baseFolder: state.captureFolder ?? "" },
      api.naming,
      skipIngested ? (key) => ledger.has(key) : () => false,
    );
  }

  async function landing(planned: PlannedShot): Promise<string[]> {
    const names = planned.files.map((f) => f.name);
    const root = api.stores.useProjectStore.getState().root;
    if (!root || names.length === 0) return names;
    let dir = root;
    try {
      for (const segment of planned.folder.split("/").filter(Boolean)) dir = await dir.getDirectoryHandle(segment);
    } catch (error) {
      if (error instanceof DOMException && error.name === "NotFoundError") return names;
      throw error;
    }
    return landingNames(names, (name) => api.project.holds(dir, name, { caseInsensitive: true }));
  }

  async function openBackup(): Promise<FileSystemDirectoryHandle | null | string> {
    const { backupToken, backupName } = store.getState().options;
    if (!backupToken) return null;
    const kept = await api.project.openKeptDirectory(backupToken);
    if ("folder" in kept) return kept.folder;
    if (kept.problem === "unwritable") {
      return backupName ? t("{name} can't be written to.", { name: backupName }) : t("The backup folder can't be written to.");
    }
    return backupName
      ? t("{name} can't be found. Is its drive connected?", { name: backupName })
      : t("The backup folder can't be found. Is its drive connected?");
  }

  async function readImported(id: string): Promise<Blob | null> {
    const photo = api.stores.useCatalogStore.getState().photos.find((p) => p.id === id);
    return photo?.fileHandle ? photo.fileHandle.getFile() : null;
  }

  // A copy that can't start takes the last run's problems and result notice
  // down with it, so they don't read as this attempt's.
  function refuse(status: string): void {
    lastNotice?.close();
    lastNotice = null;
    store.setState({ status, failures: [] });
  }

  async function start(): Promise<void> {
    const state = store.getState();
    if (state.phase !== "idle" || !state.source) return;
    if (!api.stores.useProjectStore.getState().root) return refuse(t("Open a project folder to copy the photos into."));
    const planned = plan(state).filter((p) => p.files.length > 0);
    if (planned.length === 0) return refuse(t("Everything on this card has been copied already."));
    let backup: FileSystemDirectoryHandle | null;
    try {
      const opened = await openBackup();
      if (typeof opened === "string") return refuse(opened);
      backup = opened;
    } catch {
      return refuse(t("The backup folder can't be opened just now. Try again in a moment."));
    }

    const controller = new AbortController();
    copying = controller;
    store.setState({ phase: "copying", copy: null, running: planned, stopping: false, status: "", failures: [] });
    let notice: NoticeHandle | null = notify({ message: t("Copying from {name}…", { name: state.source.name }), progress: 0 });
    try {
      const report = await copyShots(planned, {
        importFiles: api.library.importFiles,
        readImported,
        backup,
        backupHolds: (dir, name) => api.project.holds(dir, name, { caseInsensitive: true }),
        verify: state.options.verify,
        remember: (keys) => {
          ledger.add(keys);
          ledgerChanged();
        },
        onProgress: (copy) => {
          store.setState({ copy });
          notice?.update({ progress: copy.bytesTotal > 0 ? copy.bytesDone / copy.bytesTotal : 1 });
        },
        signal: controller.signal,
        t,
      });
      const options = store.getState().options;
      const numbered = usesSequence(state.options.folderTemplate) || usesSequence(state.options.nameTemplate);
      if (options.continueNumbering && numbered && report.shotsDone > 0) {
        saveOptions({ ...options, seqStart: options.seqStart + report.shotsDone });
      }
      const status = summary(t, report.copied, report.failures.length, report.notBackedUp.length, report.cancelled);
      const problems = [...report.failures, ...report.notBackedUp];
      store.setState({ status, failures: problems });
      notice = null;
      notify({ message: status, tone: problems.length > 0 ? "warning" : "success" });
    } finally {
      notice?.close();
      copying = null;
      store.setState({ phase: "idle", copy: null, running: null, stopping: false });
      releaseMissingCard();
      offerWaitingCard();
    }
  }

  return {
    store,
    watcher,
    plan,
    landingNames: landing,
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
      if (copying) {
        copying.abort();
        store.setState({ stopping: true });
      }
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
      ledgerChanged();
    },
    ingestedCount: () => ledger.size(),
    dispose() {
      unsubscribe();
      unsubscribeSession();
      unsubscribeWatch();
      unsubscribeSettings();
      watcher.dispose();
      waiting = null;
      reading?.abort();
      copying?.abort();
    },
  };
}
