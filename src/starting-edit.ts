// Card Ingest, a Safelight extension (GPL-3.0-or-later).
//
// The edit a photo from the watched folder starts with: a preset, or what was
// done to the shot before it.

import type { DevelopParams, SafelightAPI } from "./safelight";

/** What a new photo starts with; anything else is a preset's id. */
export const NO_EDIT = "none";
export const PREVIOUS_EDIT = "previous";

export interface StartingEdit {
  params: Partial<DevelopParams>;
  paramBag: Record<string, unknown>;
}

function presetEdit(api: SafelightAPI, id: string): StartingEdit | null {
  const preset = api.stores.usePresetsStore.getState().presets.find((p) => p.id === id);
  if (!preset) return null;
  // The process version says how the preset was made; it isn't a setting.
  const { processVersion: _made, ...params } = structuredClone(preset.params);
  return { params, paramBag: structuredClone(preset.paramBag ?? {}) };
}

/** What a preset saved from photo `id` would hold: every adjustment changed
 *  from its default but the ones for that photo alone, its crop and retouching.
 *  White balance left as shot is each photo's own, so it stays behind too. */
async function editOf(api: SafelightAPI, id: string): Promise<StartingEdit | null> {
  const photo = api.stores.useCatalogStore.getState().photos.find((p) => p.id === id);
  if (!photo || api.catalog.editedAt(id) === undefined) return null;
  const look = await api.catalog.getLook(id);
  const asShot = look.params.temperature === photo.exif.colorTemperature;
  const params: Partial<DevelopParams> = {};
  const paramBag: Record<string, unknown> = {};
  const copy = <K extends keyof DevelopParams>(key: K) => void (params[key] = look.params[key]);
  for (const field of api.presets.fields(look.params, look.paramBag)) {
    if (!field.changed || field.scope === "per-image") continue;
    for (const key of field.keys) if (key !== "temperature" || !asShot) copy(key);
    for (const key of field.bagKeys ?? []) {
      const value = look.paramBag[key] ?? field.bagDefaults?.[key];
      if (value !== undefined) paramBag[key] = value;
    }
  }
  return { params, paramBag };
}

/** Give photo `id` the edit `choice` names. `previous` is the shot before it of
 *  the same kind of file, or null for the first. */
export async function startEdit(api: SafelightAPI, id: string, choice: string, previous: string | null): Promise<void> {
  const label = choice === PREVIOUS_EDIT ? "Previous shot's edit" : "Preset";
  const edit = choice === NO_EDIT ? null : choice === PREVIOUS_EDIT ? previous && (await editOf(api, previous)) : presetEdit(api, choice);
  if (!edit || (Object.keys(edit.params).length === 0 && Object.keys(edit.paramBag).length === 0)) return;
  await api.catalog.applyParamPatches([{ photoId: id, ...edit }], label);
}
