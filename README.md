# Card Ingest

Copies photos off a memory card into the open project. Each photo lands in the Library grid as soon as it is copied, so you can rate, label and tag the first shots while the rest are still coming off the card.

## Using it

Open the **Card Ingest** panel in the Library and put a card in. The card becomes the source on its own, and a notice says so. Cards are found by their DCIM folder, the folder every camera writes into. To copy from a folder instead, such as a card reader that shows up as something else or photos already on a drive, press **Choose folder…**.

The panel reads each photo's metadata first, which takes a few seconds for a full card, and then says how many files there are to copy and where the first one will go. Press **Copy** to start, and **Stop** to finish after the photo being copied.

![Eight photos are copied from a folder and appear in the grid one after another.](media/clip-copy.webp)

- **Project folder** is the folder in the project each photo goes to, filled from its capture date: `{yyyy}/{yyyy}-{mon}-{day}` puts a photo taken on 30 June 2026 in `2026/2026-06-30`. Leave it empty to copy into the project's own folder. While a session from the **Sessions** extension is open, it goes inside the session's Capture folder: `Capture/2026/2026-06-30`.
- **File name** is each photo's new name, without its extension. `{name}` keeps the card's name as it is, so Nikon's `_DSC3615` stays `_DSC3615`; `{date}_{seq}` gives `20260630_001`. **Add a token** lists every token: the capture date and time to the subsecond, the camera, lens, ISO, aperture, shutter and focal length, the card folder, and a sequence number or letter. It puts the token where the cursor is in **File name**, with an underscore between it and the text beside it; **Preferences ▸ Extensions ▸ Card Ingest** sets that separator. A RAW and the JPEG the camera wrote beside it get one name.
- **Start number** is what `{seq}` counts from, and `{letter}` counts with it: 1 is `a`, 27 is `aa`. With **Continue** on, the next ingest carries on where this one stopped. An ingest whose folder and name use no `{seq}` or `{letter}` leaves it as it is.
- **Backup** copies every file to a second folder as it goes, ideally on another drive, under the same folders and names as in the project. The card is read once for both copies. A file already in the backup folder is never overwritten; it is listed as not backed up instead. It is still in the project, so the next **Copy** doesn't bring it in again.
- **Verify copies** reads every copy back and compares it with what came off the card. It is slower, and a copy that differs is listed.
- **Skip files already copied** leaves out files this extension copied off a card before, so putting the same card in again copies only the new shots. **Forget copied files** clears that record.
- **Offer new cards** makes a card put in while Safelight runs the source, with a notice. A card put in during a copy is offered when the copy ends. Nothing is copied until you press **Copy**.

A name already in the project folder gets a number (`DSC_0001-2.NEF`), so photos from two cards that number their files the same both arrive, and the panel shows the first photo under the name it will get. The card itself is only read: nothing on it is changed, moved or erased.

## Bringing photos in as you shoot

The panel's **Watched folder** section copies each photo that lands in a folder into the open project, seconds after it arrives. The folder is any one that something else fills: your camera maker's transfer or remote app, Wi-Fi transfer from the camera, or a folder a sync program keeps. It needs no camera support of its own, so it works with any make.

1. Press **Pick folder…** and choose the folder your photos arrive in. It has to be outside the project.
2. Set the destination, backup and options above, which it shares with card copies. While a session from the **Sessions** extension is open, photos go into its Capture folder.
3. Press **Start watching**.

- **Edit for new photos** is what each photo starts with: **None**, the **Previous shot's edit** as it stands when the next one arrives, or one of your presets. The previous shot's edit leaves out its crop and retouching, and its white balance if you left that as shot. A RAW follows the RAW before it and a JPEG the JPEG.
- **Show the newest shot** opens each shot as it arrives, on the canvas in Develop or selected in the Library. A burst shows its last shot, and a drag you're in the middle of finishes first.
- **Include photos already there** also copies what is in the folder when you start. Photos copied before are skipped, unless you turn off **Skip files already copied**.

A photo is copied once its file has stopped growing and has all its parts, so a half-sent one waits, and is counted under **still arriving** until the rest comes. The few formats that don't say where they end, such as Panasonic's RW2 and Olympus's ORF, are given ten seconds without a change instead. If one never does, it stays out of the project; **Choose folder…** under Source copies it as it is. A RAW and its JPEG get one name whichever comes first, and a name the camera uses twice gets a number.

Watching belongs to the project you started it in. It pauses while another project is open or the folder is away (an unplugged drive, a lost network share), and catches up when they are back. It also carries on by itself after Safelight is closed and opened again. The watched folder is only read: nothing in it is changed, moved or erased.

Other extensions can follow it through the shared variable `card-ingest.watch`: `{ state, landed, last, arriving, problems }`, with `state` one of `off`, `watching`, `elsewhere`, `project-away` and `away`.

## Languages

From 1.2.0, on Safelight 3.2.11 or newer, the panel, its notices and Preferences ▸ Card Ingest follow Safelight's language: English, French, German, Simplified Chinese and Traditional Chinese. The translations are in `locales/`, keyed by the English text. The token names in **Add a token** come from Safelight and read as it gives them.

## Install and develop

```bash
npm install
npm run check    # typecheck, build, then test
```

Needs Safelight 3.3.1 (`api.project.fileInfo`, `openKeptDirectory` with `toRead`, `api.i18n`, `api.library.readMetadata`, `onMemoryCards`, `isSupportedName`, `importFiles` with `unique`, `api.naming`, `api.project.holds`, and the UI kit's `Text` and Toggle `title` and `disabled`). Install **Developer Tools** from the Extensions store to load it from this folder; Safelight reads `dist/index.js`. The tests read core's naming code from a Safelight checkout beside this folder (`../SafeLight`).

GPL-3.0-or-later.
