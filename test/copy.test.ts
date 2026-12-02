import { describe, expect, it, vi } from "vitest";
import { renderFolder, renderName } from "../../../SafeLight/src/catalog/naming";
import { copyShots, type CopyDeps } from "../src/copy";
import { groupShots, listCardFiles, planIngest, readCardFiles, type PlannedShot } from "../src/plan";
import type { IngestFile, IngestOptions, IngestResult } from "../src/safelight";
import { fakeDir, type FakeDir } from "./support/fake-fs";

const naming = { render: renderName, renderFolder };

/** A project that takes files as core's importFiles does with `unique`. */
function fakeProject() {
  const files = new Map<string, Uint8Array>();
  const calls: { names: string[]; options: IngestOptions }[] = [];
  let ids = 0;
  const importFiles = vi.fn(async (batch: readonly IngestFile[], options: IngestOptions = {}): Promise<IngestResult[]> => {
    calls.push({ names: batch.map((f) => f.name), options });
    const folder = options.folder ? `${options.folder}/` : "";
    let n = 1;
    const named = (name: string) => (n === 1 ? name : name.replace(/(\.[^.]+)$/, `-${n}$1`));
    while (batch.some((f) => files.has(folder + named(f.name)))) n++;
    const out: IngestResult[] = [];
    for (const f of batch) {
      if (f.name.includes("refuse")) {
        out.push({ name: f.name, error: "This type of file isn't supported." });
        continue;
      }
      const savedAs = named(f.name);
      files.set(folder + savedAs, new Uint8Array(await f.data.arrayBuffer()));
      out.push({ name: f.name, id: `p${++ids}:${folder}${savedAs}`, savedAs });
    }
    return out;
  });
  const readImported = async (id: string) => {
    const bytes = files.get(id.slice(id.indexOf(":") + 1));
    return bytes ? new Blob([bytes.slice()]) : null;
  };
  return { files, calls, importFiles, readImported };
}

async function planOf(card: FakeDir, isIngested: (key: string) => boolean = () => false): Promise<PlannedShot[]> {
  const listed = await listCardFiles(card.handle, { isSupported: () => true, dcim: true });
  const { read } = await readCardFiles(listed, async (handle) => {
    const file = await handle.getFile();
    return { exif: { dateTimeOriginal: "2026:06:30 10:00:00" }, dateCreated: Date.UTC(2026, 5, 30), keywords: [], size: file.size };
  });
  return planIngest(groupShots(read), { folderTemplate: "{yyyy}", nameTemplate: "{name}", seqStart: 1 }, naming, isIngested);
}

function deps(project: ReturnType<typeof fakeProject>, over: Partial<CopyDeps> = {}): CopyDeps & { added: string[] } {
  const added: string[] = [];
  return {
    importFiles: project.importFiles,
    readImported: project.readImported,
    backupHolds: async (dir, name) => {
      for await (const key of dir.keys()) if (key.toLowerCase() === name.toLowerCase()) return true;
      return false;
    },
    backup: null,
    verify: false,
    remember: (keys) => void added.push(...keys),
    added,
    ...over,
  };
}

describe("copyShots", () => {
  it("imports each shot into its folder, a pair in one call, and remembers what landed", async () => {
    const card = fakeDir("E:", { "DCIM/100/A.NEF": 30, "DCIM/100/A.JPG": 10, "DCIM/100/B.NEF": 20 });
    const project = fakeProject();
    const d = deps(project);
    const report = await copyShots(await planOf(card), d);
    expect(project.calls.map((c) => [c.names, c.options])).toEqual([
      [["A.JPG", "A.NEF"], { folder: "2026", unique: true }],
      [["B.NEF"], { folder: "2026", unique: true }],
    ]);
    expect([...project.files.keys()]).toEqual(["2026/A.JPG", "2026/A.NEF", "2026/B.NEF"]);
    expect(project.files.get("2026/A.NEF")).toEqual(card.files().get("DCIM/100/A.NEF"));
    expect(report).toMatchObject({ copied: 3, failures: [], cancelled: false, shotsCopied: 2 });
    expect(d.added).toHaveLength(3);
  });

  it("reads each file off the card once, whatever else it writes", async () => {
    const card = fakeDir("E:", { "DCIM/A.NEF": 50 });
    const backup = fakeDir("Backup");
    const plan = await planOf(card);
    card.reads.clear();
    await copyShots(plan, deps(fakeProject(), { backup: backup.handle, verify: true }));
    expect(card.reads.get("DCIM/A.NEF")).toBe(50);
  });

  it("writes the backup under the same folder and the name the project gave", async () => {
    const card = fakeDir("E:", { "DCIM/A.NEF": 5 });
    const project = fakeProject();
    project.files.set("2026/A.NEF", new Uint8Array([9]));
    const backup = fakeDir("Backup");
    const report = await copyShots(await planOf(card), deps(project, { backup: backup.handle }));
    expect([...backup.files().keys()]).toEqual(["2026/A-2.NEF"]);
    expect(backup.files().get("2026/A-2.NEF")).toEqual(card.files().get("DCIM/A.NEF"));
    expect(report.failures).toEqual([]);
  });

  it("never overwrites a file already in the backup folder, and lists it as not backed up, not as a failed copy", async () => {
    const card = fakeDir("E:", { "DCIM/A.NEF": 5 });
    const backup = fakeDir("Backup", { "2026/A.NEF": new Uint8Array([1, 2]) });
    const d = deps(fakeProject(), { backup: backup.handle });
    const report = await copyShots(await planOf(card), d);
    expect(backup.files().get("2026/A.NEF")).toEqual(new Uint8Array([1, 2]));
    expect(report).toMatchObject({ copied: 1, failures: [], notBackedUp: [{ name: "A.NEF", reason: expect.stringMatching(/already in the backup/i) }] });
    expect(report.notBackedUp[0].reason).not.toContain("A.NEF");
  });

  it("remembers a file that landed in the project but not the backup, so the next copy doesn't put it in again", async () => {
    const card = fakeDir("E:", { "DCIM/A.NEF": 5, "DCIM/A.JPG": 3 });
    const project = fakeProject();
    const backup = fakeDir("Backup", { "2026/A.NEF": new Uint8Array([1, 2]) });
    const d = deps(project, { backup: backup.handle });
    await copyShots(await planOf(card), d);
    expect(d.added).toHaveLength(2);
    const again = await planOf(card, (key) => d.added.includes(key));
    expect(again.flatMap((p) => p.files)).toEqual([]);
    expect([...project.files.keys()]).toEqual(["2026/A.JPG", "2026/A.NEF"]);
  });

  it("names the backup's file in the reason only when the project renamed it", async () => {
    const card = fakeDir("E:", { "DCIM/A.NEF": 5 });
    const project = fakeProject();
    project.files.set("2026/A.NEF", new Uint8Array([9]));
    const backup = fakeDir("Backup", { "2026/A-2.NEF": new Uint8Array([1]) });
    const report = await copyShots(await planOf(card), deps(project, { backup: backup.handle }));
    expect(report.notBackedUp).toEqual([{ name: "A.NEF", reason: expect.stringContaining("“A-2.NEF”") }]);
  });

  it("asks backupHolds whether the name is in the backup's folder before writing, and leaves it alone when it is", async () => {
    const card = fakeDir("E:", { "DCIM/A.NEF": 5 });
    const backup = fakeDir("Backup");
    const asked: { dir: string; name: string }[] = [];
    const d = deps(fakeProject(), {
      backup: backup.handle,
      backupHolds: async (dir, name) => {
        asked.push({ dir: dir.name, name });
        return true;
      },
    });
    const report = await copyShots(await planOf(card), d);
    expect(asked).toEqual([{ dir: "2026", name: "A.NEF" }]);
    expect([...backup.files().keys()]).toEqual([]);
    expect(report.notBackedUp).toEqual([{ name: "A.NEF", reason: expect.stringMatching(/already in the backup/i) }]);
  });

  it("reads every copy back when verifying, and reports one that differs", async () => {
    const card = fakeDir("E:", { "DCIM/A.NEF": 8, "DCIM/B.NEF": 8 });
    const project = fakeProject();
    const readImported = async (id: string) =>
      id.endsWith("B.NEF") ? new Blob([new Uint8Array(8)]) : project.readImported(id);
    const d = deps(project, { verify: true, readImported, backup: fakeDir("Backup").handle });
    const report = await copyShots(await planOf(card), d);
    expect(report).toMatchObject({ copied: 1, failures: [{ name: "B.NEF", reason: expect.stringMatching(/didn't match/i) }] });
    expect(d.added).toHaveLength(1);
  });

  it("reports a file the project refused and carries on", async () => {
    const card = fakeDir("E:", { "DCIM/refuse.NEF": 4, "DCIM/ok.NEF": 4 });
    const d = deps(fakeProject());
    const report = await copyShots(await planOf(card), d);
    expect(report).toMatchObject({ copied: 1, failures: [{ name: "refuse.NEF", reason: "This type of file isn't supported." }] });
  });

  it("reports a file the card can't give and carries on", async () => {
    const card = fakeDir("E:", { "DCIM/a.NEF": 4, "DCIM/b.NEF": 4 });
    const plan = await planOf(card);
    plan[0].files[0].file.handle = { name: "a.NEF", getFile: async () => Promise.reject(new Error("card removed")) } as unknown as FileSystemFileHandle;
    const report = await copyShots(plan, deps(fakeProject()));
    expect(report).toMatchObject({ copied: 1, failures: [{ name: "a.NEF", reason: expect.stringMatching(/card removed/) }] });
  });

  it("stops between shots when cancelled, and reports progress before the first and after each", async () => {
    const card = fakeDir("E:", { "DCIM/a.NEF": 4, "DCIM/b.NEF": 4, "DCIM/c.NEF": 4 });
    const stop = new AbortController();
    const progress: [number, number][] = [];
    const report = await copyShots(
      await planOf(card),
      deps(fakeProject(), {
        signal: stop.signal,
        onProgress: (p) => {
          progress.push([p.filesDone, p.bytesDone]);
          if (p.filesDone === 1) stop.abort();
        },
      }),
    );
    expect(report).toMatchObject({ copied: 1, cancelled: true });
    expect(progress).toEqual([[0, 0], [1, 4]]);
  });

  it("skips shots with nothing left to copy", async () => {
    const card = fakeDir("E:", { "DCIM/a.NEF": 4 });
    const project = fakeProject();
    const report = await copyShots(await planOf(card, () => true), deps(project));
    expect(project.calls).toEqual([]);
    expect(report).toMatchObject({ copied: 0, shotsCopied: 0 });
  });
});
