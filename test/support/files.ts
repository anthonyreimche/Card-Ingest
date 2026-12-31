// Small files in the shapes the watched folder tells whole from cut off.

/** A JPEG with a thumbnail of its own inside its first segment, `size` bytes
 *  long, `fill` telling one from another. */
export function jpeg(size = 400, fill = 1): Uint8Array {
  const out = new Uint8Array(size).fill(fill);
  const thumb = [0xff, 0xd8, 0xff, 0xda, 0, 2, 9, 9, 0xff, 0xd9];
  out.set([0xff, 0xd8, 0xff, 0xe1, 0, 2 + thumb.length, ...thumb, 0xff, 0xda, 0, 4, 0, 0]);
  out.set([0xff, 0xd9], size - 2);
  return out;
}

/** A little-endian TIFF RAW: a first directory holding one strip and pointing at
 *  a second, whose strip is the rest of the file. */
export function nef(size = 800, fill = 2): Uint8Array {
  const out = new Uint8Array(size).fill(fill);
  const view = new DataView(out.buffer);
  const entry = (at: number, tag: number, value: number) => {
    view.setUint16(at, tag, true);
    view.setUint16(at + 2, 4, true);
    view.setUint32(at + 4, 1, true);
    view.setUint32(at + 8, value, true);
  };
  out.set([0x49, 0x49]);
  view.setUint16(2, 42, true);
  view.setUint32(4, 8, true);
  view.setUint16(8, 3, true);
  entry(10, 273, 100);
  entry(22, 279, 20);
  entry(34, 330, 60);
  view.setUint32(46, 0, true);
  view.setUint16(60, 2, true);
  entry(62, 273, 120);
  entry(74, 279, size - 120);
  view.setUint32(86, 0, true);
  return out;
}

/** A CR3's outer boxes: a header and one box of data to the end. */
export function cr3(size = 600): Uint8Array {
  const out = new Uint8Array(size).fill(3);
  const view = new DataView(out.buffer);
  const box = (at: number, length: number, type: string) => {
    view.setUint32(at, length);
    for (let i = 0; i < 4; i++) out[at + 4 + i] = type.charCodeAt(i);
  };
  box(0, 24, "ftyp");
  box(24, size - 24, "mdat");
  return out;
}

export function raf(size = 600): Uint8Array {
  const out = new Uint8Array(size).fill(4);
  const view = new DataView(out.buffer);
  for (const [i, c] of [..."FUJIFILMCCD-RAW"].entries()) out[i] = c.charCodeAt(0);
  for (const [at, offset, length] of [[84, 120, 80], [92, 200, 20], [100, 220, size - 220]]) {
    view.setUint32(at, offset);
    view.setUint32(at + 4, length);
  }
  return out;
}

/** `bytes` as a program that makes room first leaves it: full size, the part
 *  past `written` still zeros. */
export function madeRoomFor(bytes: Uint8Array, written: number): Uint8Array {
  const out = new Uint8Array(bytes.length);
  out.set(bytes.subarray(0, written));
  return out;
}
