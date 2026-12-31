// Card Ingest, a Safelight extension (GPL-3.0-or-later).
//
// Several Safelight windows run this extension at once (the Library or Develop
// popped out). One of them watches the folder; another takes over when it closes.

const LOCK = "card-ingest.watch";

export async function alone(work: () => Promise<void>, signal: AbortSignal): Promise<void> {
  await navigator.locks.request(LOCK, { signal }, work);
}
