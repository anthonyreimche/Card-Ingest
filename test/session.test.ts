import { describe, expect, it } from "vitest";
import { createSession, type Session } from "../src/session";
import { fakeApi, type Rig } from "./support/fake-api";
import { fakeDir } from "./support/fake-fs";

const dates = {
  DSC_1: "2026:06:30 10:00:00",
  DSC_2: "2026:06:30 10:00:05",
  DSC_3: "2026:07:01 08:00:00",
};

const card = (files: Record<string, number> = { "DCIM/100NIKON/DSC_1.NEF": 6, "DCIM/100NIKON/DSC_1.JPG": 3, "DCIM/100NIKON/DSC_2.NEF": 6 }) =>
  fakeDir("E:", files);

async function settled(session: Session): Promise<void> {
  for (let i = 0; i < 50 && session.store.getState().phase !== "idle"; i++) await new Promise((r) => setTimeout(r, 0));
  await new Promise((r) => setTimeout(r, 0));
}

function rig(): { r: Rig; session: Session } {
  const r = fakeApi({ dates });
  return { r, session: createSession(r.api) };
}

describe("card detection", () => {
  it("takes a card already in at launch as the source, without a notice", async () => {
    const { r, session } = rig();
    r.setCards([{ id: "c1", name: "E:", dir: card() }]);
    await settled(session);
    expect(session.store.getState().source).toMatchObject({ kind: "card", id: "c1" });
    expect(session.store.getState().shots?.map((s) => s.base)).toEqual(["DSC_1", "DSC_2"]);
    expect(r.notices).toEqual([]);
  });

  it("offers a card put in later: it becomes the source, with a notice", async () => {
    const { r, session } = rig();
    r.setCards([]);
    r.setCards([{ id: "c1", name: "E:", dir: card() }]);
    await settled(session);
    expect(session.store.getState().source).toMatchObject({ id: "c1" });
    expect(r.notices).toEqual([expect.objectContaining({ message: expect.stringContaining("Card E: is in") })]);
  });

  it("leaves a card put in alone when offering is off", async () => {
    const { r, session } = rig();
    session.setOption("offerOnInsert", false);
    r.setCards([]);
    r.setCards([{ id: "c1", name: "E:", dir: card() }]);
    await settled(session);
    expect(session.store.getState().source).toBeNull();
    expect(r.notices).toEqual([]);
  });

  it("lets go of a card taken out", async () => {
    const { r, session } = rig();
    r.setCards([{ id: "c1", name: "E:", dir: card() }]);
    await settled(session);
    r.setCards([]);
    expect(session.store.getState()).toMatchObject({ source: null, shots: null });
  });

  it("reads a folder the person picks", async () => {
    const { r, session } = rig();
    r.setCards([]);
    r.pick.directory = fakeDir("Shoot", { "DSC_3.NEF": 4 });
    await session.chooseFolder();
    expect(session.store.getState().source).toMatchObject({ kind: "folder", name: "Shoot" });
    expect(session.plan().map((p) => [p.folder, p.files.map((f) => f.name)])).toEqual([["2026/2026-07-01", ["DSC_3.NEF"]]]);
  });
});

describe("start", () => {
  async function ready() {
    const { r, session } = rig();
    r.setCards([{ id: "c1", name: "E:", dir: card() }]);
    await settled(session);
    return { r, session };
  }

  it("copies the plan into the project and says how it went", async () => {
    const { r, session } = await ready();
    await session.start();
    expect([...r.project.keys()]).toEqual(["2026/2026-06-30/DSC_1.JPG", "2026/2026-06-30/DSC_1.NEF", "2026/2026-06-30/DSC_2.NEF"]);
    expect(session.store.getState()).toMatchObject({ phase: "idle", status: "Copied 3 files.", failures: [] });
    expect(r.notices.at(-1)).toMatchObject({ message: "Copied 3 files.", tone: "success" });
    expect(r.notices[0]).toMatchObject({ progress: 1, closed: true });
  });

  it("copies nothing the second time, as everything is ingested", async () => {
    const { r, session } = await ready();
    await session.start();
    const before = r.imports.length;
    await session.start();
    expect(r.imports.length).toBe(before);
    expect(session.store.getState().status).toMatch(/copied already/);
    session.forgetIngested();
    expect(session.plan().every((p) => p.files.length > 0)).toBe(true);
  });

  it("continues the numbering from one ingest to the next", async () => {
    const { session } = await ready();
    session.setOption("nameTemplate", "{seq}");
    session.setOption("seqStart", 7);
    await session.start();
    expect(session.store.getState().options.seqStart).toBe(9);
  });

  it("keeps the start number when numbering doesn't continue", async () => {
    const { session } = await ready();
    session.setOption("continueNumbering", false);
    await session.start();
    expect(session.store.getState().options.seqStart).toBe(1);
  });

  it("asks for a project before copying", async () => {
    const { r, session } = await ready();
    r.setProjectOpen(false);
    await session.start();
    expect(r.imports).toEqual([]);
    expect(session.store.getState().status).toMatch(/Open a project/);
  });

  it("backs up to the kept folder, and stops before copying when it is gone", async () => {
    const { r, session } = await ready();
    const backup = fakeDir("Backup");
    r.pick.kept = { token: "t1", dir: backup };
    await session.chooseBackup();
    expect(session.store.getState().options).toMatchObject({ backupToken: "t1", backupName: "Backup" });
    await session.start();
    expect([...backup.files().keys()]).toEqual(["2026/2026-06-30/DSC_1.JPG", "2026/2026-06-30/DSC_1.NEF", "2026/2026-06-30/DSC_2.NEF"]);

    session.forgetIngested();
    r.kept.set("t1", "gone");
    const before = r.imports.length;
    await session.start();
    expect(r.imports.length).toBe(before);
    expect(session.store.getState().status).toMatch(/Backup can't be found/);
  });

  it("forgets the old backup folder when another is picked or it is cleared", async () => {
    const { r, session } = await ready();
    r.pick.kept = { token: "t1", dir: fakeDir("A") };
    await session.chooseBackup();
    r.pick.kept = { token: "t2", dir: fakeDir("B") };
    await session.chooseBackup();
    await session.clearBackup();
    expect(r.forgotten).toEqual(["t1", "t2"]);
    expect(session.store.getState().options.backupToken).toBeNull();
  });

  it("keeps its options across sessions", async () => {
    const { r, session } = await ready();
    session.setOption("folderTemplate", "Cards/{yyyy}");
    expect(createSession(r.api).store.getState().options.folderTemplate).toBe("Cards/{yyyy}");
  });
});
