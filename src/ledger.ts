// Card Ingest, a Safelight extension (GPL-3.0-or-later).
//
// The files already copied off a card, so putting the card in again copies only
// what is new. Each file is a short key, kept in the extension's settings,
// newest last.

import type { ExifData } from "./safelight";

export const LEDGER_KEY = "ingested";
/** The most keys kept: at about a dozen characters each, well inside what the
 *  settings hold. */
export const LEDGER_CAP = 50_000;

export interface LedgerStore {
  get<T>(key: string, fallback: T): T;
  set(key: string, value: unknown): void;
}

export interface Ledger {
  has(key: string): boolean;
  add(keys: readonly string[]): void;
  clear(): void;
  size(): number;
  /** Take on the keys another window saved. */
  reload(): void;
}

/** cyrb53: a 53-bit string hash, as base 36. */
export function hash(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** What one file off a card is known by: its name, size, capture time to the
 *  subsecond and the body that took it. Cards reuse names, so the name alone
 *  won't do; a file without a capture time is known by when it was written. */
export function fileKey(file: { name: string; size: number; exif: ExifData; modified?: number }): string {
  const { exif } = file;
  const when = exif.dateTimeOriginal ? `${exif.dateTimeOriginal}.${exif.subSecTimeOriginal ?? ""}` : `m${file.modified ?? ""}`;
  return hash([file.name.toLowerCase(), file.size, when, exif.bodySerial ?? "", exif.cameraModel ?? ""].join("\0"));
}

export function createLedger(store: LedgerStore): Ledger {
  // Settings hold whatever was last saved, by any version or by hand, so the value is checked before use.
  const read = () => {
    const stored = store.get<unknown>(LEDGER_KEY, []);
    return new Set(Array.isArray(stored) ? stored.filter((k): k is string => typeof k === "string") : []);
  };
  let keys = read();
  const save = () => store.set(LEDGER_KEY, [...keys]);
  return {
    has: (key) => keys.has(key),
    add(added) {
      let changed = false;
      for (const key of added) {
        if (keys.has(key)) continue;
        keys.add(key);
        changed = true;
      }
      if (!changed) return;
      const over = keys.size - LEDGER_CAP;
      if (over > 0) {
        let dropped = 0;
        for (const key of keys) {
          if (dropped++ >= over) break;
          keys.delete(key);
        }
      }
      save();
    },
    clear() {
      keys.clear();
      save();
    },
    size: () => keys.size,
    reload() {
      keys = read();
    },
  };
}
