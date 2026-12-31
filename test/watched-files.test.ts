import { describe, expect, it } from "vitest";
import { createArrivals, listWatchedFiles, looksWhole, type FileInfo } from "../src/watched-files";
import { FILE_INFO, fakeDir, type FakeDir } from "./support/fake-fs";
import { cr3, jpeg, madeRoomFor, nef, raf } from "./support/files";

const isSupported = (name: string) => /\.(nef|jpe?g|cr3|raf)$/i.test(name);
const blob = (bytes: Uint8Array) => new Blob([bytes.slice()]);

describe("looksWhole", () => {
  const kinds = { JPEG: jpeg(200_000), NEF: nef(200_000), CR3: cr3(200_000), RAF: raf(200_000) };

  it.each(Object.entries(kinds))("takes a whole %s", async (_kind, bytes) => {
    expect(await looksWhole(blob(bytes))).toBe(true);
  });

  it.each(Object.entries(kinds))("knows a %s cut off anywhere", async (_kind, bytes) => {
    for (const at of [0, 10, 30, 70, 110, 5000, 199_000]) expect(await looksWhole(blob(bytes.subarray(0, at))), String(at)).toBe(false);
  });

  it.each(Object.entries(kinds))("knows a %s whose room is made but not filled", async (_kind, bytes) => {
    expect(await looksWhole(blob(madeRoomFor(bytes, 100_000)))).toBe(false);
  });

  it("can't say for a format that doesn't, but for one that is room alone", async () => {
    expect(await looksWhole(blob(new Uint8Array(300).fill(7)))).toBeNull();
    expect(await looksWhole(blob(new Uint8Array(300)))).toBe(false);
  });

  it("ends on a directory that points at itself", async () => {
    const bytes = nef();
    new DataView(bytes.buffer).setUint32(46, 8, true);
    expect(await looksWhole(blob(bytes))).toBe(true);
  });
});

describe("listWatchedFiles", () => {
  it("lists photos in every folder by path, without hidden and part files", async () => {
    const dir = fakeDir("In", { "b/2.NEF": 1, "1.JPG": 1, ".1.JPG.tmp": 1, ".sync/3.JPG": 1, "4.NEF.part": 1, "b/c/5.jpg": 1 });
    const files = await listWatchedFiles(dir.handle, isSupported);
    expect(files.map((f) => [f.path, f.dir])).toEqual([["1.JPG", ""], ["b/2.NEF", "b"], ["b/c/5.jpg", "b/c"]]);
  });
});

describe("arrivals", () => {
  function rig(dir: FakeDir, seen = new Set<string>()) {
    let now = 0;
    let asked = 0;
    const arrivals = createArrivals({
      info: async (folder, name) => {
        asked++;
        return (folder as unknown as { [FILE_INFO](n: string): FileInfo | null })[FILE_INFO](name);
      },
      seen: { has: (key) => seen.has(key), add: (keys) => keys.forEach((key) => seen.add(key)) },
      now: () => now,
    });
    const files = () => listWatchedFiles(dir.handle, isSupported);
    return {
      arrivals,
      seen,
      files,
      async look(after = 1000) {
        now += after;
        asked = 0;
        const settled = await arrivals.look(await files());
        return { settled: settled.map((f) => f.path), files: settled, asked };
      },
    };
  }

  it("offers a file once its size and time have stood still", async () => {
    const dir = fakeDir("In");
    const r = rig(dir);
    dir.write("1.JPG", new Uint8Array(10).fill(1), 1);
    expect((await r.look()).settled).toEqual([]);
    dir.write("1.JPG", new Uint8Array(20).fill(1), 2);
    expect((await r.look()).settled).toEqual([]);
    expect(r.arrivals.waiting()).toEqual(["1.JPG"]);
    expect((await r.look(500)).settled).toEqual([]);
    expect((await r.look(500)).settled).toEqual(["1.JPG"]);
  });

  it("waits for a file its writer keeps to itself, and for an empty one", async () => {
    const dir = fakeDir("In", { "1.JPG": 5, "2.JPG": 0 });
    dir.held.add("1.JPG");
    const r = rig(dir);
    for (let i = 0; i < 4; i++) expect((await r.look()).settled).toEqual([]);
    dir.held.clear();
    await r.look();
    expect((await r.look()).settled).toEqual(["1.JPG"]);
  });

  it("offers a done file again when its name is used for another", async () => {
    const dir = fakeDir("In", { "1.JPG": 5 });
    const r = rig(dir);
    await r.look();
    r.arrivals.done((await r.look()).files[0]);
    expect((await r.look()).settled).toEqual([]);
    dir.write("1.JPG", new Uint8Array(5).fill(9), 77);
    await r.look();
    expect((await r.look()).settled).toEqual(["1.JPG"]);
  });

  it("knows files done before a restart by their size and time", async () => {
    const dir = fakeDir("In", { "1.JPG": 5 });
    const first = rig(dir);
    await first.look();
    first.arrivals.done((await first.look()).files[0]);
    const again = rig(dir, first.seen);
    await again.look();
    expect((await again.look()).settled).toEqual([]);
    expect(again.arrivals.waiting()).toEqual([]);
  });

  it("asks about a few of the files done each time, and comes round to all", async () => {
    const dir = fakeDir("In", Object.fromEntries(Array.from({ length: 180 }, (_, i) => [`${String(i).padStart(3, "0")}.JPG`, 5])));
    const r = rig(dir);
    await r.arrivals.passOver(await r.files());
    await r.look();
    expect((await r.look()).asked).toBe(50);
    dir.write("170.JPG", new Uint8Array(6).fill(1), 9);
    const offered: string[] = [];
    for (let i = 0; i < 9; i++) offered.push(...(await r.look()).settled);
    expect(new Set(offered)).toEqual(new Set(["170.JPG"]));
  });

  it("tries a file again later each time, and gives up at the limit", async () => {
    const dir = fakeDir("In", { "1.JPG": 5 });
    const r = rig(dir);
    await r.look();
    const { files } = await r.look();
    expect(r.arrivals.later(files[0], 2)).toBe(true);
    expect((await r.look(2000)).settled).toEqual([]);
    expect((await r.look(1500)).settled).toEqual(["1.JPG"]);
    expect(r.arrivals.later(files[0], 2)).toBe(false);
    expect((await r.look(60_000)).settled).toEqual([]);
  });
});
