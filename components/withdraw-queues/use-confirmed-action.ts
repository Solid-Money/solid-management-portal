"use client";

import { useState } from "react";
import { isAxiosError } from "axios";

/**
 * One id per confirmation of a money-moving action. The backend acts once per
 * id and answers a repeat with the first result, so:
 *
 * - opening the confirmation makes a new id: a deliberate second action;
 * - when the answer was lost (no response, or a gateway that timed out), the
 *   backend may already have acted, so the dialog stays open on the same id
 *   and Confirm retries that action rather than starting another;
 * - any other answer closes it, and the next confirmation gets a new id.
 */
export function useConfirmedAction() {
  const [actionId, setActionId] = useState<string | null>(null);
  return {
    actionId,
    isOpen: actionId !== null,
    open: () => setActionId(crypto.randomUUID()),
    close: () => setActionId(null),
    settleError: (error: unknown) => {
      if (!answerLost(error)) setActionId(null);
    },
  };
}

function answerLost(error: unknown): boolean {
  if (!isAxiosError(error)) return false;
  const status = error.response?.status;
  return status === undefined || status === 502 || status === 504;
}
