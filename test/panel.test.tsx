// The Card Ingest panel against the fake API: what it says about the card, the
// options it sets, and the run.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { activate, deactivate, PANEL_ID } from "../src/index";
import { IngestPanel } from "../src/Panel";
import { initRuntime } from "../src/rt";
import { createSession } from "../src/session";
import { fakeApi } from "./support/fake-api";
import { fakeDir } from "./support/fake-fs";

afterEach(() => {
  vi.useRealTimers();
  cleanup();
  deactivate();
});

const dates = { DSC_1: "2026:06:30 10:00:00", DSC_2: "2026:06:30 10:00:05", DSC_3: "2026:06:30 10:00:10" };

async function flush() {
  for (let i = 0; i < 20; i++) await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
}

/** Write `name` into `folder` of the project as another program would: on disk,
 *  with nothing imported. */
async function putOutside(root: FileSystemDirectoryHandle, folder: string, name: string) {
  let dir = root;
  for (const segment of folder.split("/")) dir = await dir.getDirectoryHandle(segment, { create: true });
  const writable = await (await dir.getFileHandle(name, { create: true })).createWritable();
  await writable.write(new Uint8Array([1]));
  await writable.close();
}

function setup() {
  const rig = fakeApi({ dates });
  initRuntime(rig.api);
  const session = createSession(rig.api);
  render(<IngestPanel session={session} />);
  return { rig, session };
}

describe("IngestPanel", () => {
  it("asks for a card while there is none", async () => {
    const { rig } = setup();
    await act(async () => rig.setCards([]));
    expect(screen.getByText("Put a memory card in, or choose a folder.")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Copy" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("shows the first photo going into a session's Capture folder once one opens", async () => {
    const { rig } = setup();
    const card = fakeDir("E:", { "DCIM/100/DSC_1.NEF": 2_000_000 });
    await act(async () => rig.setCards([{ id: "c1", name: "E:", dir: card }]));
    await flush();
    await act(async () => rig.setSession({ capture: "Capture", selects: "Selects", output: "Output", trash: "Trash" }));
    expect(screen.getByTitle("Where the first photo will go: Capture/2026/2026-06-30/DSC_1.NEF")).toBeTruthy();
  });

  it("sums up the card and where its first photo goes, then copies it", async () => {
    const { rig } = setup();
    const card = fakeDir("E:", { "DCIM/100/DSC_1.NEF": 2_000_000, "DCIM/100/DSC_2.NEF": 1_000_000 });
    await act(async () => rig.setCards([{ id: "c1", name: "E:", dir: card }]));
    await flush();
    expect(screen.getByText("2 files to copy, 3 MB")).toBeTruthy();
    expect(screen.getByTitle("Where the first photo will go: 2026/2026-06-30/DSC_1.NEF").textContent).toBe("2026/2026-06-30/DSC_1.NEF");

    fireEvent.change(screen.getByLabelText("File name"), { target: { value: "{date}_" } });
    fireEvent.change(screen.getByLabelText("Add a token to the file name"), { target: { value: "{seq}" } });
    expect((screen.getByLabelText("File name") as HTMLInputElement).value).toBe("{date}_{seq}");
    expect(screen.getByText("20260630_001.NEF")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Copy 2 files" }));
    await flush();
    expect([...rig.project.keys()]).toEqual(["2026/2026-06-30/20260630_001.NEF", "2026/2026-06-30/20260630_002.NEF"]);
    expect(screen.getByText("Copied 2 files.")).toBeTruthy();
    expect(screen.getByText("Everything here has been copied already.")).toBeTruthy();
    expect((screen.getByLabelText("Start number") as HTMLInputElement).value).toBe("3");
  });

  it("names a card waiting to be picked, rather than saying there is none", async () => {
    const { rig, session } = setup();
    session.setOption("offerOnInsert", false);
    await act(async () => rig.setCards([]));
    await act(async () => rig.setCards([{ id: "c1", name: "R:", dir: fakeDir("R:", { "DCIM/100/DSC_1.NEF": 4 }) }]));
    await flush();
    const select = screen.getByRole("combobox", { name: "Source" });
    expect(select.dataset.placeholder).toBe("Pick a card");
    expect(screen.getByText("Pick a card to copy from, or choose a folder.")).toBeTruthy();
  });

  it("says a source has no photos without doubling a drive letter's colon", async () => {
    const { rig } = setup();
    await act(async () => rig.setCards([{ id: "c1", name: "R:", dir: fakeDir("R:", { "DCIM/100/notes.txt": 4 }) }]));
    await flush();
    expect(screen.getByText("R: has no photos.")).toBeTruthy();
  });

  it("labels each token once with its sample, and puts a picked token at the caret with a separator", async () => {
    const { rig } = setup();
    await act(async () => rig.setCards([]));
    const add = screen.getByLabelText("Add a token to the file name") as HTMLSelectElement;
    const labels = [...add.options].map((o) => o.textContent ?? "");
    expect(labels).toContain("Year (4) · 2026");
    expect(labels.filter((l) => /\) \(/.test(l))).toEqual([]);

    const name = screen.getByLabelText("File name") as HTMLInputElement;
    fireEvent.change(add, { target: { value: "{date}" } });
    expect(name.value).toBe("{name}_{date}");

    name.setSelectionRange(0, 0);
    fireEvent.select(name);
    fireEvent.change(add, { target: { value: "{seq}" } });
    expect(name.value).toBe("{seq}_{name}_{date}");
  });

  it("puts no separator around a picked token when the preference says none", async () => {
    const { rig } = setup();
    rig.settings.tokenSeparator = "none";
    await act(async () => rig.setCards([]));
    fireEvent.change(screen.getByLabelText("Add a token to the file name"), { target: { value: "{date}" } });
    expect((screen.getByLabelText("File name") as HTMLInputElement).value).toBe("{name}{date}");
  });

  it("lets the source and backup rows wrap in a narrow dock", async () => {
    const { rig } = setup();
    await act(async () => rig.setCards([]));
    expect(screen.getByRole("combobox", { name: "Source" }).closest("[data-wrap]")).not.toBeNull();
    expect(screen.getByText("None", { selector: "span" }).closest("[data-wrap]")).not.toBeNull();
  });

  it("keeps Change… and Remove together when the backup row wraps, so the bordered button leads the line", async () => {
    const { rig } = setup();
    await act(async () => rig.setCards([]));
    rig.pick.kept = { token: "t1", dir: fakeDir("Backup drive") };
    fireEvent.click(screen.getByRole("button", { name: "Choose…" }));
    await flush();
    const change = screen.getByRole("button", { name: "Change…" });
    const remove = screen.getByRole("button", { name: "Remove" });
    expect(change.dataset.variant).toBe("secondary");
    expect(change.parentElement).toBe(remove.parentElement);
    expect(change.parentElement?.hasAttribute("data-wrap")).toBe(false);
    expect(change.parentElement?.closest("[data-wrap]")).not.toBeNull();
  });

  it("shows the first photo under the numbered name it will get when the project folder already holds its name", async () => {
    const rig = fakeApi({ dates, project: { "2026/2026-06-30/DSC_1.NEF": 4 } });
    initRuntime(rig.api);
    render(<IngestPanel session={createSession(rig.api)} />);
    await act(async () => rig.setCards([{ id: "c1", name: "E:", dir: fakeDir("E:", { "DCIM/100/DSC_1.NEF": 2_000_000 }) }]));
    await flush();
    expect(screen.getByTitle("Where the first photo will go: 2026/2026-06-30/DSC_1-2.NEF")).toBeTruthy();
    expect(screen.getByText("DSC_1-2.NEF")).toBeTruthy();
  });

  it("looks at the first photo's folder again when the window comes to the front, so a file put there from outside is counted", async () => {
    const { rig } = setup();
    await act(async () => rig.setCards([{ id: "c1", name: "E:", dir: fakeDir("E:", { "DCIM/100/DSC_1.NEF": 2_000_000 }) }]));
    await flush();
    expect(screen.getByText("DSC_1.NEF")).toBeTruthy();
    await putOutside(rig.projectDir.handle, "2026/2026-06-30", "DSC_1.NEF");
    await act(async () => void window.dispatchEvent(new Event("focus")));
    await flush();
    expect(screen.getByTitle("Where the first photo will go: 2026/2026-06-30/DSC_1-2.NEF")).toBeTruthy();
  });

  it("looks at the first photo's folder again every few seconds while the panel is up", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const { rig } = setup();
    await act(async () => rig.setCards([{ id: "c1", name: "E:", dir: fakeDir("E:", { "DCIM/100/DSC_1.NEF": 2_000_000 }) }]));
    await flush();
    await putOutside(rig.projectDir.handle, "2026/2026-06-30", "DSC_1.NEF");
    await act(async () => void vi.advanceTimersByTime(5_000));
    await flush();
    expect(screen.getByText("DSC_1-2.NEF")).toBeTruthy();
  });

  it("keeps the Copy button where it is while a copy runs, and puts Stop under it, out of reach once clicked", async () => {
    const { rig } = setup();
    const card = fakeDir("E:", { "DCIM/100/DSC_1.NEF": 2_000_000, "DCIM/100/DSC_2.NEF": 1_000_000, "DCIM/100/DSC_3.NEF": 1_000_000 });
    await act(async () => rig.setCards([{ id: "c1", name: "E:", dir: card }]));
    await flush();
    const resume = rig.pauseImports(1);
    fireEvent.click(screen.getByRole("button", { name: "Copy 3 files" }));
    await flush();
    const copy = screen.getByRole("button", { name: "Copy 3 files" }) as HTMLButtonElement;
    const stop = screen.getByRole("button", { name: "Stop" }) as HTMLButtonElement;
    expect(copy.disabled).toBe(true);
    expect(copy.compareDocumentPosition(stop) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(stop);
    expect(stop.disabled).toBe(true);
    fireEvent.click(stop);
    await act(async () => resume());
    await flush();
    expect(screen.getByText("Copied 2 files. Stopped before the rest.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Stop" })).toBeNull();
    expect(rig.imports).toHaveLength(2);
  });

  it("sets the not-copied rows apart with the panel's own gap, since each wraps over lines", async () => {
    const { rig, session } = setup();
    const card = fakeDir("E:", { "DCIM/100/DSC_1.NEF": 2_000_000 });
    await act(async () => rig.setCards([{ id: "c1", name: "E:", dir: card }]));
    await flush();
    rig.pick.kept = { token: "t1", dir: fakeDir("Backup drive", { "2026/2026-06-30/DSC_1.NEF": new Uint8Array([1]) }) };
    await act(async () => void (await session.chooseBackup()));
    fireEvent.click(screen.getByRole("button", { name: "Copy 1 file" }));
    await flush();
    const row = screen.getByText(/^DSC_1\.NEF: .*already in the backup/);
    expect(row.parentElement?.dataset.gap).toBe("6");
  });

  it("puts Forget copied files on the panel's edge as a bordered button", async () => {
    const { rig } = setup();
    await act(async () => rig.setCards([]));
    expect(screen.getByRole("button", { name: "Forget copied files" }).dataset.variant).toBe("secondary");
  });

  it("holds the plan, the first photo's place and the options still while a copy runs", async () => {
    const { rig } = setup();
    const card = fakeDir("E:", { "DCIM/100/DSC_1.NEF": 2_000_000, "DCIM/100/DSC_2.NEF": 1_000_000 });
    await act(async () => rig.setCards([{ id: "c1", name: "E:", dir: card }]));
    await flush();
    fireEvent.change(screen.getByLabelText("File name"), { target: { value: "{seq}" } });
    const resume = rig.pauseImports(1);
    fireEvent.click(screen.getByRole("button", { name: "Copy 2 files" }));
    await flush();
    expect(screen.getByTitle("Where the first photo will go: 2026/2026-06-30/001.NEF")).toBeTruthy();
    expect(screen.getByText("2 files to copy, 3 MB")).toBeTruthy();
    expect(screen.getByText("1 of 2 files, 2 MB of 3 MB")).toBeTruthy();
    for (const tip of [
      "Read every copy back and compare it with the card. Slower.",
      "Files copied off a card before are left out, so putting a card in again copies only what is new",
      "When a card is put in, make it the source and say so",
    ]) {
      expect((screen.getByTitle(tip).querySelector("input") as HTMLInputElement).disabled).toBe(true);
    }
    await act(async () => resume());
    await flush();
    expect(screen.getByText("Copied 2 files.")).toBeTruthy();
  });

  it("shows the progress bar and count before the first file is in", async () => {
    const { rig } = setup();
    const card = fakeDir("E:", { "DCIM/100/DSC_1.NEF": 2_000_000 });
    await act(async () => rig.setCards([{ id: "c1", name: "E:", dir: card }]));
    await flush();
    const resume = rig.pauseImports(0);
    fireEvent.click(screen.getByRole("button", { name: "Copy 1 file" }));
    await flush();
    expect(screen.getByLabelText("Copying")).toBeTruthy();
    expect(screen.getByText("0 of 1 file, 0 KB of 2 MB")).toBeTruthy();
    await act(async () => resume());
    await flush();
  });

  it("names the backup folder once one is chosen", async () => {
    const { rig } = setup();
    await act(async () => rig.setCards([]));
    rig.pick.kept = { token: "t1", dir: fakeDir("Backup drive") };
    fireEvent.click(screen.getByRole("button", { name: "Choose…" }));
    await flush();
    expect(screen.getByText("Backup drive")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    await flush();
    expect(screen.getByText("None", { selector: "span" })).toBeTruthy();
  });
});

describe("IngestPanel's kit text", () => {
  it("puts each option's tooltip on its Toggle", async () => {
    const { rig } = setup();
    await act(async () => rig.setCards([]));
    for (const [tip, name] of [
      ["After an ingest, the start number moves on past the numbers it used", "Continue numbering"],
      ["Read every copy back and compare it with the card. Slower.", undefined],
      ["Files copied off a card before are left out, so putting a card in again copies only what is new", undefined],
      ["When a card is put in, make it the source and say so", undefined],
    ] as const) {
      const holder = screen.getByTitle(tip);
      expect(holder.tagName).toBe("LABEL");
      const box = holder.querySelector("input[type=checkbox]");
      expect(box).not.toBeNull();
      if (name) expect(box?.getAttribute("aria-label")).toBe(name);
    }
  });

  it("sets its small text with the kit's Text, at core's sizes, and no inline font size", async () => {
    const { rig, session } = setup();
    const card = fakeDir("E:", { "DCIM/100/DSC_1.NEF": 2_000_000 });
    await act(async () => rig.setCards([{ id: "c1", name: "E:", dir: card }]));
    await flush();
    expect(screen.getByText("1 file to copy, 2 MB").dataset.tone).toBe("muted");
    const first = screen.getByTitle("Where the first photo will go: 2026/2026-06-30/DSC_1.NEF");
    expect(first.dataset.tone).toBe("muted");
    expect(screen.getByText("DSC_1.NEF").hasAttribute("data-truncate")).toBe(true);
    expect(screen.getByText("None", { selector: "span" }).dataset.tone).toBe("muted");

    rig.pick.kept = { token: "t1", dir: fakeDir("Backup drive", { "2026/2026-06-30/DSC_1.NEF": new Uint8Array([1]) }) };
    await act(async () => void (await session.chooseBackup()));
    const backupName = screen.getByText("Backup drive");
    expect(backupName.dataset.tone).toBe("primary");
    expect(backupName.hasAttribute("data-truncate")).toBe(true);
    expect(backupName.title).toBe("Backup drive");

    fireEvent.click(screen.getByRole("button", { name: "Copy 1 file" }));
    await flush();
    expect(screen.getByText(/^Copied/).dataset.tone).toBe("primary");
    expect(document.body.querySelector("ul, li")).toBeNull();
    const failure = screen.getByText(/^DSC_1\.NEF: .*already in the backup/);
    expect(failure.dataset.tone).toBe("secondary");
    for (const node of document.body.querySelectorAll<HTMLElement>("[style]")) expect(node.style.fontSize).not.toMatch(/px$/);
  });
});

describe("activate", () => {
  it("registers the Ingest panel in the Library", () => {
    const rig = fakeApi();
    activate(rig.api);
    expect(rig.panels).toEqual([expect.objectContaining({ id: PANEL_ID, title: "Card Ingest", modules: ["library"] })]);
  });

  it("registers the separator put around an added token as a preference, an underscore by default", () => {
    const rig = fakeApi();
    activate(rig.api);
    expect(rig.preferences).toEqual([
      expect.objectContaining({
        fields: [expect.objectContaining({ key: "tokenSeparator", type: "select", default: "_" })],
      }),
    ]);
  });
});
