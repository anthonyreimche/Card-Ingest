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
    expect(r.notices).toEqual([expect.objectContaining({ message: "Card E: is in. Its photos are ready to copy in the Card Ingest panel." })]);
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

  it("lets go of a card taken out during a copy once the copy ends", async () => {
    const { r, session } = rig();
    r.setCards([{ id: "c1", name: "E:", dir: card() }]);
    await settled(session);
    const resume = r.pauseImports(0);
    const run = session.start();
    for (let i = 0; i < 10; i++) await new Promise((done) => setTimeout(done, 0));
    r.setCards([]);
    expect(session.store.getState().source).toMatchObject({ id: "c1" });
    resume();
    await run;
    expect(session.store.getState()).toMatchObject({ phase: "idle", source: null, shots: null, status: "Copied 3 files." });
  });

  it("offers a card put in during a copy once the copy ends, and keeps that copy's result up", async () => {
    const { r, session } = rig();
    r.setCards([{ id: "c1", name: "E:", dir: card() }]);
    await settled(session);
    r.pick.kept = { token: "t1", dir: fakeDir("Backup", { "2026/2026-06-30/DSC_1.NEF": new Uint8Array([1]) }) };
    await session.chooseBackup();
    const resume = r.pauseImports(0);
    const run = session.start();
    for (let i = 0; i < 10; i++) await new Promise((done) => setTimeout(done, 0));
    r.setCards([{ id: "c2", name: "R:", dir: fakeDir("R:", { "DCIM/100NIKON/DSC_3.NEF": 4 }) }]);
    expect(session.store.getState().source).toMatchObject({ id: "c1" });
    resume();
    await run;
    await settled(session);
    expect(session.store.getState().source).toMatchObject({ kind: "card", id: "c2" });
    expect(session.store.getState().shots?.map((s) => s.base)).toEqual(["DSC_3"]);
    expect(session.store.getState()).toMatchObject({
      status: "Copied 3 files. 1 file wasn't backed up.",
      failures: [{ name: "DSC_1.NEF", reason: expect.stringMatching(/already in the backup/i) }],
    });
    expect(r.notices.filter((n) => !n.closed).map((n) => n.message)).toEqual([
      "Copied 3 files. 1 file wasn't backed up.",
      "Card R: is in. Its photos are ready to copy in the Card Ingest panel.",
    ]);
  });

  it("doesn't offer a card put in during a copy when offering is off, or when it is taken out again first", async () => {
    for (const [offer, out] of [[false, false], [true, true]]) {
      const { r, session } = rig();
      r.setCards([{ id: "c1", name: "E:", dir: card() }]);
      await settled(session);
      session.setOption("offerOnInsert", offer);
      const resume = r.pauseImports(0);
      const run = session.start();
      for (let i = 0; i < 10; i++) await new Promise((done) => setTimeout(done, 0));
      const c1 = { id: "c1", name: "E:", dir: card() };
      r.setCards([c1, { id: "c2", name: "R:", dir: fakeDir("R:", { "DCIM/100NIKON/DSC_3.NEF": 4 }) }]);
      if (out) r.setCards([c1]);
      resume();
      await run;
      await settled(session);
      expect(session.store.getState().source).toMatchObject({ id: "c1" });
      expect(r.notices.map((n) => n.message)).not.toContain("Card R: is in. Its photos are ready to copy in the Card Ingest panel.");
    }
  });

  it("keeps a card that is still in once a copy from it ends", async () => {
    const { r, session } = rig();
    r.setCards([{ id: "c1", name: "E:", dir: card() }]);
    await settled(session);
    await session.start();
    expect(session.store.getState().source).toMatchObject({ id: "c1" });
    expect(session.store.getState().shots).not.toBeNull();
  });

  it("names a card that can't be read without doubling its drive letter's colon", async () => {
    const { r, session } = rig();
    const broken = fakeDir("R:");
    broken.handle.values = () => {
      throw new Error("The card was taken out.");
    };
    r.setCards([{ id: "c1", name: "R:", dir: broken }]);
    await settled(session);
    expect(session.store.getState().status).toBe("R: couldn't be read: The card was taken out.");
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

  it("copies into a session's Capture folder while one is open", async () => {
    const { r, session } = await ready();
    r.setSession({ capture: "Capture", selects: "Selects", output: "Output", trash: "Trash" });
    expect(session.plan()[0].folder).toBe("Capture/2026/2026-06-30");
    await session.start();
    expect([...r.project.keys()]).toEqual([
      "Capture/2026/2026-06-30/DSC_1.JPG",
      "Capture/2026/2026-06-30/DSC_1.NEF",
      "Capture/2026/2026-06-30/DSC_2.NEF",
    ]);
    r.setSession(null);
    expect(session.plan()[0].folder).toBe("2026/2026-06-30");
  });

  it("starts in the Capture folder of a session already open", async () => {
    const r = fakeApi({ dates });
    r.setSession({ capture: "capture", selects: "Selects", output: "Output", trash: "Trash" });
    const session = createSession(r.api);
    r.setCards([{ id: "c1", name: "E:", dir: card() }]);
    await settled(session);
    expect(session.plan()[0].folder).toBe("capture/2026/2026-06-30");
    session.dispose();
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

  it("keeps the start number when the templates use no sequence number or letter", async () => {
    const { session } = await ready();
    session.setOption("nameTemplate", "{name}");
    session.setOption("seqStart", 7);
    await session.start();
    expect(session.store.getState().options.seqStart).toBe(7);
  });

  it("moves the start number on for a sequence letter or a {seq} in the folder", async () => {
    for (const [folderTemplate, nameTemplate] of [["{yyyy}", "{name}_{LETTER}"], ["{yyyy}/{seq:2}", "{name}"]]) {
      const { session } = await ready();
      session.setOption("folderTemplate", folderTemplate);
      session.setOption("nameTemplate", nameTemplate);
      await session.start();
      expect(session.store.getState().options.seqStart).toBe(3);
    }
  });

  it("carries the sequence letter on into the next ingest", async () => {
    const { session } = await ready();
    session.setOption("nameTemplate", "{date}_{letter}");
    await session.start();
    session.forgetIngested();
    expect(session.plan().map((p) => p.files.at(-1)!.name)).toEqual(["20260630_c.NEF", "20260630_d.NEF"]);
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

  it("clears the last run's problems and result notice when a copy can't start", async () => {
    const refusals: { refuse: (r: Rig, session: Session) => void; message: RegExp }[] = [
      { refuse: (r, session) => (session.forgetIngested(), r.kept.set("t1", "gone")), message: /Backup can't be found/ },
      { refuse: (r, session) => (session.forgetIngested(), r.setProjectOpen(false)), message: /Open a project/ },
      { refuse: () => undefined, message: /copied already/ },
    ];
    for (const { refuse, message } of refusals) {
      const { r, session } = await ready();
      r.pick.kept = { token: "t1", dir: fakeDir("Backup", { "2026/2026-06-30/DSC_1.NEF": new Uint8Array([1]) }) };
      await session.chooseBackup();
      await session.start();
      expect(session.store.getState().failures).toHaveLength(1);
      const warning = r.notices.at(-1);
      expect(warning).toMatchObject({ tone: "warning", closed: false });
      refuse(r, session);
      await session.start();
      expect(session.store.getState().status).toMatch(message);
      expect(session.store.getState().failures).toEqual([]);
      expect(warning?.closed).toBe(true);
    }
  });

  it("asks core whether the backup folder already holds a name, in any case, and leaves that file alone", async () => {
    const { r, session } = await ready();
    const backup = fakeDir("Backup", { "2026/2026-06-30/dsc_1.nef": new Uint8Array([1]) });
    r.pick.kept = { token: "t1", dir: backup };
    await session.chooseBackup();
    await session.start();
    expect(r.holdsCalls).toContainEqual({ name: "DSC_1.NEF", options: { caseInsensitive: true } });
    expect(backup.files().get("2026/2026-06-30/dsc_1.nef")).toEqual(new Uint8Array([1]));
    expect(backup.files().has("2026/2026-06-30/DSC_1.NEF")).toBe(false);
    expect(session.store.getState().failures).toEqual([{ name: "DSC_1.NEF", reason: expect.stringMatching(/already in the backup/i) }]);
  });

  it("says a file that wasn't backed up was still copied, and doesn't copy it again", async () => {
    const { r, session } = await ready();
    r.pick.kept = { token: "t1", dir: fakeDir("Backup", { "2026/2026-06-30/DSC_1.NEF": new Uint8Array([1]) }) };
    await session.chooseBackup();
    await session.start();
    expect(session.store.getState().status).toBe("Copied 3 files. 1 file wasn't backed up.");
    expect(r.notices.at(-1)).toMatchObject({ message: "Copied 3 files. 1 file wasn't backed up.", tone: "warning" });
    const before = r.imports.length;
    await session.start();
    expect(r.imports.length).toBe(before);
    expect([...r.project.keys()]).toEqual(["2026/2026-06-30/DSC_1.JPG", "2026/2026-06-30/DSC_1.NEF", "2026/2026-06-30/DSC_2.NEF"]);
  });

  it("closes the last run's result notice when the next run starts, so a stale warning doesn't sit above newer ones", async () => {
    const { r, session } = await ready();
    r.pick.kept = { token: "t1", dir: fakeDir("Backup", { "2026/2026-06-30/DSC_1.NEF": new Uint8Array([1]) }) };
    await session.chooseBackup();
    await session.start();
    const warning = r.notices.at(-1);
    expect(warning).toMatchObject({ tone: "warning", closed: false });
    session.forgetIngested();
    await session.start();
    expect(warning?.closed).toBe(true);
    expect(r.notices.filter((n) => !n.closed)).toEqual([r.notices.at(-1)]);
  });

  it("closes the last result notice when a new card is offered", async () => {
    const { r, session } = await ready();
    await session.start();
    const result = r.notices.at(-1);
    r.setCards([
      { id: "c1", name: "E:", dir: card() },
      { id: "c2", name: "F:", dir: card() },
    ]);
    await settled(session);
    expect(result?.closed).toBe(true);
    expect(r.notices.filter((n) => !n.closed).map((n) => n.message)).toEqual(["Card F: is in. Its photos are ready to copy in the Card Ingest panel."]);
  });

  it("works out the names the first shot will land under, numbered past what the project folder already holds", async () => {
    const r = fakeApi({ dates, project: { "2026/2026-06-30/DSC_1.NEF": 4 } });
    const session = createSession(r.api);
    r.setCards([{ id: "c1", name: "E:", dir: card() }]);
    await settled(session);
    const [first, second] = session.plan();
    expect(await session.landingNames(first)).toEqual(["DSC_1-2.JPG", "DSC_1-2.NEF"]);
    expect(await session.landingNames(second)).toEqual(["DSC_2.NEF"]);
    expect(r.holdsCalls).toContainEqual({ name: "DSC_1.NEF", options: { caseInsensitive: true } });
  });

  it("keeps a shot's names when its project folder isn't there yet", async () => {
    const { session } = await ready();
    expect(await session.landingNames(session.plan()[0])).toEqual(["DSC_1.JPG", "DSC_1.NEF"]);
  });

  it("shows progress from the start of a run, and keeps the plan it is copying until it ends", async () => {
    const { r, session } = await ready();
    const planned = session.plan();
    const resume = r.pauseImports(0);
    const run = session.start();
    for (let i = 0; i < 10; i++) await new Promise((done) => setTimeout(done, 0));
    expect(session.store.getState()).toMatchObject({ phase: "copying", copy: { filesDone: 0, filesTotal: 3, bytesDone: 0, bytesTotal: 15 } });
    expect(session.store.getState().running).toEqual(planned);
    resume();
    await run;
    expect(session.store.getState()).toMatchObject({ running: null, copy: null });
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
