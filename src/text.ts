// Card Ingest, a Safelight extension (GPL-3.0-or-later).
//
// Text in the interface's language. The copy takes Safelight's api.i18n.t;
// without it, it words its reasons in English, as Safelight shows a key no
// locale file has: its placeholders filled, and English's plural forms from
// locales/en.json.

import plurals from "../locales/en.json";

export type Translate = (key: string, values?: Readonly<Record<string, string | number>>) => string;

const FORMS: Readonly<Record<string, { one: string; other: string }>> = plurals;
const RULES = new Intl.PluralRules("en");

export const english: Translate = (key, values) => {
  const count = values?.count;
  const forms = Object.hasOwn(FORMS, key) ? FORMS[key] : undefined;
  const text = forms && typeof count === "number" ? (RULES.select(count) === "one" ? forms.one : forms.other) : key;
  return text.replace(/\{(\w+)\}/g, (token, name: string) => (values?.[name] === undefined ? token : String(values[name])));
};
