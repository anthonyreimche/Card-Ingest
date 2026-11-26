// Card Ingest, a Safelight extension (GPL-3.0-or-later).
//
// The copy itself, one shot at a time: each file is read off the card once,
// handed to the project (which lands it in the grid at once, so rating can start
// while the rest copies), written to the backup folder from the same bytes, read
// back when verifying, and remembered as ingested only once all of that worked.

import type { PlannedShot } from "./plan";
import type { IngestFile, IngestOptions, IngestResult } from "./safelight";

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

export interface CopyReport {
  copied: number;
  /** Shots tried, whether or not their files landed: the {seq} numbers used. */
  shotsDone: number;
  shotsCopied: number;
  failures: CopyFailure[];
  cancelled: boolean;
}

export interface CopyDeps {
  importFiles(files: readonly IngestFile[], options?: IngestOptions): Promise<IngestResult[]>;
  /** The bytes of the project's file for photo `id`, read from disk. */
  readImported(id: string): Promise<Blob | null>;
  backup: FileSystemDirectoryHandle | null;
  verify: boolean;
  /** Mark these ledger keys ingested. */
  remember(keys: string[]): void;
  onProgress?(progress: CopyProgress): void;
  signal?: AbortSignal;
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

async function sameBytes(a: Blob, b: Blob | null): Promise<boolean> {
  if (!b || a.size !== b.size) return false;
  const [x, y] = await Promise.all([a.arrayBuffer(), b.arrayBuffer()]);
  const left = new Uint8Array(x);
  const right = new Uint8Array(y);
  for (let i = 0; i < left.length; i++) if (left[i] !== right[i]) return false;
  return true;
}

/** Whether `dir` holds an entry called `name`, in any case. A desktop folder
 *  handle opens a missing name without complaint, so its listing is asked. */
async function holds(dir: FileSystemDirectoryHandle, name: string): Promise<boolean> {
  const wanted = name.toLowerCase();
  for await (const key of (dir as unknown as { keys(): AsyncIterable<string> }).keys()) {
    if (key.toLowerCase() === wanted) return true;
  }
  return false;
}

async function folderIn(root: FileSystemDirectoryHandle, folder: string): Promise<FileSystemDirectoryHandle> {
  let dir = root;
  for (const segment of folder.split("/").filter(Boolean)) dir = await dir.getDirectoryHandle(segment, { create: true });
  return dir;
}

/** Write `data` as a new file `name` in the backup's `folder`, read back when
 *  `verify` is set. A name already there is left alone. Resolves with why it
 *  failed, or null. */
async function backUp(
  root: FileSystemDirectoryHandle,
  folder: string,
  name: string,
  data: Blob,
  verify: boolean,
): Promise<string | null> {
  try {
    const dir = await folderIn(root, folder);
    if (await holds(dir, name)) return `“${name}” is already in the backup folder, so it wasn't backed up.`;
    const handle = await dir.getFileHandle(name, { create: true });
    const writable = await handle.createWritable();
    await writable.write(data);
    await writable.close();
    if (verify && !(await sameBytes(data, await handle.getFile()))) return "The backup copy didn't match the card.";
    return null;
  } catch (error) {
    return `Couldn't back it up: ${message(error)}`;
  }
}

/** Copy the planned shots, in order, and say how it went. A failure costs only
 *  its own file; a cancel stops before the next shot. */
export async function copyShots(plan: readonly PlannedShot[], deps: CopyDeps): Promise<CopyReport> {
  const shots = plan.filter((p) => p.files.length > 0);
  const progress: CopyProgress = {
    filesDone: 0,
    filesTotal: shots.reduce((n, p) => n + p.files.length, 0),
    bytesDone: 0,
    bytesTotal: shots.reduce((n, p) => n + p.files.reduce((m, f) => m + f.file.meta.size, 0), 0),
  };
  const report: CopyReport = { copied: 0, shotsDone: 0, shotsCopied: 0, failures: [], cancelled: false };
  const fail = (name: string, reason: string) => report.failures.push({ name, reason });

  for (const planned of shots) {
    if (deps.signal?.aborted) {
      report.cancelled = true;
      break;
    }
    const read: { name: string; key: string; source: string; data: Blob }[] = [];
    for (const { file, key, name } of planned.files) {
      try {
        read.push({ name, key, source: file.name, data: await file.handle.getFile() });
      } catch (error) {
        fail(file.name, `Couldn't read it from the card: ${message(error)}`);
      }
    }

    const results = read.length > 0
      ? await deps.importFiles(read.map(({ name, data }) => ({ name, data })), { folder: planned.folder || undefined, unique: true })
      : [];
    const landed: string[] = [];
    for (const [i, result] of results.entries()) {
      const { source, key, data } = read[i];
      if ("error" in result) {
        fail(source, result.error);
        continue;
      }
      const savedAs = result.savedAs ?? result.name;
      if (deps.verify && !(await sameBytes(data, await deps.readImported(result.id).catch(() => null)))) {
        fail(source, "The copy in the project didn't match the card.");
        continue;
      }
      const backupError = deps.backup ? await backUp(deps.backup, planned.folder, savedAs, data, deps.verify) : null;
      if (backupError) {
        fail(source, backupError);
        continue;
      }
      landed.push(key);
    }
    if (landed.length > 0) {
      deps.remember(landed);
      report.shotsCopied++;
    }
    report.copied += results.filter((r) => "id" in r).length;
    report.shotsDone++;

    progress.filesDone += planned.files.length;
    progress.bytesDone += planned.files.reduce((n, f) => n + f.file.meta.size, 0);
    deps.onProgress?.({ ...progress });
  }
  if (deps.signal?.aborted) report.cancelled = true;
  return report;
}
