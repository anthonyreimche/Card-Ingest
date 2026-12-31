import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSession, type Session } from "../src/session";
import { PREVIOUS_EDIT } from "../src/starting-edit";
import type { WatchStatus } from "../src/watch";
import { fakeApi, type Rig } from "./support/fake-api";
import { fakeDir, type FakeDir } from "./support/fake-fs";
import { jpeg, madeRoomFor, nef } from "./support/files";

const dates = Object.fromEntries(
  Array.from({ length: 60 }, (_, i) => [`DSC_${i + 1}`, `2026:06:30 10:00:${String(i).padStart(2, "0")}`]),
);
const DAY = "2026/2026-06-30";

beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] }));
afterEach(() => {
  for (const session of open.splice(0)) session.dispose();
  vi.useRealTimers();
});
const open: Session[] = [];

/** Let `ms` go by, with the file reads in between done as they come up. */
async function pass(ms: number): Promise<void> {
  for (let gone = 0; gone < ms; gone += 250) {
    await vi.advanceTimersByTimeAsync(250);
    for (let i = 0; i < 40; i++) await new Promise((r) => setImmediate(r));
  }
}

let turn: Promise<void> = Promise.resolve();
/** One window at a time, as the browser's lock hands it on. */
const alone = (work: () => Promise<void>) => (turn = turn.then(work, work));

function launch(r: Rig): Session {
  const session = createSession(r.api, alone);
  open.push(session);
  return session;
}

async function watching(contents: Record<string, Uint8Array> = {}, before?: (session: Session, r: Rig) => void) {
  const r = fakeApi({ dates });
  const inbox = fakeDir("Inbox", contents);
  r.pick.kept = { token: "w1", dir: inbox };
  const session = launch(r);
  await session.watcher.choose();
  before?.(session, r);
  expect(await session.watcher.start()).toBeNull();
  await pass(1500);
  return { r, inbox, session, status: () => session.store.getState().watchStatus };
}

const photos = (r: Rig) => [...r.project.keys()].sort();
const untouched = (dir: FakeDir, expected: Record<string, Uint8Array>) => expect(Object.fromEntries(dir.files())).toEqual(expected);

describe("a watched folder", () => {
  it("copies a photo that lands in it, by the ingest's folders and names, and leaves its file alone", async () => {
    const { r, inbox, status } = await watching();
    expect(status().state).toBe("watching");
    inbox.write("DSC_1.JPG", jpeg());
    await pass(3000);
    expect(photos(r)).toEqual([`${DAY}/DSC_1.JPG`]);
    expect(status()).toMatchObject({ landed: 1, last: "DSC_1.JPG", arriving: [], problems: [] });
    untouched(inbox, { "DSC_1.JPG": jpeg() });
    await pass(10_000);
    expect(photos(r)).toHaveLength(1);
  });

  it("copies into a session's Capture folder", async () => {
    const { r, inbox } = await watching({}, (_s, rig) => rig.setSession({ capture: "Capture", selects: "Selects", output: "Output", trash: "Trash" }));
    inbox.write("DSC_1.JPG", jpeg());
    await pass(3000);
    expect(photos(r)).toEqual([`Capture/${DAY}/DSC_1.JPG`]);
  });

  it("passes over photos there when it starts, unless they are to be included", async () => {
    const skipping = await watching({ "DSC_1.JPG": jpeg() });
    await pass(3000);
    expect(photos(skipping.r)).toEqual([]);
    skipping.session.dispose();
    const including = await watching({ "DSC_1.JPG": jpeg() }, (s) => s.watcher.setOption("includeExisting", true));
    await pass(3000);
    expect(photos(including.r)).toEqual([`${DAY}/DSC_1.JPG`]);
  });

  it("copies a file that was half written when it started", async () => {
    const { r, inbox } = await watching({ "DSC_1.JPG": jpeg().subarray(0, 100) });
    inbox.write("DSC_1.JPG", jpeg(), 2);
    await pass(3000);
    expect(photos(r)).toEqual([`${DAY}/DSC_1.JPG`]);
  });

  it("waits for a transfer that grows, stalls, and has made room first", async () => {
    const { r, inbox, status } = await watching();
    const whole = nef(200_000);
    inbox.write("DSC_1.NEF", whole.subarray(0, 50_000), 1);
    await pass(1000);
    inbox.write("DSC_1.NEF", whole.subarray(0, 150_000), 2);
    await pass(8000);
    expect(photos(r)).toEqual([]);
    expect(status().arriving).toEqual(["DSC_1.NEF"]);
    inbox.write("DSC_1.NEF", madeRoomFor(whole, 100_000), 3);
    await pass(8000);
    expect(photos(r)).toEqual([]);
    inbox.write("DSC_1.NEF", whole, 4);
    await pass(3000);
    expect(r.project.get(`${DAY}/DSC_1.NEF`)).toEqual(whole);
    expect(status()).toMatchObject({ arriving: [], problems: [] });
  });

  it("gives a file whose format doesn't say where it ends longer to grow", async () => {
    const { r, inbox } = await watching();
    inbox.write("DSC_1.NEF", new Uint8Array(500).fill(7), 1);
    await pass(5000);
    inbox.write("DSC_1.NEF", new Uint8Array(900).fill(7), 2);
    await pass(9000);
    expect(photos(r)).toEqual([]);
    await pass(8000);
    expect(r.project.get(`${DAY}/DSC_1.NEF`)).toHaveLength(900);
  });

  it.each([["JPG", "NEF"], ["NEF", "JPG"]])("puts a late partner beside its shot: %s then %s", async (first, second) => {
    const { r, inbox, session } = await watching({}, (s) => s.setOption("nameTemplate", "shoot_{seq}"));
    const bytes = { JPG: jpeg(), NEF: nef() } as Record<string, Uint8Array>;
    inbox.write(`DSC_1.${first}`, bytes[first]);
    await pass(3000);
    // An edit's sidecar holds the name too, which would number a file of its own.
    r.project.set(`${DAY}/shoot_001.xmp`, new Uint8Array(1));
    inbox.write("DSC_2.JPG", jpeg(300));
    await pass(3000);
    inbox.write(`DSC_1.${second}`, bytes[second]);
    await pass(3000);
    expect(photos(r).filter((p) => !p.endsWith(".xmp"))).toEqual([`${DAY}/shoot_001.JPG`, `${DAY}/shoot_001.NEF`, `${DAY}/shoot_002.JPG`]);
    expect(session.store.getState().options.seqStart).toBe(3);
  });

  it("numbers a RAW apart from an older shot whose JPEG had its name", async () => {
    const { r, inbox } = await watching({}, (s) => s.setOption("nameTemplate", "{seq}"));
    inbox.write("DSC_1.JPG", jpeg());
    await pass(3000);
    dates.DSC_1 = "2026:06:30 11:30:00";
    inbox.write("DSC_1.NEF", nef());
    await pass(3000);
    dates.DSC_1 = "2026:06:30 10:00:00";
    expect(photos(r)).toEqual([`${DAY}/001.JPG`, `${DAY}/002.NEF`]);
  });

  it("copies a burst in capture order, numbered without a gap or a repeat", async () => {
    const { r, inbox, status } = await watching({}, (s) => {
      s.setOption("nameTemplate", "{seq}");
      s.setOption("continueNumbering", false);
    });
    for (let i = 1; i <= 20; i++) {
      inbox.write(`DSC_${i}.NEF`, nef(800, i));
      inbox.write(`DSC_${i}.JPG`, jpeg(400, i));
      if (i % 5 === 0) await pass(500);
    }
    await pass(6000);
    expect(status().landed).toBe(40);
    for (let i = 1; i <= 20; i++) {
      const at = `${DAY}/${String(i).padStart(3, "0")}`;
      expect(r.project.get(`${at}.NEF`), at).toEqual(nef(800, i));
      expect(r.project.get(`${at}.JPG`), at).toEqual(jpeg(400, i));
    }
  });

  it("keeps both photos when a name is used twice, each with its own partner", async () => {
    const { r, inbox } = await watching();
    inbox.write("DSC_1.JPG", jpeg(400, 1), 1);
    await pass(3000);
    dates.DSC_1 = "2026:06:30 11:30:00";
    inbox.write("DSC_1.JPG", jpeg(500, 2), 2);
    await pass(3000);
    inbox.write("DSC_1.NEF", nef(), 3);
    await pass(3000);
    dates.DSC_1 = "2026:06:30 10:00:00";
    expect(photos(r)).toEqual([`${DAY}/DSC_1-2.JPG`, `${DAY}/DSC_1-2.NEF`, `${DAY}/DSC_1.JPG`]);
    expect(r.project.get(`${DAY}/DSC_1.JPG`)).toEqual(jpeg(400, 1));
  });

  it("says once when the folder goes, and carries on when it is back", async () => {
    const { r, inbox, status } = await watching();
    inbox.write("DSC_1.JPG", jpeg());
    await pass(3000);
    r.kept.set("w1", "gone");
    await pass(20_000);
    expect(status().state).toBe("away");
    expect(r.notices.filter((n) => !n.closed).map((n) => n.message)).toEqual(["Inbox can't be found just now. Watching carries on when it's back."]);
    inbox.write("DSC_2.JPG", jpeg(300));
    r.kept.set("w1", inbox);
    await pass(8000);
    expect(status()).toMatchObject({ state: "watching", landed: 2 });
    expect(r.notices.every((n) => n.closed)).toBe(true);
    expect(photos(r)).toEqual([`${DAY}/DSC_1.JPG`, `${DAY}/DSC_2.JPG`]);
  });

  it("carries on when a listing fails partway", async () => {
    const { r, inbox, status } = await watching();
    inbox.gone = true;
    await pass(3000);
    expect(status().state).toBe("away");
    inbox.gone = false;
    inbox.write("DSC_1.JPG", jpeg());
    await pass(8000);
    expect(photos(r)).toEqual([`${DAY}/DSC_1.JPG`]);
  });

  it("carries on after a restart with what came meanwhile, partners included", async () => {
    const { r, inbox, session } = await watching();
    inbox.write("DSC_1.JPG", jpeg());
    await pass(3000);
    session.dispose();
    r.project.set(`${DAY}/DSC_1.xmp`, new Uint8Array(1));
    inbox.write("DSC_1.NEF", nef());
    inbox.write("DSC_2.JPG", jpeg(300));
    const again = launch(r);
    await pass(4000);
    expect(again.store.getState().watchStatus).toMatchObject({ state: "watching", landed: 2 });
    expect(photos(r)).toEqual([`${DAY}/DSC_1.JPG`, `${DAY}/DSC_1.NEF`, `${DAY}/DSC_1.xmp`, `${DAY}/DSC_2.JPG`]);
  });

  it("doesn't copy again a file written to the project just before Safelight closed", async () => {
    const { r, inbox, session } = await watching();
    session.dispose();
    r.openProject(fakeDir("Project", { [`${DAY}/DSC_1.JPG`]: jpeg() }));
    inbox.write("DSC_1.JPG", jpeg());
    inbox.write("DSC_1.NEF", nef());
    launch(r);
    await pass(4000);
    expect(photos(r)).toEqual([`${DAY}/DSC_1.JPG`, `${DAY}/DSC_1.NEF`]);
  });

  it("waits while another project is open, and while the project's folder is away", async () => {
    const { r, inbox, status } = await watching();
    const home = r.projectDir;
    r.openProject(fakeDir("Holiday"));
    inbox.write("DSC_1.JPG", jpeg());
    await pass(4000);
    expect(status().state).toBe("elsewhere");
    expect(photos(r)).toEqual([]);
    r.openProject(home);
    r.setFolderAway(true);
    await pass(4000);
    expect(status().state).toBe("project-away");
    r.setFolderAway(false);
    await pass(4000);
    expect(photos(r)).toEqual([`${DAY}/DSC_1.JPG`]);
  });

  it("copies nothing the record of copied files knows", async () => {
    const { r, inbox, session } = await watching({ "DSC_1.JPG": jpeg() }, (s) => s.watcher.setOption("includeExisting", true));
    await pass(3000);
    session.watcher.stop();
    await pass(1000);
    expect(await session.watcher.start()).toBeNull();
    inbox.write("DSC_2.JPG", jpeg(300));
    await pass(4000);
    expect(r.imports.map((i) => i.names)).toEqual([["DSC_1.JPG"], ["DSC_2.JPG"]]);
  });

  it("tries a photo that can't be copied three times, then lists it and goes on", async () => {
    const { r, inbox, status } = await watching();
    r.refuse.add("DSC_1.JPG");
    inbox.write("DSC_1.JPG", jpeg());
    inbox.write("DSC_2.JPG", jpeg(300));
    await pass(30_000);
    expect(r.imports.filter((i) => i.names.includes("DSC_1.JPG"))).toHaveLength(3);
    expect(status()).toMatchObject({ landed: 1, arriving: [], problems: [{ name: "DSC_1.JPG", reason: "The disk is full." }] });
  });

  it("backs photos up, and copies them all the same while the backup folder is away", async () => {
    const backup = fakeDir("Backup");
    const { r, inbox, session } = await watching();
    r.pick.kept = { token: "b1", dir: backup };
    await session.chooseBackup();
    inbox.write("DSC_1.JPG", jpeg());
    await pass(3000);
    expect([...backup.files().keys()]).toEqual([`${DAY}/DSC_1.JPG`]);
    r.kept.set("b1", "gone");
    inbox.write("DSC_2.JPG", jpeg(300));
    await pass(3000);
    inbox.write("DSC_3.JPG", jpeg(310));
    await pass(3000);
    expect(photos(r)).toHaveLength(3);
    expect(r.notices.map((n) => n.message)).toEqual(["New photos aren't being backed up. Backup can't be found. Is its drive connected?"]);
  });

  it("stops at once, from another window too", async () => {
    const { r, inbox, session, status } = await watching();
    const other = launch(r);
    expect(other.store.getState().watch.on).toBe(true);
    other.watcher.stop();
    await pass(1000);
    expect(status().state).toBe("off");
    expect(session.store.getState().watch.on).toBe(false);
    inbox.write("DSC_1.JPG", jpeg());
    await pass(5000);
    expect(photos(r)).toEqual([]);
  });

  it("is watched by one window, and by another once that one closes", async () => {
    const { r, inbox, session } = await watching();
    const other = launch(r);
    inbox.write("DSC_1.JPG", jpeg());
    await pass(3000);
    expect(r.imports).toHaveLength(1);
    session.dispose();
    inbox.write("DSC_2.JPG", jpeg(300));
    await pass(4000);
    expect(r.imports).toHaveLength(2);
    expect(other.store.getState().watchStatus.state).toBe("watching");
  });

  it("waits for a card copy to end", async () => {
    const { r, inbox, session } = await watching();
    r.setCards([{ id: "c1", name: "E:", dir: fakeDir("E:", { "DCIM/1/DSC_5.JPG": jpeg(), "DCIM/1/DSC_6.JPG": jpeg(300) }) }]);
    await pass(500);
    const resume = r.pauseImports(1);
    const copy = session.start();
    await pass(500);
    inbox.write("DSC_1.JPG", jpeg(310));
    await pass(4000);
    expect(r.imports.flatMap((i) => i.names)).not.toContain("DSC_1.JPG");
    resume();
    await copy;
    await pass(3000);
    expect(r.imports.flatMap((i) => i.names)).toContain("DSC_1.JPG");
  });
});

describe("starting to watch", () => {
  const refusal = async (project: FakeDir, watched: FakeDir, prepare?: (r: Rig, s: Session) => Promise<void>) => {
    const r = fakeApi({ dates });
    r.openProject(project);
    const session = launch(r);
    await prepare?.(r, session);
    r.pick.kept = { token: "w1", dir: watched };
    await session.watcher.choose();
    return session.watcher.start();
  };

  it("refuses the project's own folder and the backup's, whose files would come round again", async () => {
    const same = fakeDir("Shoot");
    expect(await refusal(same, same)).toBe("Choose a folder outside the project. Photos inside it are in the project already.");
    const backup = fakeDir("Backup");
    const withBackup = async (r: Rig, s: Session) => {
      r.pick.kept = { token: "b1", dir: backup };
      await s.chooseBackup();
    };
    expect(await refusal(same, backup, withBackup)).toBe("Choose a folder apart from the backup folder.");
  });

  it("needs a project and a folder that is there", async () => {
    const r = fakeApi({ dates });
    r.setProjectOpen(false);
    const session = launch(r);
    r.pick.kept = { token: "w1", dir: fakeDir("Inbox") };
    await session.watcher.choose();
    expect(await session.watcher.start()).toBe("Open a project folder to copy the photos into.");
    r.setProjectOpen(true);
    r.kept.set("w1", "gone");
    expect(await session.watcher.start()).toBe("Inbox can't be found. Is its drive connected?");
  });

  it("lets go of a folder another takes the place of", async () => {
    const { r, session } = await watching();
    session.watcher.stop();
    r.pick.kept = { token: "w2", dir: fakeDir("Other") };
    await session.watcher.choose();
    expect(r.forgotten).toEqual(["w1"]);
    expect(session.store.getState().watch).toMatchObject({ token: "w2", name: "Other", on: false });
  });
});

describe("showing the newest shot", () => {
  it("shows the last of a burst alone, its RAW before its JPEG", async () => {
    const { r, inbox } = await watching();
    for (const i of [1, 2, 3]) {
      inbox.write(`DSC_${i}.JPG`, jpeg(400, i));
      inbox.write(`DSC_${i}.NEF`, nef(800, i));
    }
    await pass(4000);
    expect(r.selected).toHaveLength(1);
    expect(r.api.stores.useCatalogStore.getState().photos.find((p) => p.id === r.selected[0])?.filename).toBe("DSC_3.NEF");
  });

  it("puts a late RAW in its JPEG's place, unless the JPEG was edited or another photo opened", async () => {
    const { r, inbox } = await watching();
    const nameOf = (id: string) => r.api.stores.useCatalogStore.getState().photos.find((p) => p.id === id)?.filename;
    inbox.write("DSC_1.JPG", jpeg());
    await pass(3000);
    inbox.write("DSC_1.NEF", nef());
    await pass(3000);
    expect(r.selected.map(nameOf)).toEqual(["DSC_1.JPG", "DSC_1.NEF"]);
    inbox.write("DSC_2.JPG", jpeg(300));
    await pass(3000);
    r.edits.set(r.selected[2], { params: {}, paramBag: {}, at: 9 });
    inbox.write("DSC_2.NEF", nef(900));
    await pass(3000);
    expect(r.selected.map(nameOf)).toEqual(["DSC_1.JPG", "DSC_1.NEF", "DSC_2.JPG"]);
  });

  it("waits for a drag to end", async () => {
    const { r, inbox } = await watching();
    window.dispatchEvent(new Event("pointerdown"));
    inbox.write("DSC_1.JPG", jpeg());
    await pass(3000);
    expect(r.selected).toEqual([]);
    window.dispatchEvent(new Event("pointerup"));
    await pass(250);
    expect(r.selected).toHaveLength(1);
  });

  it("leaves the photo on screen alone when it is off", async () => {
    const { r, inbox } = await watching({}, (s) => s.watcher.setOption("showNewest", false));
    inbox.write("DSC_1.JPG", jpeg());
    await pass(3000);
    expect(r.selected).toEqual([]);
  });
});

describe("the edit new photos start with", () => {
  const land = async (inbox: FakeDir, name: string, bytes: Uint8Array) => {
    inbox.write(name, bytes);
    await pass(3000);
  };
  const editOf = (r: Rig, name: string) => r.edits.get(r.api.stores.useCatalogStore.getState().photos.find((p) => p.filename === name)!.id);
  const idOf = (r: Rig, name: string) => r.api.stores.useCatalogStore.getState().photos.find((p) => p.filename === name)!.id;

  it("is a preset's, before the photo is shown", async () => {
    const { r, inbox } = await watching({}, (s, rig) => {
      rig.presets.push({ id: "p-warm", name: "Warm", params: { exposure: 1, processVersion: 1 }, paramBag: { "grain.amount": 20 } });
      s.watcher.setOption("edit", "p-warm");
    });
    await land(inbox, "DSC_1.NEF", nef());
    expect(editOf(r, "DSC_1.NEF")).toMatchObject({ params: { exposure: 1 }, paramBag: { "grain.amount": 20 }, label: "Preset" });
    expect(editOf(r, "DSC_1.NEF")?.params).not.toHaveProperty("processVersion");
  });

  it("is the previous shot's as it stands, without its crop, from the same kind of file", async () => {
    const { r, inbox } = await watching({}, (s) => s.watcher.setOption("edit", PREVIOUS_EDIT));
    await land(inbox, "DSC_1.NEF", nef());
    expect(editOf(r, "DSC_1.NEF")).toBeUndefined();
    r.edits.set(idOf(r, "DSC_1.NEF"), { params: { exposure: 0.5, crop: "tight" } as never, paramBag: { "grain.amount": 5 }, at: 2 });
    inbox.write("DSC_2.JPG", jpeg());
    await land(inbox, "DSC_2.NEF", nef(900));
    expect(editOf(r, "DSC_2.NEF")).toMatchObject({ params: { exposure: 0.5 }, paramBag: { "grain.amount": 5 }, label: "Previous shot's edit" });
    expect(Object.keys(editOf(r, "DSC_2.NEF")!.params)).toEqual(["exposure"]);
    expect(editOf(r, "DSC_2.JPG")).toBeUndefined();
  });

  it("takes a white balance the person set", async () => {
    const { r, inbox } = await watching({}, (s) => s.watcher.setOption("edit", PREVIOUS_EDIT));
    await land(inbox, "DSC_1.NEF", nef());
    r.edits.set(idOf(r, "DSC_1.NEF"), { params: { temperature: 4200 }, paramBag: {}, at: 2 });
    await land(inbox, "DSC_2.NEF", nef(900));
    expect(editOf(r, "DSC_2.NEF")?.params).toEqual({ temperature: 4200 });
  });

  it("is none once the preset is gone", async () => {
    const { r, inbox, status } = await watching({}, (s) => s.watcher.setOption("edit", "p-gone"));
    await land(inbox, "DSC_1.NEF", nef());
    expect(r.edits.size).toBe(0);
    expect(status()).toMatchObject({ landed: 1, problems: [] });
  });
});

it("reports its state to other extensions", async () => {
  const { r, inbox } = await watching();
  inbox.write("DSC_1.JPG", jpeg());
  await pass(3000);
  expect(r.variables.get("card-ingest.watch") as WatchStatus).toMatchObject({ state: "watching", landed: 1, last: "DSC_1.JPG" });
});
