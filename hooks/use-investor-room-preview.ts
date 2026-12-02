"use client";

import { toast } from "sonner";

import { useInvestorRoomPreview } from "@/hooks/use-investor-room";

/**
 * Opens a version of the room in a new tab, as investors would see it, with
 * a short-lived preview link: never counted, never notified.
 *
 * The tab is opened at the click (a popup blocker allows that) and pointed at
 * the preview once the link exists.
 */
export function usePreviewOpener() {
  const preview = useInvestorRoomPreview();

  const openPreview = (versionId?: string) => {
    const tab = window.open("about:blank", "_blank");
    preview.mutate(versionId, {
      onSuccess: ({ url }) => {
        if (tab) {
          tab.opener = null;
          tab.location.href = url;
        } else {
          window.open(url, "_blank", "noopener,noreferrer");
        }
        toast.success("Preview opened. It isn't counted as a visit and nobody is notified.");
      },
      onError: () => tab?.close(),
    });
  };

  return { openPreview, previewing: preview.isPending };
}
