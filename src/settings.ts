// Card Ingest, a Safelight extension (GPL-3.0-or-later).
//
// The extension's Preferences section: choices that are a matter of taste.

import type { SettingsField } from "./safelight";

export const TOKEN_SEPARATOR_KEY = "tokenSeparator";

const SEPARATORS: Record<string, string> = { _: "_", "-": "-", space: " ", none: "" };

export const SETTINGS_FIELDS: SettingsField[] = [
  {
    key: TOKEN_SEPARATOR_KEY,
    label: "Separator around an added token",
    type: "select",
    default: "_",
    options: [
      { value: "_", label: "Underscore (_)" },
      { value: "-", label: "Hyphen (-)" },
      { value: "space", label: "Space" },
      { value: "none", label: "None" },
    ],
  },
];

/** The text Add a token puts between a picked token and what it would touch. */
export function tokenSeparator(settings: { get<T>(key: string, fallback: T): T }): string {
  return SEPARATORS[settings.get<string>(TOKEN_SEPARATOR_KEY, "_")] ?? "_";
}
