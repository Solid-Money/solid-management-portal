import type {
  StuckSendAction,
  StuckSendOutcome,
  StuckSendPreview,
} from "@/types";

/** What the check found, in the words the dialog uses, with its badge. */
export const STUCK_SEND_OUTCOMES: Record<
  StuckSendOutcome,
  {
    label: string;
    variant: "success" | "info" | "warning";
    explanation: string;
  }
> = {
  sent: {
    label: "Transfer found",
    variant: "success",
    explanation:
      "The payout wallet sent this exact amount to the user after the row was marked, and no other cashback row records that transfer.",
  },
  not_sent: {
    label: "Nothing went out",
    variant: "info",
    explanation:
      "No transfer to the user since the row was marked, on any chain the payout could have used, and nothing is pending from the payout wallet.",
  },
  unclear: {
    label: "Can't tell yet",
    variant: "warning",
    explanation:
      "The chain doesn't settle it, so nothing is offered. Check again later, or ask a developer if it stays like this.",
  },
};

/** What Confirm does, and the button that does it. */
export const STUCK_SEND_ACTIONS: Record<
  StuckSendAction,
  { button: string; done: string }
> = {
  close_paid: { button: "Close as paid", done: "Closed as paid" },
  release: {
    button: "Release to pay again",
    done: "Released: it pays on the next hourly payout run",
  },
};

/**
 * How long ago a row was marked, roughly: "40 minutes", "5 hours", "9 days".
 * Never negative, whatever the clocks say.
 */
export function stuckSendAge(markedAt: string, now: number): string {
  const minutes = Math.max(
    0,
    Math.floor((now - new Date(markedAt).getTime()) / 60_000),
  );
  if (minutes < 60) return plural(minutes, "minute");
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return plural(hours, "hour");
  return plural(Math.floor(hours / 24), "day");
}

/**
 * Whether the check's answer can still be acted on: the action it offered and
 * the code to send back with it. Null when it offered nothing.
 */
export function stuckSendConfirmable(
  preview: StuckSendPreview | null | undefined,
): { action: StuckSendAction; confirmation: string } | null {
  if (!preview?.action || !preview.confirmation) return null;
  return { action: preview.action, confirmation: preview.confirmation };
}

/** A transaction hash to read: its first and last few characters. */
export function shortTxHash(hash: string): string {
  const text = hash.trim();
  return /^0x[0-9a-fA-F]{64}$/.test(text)
    ? `${text.slice(0, 10)}…${text.slice(-6)}`
    : text;
}

function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? "" : "s"}`;
}
