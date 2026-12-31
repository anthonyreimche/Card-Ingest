import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";
import { afterEach, expect, it } from "vitest";
import { initRuntime } from "../src/rt";
import { createSession, type Session } from "../src/session";
import { WatchSection } from "../src/WatchSection";
import { fakeApi } from "./support/fake-api";
import { fakeDir } from "./support/fake-fs";

let session: Session;
afterEach(() => {
  cleanup();
  session.dispose();
});

const waitTurn = async () => {};
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));

function show() {
  const rig = fakeApi();
  rig.presets.push({ id: "p-warm", name: "Warm", params: {} }, { id: "p-bw", name: "Soft", group: "Black and white", params: {} });
  initRuntime(rig.api);
  session = createSession(rig.api, waitTurn);
  render(<WatchSection session={session} />);
  return rig;
}

it("starts and stops once a folder is picked, and holds the folder and its scope while on", async () => {
  const rig = show();
  expect(button("Start watching").disabled).toBe(true);
  rig.pick.kept = { token: "w1", dir: fakeDir("Inbox") };
  fireEvent.click(button("Pick folder…"));
  await settle();
  expect(screen.getByText("Inbox")).toBeTruthy();
  fireEvent.click(button("Start watching"));
  await settle();
  expect(button("Change…").disabled).toBe(true);
  expect((screen.getByLabelText(/Include photos/) as HTMLInputElement).disabled).toBe(true);
  fireEvent.click(button("Stop watching"));
  await settle();
  expect(button("Change…").disabled).toBe(false);
});

it("says why it can't start, until another folder is picked", async () => {
  const rig = show();
  rig.pick.kept = { token: "w1", dir: rig.projectDir };
  fireEvent.click(button("Pick folder…"));
  await settle();
  fireEvent.click(button("Start watching"));
  await settle();
  expect(screen.getByText(/outside the project/)).toBeTruthy();
  fireEvent.click(button("Change…"));
  await settle();
  expect(screen.queryByText(/outside the project/)).toBeNull();
});

it("offers no edit, the previous shot's and the presets by group", () => {
  show();
  const select = screen.getByLabelText("Edit for new photos", { selector: "select" }) as HTMLSelectElement;
  expect([...select.options].map((o) => o.text)).toEqual(["None", "Previous shot's edit", "Warm", "Soft"]);
  fireEvent.change(select, { target: { value: "p-bw" } });
  expect(session.store.getState().watch.edit).toBe("p-bw");
});

it("tells how it is going", async () => {
  show();
  const say = (change: object) => act(async () => session.store.setState((s) => ({ watchStatus: { ...s.watchStatus, ...change } })));
  await say({ state: "watching" });
  expect(screen.getByText("Waiting for photos…")).toBeTruthy();
  await say({ landed: 12, last: "DSC_12.NEF", arriving: ["DSC_13.NEF"], problems: Array.from({ length: 12 }, (_, i) => ({ name: `${i}.NEF`, reason: "no" })) });
  expect(screen.getByText("12 photos copied, the last one DSC_12.NEF")).toBeTruthy();
  expect(screen.getByText("1 file still arriving").title).toBe("DSC_13.NEF");
  expect(screen.getByText("and 2 more")).toBeTruthy();
});
