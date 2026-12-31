// A folder tree in memory behind the File System Access handle shapes the
// extension uses: a card to list and read, a backup folder to write.

export interface FakeDir {
  handle: FileSystemDirectoryHandle;
  /** Every file under the folder, "a/b.jpg" → its bytes. */
  files(): Map<string, Uint8Array>;
  /** Bytes read from each file, by path. */
  reads: Map<string, number>;
  /** Write a file as another program would: `bytes` whole, at time `modified`. */
  write(path: string, bytes: Uint8Array, modified?: number): void;
  remove(path: string): void;
  /** While true the folder can't be listed: its share has gone. */
  gone: boolean;
  /** Files another program keeps to itself: they can't be asked about or read. */
  held: Set<string>;
}

/** What api.project.fileInfo answers for a fake folder, reading nothing. */
export const FILE_INFO = Symbol("fileInfo");

type Node = { kind: "file"; data: Uint8Array; modified: number } | { kind: "directory"; children: Map<string, Node> };

function notFound(name: string): DOMException {
  return new DOMException(`${name} not found`, "NotFoundError");
}

export function fakeDir(name: string, contents: Record<string, Uint8Array | number> = {}): FakeDir {
  const root: Node = { kind: "directory", children: new Map() };
  const reads = new Map<string, number>();
  const held = new Set<string>();
  let gone = false;
  const put = (path: string, data: Uint8Array, modified: number) => {
    const parts = path.split("/");
    let dir = root;
    for (const part of parts.slice(0, -1)) {
      let next = dir.children.get(part);
      if (!next) dir.children.set(part, (next = { kind: "directory", children: new Map() }));
      if (next.kind !== "directory") throw new Error(`${part} is a file`);
      dir = next;
    }
    dir.children.set(parts[parts.length - 1], { kind: "file", data, modified });
  };
  for (const [path, content] of Object.entries(contents)) {
    put(path, typeof content === "number" ? new Uint8Array(content).map((_, i) => (i * 7 + path.length) & 255) : content, 1_700_000_000_000);
  }

  const fileHandle = (node: Extract<Node, { kind: "file" }>, fileName: string, path: string): FileSystemFileHandle =>
    ({
      kind: "file",
      name: fileName,
      async getFile() {
        if (held.has(path)) throw new Error("EBUSY");
        reads.set(path, (reads.get(path) ?? 0) + node.data.length);
        return new File([node.data.slice()], fileName, { lastModified: node.modified });
      },
      async createWritable() {
        const parts: BlobPart[] = [];
        return {
          async write(chunk: BlobPart) {
            parts.push(chunk);
          },
          async close() {
            node.data = new Uint8Array(await new Blob(parts).arrayBuffer());
          },
        };
      },
    }) as unknown as FileSystemFileHandle;

  const dirHandle = (node: Extract<Node, { kind: "directory" }>, dirName: string, path: string): FileSystemDirectoryHandle =>
    ({
      kind: "directory",
      name: dirName,
      [FILE_INFO](child: string) {
        if (held.has(path ? `${path}/${child}` : child)) throw new Error("EBUSY");
        const entry = node.children.get(child);
        return entry?.kind === "file" ? { size: entry.data.length, modified: entry.modified } : null;
      },
      async getDirectoryHandle(child: string, opts?: { create?: boolean }) {
        let next = node.children.get(child);
        if (!next) {
          if (!opts?.create) throw notFound(child);
          node.children.set(child, (next = { kind: "directory", children: new Map() }));
        }
        if (next.kind !== "directory") throw new TypeError(`${child} is a file`);
        return dirHandle(next, child, path ? `${path}/${child}` : child);
      },
      async getFileHandle(child: string, opts?: { create?: boolean }) {
        let next = node.children.get(child);
        if (!next) {
          if (!opts?.create) throw notFound(child);
          node.children.set(child, (next = { kind: "file", data: new Uint8Array(), modified: Date.now() }));
        }
        if (next.kind !== "file") throw new TypeError(`${child} is a folder`);
        return fileHandle(next, child, path ? `${path}/${child}` : child);
      },
      async *keys() {
        yield* node.children.keys();
      },
      async *values() {
        if (gone) throw new Error("ENOENT");
        for (const [child, entry] of node.children) {
          const at = path ? `${path}/${child}` : child;
          yield entry.kind === "file" ? fileHandle(entry, child, at) : dirHandle(entry, child, at);
        }
      },
    }) as unknown as FileSystemDirectoryHandle;

  const files = () => {
    const out = new Map<string, Uint8Array>();
    const walk = (node: Node, at: string) => {
      if (node.kind === "file") out.set(at, node.data);
      else for (const [child, entry] of node.children) walk(entry, at ? `${at}/${child}` : child);
    };
    walk(root, "");
    return out;
  };

  return {
    handle: dirHandle(root, name, ""),
    files,
    reads,
    held,
    write: (path, bytes, modified = 1_700_000_001_000) => put(path, bytes, modified),
    remove(path) {
      const parts = path.split("/");
      let dir: Node | undefined = root;
      for (const part of parts.slice(0, -1)) dir = dir?.kind === "directory" ? dir.children.get(part) : undefined;
      if (dir?.kind === "directory") dir.children.delete(parts[parts.length - 1]);
    },
    get gone() {
      return gone;
    },
    set gone(value) {
      gone = value;
    },
  };
}
