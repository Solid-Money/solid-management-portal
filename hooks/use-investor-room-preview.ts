"use client";

import { toast } from "sonner";

import { useInvestorRoomPreview } from "@/hooks/use-investor-room";
import { describeApiError } from "@/lib/api";

/** How long the "Open preview" button stays up when the browser blocked the new tab. */
const BLOCKED_TOAST_MS = 30_000;

/**
 * Opens a version of the room in a new tab, as investors would see it, with
 * a short-lived preview link: never counted, never notified.
 *
 * The tab is opened at the click (a popup blocker allows that) and pointed at
 * the preview once the link exists. The request's own promise finishes the
 * job, so leaving the Content tab meanwhile doesn't strand a blank tab. If the
 * browser blocked the tab, the link is offered to click instead.
 */
export function usePreviewOpener() {
  const preview = useInvestorRoomPreview();

  const openPreview = (versionId?: string) => {
    const tab = window.open("about:blank", "_blank");
    preview
      .mutateAsync(versionId)
      .then(({ url }) => {
        if (tab && !tab.closed) {
          tab.opener = null;
          tab.location.href = url;
          toast.success("Preview opened. It isn't counted as a visit and nobody is notified.");
          return;
        }
        toast("The browser blocked the new tab.", {
          description: "Open the preview from here instead.",
          duration: BLOCKED_TOAST_MS,
          action: {
            label: "Open preview",
            onClick: () => window.open(url, "_blank", "noopener,noreferrer"),
          },
        });
      })
      .catch((error: unknown) => {
        tab?.close();
        toast.error(`The preview couldn't be made: ${describeApiError(error)}`);
      });
  };

  return { openPreview, previewing: preview.isPending };
}
