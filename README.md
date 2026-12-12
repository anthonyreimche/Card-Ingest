# Card Ingest

Copies photos off a memory card into the open project. Each photo lands in the Library grid as soon as it is copied, so you can rate, label and tag the first shots while the rest are still coming off the card.

## Using it

Open the **Card Ingest** panel in the Library and put a card in. The card becomes the source on its own, and a notice says so. Cards are found by their DCIM folder, the folder every camera writes into. To copy from a folder instead, such as a card reader that shows up as something else or photos already on a drive, press **Choose folder…**.

The panel reads each photo's metadata first, which takes a few seconds for a full card, and then says how many files there are to copy and where the first one will go. Press **Copy** to start, and **Stop** to finish after the photo being copied.

- **Project folder** is the folder in the project each photo goes to, filled from its capture date: `{yyyy}/{yyyy}-{mon}-{day}` puts a photo taken on 30 June 2026 in `2026/2026-06-30`. Leave it empty to copy into the project's own folder. While a session from the **Sessions** extension is open, it goes inside the session's Capture folder: `Capture/2026/2026-06-30`.
- **File name** is each photo's new name, without its extension. `{name}` keeps the card's name as it is, so Nikon's `_DSC3615` stays `_DSC3615`; `{date}_{seq}` gives `20260630_001`. **Add a token** lists every token: the capture date and time to the subsecond, the camera, lens, ISO, aperture, shutter and focal length, the card folder, and a sequence number or letter. It puts the token where the cursor is in **File name**, with an underscore between it and the text beside it; **Preferences ▸ Extensions ▸ Card Ingest** sets that separator. A RAW and the JPEG the camera wrote beside it get one name.
- **Start number** is what `{seq}` counts from, and `{letter}` counts with it: 1 is `a`, 27 is `aa`. With **Continue** on, the next ingest carries on where this one stopped. An ingest whose folder and name use no `{seq}` or `{letter}` leaves it as it is.
- **Backup** copies every file to a second folder as it goes, ideally on another drive, under the same folders and names as in the project. The card is read once for both copies. A file already in the backup folder is never overwritten; it is listed as not backed up instead. It is still in the project, so the next **Copy** doesn't bring it in again.
- **Verify copies** reads every copy back and compares it with what came off the card. It is slower, and a copy that differs is listed.
- **Skip files already copied** leaves out files this extension copied off a card before, so putting the same card in again copies only the new shots. **Forget copied files** clears that record.
- **Offer new cards** makes a card put in while Safelight runs the source, with a notice. A card put in during a copy is offered when the copy ends. Nothing is copied until you press **Copy**.

A name already in the project folder gets a number (`DSC_0001-2.NEF`), so photos from two cards that number their files the same both arrive, and the panel shows the first photo under the name it will get. The card itself is only read: nothing on it is changed, moved or erased.

## Languages

From 1.2.0, on Safelight 3.2.11 or newer, the panel, its notices and Preferences ▸ Card Ingest follow Safelight's language: English, French, German, Simplified Chinese and Traditional Chinese. The translations are in `locales/`, keyed by the English text. The token names in **Add a token** come from Safelight and read as it gives them.

## Install and develop

```bash
npm install
npm run check    # typecheck, build, then test
```

Needs Safelight 3.2.11 (`api.i18n`, `api.library.readMetadata`, `onMemoryCards`, `isSupportedName`, `importFiles` with `unique`, `api.naming`, `api.project.holds`, and the UI kit's `Text` and Toggle `title` and `disabled`). Install **Developer Tools** from the Extensions store to load it from this folder; Safelight reads `dist/index.js`. The tests read core's naming code from a Safelight checkout beside this folder (`../SafeLight`).

GPL-3.0-or-later.
