// A folder tree in memory behind the File System Access handle shapes the
// extension uses: a card to list and read, a backup folder to write.

export interface FakeDir {
  handle: FileSystemDirectoryHandle;
  /** Every file under the folder, "a/b.jpg" → its bytes. */
  files(): Map<string, Uint8Array>;
  /** Bytes read from each file, by path. */
  reads: Map<string, number>;
}

type Node = { kind: "file"; data: Uint8Array; modified: number } | { kind: "directory"; children: Map<string, Node> };

function notFound(name: string): DOMException {
  return new DOMException(`${name} not found`, "NotFoundError");
}

export function fakeDir(name: string, contents: Record<string, Uint8Array | number> = {}): FakeDir {
  const root: Node = { kind: "directory", children: new Map() };
  const reads = new Map<string, number>();
  for (const [path, content] of Object.entries(contents)) {
    const parts = path.split("/");
    let dir = root;
    for (const part of parts.slice(0, -1)) {
      let next = dir.children.get(part);
      if (!next) dir.children.set(part, (next = { kind: "directory", children: new Map() }));
      if (next.kind !== "directory") throw new Error(`${part} is a file`);
      dir = next;
    }
    const data = typeof content === "number" ? new Uint8Array(content).map((_, i) => (i * 7 + path.length) & 255) : content;
    dir.children.set(parts[parts.length - 1], { kind: "file", data, modified: 1_700_000_000_000 });
  }

  const fileHandle = (node: Extract<Node, { kind: "file" }>, fileName: string, path: string): FileSystemFileHandle =>
    ({
      kind: "file",
      name: fileName,
      async getFile() {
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

  return { handle: dirHandle(root, name, ""), files, reads };
}
