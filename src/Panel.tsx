// Card Ingest, a Safelight extension (GPL-3.0-or-later).
//
// The Card Ingest panel: where the photos come from, where and under what names they
// go, the backup, and the run.

import { api, React } from "./rt";
import type { PlannedShot } from "./plan";
import type { Session } from "./session";
import { WatchSection } from "./WatchSection";
import { tokenSeparator } from "./settings";

const FOLDER_VALUE = "folder";

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 KB";
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`;
  if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(0)} MB`;
  return `${Math.max(1, Math.round(bytes / 1e3))} KB`;
}

function totals(plan: readonly PlannedShot[]) {
  let files = 0;
  let bytes = 0;
  let skipped = 0;
  for (const shot of plan) {
    files += shot.files.length;
    skipped += shot.skipped;
    for (const f of shot.files) bytes += f.file.meta.size;
  }
  return { files, bytes, skipped };
}

const SEPARATOR = /[-_ .]/;

/** `template` with `token` put in place of start…end, a separator added on
 *  each side where it would otherwise touch other text. Gives the caret after
 *  the token too. */
function insertToken(template: string, token: string, start: number, end: number, separator: string): { value: string; caret: number } {
  const before = template.slice(0, start);
  const after = template.slice(end);
  const lead = before && !SEPARATOR.test(before.slice(-1)) ? separator : "";
  const trail = after && !SEPARATOR.test(after[0]) ? separator : "";
  const head = `${before}${lead}${token}`;
  return { value: `${head}${trail}${after}`, caret: head.length };
}

/** How often the first photo's folder is looked at again: a file put there from
 *  outside Safelight changes nothing the panel watches. */
const LOOK_AGAIN_MS = 3000;

/** The name the first planned file will be saved as, numbered past names its
 *  project folder already holds; the planned name until that is known. Held
 *  while a copy runs, since the copy's own files would make it look taken. */
function useLandingName(session: Session, first: PlannedShot | undefined, copying: boolean): string | null {
  const photos = api.stores.useCatalogStore((s) => s.photos.length);
  const key = first ? [first.folder, ...first.files.map((f) => f.name)].join(" ") : "";
  const [landed, setLanded] = React.useState<{ key: string; name: string } | null>(null);
  React.useEffect(() => {
    if (!first || copying) return;
    let live = true;
    const look = () =>
      session.landingNames(first).then(
        (names) => live && setLanded((was) => (was?.key === key && was.name === names[0] ? was : { key, name: names[0] })),
        () => live && setLanded(null),
      );
    void look();
    const timer = setInterval(() => document.hidden || void look(), LOOK_AGAIN_MS);
    window.addEventListener("focus", look);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener("focus", look);
    };
  }, [session, key, copying, photos]);
  if (!first) return null;
  return landed?.key === key ? landed.name : first.files[0].name;
}

export function IngestPanel({ session }: { session: Session }) {
  const t = api.i18n.useT();
  const { Button, Select, TextInput, NumberInput, Toggle, Field, Section, ProgressBar, Row, Stack, Text } = api.ui;
  const { options, cards, source, phase, read, shots, copy, running, stopping, status, failures, unreadable, ledgerVersion, captureFolder } =
    session.store();
  const planned = React.useMemo(() => session.plan(), [session, shots, options, ledgerVersion, captureFolder]);
  const plan = running ?? planned;
  const caret = React.useRef<{ start: number; end: number } | null>(null);
  const copying = phase === "copying";
  const { files, bytes, skipped } = totals(plan);
  const first = plan.find((p) => p.files.length > 0);
  const busy = phase !== "idle";
  const firstName = useLandingName(session, first, copying);

  const sourceOptions = [
    ...cards.map((c) => ({ value: c.id, label: t("Card {name}", { name: c.name }) })),
    ...(source?.kind === "folder" ? [{ value: FOLDER_VALUE, label: source.name }] : []),
  ];
  const sourceValue = source?.kind === "card" ? source.id : source ? FOLDER_VALUE : "";
  const tokenGroups = api.naming.tokens.map((g) => ({
    title: g.group,
    items: g.tokens.map((t) => ({ value: t.insert, label: `${t.label} · ${t.sample}` })),
  }));
  const addToken = (token: string) => {
    const template = options.nameTemplate;
    const at = caret.current;
    const start = Math.min(at?.start ?? template.length, template.length);
    const end = Math.min(Math.max(at?.end ?? start, start), template.length);
    const next = insertToken(template, token, start, end, tokenSeparator(api.settings));
    caret.current = { start: next.caret, end: next.caret };
    session.setOption("nameTemplate", next.value);
  };

  let summary = "";
  if (!source) summary = cards.length === 0 ? t("Put a memory card in, or choose a folder.") : t("Pick a card to copy from, or choose a folder.");
  else if (phase === "reading") {
    summary = read
      ? t("Reading {done} of {total}…", { done: read.done.toLocaleString(), total: read.total.toLocaleString() })
      : t("Looking for photos…");
  } else if (shots && shots.length === 0) summary = t("{name} has no photos.", { name: source.name });
  else if (shots) {
    summary = files > 0 ? t("{count} files to copy, {size}", { count: files, size: formatBytes(bytes) }) : t("Everything here has been copied already.");
    if (skipped > 0 && files > 0) summary += ` · ${t("{count} already copied", { count: skipped })}`;
    if (unreadable > 0) summary += ` · ${t("{count} files couldn't be read", { count: unreadable })}`;
  }

  return (
    <div style={{ padding: 12 }}>
      <Stack gap={12}>
        <Section
          title={t("Source")}
          right={
            <Button variant="ghost" size="sm" disabled={!source || busy} onClick={() => session.rescan()} title={t("Look at the source again")}>
              {t("Rescan")}
            </Button>
          }
        >
          <Stack gap={6}>
            <Row gap={6} wrap>
              <div style={{ flex: "1 1 120px", minWidth: 0 }}>
                <Select
                  value={sourceValue}
                  onChange={(id) => id !== FOLDER_VALUE && session.chooseCard(id)}
                  options={sourceOptions}
                  placeholder={cards.length > 0 ? t("Pick a card") : t("No card")}
                  disabled={copying || sourceOptions.length === 0}
                  ariaLabel={t("Source")}
                />
              </div>
              <Button variant="secondary" size="sm" disabled={copying} onClick={() => void session.chooseFolder()} title={t("Copy from a folder instead of a card")}>
                {t("Choose folder…")}
              </Button>
            </Row>
            {phase === "reading" && <ProgressBar value={read && read.total > 0 ? read.done / read.total : 0} label={t("Reading the card")} />}
            {summary && <Text tone="muted">{summary}</Text>}
          </Stack>
        </Section>

        <Section title={t("Destination")}>
          <Stack gap={8}>
            <Field label={t("Project folder")}>
              <TextInput
                value={options.folderTemplate}
                onChange={(v) => session.setOption("folderTemplate", v)}
                disabled={copying}
                aria-label={t("Project folder")}
                title={t(
                  'The folder in the project each photo goes to, "/" between folders. Empty for the project\'s own folder. Tokens such as {yyyy}, {mon}, {day}, {model} and {seq} are filled from each photo\'s metadata.',
                )}
              />
            </Field>
            <Field label={t("File name")}>
              <Stack gap={4}>
                <TextInput
                  value={options.nameTemplate}
                  onChange={(v) => session.setOption("nameTemplate", v)}
                  onSelect={(e: React.SyntheticEvent<HTMLInputElement>) => {
                    const input = e.currentTarget;
                    const start = input.selectionStart ?? input.value.length;
                    caret.current = { start, end: input.selectionEnd ?? start };
                  }}
                  disabled={copying}
                  aria-label={t("File name")}
                  title={t(
                    "Each photo's new name, without its extension. {name} keeps the card's name as it is. A RAW and its JPEG get one name. Tokens such as {yyyy}, {mon}, {day}, {model} and {seq} are filled from each photo's metadata.",
                  )}
                />
                <Select
                  value=""
                  onChange={addToken}
                  groups={tokenGroups}
                  placeholder={t("Add a token…")}
                  disabled={copying}
                  ariaLabel={t("Add a token to the file name")}
                />
              </Stack>
            </Field>
            <Field label={t("Start number")}>
              <Row gap={12} align="center">
                <NumberInput
                  value={options.seqStart}
                  onChange={(v) => session.setOption("seqStart", Math.max(0, Math.round(v)))}
                  min={0}
                  disabled={copying}
                  aria-label={t("Start number")}
                  title={t("What {seq} and {letter} count from (1 is a)")}
                />
                <Toggle
                  checked={options.continueNumbering}
                  onChange={(v) => session.setOption("continueNumbering", v)}
                  label={t("Continue")}
                  ariaLabel={t("Continue numbering")}
                  disabled={copying}
                  title={t("After an ingest, the start number moves on past the numbers it used")}
                />
              </Row>
            </Field>
            {first && firstName && (
              <Text tone="muted" title={t("Where the first photo will go: {path}", { path: [first.folder, firstName].filter(Boolean).join("/") })}>
                {first.folder && <Text tone="muted" truncate>{first.folder}/</Text>}
                <Text tone="muted" truncate>{firstName}</Text>
              </Text>
            )}
          </Stack>
        </Section>

        <Section title={t("Backup")}>
          <Row gap={6} wrap>
            <div style={{ flex: "1 1 80px", minWidth: 0 }}>
              {options.backupName ? (
                <Text truncate title={options.backupName}>
                  {options.backupName}
                </Text>
              ) : (
                <Text tone="muted">{t("None")}</Text>
              )}
            </div>
            <Row gap={6}>
              <Button variant="secondary" size="sm" disabled={copying} onClick={() => void session.chooseBackup()} title={t("A second folder, on another drive, that gets a copy of every file as it is copied")}>
                {options.backupName ? t("Change…") : t("Choose…")}
              </Button>
              {options.backupName && (
                <Button variant="ghost" size="sm" disabled={copying} onClick={() => void session.clearBackup()}>
                  {t("Remove")}
                </Button>
              )}
            </Row>
          </Row>
        </Section>

        <Section title={t("Options")}>
          <Stack gap={6}>
            <Toggle
              checked={options.verify}
              onChange={(v) => session.setOption("verify", v)}
              label={t("Verify copies")}
              disabled={copying}
              title={t("Read every copy back and compare it with the card. Slower.")}
            />
            <Toggle
              checked={options.skipIngested}
              onChange={(v) => session.setOption("skipIngested", v)}
              label={t("Skip files already copied")}
              disabled={copying}
              title={t("Files copied off a card before are left out, so putting a card in again copies only what is new")}
            />
            <Toggle
              checked={options.offerOnInsert}
              onChange={(v) => session.setOption("offerOnInsert", v)}
              label={t("Offer new cards")}
              disabled={copying}
              title={t("When a card is put in, make it the source and say so")}
            />
            <div>
              <Button
                variant="secondary"
                size="sm"
                disabled={busy || session.ingestedCount() === 0}
                onClick={() => session.forgetIngested()}
                title={t("Forget which files were copied before, so they can be copied again")}
              >
                {t("Forget copied files")}
              </Button>
            </div>
          </Stack>
        </Section>

        <Stack gap={6}>
          <Button variant="primary" full disabled={busy || files === 0} onClick={() => void session.start()}>
            {files > 0 ? t("Copy {count} files", { count: files }) : t("Copy")}
          </Button>
          {copying && (
            <div>
              <Button variant="secondary" size="sm" disabled={stopping} onClick={() => session.cancel()} title={t("Stop after the photo being copied")}>
                {t("Stop")}
              </Button>
            </div>
          )}
          {copy && <ProgressBar value={copy.bytesTotal > 0 ? copy.bytesDone / copy.bytesTotal : 0} label={t("Copying")} />}
          {copy && (
            <Text tone="muted">
              {t("{done} of {count} files, {bytesDone} of {bytesTotal}", {
                done: copy.filesDone.toLocaleString(),
                count: copy.filesTotal,
                bytesDone: formatBytes(copy.bytesDone),
                bytesTotal: formatBytes(copy.bytesTotal),
              })}
            </Text>
          )}
          {status && <Text>{status}</Text>}
          {failures.length > 0 && (
            <Stack gap={6}>
              {failures.slice(0, 20).map((f, i) => (
                <Text key={`${f.name}-${i}`} tone="secondary">
                  {t("{name}: {reason}", { name: f.name, reason: f.reason })}
                </Text>
              ))}
              {failures.length > 20 && <Text tone="secondary">{t("and {count} more", { count: (failures.length - 20).toLocaleString() })}</Text>}
            </Stack>
          )}
        </Stack>

        <WatchSection session={session} />
      </Stack>
    </div>
  );
}
