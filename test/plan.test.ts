import { describe, expect, it } from "vitest";
import { renderFolder, renderName } from "../../../SafeLight/src/catalog/naming";
import type { ExifData, FileMetadata } from "../src/safelight";
import { groupShots, landingNames, listCardFiles, planIngest, readCardFiles, type ReadFile } from "../src/plan";
import { fakeDir } from "./support/fake-fs";

const naming = { render: renderName, renderFolder };
const isSupported = (name: string) => /\.(nef|jpe?g|cr3|arw)$/i.test(name);

function read(dir: string, name: string, exif: ExifData = {}, size = 100): ReadFile {
  const m = exif.dateTimeOriginal?.match(/^(\d+):(\d+):(\d+) (\d+):(\d+):(\d+)/);
  const dateCreated = m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime() : undefined;
  const meta: FileMetadata = { exif, dateCreated, keywords: [], size };
  return { handle: { name } as FileSystemFileHandle, dir, name, meta };
}

const at = (time: string, subsec?: string): ExifData => ({
  dateTimeOriginal: `2026:06:30 ${time}`,
  subSecTimeOriginal: subsec,
  cameraModel: "Z8",
});

describe("listCardFiles", () => {
  it("lists the photos under DCIM, folder by folder, leaving out everything else", async () => {
    const card = fakeDir("E:", {
      "DCIM/101NIKON/DSC_0003.NEF": 4,
      "DCIM/100NIKON/DSC_0002.NEF": 4,
      "DCIM/100NIKON/DSC_0001.JPG": 4,
      "DCIM/100NIKON/.hidden.NEF": 4,
      "DCIM/100NIKON/DSC_0001.WAV": 4,
      "MISC/other.NEF": 4,
      "root.jpg": 4,
    });
    const files = await listCardFiles(card.handle, { isSupported, dcim: true });
    expect(files.map((f) => `${f.dir}/${f.name}`)).toEqual([
      "DCIM/100NIKON/DSC_0001.JPG",
      "DCIM/100NIKON/DSC_0002.NEF",
      "DCIM/101NIKON/DSC_0003.NEF",
    ]);
  });

  it("lists the whole folder when it has no DCIM or isn't a card", async () => {
    const folder = fakeDir("Shoot", { "a/x.jpg": 1, "y.nef": 1 });
    expect((await listCardFiles(folder.handle, { isSupported, dcim: true })).map((f) => `${f.dir}|${f.name}`)).toEqual([
      "|y.nef",
      "a|x.jpg",
    ]);
    const card = fakeDir("E:", { "DCIM/100/a.jpg": 1, "b.jpg": 1 });
    expect((await listCardFiles(card.handle, { isSupported, dcim: false })).map((f) => f.name)).toEqual(["b.jpg", "a.jpg"]);
  });

  it("finds a DCIM folder named in any case", async () => {
    const card = fakeDir("E:", { "dcim/100/a.jpg": 1, "b.jpg": 1 });
    expect((await listCardFiles(card.handle, { isSupported, dcim: true })).map((f) => f.name)).toEqual(["a.jpg"]);
  });
});

describe("readCardFiles", () => {
  it("reads each file's metadata, reporting progress, and keeps apart what can't be read", async () => {
    const card = fakeDir("E:", { "DCIM/a.jpg": 1, "DCIM/b.jpg": 1 });
    const files = await listCardFiles(card.handle, { isSupported, dcim: false });
    const progress: number[] = [];
    const result = await readCardFiles(
      files,
      async (handle) => (handle.name === "b.jpg" ? null : { exif: {}, dateCreated: 5, keywords: [], size: 1 }),
      (done) => progress.push(done),
    );
    expect(result.read.map((f) => f.name)).toEqual(["a.jpg"]);
    expect(result.unreadable.map((f) => f.name)).toEqual(["b.jpg"]);
    expect(progress).toEqual([1, 2]);
  });

  it("stops when cancelled", async () => {
    const card = fakeDir("E:", { "a.jpg": 1, "b.jpg": 1 });
    const files = await listCardFiles(card.handle, { isSupported, dcim: false });
    const stop = new AbortController();
    const result = await readCardFiles(
      files,
      async () => {
        stop.abort();
        return { exif: {}, dateCreated: 5, keywords: [], size: 1 };
      },
      undefined,
      stop.signal,
    );
    expect(result.read).toHaveLength(1);
    expect(result.cancelled).toBe(true);
  });
});

describe("groupShots", () => {
  it("pairs a RAW with its JPEG in one folder, led by the file with a capture time", () => {
    const shots = groupShots([
      read("DCIM/100", "DSC_1.JPG", {}, 10),
      read("DCIM/100", "DSC_1.NEF", at("10:00:00"), 30),
      read("DCIM/101", "DSC_1.NEF", at("09:00:00")),
    ]);
    expect(shots.map((s) => [s.dir, s.files.map((f) => f.name), s.lead.name])).toEqual([
      ["DCIM/101", ["DSC_1.NEF"], "DSC_1.NEF"],
      ["DCIM/100", ["DSC_1.JPG", "DSC_1.NEF"], "DSC_1.NEF"],
    ]);
  });

  it("puts shots in capture order, subseconds included, undated last", () => {
    const shots = groupShots([
      read("", "c.NEF", {}),
      read("", "b.NEF", at("10:00:00", "5")),
      read("", "a.NEF", at("10:00:00", "41")),
      read("", "d.NEF", at("09:59:59", "9")),
    ]);
    expect(shots.map((s) => s.base)).toEqual(["d", "a", "b", "c"]);
  });
});

describe("planIngest", () => {
  const shots = () =>
    groupShots([
      read("DCIM/100", "DSC_7.NEF", at("10:00:00")),
      read("DCIM/100", "DSC_7.JPG", at("10:00:00")),
      read("DCIM/100", "DSC_8.NEF", at("10:00:05")),
      read("DCIM/100", "DSC_9.NEF", at("10:00:09")),
    ]);
  const options = { folderTemplate: "{yyyy}/{yyyy}-{mon}-{day}", nameTemplate: "{date}_{seq}", seqStart: 41 };

  it("names and files each shot from its metadata, a pair under one name", () => {
    const plan = planIngest(shots(), options, naming, () => false);
    expect(plan.map((p) => [p.folder, p.files.map((f) => f.name)])).toEqual([
      ["2026/2026-06-30", ["20260630_041.JPG", "20260630_041.NEF"]],
      ["2026/2026-06-30", ["20260630_042.NEF"]],
      ["2026/2026-06-30", ["20260630_043.NEF"]],
    ]);
  });

  it("skips files already ingested and numbers only what it copies", () => {
    const first = planIngest(shots(), options, naming, () => false);
    const done = new Set(first[1].files.map((f) => f.key));
    const plan = planIngest(shots(), options, naming, (key) => done.has(key));
    expect(plan[1]).toMatchObject({ files: [], skipped: 1 });
    expect(plan[2].files.map((f) => f.name)).toEqual(["20260630_042.NEF"]);
  });

  it("carries {letter} on from the start number as {seq} does, 1 being a", () => {
    const names = (nameTemplate: string, seqStart: number) =>
      planIngest(shots(), { ...options, nameTemplate, seqStart }, naming, () => false).map((p) => p.files.at(-1)!.name);
    expect(names("{letter}", 1)).toEqual(["a.NEF", "b.NEF", "c.NEF"]);
    expect(names("{letter}", 7)).toEqual(["g.NEF", "h.NEF", "i.NEF"]);
    expect(names("{LETTER}_{seq}", 27)).toEqual(["AA_027.NEF", "AB_028.NEF", "AC_029.NEF"]);
    expect(names("{letter}_{seq}", 0)).toEqual(["a_000.NEF", "b_001.NEF", "c_002.NEF"]);
  });

  it("keeps the card's name when the template renders nothing, and the root for an empty folder", () => {
    const plan = planIngest(groupShots([read("", "IMG_1.CR3")]), { folderTemplate: "{yyyy}", nameTemplate: "{lens}", seqStart: 1 }, naming, () => false);
    expect(plan[0]).toMatchObject({ folder: "", files: [{ name: "IMG_1.CR3" }] });
  });

  it("puts every folder inside the base folder, which an empty template leaves as is", () => {
    const plan = planIngest(shots(), { ...options, baseFolder: "Capture" }, naming, () => false);
    expect(plan[0].folder).toBe("Capture/2026/2026-06-30");
    const flat = planIngest(groupShots([read("", "IMG_1.CR3")]), { ...options, folderTemplate: "", baseFolder: "Capture" }, naming, () => false);
    expect(flat[0].folder).toBe("Capture");
  });

  it("names {folder} after the card folder the shot came from", () => {
    const plan = planIngest(groupShots([read("DCIM/100CANON", "IMG_1.CR3")]), { folderTemplate: "", nameTemplate: "{folder}_{name}", seqStart: 1 }, naming, () => false);
    expect(plan[0].files[0].name).toBe("100CANON_IMG_1.CR3");
  });

  it("keeps the card's name exactly in {name}, a leading underscore and doubled separators included", () => {
    const named = (nameTemplate: string, file = "_DSC3615.NEF") =>
      planIngest(groupShots([read("DCIM/101NIKON", file, at("10:00:00"))]), { folderTemplate: "", nameTemplate, seqStart: 1 }, naming, () => false)[0].files[0].name;
    expect(named("{name}")).toBe("_DSC3615.NEF");
    expect(named("{NAME}")).toBe("_DSC3615.NEF");
    expect(named("{name}_{seq}")).toBe("_DSC3615_001.NEF");
    expect(named("{date}_{name}")).toBe("20260630__DSC3615.NEF");
    expect(named("{name}_{lens}")).toBe("_DSC3615.NEF");
    expect(named("{name}", "DSC__0001-.NEF")).toBe("DSC__0001-.NEF");
  });
});

describe("landingNames", () => {
  const holder = (...taken: string[]) => async (name: string) => taken.includes(name);

  it("keeps a shot's names while the folder holds none of them", async () => {
    expect(await landingNames(["DSC_1.JPG", "DSC_1.NEF"], holder("DSC_2.NEF"))).toEqual(["DSC_1.JPG", "DSC_1.NEF"]);
  });

  it("numbers every file of a shot with the lowest number under which all are free, as the import will", async () => {
    expect(await landingNames(["DSC_1.JPG", "DSC_1.NEF"], holder("DSC_1.NEF"))).toEqual(["DSC_1-2.JPG", "DSC_1-2.NEF"]);
    expect(await landingNames(["DSC_1.NEF"], holder("DSC_1.NEF", "DSC_1-2.NEF"))).toEqual(["DSC_1-3.NEF"]);
  });

  it("counts a name taken while its sidecar is in the folder", async () => {
    expect(await landingNames(["DSC_1.NEF"], holder("DSC_1.xmp"))).toEqual(["DSC_1-2.NEF"]);
  });
});
