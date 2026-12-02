import { unzipSync } from "fflate";

import type { PickedFile } from "@/lib/investor-room";

/**
 * Reading the page to upload, in the browser: the zip it is shared as, or
 * the folder it unzips to. Nothing is sent anywhere here.
 */

/** The files in a zip. Unpacked in memory (the room's limit is a few hundred MB at most). */
export async function readZip(file: File): Promise<PickedFile[]> {
  const entries = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (entry) => !entry.name.endsWith("/"),
  });
  return Object.entries(entries).map(([path, bytes]) => ({
    path,
    size: bytes.length,
    read: () => Promise.resolve(new Blob([new Uint8Array(bytes)])),
  }));
}

/** The files of a folder picked with `webkitdirectory`, by their path inside it. */
export function readFolder(files: FileList | File[]): PickedFile[] {
  return Array.from(files).map((file) => ({
    path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
    size: file.size,
    read: () => Promise.resolve(file),
  }));
}
