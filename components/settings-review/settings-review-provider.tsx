"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { ChangeList } from "@/components/settings-review/change-list";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { SettingChange } from "@/lib/setting-changes";

export interface SettingsReview {
  /** What is being saved, e.g. "Yield Boost". */
  title: string;
  changes: SettingChange[];
  /** Said above the changes, e.g. when they take effect. */
  note?: ReactNode;
}

type AskForReview = (review: SettingsReview) => Promise<boolean>;

const SettingsReviewContext = createContext<AskForReview | null>(null);

/**
 * Shows an admin what a save changes and waits for their answer.
 *
 * One dialog for every settings page: `await review({ title, changes })` says
 * whether to go on and save. Closing it any other way than Confirm is a no,
 * and nothing has been sent by then.
 */
export function useSettingsReview(): AskForReview {
  const ask = useContext(SettingsReviewContext);
  if (!ask) {
    throw new Error("useSettingsReview needs SettingsReviewProvider above it");
  }
  return ask;
}

export function SettingsReviewProvider({ children }: { children: ReactNode }) {
  const [review, setReview] = useState<SettingsReview | null>(null);
  const [open, setOpen] = useState(false);
  const answer = useRef<((confirmed: boolean) => void) | null>(null);
  // Opened from code, so the dialog has no trigger to give focus back to.
  const opener = useRef<HTMLElement | null>(null);

  const settle = useCallback((confirmed: boolean) => {
    // The first answer counts: closing the dialog after Confirm is not a no.
    answer.current?.(confirmed);
    answer.current = null;
    setOpen(false);
  }, []);

  const ask = useCallback<AskForReview>((next) => {
    answer.current?.(false);
    return new Promise<boolean>((resolve) => {
      answer.current = resolve;
      opener.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      setReview(next);
      setOpen(true);
    });
  }, []);

  // Leaving the portal with a review open is a no, not a save left waiting.
  useEffect(() => () => answer.current?.(false), []);

  return (
    <SettingsReviewContext.Provider value={ask}>
      {children}
      <Dialog open={open} onOpenChange={(next) => !next && settle(false)}>
        <DialogContent
          className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-xl"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            opener.current?.focus();
            opener.current = null;
          }}
        >
          <DialogHeader>
            <DialogTitle>Review changes: {review?.title}</DialogTitle>
            <DialogDescription>
              Nothing is saved until you confirm. The change is recorded in the
              audit log under your name.
            </DialogDescription>
          </DialogHeader>
          {review?.note ? (
            <div className="text-sm text-gray-600">{review.note}</div>
          ) : null}
          <div className="max-h-[50vh] overflow-y-auto">
            <ChangeList changes={review?.changes ?? []} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => settle(false)}>
              Cancel
            </Button>
            <Button onClick={() => settle(true)}>Confirm and save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SettingsReviewContext.Provider>
  );
}
