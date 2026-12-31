// Card Ingest, a Safelight extension (GPL-3.0-or-later).
//
// The files of a watched folder: which are there, which have finished arriving,
// and which are whole. The folder belongs to whatever fills it (a transfer app,
// a synced folder), so nothing here writes to it.

import { hash } from "./ledger";
import type { CardFile } from "./plan";

export interface WatchedFile extends CardFile {
  /** The folder it is in, to ask for its size without reading it. */
  folder: FileSystemDirectoryHandle;
  /** Its path from the watched folder's root, "/" between names. */
  path: string;
}

export interface FileInfo {
  size: number;
  modified: number;
}

/** A file left alone this long is taken to be written, if it is whole too. */
const SETTLE_MS = 900;
/** Files taken before that are looked at again each time, in turn, so a name
 *  used twice is noticed without asking a slow drive for all of them. */
const RECHECK = 50;
/** Questions put to the drive at once. */
const AT_ONCE = 8;

const byPath = (a: WatchedFile, b: WatchedFile) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);

/** Every photo under `root`, by path. Names starting with "." are left out: the
 *  temporary files of most transfer and sync programs. */
export async function listWatchedFiles(root: FileSystemDirectoryHandle, isSupported: (name: string) => boolean): Promise<WatchedFile[]> {
  const out: WatchedFile[] = [];
  const walk = async (folder: FileSystemDirectoryHandle, dir: string): Promise<void> => {
    for await (const entry of folder.values()) {
      if (entry.name.startsWith(".")) continue;
      const path = dir ? `${dir}/${entry.name}` : entry.name;
      if (entry.kind === "directory") await walk(entry, path);
      else if (isSupported(entry.name)) out.push({ handle: entry, folder, dir, name: entry.name, path });
    }
  };
  await walk(root, "");
  return out.sort(byPath);
}

/** What one state of a watched file is known by: its path, size and time. */
export const seenKey = (path: string, info: FileInfo) => hash([path, info.size, info.modified].join("\0"));

async function inBatches<T>(items: readonly T[], work: (item: T) => Promise<void>): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (next < items.length) await work(items[next++]);
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, items.length) }, worker));
}

interface Entry {
  name: string;
  /** The state it was last seen in: "size|modified"; "" while it can't be asked. */
  state: string;
  /** The `seenKey` of that state. */
  key: string;
  /** When it was first seen in that state. */
  at: number;
  /** Not to be offered before this. */
  notBefore: number;
  tries: number;
  done: boolean;
}

export interface Arrivals {
  /** The files that have finished arriving and aren't done yet. */
  look(files: readonly WatchedFile[]): Promise<WatchedFile[]>;
  /** Count every file there now as done, but for one another program holds. */
  passOver(files: readonly WatchedFile[]): Promise<void>;
  /** The file is dealt with until it changes. */
  done(file: WatchedFile): void;
  /** Offer the file again later: each time, or up to `limit` times. False once
   *  the limit is reached, and the file is then left until it changes. */
  later(file: WatchedFile, limit?: number): boolean;
  /** How long the file has stood still. */
  stillFor(file: WatchedFile): number;
  /** The names of files seen but not done, still arriving or tried again. */
  waiting(): string[];
  clear(): void;
}

const RETRY_MS = 3000;
const RETRY_MOST_MS = 30_000;

export function createArrivals(deps: {
  info(folder: FileSystemDirectoryHandle, name: string): Promise<FileInfo | null>;
  seen: { has(key: string): boolean; add(keys: readonly string[]): void };
  now(): number;
}): Arrivals {
  const entries = new Map<string, Entry>();
  let turn = 0;

  async function ask(file: WatchedFile): Promise<FileInfo | null | "held"> {
    try {
      return await deps.info(file.folder, file.name);
    } catch {
      return "held";
    }
  }

  return {
    async look(files) {
      const present = new Set(files.map((f) => f.path));
      for (const path of entries.keys()) if (!present.has(path)) entries.delete(path);
      const done = files.filter((f) => entries.get(f.path)?.done);
      const recheck = done.length <= RECHECK ? done : Array.from({ length: RECHECK }, (_, i) => done[(turn + i) % done.length]);
      turn = done.length > 0 ? (turn + RECHECK) % done.length : 0;

      const settled: WatchedFile[] = [];
      await inBatches([...files.filter((f) => !entries.get(f.path)?.done), ...recheck], async (file) => {
        const info = await ask(file);
        if (info === null) return void entries.delete(file.path);
        const now = deps.now();
        const state = info === "held" ? "" : `${info.size}|${info.modified}`;
        const entry = entries.get(file.path);
        if (!entry || entry.state !== state) {
          const key = info === "held" ? "" : seenKey(file.path, info);
          entries.set(file.path, { name: file.name, state, key, at: now, notBefore: 0, tries: 0, done: key !== "" && deps.seen.has(key) });
          return;
        }
        if (entry.done || info === "held" || info.size === 0) return;
        if (now - entry.at >= SETTLE_MS && now >= entry.notBefore) settled.push(file);
      });
      return settled.sort(byPath);
    },
    async passOver(files) {
      const keys: string[] = [];
      await inBatches(files, async (file) => {
        const info = await ask(file);
        if (info !== null && info !== "held") keys.push(seenKey(file.path, info));
      });
      deps.seen.add(keys);
    },
    done(file) {
      const entry = entries.get(file.path);
      if (!entry) return;
      entry.done = true;
      if (entry.key) deps.seen.add([entry.key]);
    },
    later(file, limit) {
      const entry = entries.get(file.path);
      if (!entry) return true;
      entry.tries++;
      if (limit !== undefined && entry.tries >= limit) {
        entry.done = true;
        return false;
      }
      entry.notBefore = deps.now() + Math.min(RETRY_MOST_MS, RETRY_MS * 2 ** (entry.tries - 1));
      return true;
    },
    stillFor(file) {
      const entry = entries.get(file.path);
      return entry ? deps.now() - entry.at : 0;
    },
    waiting: () => [...entries.values()].filter((e) => !e.done).map((e) => e.name),
    clear: () => entries.clear(),
  };
}

/** Zeros this long at a file's end are the part a program has made room for and
 *  not written yet. */
const UNWRITTEN = 64 * 1024;

function endsUnwritten(bytes: Uint8Array): boolean {
  if (bytes.length === 0) return true;
  for (let i = bytes.length - 1; i >= Math.max(0, bytes.length - UNWRITTEN); i--) if (bytes[i] !== 0) return false;
  return true;
}

/** Where a JPEG's picture data starts, past its segments; -1 when the file ends
 *  first. A thumbnail's own markers are inside a segment, so they don't count. */
function jpegDataStart(view: DataView): number {
  let at = 2;
  while (at + 4 <= view.byteLength) {
    if (view.getUint8(at) !== 0xff) return at;
    const marker = view.getUint8(at + 1);
    if (marker === 0xff) at++;
    else if (marker === 0xda) return at + 2 + view.getUint16(at + 2);
    else at += 2 + view.getUint16(at + 2);
  }
  return -1;
}

function jpegWhole(bytes: Uint8Array, view: DataView): boolean {
  const start = jpegDataStart(view);
  if (start < 0) return false;
  for (let i = bytes.length - 2; i >= start; i--) if (bytes[i] === 0xff && bytes[i + 1] === 0xd9) return true;
  return false;
}

const TIFF_SIZES: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4 };
/** Tag pairs that say where a run of data is and how long: strips, tiles, and an
 *  embedded JPEG. */
const TIFF_RUNS = [[273, 279], [324, 325], [513, 514]] as const;
const SUB_IFDS = 330;
const MOST_IFDS = 64;

/** Whether everything a TIFF's directories point at is inside the file. */
function tiffWhole(view: DataView, little: boolean): boolean {
  const size = view.byteLength;
  const queue = [view.getUint32(4, little)];
  const visited = new Set<number>();
  while (queue.length > 0 && visited.size < MOST_IFDS) {
    const at = queue.shift()!;
    if (at === 0 || visited.has(at)) continue;
    visited.add(at);
    if (at + 2 > size) return false;
    const count = view.getUint16(at, little);
    const end = at + 2 + count * 12;
    if (end > size) return false;
    const values = new Map<number, number[]>();
    for (let i = 0; i < count; i++) {
      const entry = at + 2 + i * 12;
      const tag = view.getUint16(entry, little);
      const type = view.getUint16(entry + 2, little);
      const n = view.getUint32(entry + 4, little);
      const bytes = (TIFF_SIZES[type] ?? 1) * n;
      const data = bytes <= 4 ? entry + 8 : view.getUint32(entry + 8, little);
      const wanted = tag === SUB_IFDS || TIFF_RUNS.some((pair) => pair.some((t) => t === tag));
      if (!wanted || (type !== 3 && type !== 4 && type !== 13)) continue;
      if (data + bytes > size) return false;
      values.set(
        tag,
        Array.from({ length: n }, (_, k) => (type === 3 ? view.getUint16(data + k * 2, little) : view.getUint32(data + k * 4, little))),
      );
    }
    for (const [offsets, lengths] of TIFF_RUNS) {
      const starts = values.get(offsets) ?? [];
      const runs = values.get(lengths) ?? [];
      if (starts.length === runs.length && starts.some((start, i) => start + runs[i] > size)) return false;
    }
    queue.push(...(values.get(SUB_IFDS) ?? []));
    if (end + 4 <= size) queue.push(view.getUint32(end, little));
  }
  return true;
}

/** Whether the boxes of a CR3 or HEIC file fill it exactly. */
function boxesWhole(view: DataView): boolean {
  let at = 0;
  while (at + 8 <= view.byteLength) {
    let length = view.getUint32(at);
    if (length === 0) return true;
    if (length === 1) {
      if (at + 16 > view.byteLength) return false;
      length = Number(view.getBigUint64(at + 8));
    }
    if (length < 8) return true;
    at += length;
  }
  return at === view.byteLength;
}

/** Whether a RAF's header points inside the file: its JPEG, the sensor data's
 *  header and the data. */
function rafWhole(view: DataView): boolean {
  if (view.byteLength < 108) return false;
  return [84, 92, 100].every((at) => view.getUint32(at) + view.getUint32(at + 4) <= view.byteLength);
}

const text = (bytes: Uint8Array, start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));

/** Whether a file has all of its bytes, or null when its format doesn't say (a
 *  Panasonic or Olympus RAW, a PNG). A transfer that stalls leaves a file its
 *  size and time say is finished, and one that makes room first leaves a file of
 *  full size with zeros at the end. */
export async function looksWhole(data: Blob): Promise<boolean | null> {
  const buffer = await data.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (endsUnwritten(bytes)) return false;
  if (bytes.length < 16) return false;
  const view = new DataView(buffer);
  if (view.getUint16(0) === 0xffd8) return jpegWhole(bytes, view);
  const order = text(bytes, 0, 2);
  const little = order === "II";
  if ((little || order === "MM") && view.getUint16(2, little) === 42) return tiffWhole(view, little);
  if (text(bytes, 4, 8) === "ftyp") return boxesWhole(view);
  if (text(bytes, 0, 15) === "FUJIFILMCCD-RAW") return rafWhole(view);
  return null;
}
