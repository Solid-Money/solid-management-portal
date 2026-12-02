import { unzipSync } from "fflate";

import {
  earlySkipReason,
  formatBytes,
  isHiddenPath,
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
  /** Left out before being unpacked: their type or size, or the room's limits, rule them out. */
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
      // Never uploaded, so never counted against the limits (it would crowd out
      // a file that is part of the page).
      if (isHiddenPath(entry.name)) {
        skipped.push({ path: entry.name, reason: "hidden file" });
        return false;
      }
      const reason = earlySkipReason(entry.name, entry.originalSize, limits);
      if (reason) {
        skipped.push({ path: entry.name, reason });
        return false;
      }
      // Past the room's limits: not unpacked, and the upload is refused (`over`).
      if (budget + entry.originalSize > limits.maxTotalBytes) {
        skipped.push({
          path: entry.name,
          reason: `past the ${formatBytes(limits.maxTotalBytes)} total`,
          over: { limit: "total", size: entry.originalSize },
        });
        return false;
      }
      if (accepted >= limits.maxFiles) {
        skipped.push({
          path: entry.name,
          reason: `past ${limits.maxFiles} files`,
          over: { limit: "count", size: entry.originalSize },
        });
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
