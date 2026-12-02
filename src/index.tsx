// Card Ingest, a Safelight extension (GPL-3.0-or-later).
//
// The entry point: Safelight imports dist/index.js and calls activate() once
// with the API, scoped to this extension.

import { IngestPanel } from "./Panel";
import { initRuntime, React } from "./rt";
import type { SafelightAPI } from "./safelight";
import { EXTENSION_ID, createSession, type Session } from "./session";
import { SETTINGS_FIELDS } from "./settings";

export const PANEL_ID = `${EXTENSION_ID}.panel`;

let session: Session | null = null;

export function activate(host: SafelightAPI): void {
  initRuntime(host);
  const current = createSession(host);
  session = current;
  host.registerPanel({
    id: PANEL_ID,
    title: "Card Ingest",
    component: () => <IngestPanel session={current} />,
    defaultDock: { module: "library", direction: "left", order: 5, width: 280, height: 420 },
    modules: ["library"],
  });
  host.registerSettings({ title: "Card Ingest", keywords: ["ingest", "card", "token", "separator", "file name"], fields: SETTINGS_FIELDS });
}

export function deactivate(): void {
  session?.dispose();
  session = null;
}
