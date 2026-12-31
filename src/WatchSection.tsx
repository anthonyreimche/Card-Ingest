// Card Ingest, a Safelight extension (GPL-3.0-or-later).
//
// The panel's Watched folder section: the folder, what happens to each photo
// that arrives in it, and how it is going.

import { api, React } from "./rt";
import type { SelectGroup } from "./safelight";
import type { Session } from "./session";
import { NO_EDIT, PREVIOUS_EDIT } from "./starting-edit";
import type { Translate } from "./text";
import type { WatchOptions, WatchStatus } from "./watch";

/** Problems listed before the rest are counted. */
const SHOWN = 10;

function statusLine(t: Translate, status: WatchStatus, watch: WatchOptions): string {
  const name = watch.name ?? "";
  const project = watch.projectName ?? "";
  switch (status.state) {
    case "off":
      return "";
    case "elsewhere":
      return t("Paused. Open {project} to carry on.", { project });
    case "project-away":
      return t("Paused. {project} can't be found just now.", { project });
    case "away":
      return t("{name} can't be found just now. Watching carries on when it's back.", { name });
    case "watching":
      return status.last ? t("{count} photos copied, the last one {name}", { count: status.landed, name: status.last }) : t("Waiting for photos…");
  }
}

export function WatchSection({ session }: { session: Session }) {
  const t = api.i18n.useT();
  const { Button, Select, Toggle, Field, Section, Row, Stack, Text } = api.ui;
  const { watch, watchStatus: status } = session.store();
  const presets = api.stores.usePresetsStore((s) => s.presets);
  const [refusal, setRefusal] = React.useState<string | null>(null);
  const { watcher } = session;

  const groups = React.useMemo<SelectGroup[]>(() => {
    const byGroup = new Map<string, SelectGroup>();
    for (const preset of presets) {
      const title = preset.group || t("Presets");
      const group = byGroup.get(title) ?? { title, items: [] };
      group.items.push({ value: preset.id, label: preset.name });
      byGroup.set(title, group);
    }
    return [
      { items: [{ value: NO_EDIT, label: t("None") }, { value: PREVIOUS_EDIT, label: t("Previous shot's edit") }] },
      ...byGroup.values(),
    ];
  }, [presets, t]);

  const line = refusal ?? statusLine(t, status, watch);
  return (
    <Section title={t("Watched folder")}>
      <Stack gap={8}>
        <Row gap={6} wrap>
          <div style={{ flex: "1 1 80px", minWidth: 0 }}>
            {watch.name ? (
              <Text truncate title={watch.name}>
                {watch.name}
              </Text>
            ) : (
              <Text tone="muted">{t("No folder")}</Text>
            )}
          </div>
          <Button
            variant="secondary"
            size="sm"
            disabled={watch.on}
            onClick={() => {
              setRefusal(null);
              void watcher.choose();
            }}
            title={t("The folder your photos arrive in, from a camera maker's transfer app, Wi-Fi transfer or a synced folder. Its files are never changed.")}
          >
            {watch.name ? t("Change…") : t("Pick folder…")}
          </Button>
        </Row>
        <Field label={t("Edit for new photos")}>
          <Select
            value={watch.edit}
            onChange={(edit) => watcher.setOption("edit", edit)}
            groups={groups}
            placeholder={t("Preset not found")}
            ariaLabel={t("Edit for new photos")}
            title={t("What each new photo starts with: nothing, the edit of the shot before it without its crop and retouching, or a preset")}
          />
        </Field>
        <Toggle
          checked={watch.showNewest}
          onChange={(v) => watcher.setOption("showNewest", v)}
          label={t("Show the newest shot")}
          title={t("Open each shot as it arrives: on the canvas in Develop, selected in the Library")}
        />
        <Toggle
          checked={watch.includeExisting}
          onChange={(v) => watcher.setOption("includeExisting", v)}
          label={t("Include photos already there")}
          disabled={watch.on}
          title={t("Also copy the photos in the folder when watching starts. With it off, only photos that arrive after that are copied.")}
        />
        <Button
          variant="secondary"
          full
          disabled={!watch.token}
          onClick={() => {
            if (watch.on) watcher.stop();
            else void watcher.start().then(setRefusal);
          }}
          title={t("Copy each photo that arrives into the project, with the destination, backup and options above")}
        >
          {watch.on ? t("Stop watching") : t("Start watching")}
        </Button>
        {line && <Text>{line}</Text>}
        {status.arriving.length > 0 && (
          <Text tone="muted" title={status.arriving.slice(0, SHOWN).join("\n")}>
            {t("{count} files still arriving", { count: status.arriving.length })}
          </Text>
        )}
        {status.problems.length > 0 && (
          <Stack gap={6}>
            {status.problems.slice(-SHOWN).map((p) => (
              <Text key={p.name} tone="secondary">
                {t("{name}: {reason}", { name: p.name, reason: p.reason })}
              </Text>
            ))}
            {status.problems.length > SHOWN && (
              <Text tone="secondary">{t("and {count} more", { count: (status.problems.length - SHOWN).toLocaleString() })}</Text>
            )}
          </Stack>
        )}
      </Stack>
    </Section>
  );
}
