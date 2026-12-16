"use client";

import { useState } from "react";
import { isAxiosError } from "axios";

/** A request as sent, with the lines the confirmation shows for it. */
export interface SentRequest<P> {
  payload: P;
  summary: string[];
}

/**
 * One id per confirmation of a money-moving action, standing for one request.
 * The backend acts once per id and answers a repeat with the first result,
 * and refuses the id for any other request, so:
 *
 * - opening the confirmation makes a new id: a deliberate new action;
 * - the first Confirm fixes the request under that id. When its answer is
 *   lost (no response, or a gateway that timed out) the backend may already
 *   have acted, so the dialog stays open, shows that request as sent, and
 *   Confirm resends exactly it, however the page's figures moved since;
 * - any other answer closes it, and the next confirmation gets a new id.
 */
export function useConfirmedAction<P>() {
  const [state, setState] = useState<{
    actionId: string;
    sent: SentRequest<P> | null;
  } | null>(null);

  return {
    isOpen: state !== null,
    /** The request already sent under this id, awaiting a retry. */
    sent: state?.sent ?? null,
    open: () => setState({ actionId: crypto.randomUUID(), sent: null }),
    close: () => setState(null),
    /**
     * The body to send: the request already sent under this id, or the one
     * `build` makes now, which is then fixed to the id.
     */
    submit: (
      build: () => SentRequest<P>,
    ): (P & { actionId: string }) | null => {
      if (!state) return null;
      const sent = state.sent ?? build();
      if (!state.sent) setState({ actionId: state.actionId, sent });
      return { ...sent.payload, actionId: state.actionId };
    },
    settleError: (error: unknown) => {
      if (!answerLost(error)) setState(null);
    },
  };
}

function answerLost(error: unknown): boolean {
  if (!isAxiosError(error)) return false;
  const status = error.response?.status;
  return status === undefined || status === 502 || status === 504;
}
