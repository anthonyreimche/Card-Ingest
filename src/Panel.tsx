// Card Ingest, a Safelight extension (GPL-3.0-or-later).
//
// The Ingest panel: where the photos come from, where and under what names they
// go, the backup, and the run.

import { api, React } from "./rt";
import type { PlannedShot } from "./plan";
import type { Session } from "./session";

const FOLDER_VALUE = "folder";

function formatBytes(bytes: number): string {
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`;
  if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(0)} MB`;
  return `${Math.max(1, Math.round(bytes / 1e3))} KB`;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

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

const TOKENS_TIP = "Tokens such as {yyyy}, {mon}, {day}, {model} and {seq} are filled from each photo's metadata.";

export function IngestPanel({ session }: { session: Session }) {
  const { Button, Select, TextInput, NumberInput, Toggle, Field, Section, ProgressBar, Row, Stack, tokens } = api.ui;
  const { options, cards, source, phase, read, shots, copy, status, failures, unreadable, ledgerVersion } = session.store();
  const plan = React.useMemo(() => session.plan(), [session, shots, options, ledgerVersion]);
  const { files, bytes, skipped } = totals(plan);
  const first = plan.find((p) => p.files.length > 0);
  const busy = phase !== "idle";

  const sourceOptions = [
    ...cards.map((c) => ({ value: c.id, label: `Card ${c.name}` })),
    ...(source?.kind === "folder" ? [{ value: FOLDER_VALUE, label: source.name }] : []),
  ];
  const sourceValue = source?.kind === "card" ? source.id : source ? FOLDER_VALUE : "";
  const tokenGroups = api.naming.tokens.map((g) => ({
    title: g.group,
    items: g.tokens.map((t) => ({ value: t.insert, label: `${t.label} (${t.sample})` })),
  }));
  const muted = { color: tokens.textMuted, fontSize: 11 } as const;
  const oneLine = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } as const;

  let summary = "";
  if (!source) summary = cards.length === 0 ? "Put a memory card in, or choose a folder." : "";
  else if (phase === "reading") summary = read ? `Reading ${read.done.toLocaleString()} of ${read.total.toLocaleString()}…` : "Looking for photos…";
  else if (shots && shots.length === 0) summary = `No photos on ${source.name}.`;
  else if (shots) {
    summary = files > 0 ? `${plural(files, "file")} to copy, ${formatBytes(bytes)}` : "Everything here has been copied already.";
    if (skipped > 0 && files > 0) summary += ` · ${skipped.toLocaleString()} already copied`;
    if (unreadable > 0) summary += ` · ${plural(unreadable, "file")} couldn't be read`;
  }

  return (
    <div style={{ padding: 12 }}>
      <Stack gap={12}>
        <Section
          title="Source"
          right={
            <Button variant="ghost" size="sm" disabled={!source || busy} onClick={() => session.rescan()} title="Look at the source again">
              Rescan
            </Button>
          }
        >
          <Stack gap={6}>
            <Row gap={6}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <Select
                  value={sourceValue}
                  onChange={(id) => id !== FOLDER_VALUE && session.chooseCard(id)}
                  options={sourceOptions}
                  placeholder="No card"
                  disabled={phase === "copying" || sourceOptions.length === 0}
                  ariaLabel="Source"
                />
              </div>
              <Button variant="secondary" size="sm" disabled={phase === "copying"} onClick={() => void session.chooseFolder()} title="Copy from a folder instead of a card">
                Choose folder…
              </Button>
            </Row>
            {phase === "reading" && <ProgressBar value={read && read.total > 0 ? read.done / read.total : 0} label="Reading the card" />}
            {summary && <div style={muted}>{summary}</div>}
          </Stack>
        </Section>

        <Section title="Destination">
          <Stack gap={8}>
            <Field label="Project folder">
              <TextInput
                value={options.folderTemplate}
                onChange={(v) => session.setOption("folderTemplate", v)}
                disabled={phase === "copying"}
                aria-label="Project folder"
                title={`The folder in the project each photo goes to, "/" between folders. Empty for the project's own folder. ${TOKENS_TIP}`}
              />
            </Field>
            <Field label="File name">
              <Stack gap={4}>
                <TextInput
                  value={options.nameTemplate}
                  onChange={(v) => session.setOption("nameTemplate", v)}
                  disabled={phase === "copying"}
                  aria-label="File name"
                  title={`Each photo's new name, without its extension. {name} keeps the card's name. A RAW and its JPEG get one name. ${TOKENS_TIP}`}
                />
                <Select
                  value=""
                  onChange={(token) => session.setOption("nameTemplate", `${options.nameTemplate}${token}`)}
                  groups={tokenGroups}
                  placeholder="Add a token…"
                  disabled={phase === "copying"}
                  ariaLabel="Add a token to the file name"
                />
              </Stack>
            </Field>
            <Field label="Start number">
              <Row gap={12} align="center">
                <NumberInput
                  value={options.seqStart}
                  onChange={(v) => session.setOption("seqStart", Math.max(0, Math.round(v)))}
                  min={0}
                  disabled={phase === "copying"}
                  aria-label="Start number"
                  title="What {seq} counts from"
                />
                <span title="After an ingest, the start number moves on past the numbers it used">
                  <Toggle
                    checked={options.continueNumbering}
                    onChange={(v) => session.setOption("continueNumbering", v)}
                    label="Continue"
                    ariaLabel="Continue numbering"
                  />
                </span>
              </Row>
            </Field>
            {first && (
              <div style={muted} title={`Where the first photo will go: ${[first.folder, first.files[0].name].filter(Boolean).join("/")}`}>
                {first.folder && <div style={oneLine}>{first.folder}/</div>}
                <div style={oneLine}>{first.files[0].name}</div>
              </div>
            )}
          </Stack>
        </Section>

        <Section title="Backup">
          <Row gap={6}>
            <div style={{ ...oneLine, flex: 1, minWidth: 0, fontSize: 12, color: tokens.textPrimary }} title={options.backupName ?? undefined}>
              {options.backupName ?? <span style={muted}>None</span>}
            </div>
            <Button variant="secondary" size="sm" disabled={phase === "copying"} onClick={() => void session.chooseBackup()} title="A second folder, on another drive, that gets a copy of every file as it is copied">
              {options.backupName ? "Change…" : "Choose…"}
            </Button>
            {options.backupName && (
              <Button variant="ghost" size="sm" disabled={phase === "copying"} onClick={() => void session.clearBackup()}>
                Remove
              </Button>
            )}
          </Row>
        </Section>

        <Section title="Options">
          <Stack gap={6}>
            <span title="Read every copy back and compare it with the card. Slower.">
              <Toggle checked={options.verify} onChange={(v) => session.setOption("verify", v)} label="Verify copies" />
            </span>
            <span title="Files copied off a card before are left out, so putting a card in again copies only what is new">
              <Toggle checked={options.skipIngested} onChange={(v) => session.setOption("skipIngested", v)} label="Skip files already copied" />
            </span>
            <span title="When a card is put in, make it the source and say so">
              <Toggle checked={options.offerOnInsert} onChange={(v) => session.setOption("offerOnInsert", v)} label="Offer when a card is put in" />
            </span>
            <div>
              <Button
                variant="ghost"
                size="sm"
                disabled={busy || session.ingestedCount() === 0}
                onClick={() => session.forgetIngested()}
                title="Forget which files were copied before, so they can be copied again"
              >
                Forget copied files
              </Button>
            </div>
          </Stack>
        </Section>

        <Stack gap={6}>
          {phase === "copying" ? (
            <Button variant="secondary" full onClick={() => session.cancel()} title="Stop after the photo being copied">
              Stop
            </Button>
          ) : (
            <Button variant="primary" full disabled={busy || files === 0} onClick={() => void session.start()}>
              {files > 0 ? `Copy ${plural(files, "file")}` : "Copy"}
            </Button>
          )}
          {copy && <ProgressBar value={copy.bytesTotal > 0 ? copy.bytesDone / copy.bytesTotal : 0} label="Copying" />}
          {copy && (
            <div style={muted}>
              {copy.filesDone.toLocaleString()} of {plural(copy.filesTotal, "file")}, {formatBytes(copy.bytesDone)} of {formatBytes(copy.bytesTotal)}
            </div>
          )}
          {status && <div style={{ fontSize: 11 }}>{status}</div>}
          {failures.length > 0 && (
            <ul style={{ margin: 0, paddingLeft: 16, fontSize: 11, color: tokens.textSecondary }}>
              {failures.slice(0, 20).map((f, i) => (
                <li key={`${f.name}-${i}`}>
                  {f.name}: {f.reason}
                </li>
              ))}
              {failures.length > 20 && <li>and {(failures.length - 20).toLocaleString()} more</li>}
            </ul>
          )}
        </Stack>
      </Stack>
    </div>
  );
}
