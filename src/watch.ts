// Card Ingest, a Safelight extension (GPL-3.0-or-later).
//
// The watched folder: photos that land in it (from a camera maker's transfer
// app, Wi-Fi transfer or a synced folder) are copied into the project as they
// arrive, by the same plan, copy and record of copied files as a card. It is
// tied to the project it was started in, and carries on there after a restart.

import { copyShots, sameBytes, type CopyDeps, type CopyFailure, type LandedFile } from "./copy";
import type { Ledger } from "./ledger";
import { groupShots, planIngest, splitName, usesSequence, type PlannedFile, type PlannedShot, type ReadFile, type Shot } from "./plan";
import type { NoticeHandle, SafelightAPI } from "./safelight";
import type { Options } from "./session";
import { NO_EDIT, startEdit } from "./starting-edit";
import type { Translate } from "./text";
import { createArrivals, listWatchedFiles, looksWhole, type WatchedFile } from "./watched-files";

export const WATCH_KEY = "watch";
export const LOG_KEY = "watchLog";
export const WATCH_VARIABLE = "card-ingest.watch";

export interface WatchOptions {
  /** The kept folder's token and name; null until one is chosen. */
  token: string | null;
  name: string | null;
  on: boolean;
  /** The project it was started in: its path, or its name in a browser. */
  project: string | null;
  projectName: string | null;
  includeExisting: boolean;
  showNewest: boolean;
  /** NO_EDIT, PREVIOUS_EDIT or a preset's id. */
  edit: string;
}

export const DEFAULT_WATCH: WatchOptions = {
  token: null,
  name: null,
  on: false,
  project: null,
  projectName: null,
  includeExisting: false,
  showNewest: true,
  edit: NO_EDIT,
};

/** A shot that landed, for a file of it that comes later. */
interface LandedShot {
  /** Its folder and base name in the watched folder. */
  from: string;
  /** Its capture time, "date.subseconds"; "" when the file has none. */
  taken: string;
  /** Where it is in the project, and under what base name. */
  folder: string;
  base: string;
  /** The extensions that are there. */
  exts: string[];
  ids: string[];
}

/** What has to outlast a restart in the middle of a shoot. */
interface WatchLog {
  /** The folder's own files haven't been told from new ones yet. */
  fresh: boolean;
  /** Every state of a file dealt with (`seenKey`), oldest first. */
  seen: string[];
  shots: LandedShot[];
  /** Start numbers used while Continue numbering is off. */
  used: number;
  /** The last shot's photo, by kind of file. */
  last: { raw?: string; other?: string };
}

const NEW_LOG: WatchLog = { fresh: true, seen: [], shots: [], used: 0, last: {} };
const SEEN_CAP = 20_000;
const SHOTS_CAP = 500;

export interface WatchStatus {
  /** "elsewhere": another project is open, or none. "project-away" and "away":
   *  the project's folder or the watched one can't be found just now. */
  state: "off" | "watching" | "elsewhere" | "project-away" | "away";
  /** Photos copied since watching started or Safelight did. */
  landed: number;
  /** The last one's name in the project. */
  last: string | null;
  /** Files there that are still arriving. */
  arriving: string[];
  problems: CopyFailure[];
}

export const WATCH_OFF: WatchStatus = { state: "off", landed: 0, last: null, arriving: [], problems: [] };

export interface WatchDeps {
  ledger: Ledger;
  options(): Options;
  captureFolder(): string | null;
  /** Whether a card is being copied; the folder waits for it. */
  copying(): boolean;
  /** Move the start number on past one shot. */
  countShot(): void;
  openBackup(): Promise<FileSystemDirectoryHandle | null | string>;
  readImported: CopyDeps["readImported"];
  ledgerChanged(): void;
  t: Translate;
  /** Run `work` in one window alone, waiting for its turn until `signal` ends. */
  alone(work: () => Promise<void>, signal: AbortSignal): Promise<void>;
}

export interface Watcher {
  options(): WatchOptions;
  choose(): Promise<void>;
  setOption<K extends "includeExisting" | "showNewest" | "edit">(key: K, value: WatchOptions[K]): void;
  /** Resolves with why it can't start, or null. */
  start(): Promise<string | null>;
  stop(): void;
  dispose(): void;
}

const LOOK_EVERY_MS = 1000;
const LOOK_AWAY_MS = 5000;
const LOOK_MOST_MS = 15_000;
/** Shots taken before the folder is looked at again. */
const AT_A_TIME = 40;
/** How long a file whose format doesn't say where it ends has to stand still. */
const STILL_MS = 10_000;
/** Times a file that can't be copied is tried before it is listed. */
const TRIES = 3;
const PROBLEMS_CAP = 50;

const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;

/** Whether one of two folders is the other or inside it. */
async function overlap(api: SafelightAPI, a: FileSystemDirectoryHandle, b: FileSystemDirectoryHandle): Promise<boolean> {
  const [x, y] = [api.project.pathOf(a), api.project.pathOf(b)];
  if (x === null || y === null) return (await a.resolve(b)) !== null || (await b.resolve(a)) !== null;
  const plain = (path: string) => {
    const slashed = `${path.replace(/\\/g, "/").replace(/\/+$/, "")}/`;
    return /^([a-z]:|\/\/)/i.test(slashed) ? slashed.toLowerCase() : slashed;
  };
  const [p, q] = [plain(x), plain(y)];
  return p.startsWith(q) || q.startsWith(p);
}

const takenAt = (file: ReadFile) => {
  const { dateTimeOriginal, subSecTimeOriginal } = file.meta.exif;
  return dateTimeOriginal ? `${dateTimeOriginal}.${subSecTimeOriginal ?? ""}` : "";
};
/** Whether two capture times can be one shot's: a transfer app may leave the
 *  subseconds out of the JPEG it sends ahead. */
function sameShot(a: string, b: string): boolean {
  const [dateA, subA] = a.split(".");
  const [dateB, subB] = b.split(".");
  return dateA === dateB && (subA === subB || !subA || !subB);
}
const extOf = (name: string) => splitName(name).ext.toLowerCase();

export function createWatcher(api: SafelightAPI, deps: WatchDeps): Watcher {
  const { t, ledger } = deps;
  const { useCatalogStore, useProjectStore } = api.stores;
  api.variables.register<WatchStatus>(WATCH_VARIABLE, {
    initial: WATCH_OFF,
    description: "What Card Ingest's watched folder is doing: its state, the photos copied, the files still arriving and any it couldn't copy.",
  });

  const options = (): WatchOptions => {
    const stored = api.settings.get<Partial<WatchOptions>>(WATCH_KEY, {});
    return { ...DEFAULT_WATCH, ...(isObject(stored) ? stored : {}) };
  };
  const save = (change: Partial<WatchOptions>) => api.settings.set(WATCH_KEY, { ...options(), ...change });

  let running: AbortController | null = null;
  let status = WATCH_OFF;
  const say = (change: Partial<WatchStatus>) => {
    const next = { ...status, ...change };
    if (JSON.stringify(next) === JSON.stringify(status)) return;
    status = next;
    api.variables.update<WatchStatus>(WATCH_VARIABLE, () => next);
  };

  // The person's own drag on the photo or a slider isn't cut short by a new shot.
  let pressed = false;
  let toShow: string | null = null;
  /** The photo shown last, and when its edit had last changed. */
  let shown: { id: string; edited: number | undefined } | null = null;
  const show = (id: string) => {
    if (pressed) {
      toShow = id;
      return;
    }
    toShow = null;
    useCatalogStore.getState().select(id);
    shown = { id, edited: api.catalog.editedAt(id) };
  };
  const onDown = () => void (pressed = true);
  const onUp = () => {
    pressed = false;
    // After the release has reached the control it belongs to.
    if (toShow) setTimeout(() => toShow && !pressed && show(toShow), 0);
  };
  window.addEventListener("pointerdown", onDown, true);
  window.addEventListener("pointerup", onUp, true);
  window.addEventListener("pointercancel", onUp, true);

  const projectKey = (): string | null => {
    const { root } = useProjectStore.getState();
    return root && (api.project.pathOf(root) ?? root.name);
  };

  async function watch(signal: AbortSignal): Promise<void> {
    const stored = api.settings.get<Partial<WatchLog>>(LOG_KEY, {});
    const log: WatchLog = { ...NEW_LOG, ...(isObject(stored) ? structuredClone(stored) : {}) };
    const seen = new Set(log.seen);
    const saveLog = () => {
      log.seen = [...seen].slice(-SEEN_CAP);
      api.settings.set(LOG_KEY, log);
    };
    const arrivals = createArrivals({
      info: api.project.fileInfo,
      seen: {
        has: (key) => seen.has(key),
        add: (keys) => {
          for (const key of keys) seen.add(key);
        },
      },
      now: Date.now,
    });
    const notices: { away?: NoticeHandle; backup?: NoticeHandle } = {};
    const clearNotice = (which: "away" | "backup") => {
      notices[which]?.close();
      delete notices[which];
    };
    /** Which newest shot this look brought, to show once it is over. */
    let newest: string | null = null;

    const problem = (name: string, reason: string) =>
      say({ problems: [...status.problems.filter((p) => p.name !== name), { name, reason }].slice(-PROBLEMS_CAP) });
    const solved = (name: string) => {
      if (status.problems.some((p) => p.name === name)) say({ problems: status.problems.filter((p) => p.name !== name) });
    };

    /** Why photos can't be taken now, or null. */
    const held = (): "elsewhere" | "project-away" | null => {
      if (projectKey() !== options().project) return "elsewhere";
      return useProjectStore.getState().folderAway ? "project-away" : null;
    };

    async function openBackup(): Promise<FileSystemDirectoryHandle | null> {
      const opened = await deps.openBackup().catch(() => t("The backup folder can't be opened just now. Try again in a moment."));
      if (typeof opened !== "string") {
        clearNotice("backup");
        return opened;
      }
      notices.backup ??= api.ui.notify({ message: t("New photos aren't being backed up. {reason}", { reason: opened }), tone: "warning" });
      return null;
    }

    /** The shot these files belong to, when others of it landed before. */
    function earlier(shot: Shot): LandedShot | undefined {
      const from = `${shot.dir}/${shot.base}`.toLowerCase();
      const taken = takenAt(shot.lead);
      return log.shots
        .filter((s) => s.from === from && sameShot(s.taken, taken) && !shot.files.some((f) => s.exts.includes(extOf(f.name))))
        .at(-1);
    }

    async function folderInProject(folder: string): Promise<FileSystemDirectoryHandle | null> {
      let dir = useProjectStore.getState().root;
      for (const segment of folder.split("/").filter(Boolean)) {
        if (!dir || !(await api.project.holds(dir, segment, { caseInsensitive: true }))) return null;
        dir = await dir.getDirectoryHandle(segment);
      }
      return dir;
    }

    /** Whether the project's folder has this very file already: Safelight was
     *  closed between writing it and noting it. */
    async function alreadyThere(dir: FileSystemDirectoryHandle | null, { name, data }: PlannedFile): Promise<boolean> {
      if (!dir || !data) return false;
      const info = await api.project.fileInfo(dir, name).catch(() => null);
      if (info?.size !== data.size) return false;
      return sameBytes(data, await (await dir.getFileHandle(name)).getFile());
    }

    /** Copy one shot's files that have finished arriving. */
    async function take(shot: Shot, watched: ReadonlyMap<ReadFile, WatchedFile>, backup: FileSystemDirectoryHandle | null): Promise<void> {
      const { folderTemplate, nameTemplate, seqStart, skipIngested, verify } = deps.options();
      const start = seqStart + log.used;
      const [planned] = planIngest(
        [shot],
        { folderTemplate, nameTemplate, seqStart: start, baseFolder: deps.captureFolder() ?? "" },
        api.naming,
        skipIngested ? ledger.has : () => false,
      );
      const isNew = new Set(planned.files.map((f) => f.file));
      for (const file of shot.files) if (!isNew.has(file)) arrivals.done(watched.get(file)!);

      const whole: PlannedFile[] = [];
      for (const file of planned.files) {
        const at = watched.get(file.file)!;
        const data = await file.file.handle.getFile().catch(() => null);
        const complete = data !== null && data.size === file.file.meta.size && ((await looksWhole(data)) ?? arrivals.stillFor(at) >= STILL_MS);
        if (complete) whole.push({ ...file, data });
        else arrivals.later(at);
      }
      if (whole.length === 0) return;

      const before = earlier(shot);
      const folder = before?.folder ?? planned.folder;
      const dir = await folderInProject(folder);
      let files = before ? whole.map((f) => ({ ...f, name: before.base + splitName(f.name).ext })) : whole;
      const there: PlannedFile[] = [];
      for (const file of files) if (await alreadyThere(dir, file)) there.push(file);
      if (there.length > 0) {
        ledger.add(there.map((f) => f.key));
        for (const file of there) arrivals.done(watched.get(file.file)!);
        files = files.filter((f) => !there.includes(f));
      }
      let joins = before !== undefined || there.length > 0;
      if (joins && dir) for (const f of files) if (await api.project.holds(dir, f.name, { caseInsensitive: true })) joins = false;

      const landed: LandedFile[] = [];
      if (files.length > 0) {
        const job: PlannedShot = { ...planned, folder, files, joins };
        const report = await copyShots([job], {
          importFiles: api.library.importFiles,
          readImported: deps.readImported,
          backup,
          backupHolds: (at, name) => api.project.holds(at, name, { caseInsensitive: true }),
          verify,
          remember: (keys) => {
            ledger.add(keys);
            deps.ledgerChanged();
          },
          t,
        });
        landed.push(...report.landed);
        const got = new Set(report.landed.map((f) => f.key));
        for (const { file, key } of files) {
          const at = watched.get(file)!;
          if (got.has(key)) {
            arrivals.done(at);
            solved(file.name);
          } else if (!held() && !arrivals.later(at, TRIES)) {
            problem(file.name, report.failures.find((f) => f.name === file.name)?.reason ?? t("It couldn't be copied."));
          }
        }
        for (const failure of report.notBackedUp) problem(failure.name, failure.reason);
      }
      const names = [...there.map((f) => f.name), ...landed.map((f) => f.savedAs)];
      if (names.length > 0) {
        note(shot, before, folder, names, landed.map((f) => f.id));
        if (!before && (usesSequence(folderTemplate) || usesSequence(nameTemplate))) {
          if (deps.options().continueNumbering) deps.countShot();
          else log.used++;
        }
      }
      if (landed.length > 0) await settle(before, landed);
      saveLog();
    }

    /** Remember where a shot's files went, for one that comes later. */
    function note(shot: Shot, before: LandedShot | undefined, folder: string, names: string[], ids: string[]): void {
      const exts = names.map(extOf);
      if (before) {
        before.exts.push(...exts);
        before.ids.push(...ids);
        return;
      }
      const from = `${shot.dir}/${shot.base}`.toLowerCase();
      log.shots = [...log.shots, { from, taken: takenAt(shot.lead), folder, base: splitName(names[0]).base, exts, ids }].slice(-SHOTS_CAP);
    }

    /** Give a shot's new photos their edit, and pick what to show of it. */
    async function settle(before: LandedShot | undefined, landed: LandedFile[]): Promise<void> {
      const { edit, showNewest } = options();
      for (const file of landed) {
        const kind = api.library.isRawName(file.savedAs) ? "raw" : "other";
        try {
          await startEdit(api, file.id, edit, log.last[kind] ?? null);
        } catch (error) {
          problem(file.savedAs, t("Its edit couldn't be applied: {reason}", { reason: error instanceof Error ? error.message : String(error) }));
        }
        log.last[kind] = file.id;
      }
      const lead = landed.find((f) => api.library.isRawName(f.savedAs)) ?? landed[0];
      say({ landed: status.landed + landed.length, last: lead.savedAs });
      if (!showNewest) return;
      if (!before) {
        newest = lead.id;
        return;
      }
      // The RAW of the shot on screen takes its JPEG's place, unless the JPEG
      // has been worked on or another photo opened since.
      const onScreen = shown !== null && before.ids.includes(shown.id) && useCatalogStore.getState().activePhotoId === shown.id;
      if (onScreen && api.library.isRawName(lead.savedAs) && api.catalog.editedAt(shown!.id) === shown!.edited) newest = lead.id;
    }

    /** One look at the folder. Resolves with how long to wait for the next. */
    async function look(): Promise<number> {
      const { token, name, includeExisting } = options();
      const began = Date.now();
      const why = held();
      if (why) {
        say({ state: why });
        return LOOK_EVERY_MS;
      }
      let files: WatchedFile[];
      try {
        const kept = token ? await api.project.openKeptDirectory(token, { toRead: true }) : { problem: "unknown" as const };
        if ("problem" in kept) throw new Error(kept.problem);
        files = await listWatchedFiles(kept.folder, api.library.isSupportedName);
      } catch {
        if (signal.aborted) return 0;
        say({ state: "away" });
        notices.away ??= api.ui.notify({ message: t("{name} can't be found just now. Watching carries on when it's back.", { name: name ?? "" }), tone: "warning" });
        return LOOK_AWAY_MS;
      }
      if (signal.aborted) return 0;
      clearNotice("away");
      if (log.fresh) {
        if (!includeExisting) await arrivals.passOver(files);
        log.fresh = false;
        saveLog();
      }

      const ready = deps.copying() ? [] : (await arrivals.look(files)).slice(0, AT_A_TIME * 2);
      if (signal.aborted) return 0;
      say({ state: "watching", arriving: arrivals.waiting() });
      const watched = new Map<ReadFile, WatchedFile>();
      for (const file of ready) {
        const meta = await api.library.readMetadata(file.handle).catch(() => null);
        if (meta) watched.set({ ...file, meta }, file);
        else arrivals.later(file);
      }
      const shots = groupShots([...watched.keys()]).slice(0, AT_A_TIME);
      const backup = shots.length > 0 ? await openBackup() : null;
      newest = null;
      for (const shot of shots) {
        if (signal.aborted || held() || deps.copying()) break;
        await take(shot, watched, backup);
        say({ arriving: arrivals.waiting() });
      }
      if (newest !== null) show(newest);
      const more = ready.length > 0;
      return more ? 0 : Math.min(LOOK_MOST_MS, Math.max(LOOK_EVERY_MS, 2 * (Date.now() - began)));
    }

    try {
      while (!signal.aborted) {
        const wait = await look().catch((error: unknown) => {
          console.error("[card-ingest] a look at the watched folder failed:", error);
          return LOOK_AWAY_MS;
        });
        await new Promise<void>((resolve) => {
          const timer = setTimeout(done, wait);
          function done() {
            clearTimeout(timer);
            signal.removeEventListener("abort", done);
            resolve();
          }
          if (signal.aborted) done();
          else signal.addEventListener("abort", done);
        });
      }
    } finally {
      clearNotice("away");
      clearNotice("backup");
    }
  }

  /** Watch, or stop, as the settings say: they change from any window. */
  function follow(): void {
    const { on } = options();
    if (on === (running !== null)) return;
    if (!on) {
      running?.abort();
      running = null;
      return;
    }
    const controller = new AbortController();
    running = controller;
    void deps
      .alone(async () => {
        status = WATCH_OFF;
        say({ state: "watching" });
        await watch(controller.signal);
        say(WATCH_OFF);
      }, controller.signal)
      .catch((error: unknown) => {
        if (!controller.signal.aborted) console.error("[card-ingest] watching stopped:", error);
      });
  }

  const unfollow = api.settings.onChange((key) => key === WATCH_KEY && follow());
  follow();

  return {
    options,
    async choose() {
      const { token } = options();
      const picked = await api.project.pickKeptDirectory("card-ingest.watch", token);
      if (!picked) return;
      save({ token: picked.token, name: picked.folder.name, on: false });
      if (token && token !== picked.token) await api.project.forgetKeptDirectory(token);
    },
    setOption: (key, value) => save({ [key]: value }),
    async start() {
      const { token, name } = options();
      const { root } = useProjectStore.getState();
      if (!root) return t("Open a project folder to copy the photos into.");
      const kept = token ? await api.project.openKeptDirectory(token, { toRead: true }) : null;
      if (!kept || "problem" in kept) return t("{name} can't be found. Is its drive connected?", { name: name ?? "" });
      if (await overlap(api, kept.folder, root)) return t("Choose a folder outside the project. Photos inside it are in the project already.");
      const backup = await deps.openBackup().catch(() => null);
      if (isObject(backup) && (await overlap(api, kept.folder, backup))) return t("Choose a folder apart from the backup folder.");
      api.settings.set(LOG_KEY, NEW_LOG);
      save({ on: true, project: projectKey(), projectName: root.name });
      return null;
    },
    stop: () => save({ on: false }),
    dispose() {
      unfollow();
      running?.abort();
      running = null;
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onUp, true);
    },
  };
}
