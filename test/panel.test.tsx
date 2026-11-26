// The Ingest panel against the fake API: what it says about the card, the
// options it sets, and the run.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { activate, deactivate, PANEL_ID } from "../src/index";
import { IngestPanel } from "../src/Panel";
import { initRuntime } from "../src/rt";
import { createSession } from "../src/session";
import { fakeApi } from "./support/fake-api";
import { fakeDir } from "./support/fake-fs";

afterEach(() => {
  cleanup();
  deactivate();
});

const dates = { DSC_1: "2026:06:30 10:00:00", DSC_2: "2026:06:30 10:00:05" };

async function flush() {
  for (let i = 0; i < 20; i++) await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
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

  it("names the backup folder once one is chosen", async () => {
    const { rig } = setup();
    await act(async () => rig.setCards([]));
    rig.pick.kept = { token: "t1", dir: fakeDir("Backup drive") };
    fireEvent.click(screen.getByRole("button", { name: "Choose…" }));
    await flush();
    expect(screen.getByText("Backup drive")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    await flush();
    expect(screen.getByText("None")).toBeTruthy();
  });
});

describe("activate", () => {
  it("registers the Ingest panel in the Library", () => {
    const rig = fakeApi();
    activate(rig.api);
    expect(rig.panels).toEqual([expect.objectContaining({ id: PANEL_ID, title: "Ingest", modules: ["library"] })]);
  });
});
