import type { Folder } from "../engine/parse";

/** What an export is made of. Its photos can stay where they are. */
const WANTED = /\.(txt|csv|json|html?|zip|db)$|-wal$/i;

async function unfold(folder: FileSystemDirectoryEntry): Promise<Folder> {
  const files: Folder["files"] = [];
  const walk = async (directory: FileSystemDirectoryEntry) => {
    const reader = directory.createReader();
    for (;;) {
      // It hands them out a hundred at a time, until there are none left.
      const batch = await new Promise<FileSystemEntry[]>((done, fail) => reader.readEntries(done, fail));
      if (!batch.length) return;
      for (const entry of batch) {
        if (entry.isDirectory) await walk(entry as FileSystemDirectoryEntry);
        else if (WANTED.test(entry.name)) {
          files.push({ path: entry.fullPath.slice(1), file: await new Promise<File>((done, fail) => (entry as FileSystemFileEntry).file(done, fail)) });
        }
      }
    }
  };
  await walk(folder);
  return { name: folder.name, files };
}

/** The files that were dropped, and the folders with everything in them. The browser lets go of them as soon as the event is over, so call this right away. */
export function dropped(data: DataTransfer): Promise<(File | Folder)[]> {
  const items = [...data.items].flatMap((item): (File | Promise<Folder>)[] => {
    const entry = item.kind === "file" ? (item.webkitGetAsEntry?.() ?? null) : null;
    const file = item.getAsFile();
    return entry?.isDirectory ? [unfold(entry as FileSystemDirectoryEntry)] : file ? [file] : [];
  });
  return Promise.all(items);
}
