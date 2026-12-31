// Card Ingest, a Safelight extension (GPL-3.0-or-later).
//
// The copy itself, one shot at a time: each file is read off the card once,
// handed to the project (which lands it in the grid at once, so rating can start
// while the rest copies), written to the backup folder from the same bytes, read
// back when verifying, and remembered as ingested once it is safely in the
// project. A file the backup step misses is still in the project, so it is
// remembered too and listed as not backed up.

import type { PlannedShot } from "./plan";
import type { IngestFile, IngestOptions, IngestResult } from "./safelight";
import { english, type Translate } from "./text";

export interface CopyProgress {
  filesDone: number;
  filesTotal: number;
  bytesDone: number;
  bytesTotal: number;
}

export interface CopyFailure {
  /** The file's name on the card. */
  name: string;
  reason: string;
}

/** A file now in the project. */
export interface LandedFile {
  key: string;
  /** Its photo's id in the catalogue. */
  id: string;
  /** Its name in the project. */
  savedAs: string;
}

export interface CopyReport {
  /** Files now in the project that match the card. */
  copied: number;
  /** Shots tried, whether or not their files landed: the {seq} numbers used. */
  shotsDone: number;
  shotsCopied: number;
  landed: LandedFile[];
  /** Files that didn't reach the project, or did but differ from the card. */
  failures: CopyFailure[];
  /** Files copied into the project but not into the backup folder. */
  notBackedUp: CopyFailure[];
  cancelled: boolean;
}

export interface CopyDeps {
  importFiles(files: readonly IngestFile[], options?: IngestOptions): Promise<IngestResult[]>;
  /** The bytes of the project's file for photo `id`, read from disk. */
  readImported(id: string): Promise<Blob | null>;
  backup: FileSystemDirectoryHandle | null;
  /** Whether a folder of the backup holds `name` in any case, asked before
   *  each backup copy so nothing there is written over. */
  backupHolds(dir: FileSystemDirectoryHandle, name: string): Promise<boolean>;
  verify: boolean;
  /** Mark these ledger keys ingested. */
  remember(keys: string[]): void;
  onProgress?(progress: CopyProgress): void;
  signal?: AbortSignal;
  /** Words the reasons; English when left out. */
  t?: Translate;
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export async function sameBytes(a: Blob, b: Blob | null): Promise<boolean> {
  if (!b || a.size !== b.size) return false;
  const [x, y] = await Promise.all([a.arrayBuffer(), b.arrayBuffer()]);
  const left = new Uint8Array(x);
  const right = new Uint8Array(y);
  for (let i = 0; i < left.length; i++) if (left[i] !== right[i]) return false;
  return true;
}

async function folderIn(root: FileSystemDirectoryHandle, folder: string): Promise<FileSystemDirectoryHandle> {
  let dir = root;
  for (const segment of folder.split("/").filter(Boolean)) dir = await dir.getDirectoryHandle(segment, { create: true });
  return dir;
}

/** Write `data` as a new file `name` in the backup's `folder`, read back when
 *  `verify` is set. A name already there is left alone. Resolves with why it
 *  failed, or null. The reason names the file only when it differs from
 *  `source`, the name it is listed under. */
async function backUp(
  root: FileSystemDirectoryHandle,
  folder: string,
  name: string,
  source: string,
  data: Blob,
  verify: boolean,
  holds: CopyDeps["backupHolds"],
  t: Translate,
): Promise<string | null> {
  try {
    const dir = await folderIn(root, folder);
    if (await holds(dir, name)) {
      return name === source
        ? t("A file of that name is already in the backup folder, so it wasn't backed up.")
        : t("“{name}” is already in the backup folder, so it wasn't backed up.", { name });
    }
    const handle = await dir.getFileHandle(name, { create: true });
    const writable = await handle.createWritable();
    await writable.write(data);
    await writable.close();
    if (verify && !(await sameBytes(data, await handle.getFile()))) return t("The backup copy didn't match the original.");
    return null;
  } catch (error) {
    return t("Couldn't back it up: {error}", { error: message(error) });
  }
}

/** Copy the planned shots, in order, and say how it went. A failure costs only
 *  its own file; a cancel stops before the next shot. */
export async function copyShots(plan: readonly PlannedShot[], deps: CopyDeps): Promise<CopyReport> {
  const t = deps.t ?? english;
  const shots = plan.filter((p) => p.files.length > 0);
  const progress: CopyProgress = {
    filesDone: 0,
    filesTotal: shots.reduce((n, p) => n + p.files.length, 0),
    bytesDone: 0,
    bytesTotal: shots.reduce((n, p) => n + p.files.reduce((m, f) => m + f.file.meta.size, 0), 0),
  };
  const report: CopyReport = { copied: 0, shotsDone: 0, shotsCopied: 0, landed: [], failures: [], notBackedUp: [], cancelled: false };
  const fail = (name: string, reason: string) => report.failures.push({ name, reason });
  deps.onProgress?.({ ...progress });

  for (const planned of shots) {
    if (deps.signal?.aborted) {
      report.cancelled = true;
      break;
    }
    const read: { name: string; key: string; source: string; data: Blob }[] = [];
    for (const { file, key, name, data } of planned.files) {
      try {
        read.push({ name, key, source: file.name, data: data ?? (await file.handle.getFile()) });
      } catch (error) {
        fail(file.name, t("Couldn't read the original: {error}", { error: message(error) }));
      }
    }

    const results = read.length > 0
      ? await deps.importFiles(read.map(({ name, data }) => ({ name, data })), { folder: planned.folder || undefined, unique: !planned.joins })
      : [];
    const landed: LandedFile[] = [];
    for (const [i, result] of results.entries()) {
      const { source, key, data } = read[i];
      if ("error" in result) {
        fail(source, result.error);
        continue;
      }
      const savedAs = result.savedAs ?? result.name;
      if (deps.verify && !(await sameBytes(data, await deps.readImported(result.id).catch(() => null)))) {
        fail(source, t("The copy in the project didn't match the original."));
        continue;
      }
      landed.push({ key, id: result.id, savedAs });
      const backupError = deps.backup ? await backUp(deps.backup, planned.folder, savedAs, source, data, deps.verify, deps.backupHolds, t) : null;
      if (backupError) report.notBackedUp.push({ name: source, reason: backupError });
    }
    if (landed.length > 0) {
      deps.remember(landed.map((file) => file.key));
      report.landed.push(...landed);
      report.shotsCopied++;
    }
    report.copied += landed.length;
    report.shotsDone++;

    progress.filesDone += planned.files.length;
    progress.bytesDone += planned.files.reduce((n, f) => n + f.file.meta.size, 0);
    deps.onProgress?.({ ...progress });
  }
  if (deps.signal?.aborted) report.cancelled = true;
  return report;
}
