import type {
  WirexBankAccountAdminView,
  WirexBankAccountWatchAdminView,
} from "@/types";

export type WirexBadgeVariant = "success" | "warning" | "danger" | "info" | "muted";

/** How a Wirex rail reads: `Sepa` → `SEPA (EUR)`. */
export function railLabel(accountType: string, currency?: string): string {
  const names: Record<string, string> = {
    sepa: "SEPA",
    ach: "ACH",
    fasterpayment: "Faster Payments",
    spei: "SPEI",
  };
  const name = names[accountType.toLowerCase()] ?? accountType;
  return currency ? `${name} (${currency.toUpperCase()})` : name;
}

/** How loud an account status should be. */
export function accountStatusVariant(status: string): WirexBadgeVariant {
  switch (status.toLowerCase()) {
    case "active":
      return "success";
    case "pending":
      return "warning";
    case "failed":
    case "blocked":
      return "danger";
    case "closed":
      return "muted";
    default:
      return "info";
  }
}

/**
 * What support should know, or do, about an account in this status. Wirex sends
 * no webhook when an account fails, is blocked or is closed, so these are the
 * statuses a ticket is most likely about.
 */
export function accountStatusNote(
  account: Pick<WirexBankAccountAdminView, "status" | "canReceive">,
): string | undefined {
  switch (account.status.toLowerCase()) {
    case "active":
      return account.canReceive
        ? undefined
        : "Active, but Wirex has not sent its bank details yet. It is read again on a schedule.";
    case "pending":
      return "Wirex is still opening this account. It is read on a schedule until Wirex settles it.";
    case "failed":
      return "Wirex could not open this account. Do not ask the user to try again: contact Wirex with the account id. The app shows the user a way to reach support.";
    case "blocked":
      return "Wirex blocked this account: money sent to it is not credited. Ask Wirex why, with the account id.";
    case "closed":
      return "Closed at Wirex. The user can open a new one from the app.";
    default:
      return undefined;
  }
}

const WATCH_STATES: Record<
  string,
  { label: string; variant: WirexBadgeVariant; open: boolean }
> = {
  polling: { label: "Reading Wirex", variant: "info", open: true },
  awaiting_provider: {
    label: "Waiting on Wirex's partner",
    variant: "warning",
    open: true,
  },
  done: { label: "Account ready", variant: "success", open: false },
  failed: { label: "Failed at Wirex", variant: "danger", open: false },
  ended: { label: "Blocked or closed", variant: "danger", open: false },
  needs_user: { label: "Waiting on the user", variant: "warning", open: false },
  unavailable: { label: "Not offered", variant: "muted", open: false },
  not_routed: { label: "Not a Wirex user", variant: "muted", open: false },
  expired: { label: "Gave up waiting", variant: "danger", open: false },
};

/** How a watch's state reads, and whether the cron still reads Wirex for it. */
export function watchStateLabel(state: string): {
  label: string;
  variant: WirexBadgeVariant;
  open: boolean;
} {
  return WATCH_STATES[state] ?? { label: state, variant: "muted", open: false };
}

/** Why the rail was being watched. */
export function watchReasonLabel(reason: string): string {
  switch (reason) {
    case "kyc_approved":
      return "After KYC approval";
    case "activation":
      return "After the user asked for it";
    default:
      return reason;
  }
}

/** What the watch's final state means for a ticket, where it needs saying. */
export function watchStateNote(
  watch: Pick<WirexBankAccountWatchAdminView, "state" | "reason">,
): string | undefined {
  switch (watch.state) {
    case "awaiting_provider":
      return "Wirex's partner (Bridge, for ACH) has not registered the user yet. The account is opened as soon as Wirex allows it.";
    case "needs_user":
      return watch.reason === "kyc_approved"
        ? "Wirex did not open the account on its own. The user opens it from the bank screen in the app."
        : "The user has to confirm a wallet link in the app before Wirex can open the account.";
    case "unavailable":
      return "Wirex no longer offers this account to the user.";
    case "expired":
      return "Wirex gave no final answer in time. Check with Wirex now; if it is still not open, contact Wirex.";
    default:
      return undefined;
  }
}

/** The account most worth reading first: one that needs action, then by rail. */
export function sortAccounts(
  accounts: WirexBankAccountAdminView[],
): WirexBankAccountAdminView[] {
  const rank = (status: string) =>
    ["failed", "blocked", "pending", "active", "closed"].indexOf(
      status.toLowerCase(),
    );
  return [...accounts].sort((a, b) => {
    const byStatus = rankOrLast(rank(a.status)) - rankOrLast(rank(b.status));
    return byStatus !== 0 ? byStatus : a.accountType.localeCompare(b.accountType);
  });
}

function rankOrLast(index: number): number {
  return index === -1 ? Number.MAX_SAFE_INTEGER : index;
}

/** A one-line toast for a "check with Wirex now". */
export function refreshSummary(result: {
  ok: boolean;
  error?: string;
  routed?: boolean;
  listed?: number;
}): { tone: "success" | "warning"; message: string } {
  if (!result.ok) {
    return {
      tone: "warning",
      message: `Could not read Wirex: ${result.error ?? "no reason given"}`,
    };
  }
  if (result.routed === false && !result.listed) {
    return {
      tone: "warning",
      message: "Wirex does not serve this user's bank account; nothing to read.",
    };
  }
  const listed = result.listed ?? 0;
  return {
    tone: "success",
    message:
      listed === 0
        ? "Read from Wirex: no bank account there yet."
        : `Read from Wirex: ${listed} account${listed === 1 ? "" : "s"}.`,
  };
}
