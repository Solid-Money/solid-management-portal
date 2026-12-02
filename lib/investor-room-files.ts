import { unzipSync } from "fflate";

import {
  earlySkipReason,
  formatBytes,
  isJunkPath,
  type PickedFile,
  type PreparedUpload,
} from "@/lib/investor-room";
import type { InvestorRoomLimits } from "@/types/investor-room";

/**
 * Reading the page to upload, in the browser: the zip it is shared as, or
 * the folder it unzips to. Nothing is sent anywhere here.
 */

export interface ReadFiles {
  files: PickedFile[];
  /** Left out before being unpacked: their type or size rules them out. */
  skipped: PreparedUpload["skipped"];
}

/**
 * The files in a zip, unpacked in memory. The zip's own directory is read
 * first: a file of a type the room doesn't serve, one over the size limit, or
 * one past the total or the file count is never decompressed (a small zip can
 * declare gigabytes), and is listed instead.
 */
export async function readZip(file: File, limits: InvestorRoomLimits): Promise<ReadFiles> {
  const skipped: ReadFiles["skipped"] = [];
  let budget = 0;
  let accepted = 0;
  const entries = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (entry) => {
      if (entry.name.endsWith("/") || isJunkPath(entry.name)) return false;
      const reason = earlySkipReason(entry.name, entry.originalSize, limits);
      if (reason) {
        skipped.push({ path: entry.name, reason });
        return false;
      }
      if (budget + entry.originalSize > limits.maxTotalBytes) {
        skipped.push({ path: entry.name, reason: `past the ${formatBytes(limits.maxTotalBytes)} total` });
        return false;
      }
      // One over the limit is kept, so the upload says how many there are and stops.
      if (accepted > limits.maxFiles) {
        skipped.push({ path: entry.name, reason: `past ${limits.maxFiles} files` });
        return false;
      }
      budget += entry.originalSize;
      accepted += 1;
      return true;
    },
  });
  return {
    files: Object.entries(entries).map(([path, bytes]) => ({
      path,
      size: bytes.length,
      read: () => Promise.resolve(new Blob([new Uint8Array(bytes)])),
    })),
    skipped,
  };
}

/** The files of a folder picked with `webkitdirectory`, by their path inside it. */
export function readFolder(files: FileList | File[]): ReadFiles {
  return {
    files: Array.from(files).map((file) => ({
      path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
      size: file.size,
      read: () => Promise.resolve(file),
    })),
    skipped: [],
  };
}
