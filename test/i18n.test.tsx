// Card Ingest in the interface's language (Safelight 3.2.11, #326). Its text is
// keyed by the English: the panel and the copy read it through api.i18n, and
// what it registers (the panel's title, Preferences ▸ Card Ingest) Safelight
// translates under the same keys. Every locale file translates every key the
// extension shows.

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { activate, deactivate } from "../src/index";
import { IngestPanel } from "../src/Panel";
import { initRuntime } from "../src/rt";
import { createSession } from "../src/session";
import manifest from "../safelight.json";
import { fakeApi, type Message } from "./support/fake-api";
import { fakeDir } from "./support/fake-fs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LOCALES = join(ROOT, "locales");
const locale = (code: string): Record<string, Message> => JSON.parse(readFileSync(join(LOCALES, `${code}.json`), "utf8"));
const forms = (message: Message): string[] =>
  typeof message === "string" ? [message] : Object.values(message).filter((text): text is string => typeof text === "string");
const placeholders = (message: Message) => [...new Set(forms(message).flatMap((text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1])))].sort();
const TRANSLATED = manifest.languages.available.filter((code) => code !== "en");

afterEach(() => {
  cleanup();
  deactivate();
});

async function flush() {
  for (let i = 0; i < 20; i++) await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
}

/** Every literal the source hands to t(), in either quote style. */
function sourceKeys(): Set<string> {
  const keys = new Set<string>();
  const dir = join(ROOT, "src");
  for (const file of readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && !f.endsWith(".d.ts"))) {
    const text = readFileSync(join(dir, file), "utf8");
    for (const m of text.matchAll(/\bt\(\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g)) keys.add(m[1].slice(1, -1).replace(/\\(.)/g, "$1"));
  }
  return keys;
}

/** What Card Ingest registers: its panel and its Preferences section. */
function registeredKeys(): Set<string> {
  const rig = fakeApi();
  activate(rig.api);
  const keys = new Set<string>([manifest.name]);
  for (const p of rig.panels) keys.add(p.title);
  for (const s of rig.preferences) {
    if (s.title) keys.add(s.title);
    for (const f of s.fields) {
      keys.add(f.label);
      if (f.hint) keys.add(f.hint);
      if (f.type === "select") for (const o of f.options) keys.add(o.label);
    }
  }
  return keys;
}

/** The keys the panel and the session ask for through an empty card slot, a
 *  card, a copy that runs into the backup, and its result. */
async function askedKeys(): Promise<Set<string>> {
  const rig = fakeApi({ dates: { DSC_1: "2026:06:30 10:00:00" } });
  initRuntime(rig.api);
  const session = createSession(rig.api);
  render(<IngestPanel session={session} />);
  await act(async () => rig.setCards([]));
  await act(async () => rig.setCards([{ id: "c1", name: "E:", dir: fakeDir("E:", { "DCIM/100/DSC_1.NEF": 2_000_000 }) }]));
  await flush();
  rig.pick.kept = { token: "t1", dir: fakeDir("Backup drive", { "2026/2026-06-30/DSC_1.NEF": new Uint8Array([1]) }) };
  await act(async () => void (await session.chooseBackup()));
  fireEvent.click(screen.getByRole("button", { name: "Copy 1 file" }));
  await flush();
  for (const state of ["watching", "away", "elsewhere", "project-away"] as const) {
    const problems = [{ name: "a.NEF", reason: "" }];
    await act(async () => session.store.setState({ watchStatus: { state, landed: 2, last: "a.NEF", arriving: ["b.NEF"], problems } }));
  }
  session.dispose();
  return rig.asked;
}

describe("Card Ingest in other languages", () => {
  it("declares the languages it ships, and needs the Safelight that reads them", () => {
    const files = readdirSync(LOCALES).map((f) => f.replace(/\.json$/, "")).sort();
    expect([...manifest.languages.available].sort()).toEqual(files);
    expect(manifest.minAppVersion).toBe("3.3.1");
  });

  it("asks only for text it has a translation of", async () => {
    const known = new Set([...sourceKeys(), ...registeredKeys()]);
    const asked = await askedKeys();
    expect(asked.size).toBeGreaterThan(40);
    expect([...asked].filter((k) => !known.has(k))).toEqual([]);
  });

  it("translates every key it shows, in every language, with the same placeholders", () => {
    const keys = [...new Set([...sourceKeys(), ...registeredKeys()])].sort();
    for (const code of TRANSLATED) {
      const table = locale(code);
      expect(keys.filter((k) => !(k in table)), `${code} is missing`).toEqual([]);
      expect(Object.keys(table).filter((k) => !keys.includes(k)), `${code} has unused`).toEqual([]);
      for (const k of keys) expect(placeholders(table[k]), `${code} ${k}`).toEqual(placeholders(k));
    }
  });

  it("gives English's plural forms only for counted keys it shows", () => {
    const keys = sourceKeys();
    for (const [key, message] of Object.entries(locale("en"))) {
      expect(keys.has(key), key).toBe(true);
      expect(typeof message === "object" && message.other, key).toBe(key);
      expect(placeholders(message), key).toEqual(placeholders(key));
    }
  });

  it("words the panel in the language in use", async () => {
    const fr = locale("fr");
    const rig = fakeApi({ language: "fr", messages: fr });
    initRuntime(rig.api);
    render(<IngestPanel session={createSession(rig.api)} />);
    await act(async () => rig.setCards([]));
    expect(screen.getByText(fr["Put a memory card in, or choose a folder."] as string)).toBeTruthy();
    expect(screen.getByRole("button", { name: fr["Forget copied files"] as string })).toBeTruthy();
    expect(screen.getByText(fr.Backup as string)).toBeTruthy();
    expect(screen.queryByText("Backup")).toBeNull();
  });

  it("counts a copy's result in the language in use", async () => {
    const rig = fakeApi({ language: "de", messages: locale("de"), dates: { DSC_1: "2026:06:30 10:00:00", DSC_2: "2026:06:30 10:00:05" } });
    initRuntime(rig.api);
    const session = createSession(rig.api);
    await act(async () => rig.setCards([{ id: "c1", name: "E:", dir: fakeDir("E:", { "DCIM/100/DSC_1.NEF": 6, "DCIM/100/DSC_2.NEF": 6 }) }]));
    await flush();
    await session.start();
    expect(session.store.getState().status).toBe("2 Dateien kopiert.");
    expect(rig.notices.at(-1)?.message).toBe("2 Dateien kopiert.");
    session.dispose();
  });
});
