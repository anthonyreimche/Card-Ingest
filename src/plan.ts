// Card Ingest, a Safelight extension (GPL-3.0-or-later).
//
// What an ingest will do, worked out before anything is copied: the photos on
// the card, each read for its metadata, gathered into shots (a RAW and the JPEG
// the camera wrote beside it are one shot), put in capture order, and given the
// folder and name they will have in the project.

import { fileKey } from "./ledger";
import type { ExifData, FileMetadata, NameOptions, NameSubject } from "./safelight";

export interface CardFile {
  handle: FileSystemFileHandle;
  /** The folder it is in, from the source's root, "/" between names; "" for the root. */
  dir: string;
  name: string;
}

export interface ReadFile extends CardFile {
  meta: FileMetadata;
}

export interface Shot {
  dir: string;
  /** The name the shot's files share, without their extensions. */
  base: string;
  files: ReadFile[];
  /** The file the shot is named and dated by. */
  lead: ReadFile;
}

export interface PlanOptions {
  folderTemplate: string;
  nameTemplate: string;
  seqStart: number;
}

export interface PlannedFile {
  file: ReadFile;
  /** What the file is known by in the ledger. */
  key: string;
  /** Its name in the project. */
  name: string;
}

export interface PlannedShot {
  shot: Shot;
  /** The project folder it goes to, "" for the root. */
  folder: string;
  /** The files still to copy, every one already ingested left out. */
  files: PlannedFile[];
  /** How many of its files were ingested before. */
  skipped: number;
}

export interface Naming {
  render(template: string, subject: NameSubject, options?: NameOptions): string;
  renderFolder(template: string, subject: NameSubject, options?: NameOptions): string;
}

function splitName(name: string): { base: string; ext: string } {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? { base: name.slice(0, dot), ext: name.slice(dot) } : { base: name, ext: "" };
}

const byName = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

async function* entries(dir: FileSystemDirectoryHandle): AsyncGenerator<FileSystemHandle> {
  yield* (dir as unknown as { values(): AsyncIterable<FileSystemHandle> }).values();
}

async function findDcim(root: FileSystemDirectoryHandle): Promise<FileSystemDirectoryHandle | null> {
  for await (const entry of entries(root)) {
    if (entry.kind === "directory" && entry.name.toUpperCase() === "DCIM") return entry as FileSystemDirectoryHandle;
  }
  return null;
}

/** Every photo under `root`, by folder then name: under its DCIM folder when
 *  `dcim` is set and it has one, else under the whole folder. Files and
 *  folders whose names start with "." are left out. */
export async function listCardFiles(
  root: FileSystemDirectoryHandle,
  options: { isSupported(name: string): boolean; dcim: boolean },
): Promise<CardFile[]> {
  const dcim = options.dcim ? await findDcim(root) : null;
  const out: CardFile[] = [];
  const walk = async (dir: FileSystemDirectoryHandle, at: string): Promise<void> => {
    for await (const entry of entries(dir)) {
      if (entry.name.startsWith(".")) continue;
      if (entry.kind === "directory") await walk(entry as FileSystemDirectoryHandle, at ? `${at}/${entry.name}` : entry.name);
      else if (options.isSupported(entry.name)) out.push({ handle: entry as FileSystemFileHandle, dir: at, name: entry.name });
    }
  };
  await walk(dcim ?? root, dcim ? dcim.name : "");
  return out.sort((a, b) => byName(a.dir, b.dir) || byName(a.name, b.name));
}

/** Each file with its metadata, one after another; what can't be read is kept
 *  apart. `onProgress` hears how many are done; `signal` stops between files. */
export async function readCardFiles(
  files: readonly CardFile[],
  readMetadata: (handle: FileSystemFileHandle) => Promise<FileMetadata | null>,
  onProgress?: (done: number) => void,
  signal?: AbortSignal,
): Promise<{ read: ReadFile[]; unreadable: CardFile[]; cancelled: boolean }> {
  const read: ReadFile[] = [];
  const unreadable: CardFile[] = [];
  for (const [i, file] of files.entries()) {
    if (signal?.aborted) return { read, unreadable, cancelled: true };
    const meta = await readMetadata(file.handle);
    if (meta) read.push({ ...file, meta });
    else unreadable.push(file);
    onProgress?.(i + 1);
  }
  return { read, unreadable, cancelled: signal?.aborted ?? false };
}

/** A capture time to sort by: seconds as written, then the subsecond fraction. */
function captureOrder(exif: ExifData, dateCreated: number | undefined): [number, number] {
  if (dateCreated === undefined) return [Number.POSITIVE_INFINITY, 0];
  const digits = (exif.subSecTimeOriginal ?? "").replace(/\D/g, "");
  return [Math.floor(dateCreated / 1000), digits ? Number(`0.${digits}`) : 0];
}

function leadOf(files: ReadFile[]): ReadFile {
  return [...files].sort(
    (a, b) => Number(!a.meta.exif.dateTimeOriginal) - Number(!b.meta.exif.dateTimeOriginal) || b.meta.size - a.meta.size,
  )[0];
}

/** The files gathered into shots: one folder's files of one base name (in any
 *  case) are one shot. Shots come in capture order, undated ones last. */
export function groupShots(files: readonly ReadFile[]): Shot[] {
  const groups = new Map<string, ReadFile[]>();
  for (const file of files) {
    const key = `${file.dir}\0${splitName(file.name).base.toLowerCase()}`;
    const group = groups.get(key);
    if (group) group.push(file);
    else groups.set(key, [file]);
  }
  const shots = [...groups.values()].map((group) => {
    const sorted = [...group].sort((a, b) => byName(a.name, b.name));
    const lead = leadOf(sorted);
    return { dir: lead.dir, base: splitName(lead.name).base, files: sorted, lead };
  });
  return shots.sort((a, b) => {
    const [as, af] = captureOrder(a.lead.meta.exif, a.lead.meta.dateCreated);
    const [bs, bf] = captureOrder(b.lead.meta.exif, b.lead.meta.dateCreated);
    return as - bs || af - bf || byName(a.dir, b.dir) || byName(a.base, b.base);
  });
}

function subjectOf(shot: Shot): NameSubject {
  const { lead } = shot;
  return {
    filename: lead.name,
    exif: lead.meta.exif,
    dateCreated: lead.meta.dateCreated,
    folderName: shot.dir.split("/").pop() ?? "",
  };
}

/** Where each shot goes and what its files are called. {seq} counts only the
 *  shots with something to copy, from `seqStart`; a shot's files share its
 *  name and keep their own extensions. A name template that renders nothing
 *  keeps the card's name. */
export function planIngest(
  shots: readonly Shot[],
  options: PlanOptions,
  naming: Naming,
  isIngested: (key: string) => boolean,
): PlannedShot[] {
  let index = 0;
  return shots.map((shot) => {
    const fresh = shot.files
      .map((file) => ({ file, key: fileKey({ name: file.name, size: file.meta.size, exif: file.meta.exif, modified: file.meta.dateCreated }) }))
      .filter(({ key }) => !isIngested(key));
    const subject = subjectOf(shot);
    const nameOptions: NameOptions = { index, seqStart: options.seqStart };
    const base = naming.render(options.nameTemplate, subject, nameOptions) || shot.base;
    const folder = naming.renderFolder(options.folderTemplate, subject, nameOptions);
    if (fresh.length > 0) index++;
    return {
      shot,
      folder,
      files: fresh.map(({ file, key }) => ({ file, key, name: `${base}${splitName(file.name).ext}` })),
      skipped: shot.files.length - fresh.length,
    };
  });
}
