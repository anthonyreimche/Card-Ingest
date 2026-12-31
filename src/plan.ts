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
  /** The project folder every rendered folder goes inside, such as a
   *  session's Capture; "" or left out for the project root. */
  baseFolder?: string;
}

export interface PlannedFile {
  file: ReadFile;
  /** What the file is known by in the ledger. */
  key: string;
  /** Its name in the project. */
  name: string;
  /** Its bytes, when they have been read already. */
  data?: Blob;
}

export interface PlannedShot {
  shot: Shot;
  /** The project folder it goes to, "" for the root. */
  folder: string;
  /** The files still to copy, every one already ingested left out. */
  files: PlannedFile[];
  /** How many of its files were ingested before. */
  skipped: number;
  /** Its files go beside ones of the same shot that are in the project already
   *  (a RAW whose JPEG came first), so their names are taken as given. */
  joins?: boolean;
}

export interface Naming {
  render(template: string, subject: NameSubject, options?: NameOptions): string;
  renderFolder(template: string, subject: NameSubject, options?: NameOptions): string;
}

export function splitName(name: string): { base: string; ext: string } {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? { base: name.slice(0, dot), ext: name.slice(dot) } : { base: name, ext: "" };
}

const byName = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

async function findDcim(root: FileSystemDirectoryHandle): Promise<FileSystemDirectoryHandle | null> {
  for await (const entry of root.values()) {
    if (entry.kind === "directory" && entry.name.toUpperCase() === "DCIM") return entry;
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
    for await (const entry of dir.values()) {
      if (entry.name.startsWith(".")) continue;
      if (entry.kind === "directory") await walk(entry, at ? `${at}/${entry.name}` : entry.name);
      else if (options.isSupported(entry.name)) out.push({ handle: entry, dir: at, name: entry.name });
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

// Core's renderName trims separators off both ends of a name and collapses
// doubled ones, which would take the "_" off Nikon's "_DSC3615" (its mark for
// an Adobe RGB file). {name} goes through as a character those rules leave
// alone and comes back as the card's name exactly.
const NAME_TOKEN = /\{name(?::[^}]*)?\}/gi;
const NAME_MARK = "\u0001";

function renderKeepingName(naming: Naming, template: string, subject: NameSubject, options: NameOptions, cardName: string): string {
  return naming.render(template.replace(NAME_TOKEN, NAME_MARK), subject, options).split(NAME_MARK).join(cardName);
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
 *  shots with something to copy, from `seqStart`, and {letter} counts with it
 *  (1 is "a"), so both carry on when the start number moves on; a shot's files
 *  share its name and keep their own extensions. {name} is the card's name as
 *  it is, and a name template that renders nothing keeps it too. */
export function planIngest(
  shots: readonly Shot[],
  options: PlanOptions,
  naming: Naming,
  isIngested: (key: string) => boolean,
): PlannedShot[] {
  // Core letters a subject by its index alone, so the start number goes into
  // the index and {seq} starts that much lower to stay where it was.
  const offset = Math.max(0, options.seqStart - 1);
  let index = offset;
  return shots.map((shot) => {
    const fresh = shot.files
      .map((file) => ({ file, key: fileKey({ name: file.name, size: file.meta.size, exif: file.meta.exif, modified: file.meta.dateCreated }) }))
      .filter(({ key }) => !isIngested(key));
    const subject = subjectOf(shot);
    const nameOptions: NameOptions = { index, seqStart: options.seqStart - offset };
    const base = renderKeepingName(naming, options.nameTemplate, subject, nameOptions, shot.base) || shot.base;
    const rendered = naming.renderFolder(options.folderTemplate, subject, nameOptions);
    const folder = [options.baseFolder ?? "", rendered].filter(Boolean).join("/");
    if (fresh.length > 0) index++;
    return {
      shot,
      folder,
      files: fresh.map(({ file, key }) => ({ file, key, name: `${base}${splitName(file.name).ext}` })),
      skipped: shot.files.length - fresh.length,
    };
  });
}

/** Whether a template numbers shots, so an ingest uses up start numbers. */
export function usesSequence(template: string): boolean {
  return /\{(?:seq|letter)(?::[^}]*)?\}/i.test(template);
}

/** The most numbers tried for one shot, as the import tries. */
const MAX_NUMBER = 9999;

function numbered(name: string, n: number): string {
  if (n === 1) return name;
  const { base, ext } = splitName(name);
  return `${base}-${n}${ext}`;
}

/** The names one shot's files (`names`, sharing a base name) land under in a
 *  folder when the import numbers names in use: their own while every one is
 *  free, else the lowest number from 2 under which all are. A name is taken
 *  while `holds` says the folder has it or its .xmp sidecar, as the import
 *  counts it. */
export async function landingNames(names: readonly string[], holds: (name: string) => Promise<boolean>): Promise<string[]> {
  for (let n = 1; n <= MAX_NUMBER; n++) {
    const candidates = names.map((name) => numbered(name, n));
    let free = true;
    for (const candidate of candidates) {
      if ((await holds(candidate)) || (await holds(`${splitName(candidate).base}.xmp`))) {
        free = false;
        break;
      }
    }
    if (free) return candidates;
  }
  return [...names];
}
