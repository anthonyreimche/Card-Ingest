import { describe, expect, it } from "vitest";
import { LEDGER_CAP, createLedger, fileKey } from "../src/ledger";

function memoryStore() {
  const values: Record<string, unknown> = {};
  return {
    values,
    get: <T>(key: string, fallback: T): T => (key in values ? (values[key] as T) : fallback),
    set: (key: string, value: unknown) => void (values[key] = value),
  };
}

const shot = {
  name: "DSC_0001.NEF",
  size: 25_000_000,
  exif: { dateTimeOriginal: "2026:06:30 14:05:42", subSecTimeOriginal: "54", bodySerial: "3001234" },
  modified: 1000,
};

describe("fileKey", () => {
  it("tells apart files a second card numbers the same", () => {
    const other = { ...shot, exif: { ...shot.exif, dateTimeOriginal: "2026:07:01 09:00:00" } };
    expect(fileKey(other)).not.toBe(fileKey(shot));
  });

  it("is the same for the same shot whatever the name's case", () => {
    expect(fileKey({ ...shot, name: "dsc_0001.nef" })).toBe(fileKey(shot));
  });

  it("ignores the modification time while there is a capture time", () => {
    expect(fileKey({ ...shot, modified: 99 })).toBe(fileKey(shot));
  });

  it("falls back to the modification time without a capture time", () => {
    const bare = { ...shot, exif: {} };
    expect(fileKey({ ...bare, modified: 99 })).not.toBe(fileKey(bare));
  });

  it("tells apart a burst by its subseconds and two bodies by their serials", () => {
    expect(fileKey({ ...shot, exif: { ...shot.exif, subSecTimeOriginal: "55" } })).not.toBe(fileKey(shot));
    expect(fileKey({ ...shot, exif: { ...shot.exif, bodySerial: "1" } })).not.toBe(fileKey(shot));
  });
});

describe("createLedger", () => {
  it("remembers keys across loads", () => {
    const store = memoryStore();
    createLedger(store).add(["a", "b"]);
    const again = createLedger(store);
    expect(again.has("a")).toBe(true);
    expect(again.has("c")).toBe(false);
    expect(again.size()).toBe(2);
  });

  it("forgets everything on clear", () => {
    const store = memoryStore();
    const ledger = createLedger(store);
    ledger.add(["a"]);
    ledger.clear();
    expect(ledger.has("a")).toBe(false);
    expect(createLedger(store).size()).toBe(0);
  });

  it("keeps only the newest keys past its cap", () => {
    const store = memoryStore();
    const ledger = createLedger(store);
    ledger.add(Array.from({ length: LEDGER_CAP }, (_, i) => `k${i}`));
    ledger.add(["new"]);
    expect(ledger.size()).toBe(LEDGER_CAP);
    expect(ledger.has("k0")).toBe(false);
    expect(ledger.has("k1")).toBe(true);
    expect(ledger.has("new")).toBe(true);
  });

  it("adds a key once", () => {
    const ledger = createLedger(memoryStore());
    ledger.add(["a", "a"]);
    ledger.add(["a"]);
    expect(ledger.size()).toBe(1);
  });

  it("reads a damaged store as empty", () => {
    const store = memoryStore();
    store.values.ingested = "nope";
    expect(createLedger(store).size()).toBe(0);
  });
});
