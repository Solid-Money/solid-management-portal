import { getTransferContext, TransferContextKind } from "@/lib/transfer-presentation";
import { Activity, TransactionType } from "@/types";

const SAVINGS_SUFFIX = "_savings";
const CARD_SUFFIX = "_card";
const INDEXER_ID = /^(blockscout|webhook)_/;

/**
 * The deposit rows the customer's app folds away, so the dashboard's user view
 * ("Clean (User View)") shows each deposit once, as they see it. Mirrors the
 * app's `deduplicateTransactions` and its deposit-delivery filter:
 *
 * - `${trackingId}_savings` ("Deposit soUSD to Savings") and
 *   `${trackingId}_card` ("Deposit to Card") rows when the deposit's own row
 *   (`trackingId`) is there — one savings or card deposit, written twice;
 * - a deposit's delivery leg (`transferContext.kind === "deposit_delivery"`),
 *   which the deposit row already shows;
 * - the incoming transfer a cross-chain swap delivered (the swap's
 *   `metadata.destinationTxHash`), which the swap already shows.
 *
 * "All Activity (Admin)" still lists every row.
 */
export function foldDepositSiblings(activities: Activity[]): Activity[] {
  const clientTxIds = new Set(
    activities
      .map((activity) => activity.clientTxId)
      .filter((id): id is string => typeof id === "string" && id.length > 0),
  );
  const swapOutputs = new Set<string>();
  for (const activity of activities) {
    if (activity.type !== TransactionType.SWAP) continue;
    const output = activity.metadata?.destinationTxHash;
    if (typeof output === "string" && output) {
      swapOutputs.add(output.toLowerCase());
    }
  }

  const hasParent = (clientTxId: string, suffix: string) =>
    clientTxId.endsWith(suffix) &&
    clientTxIds.has(clientTxId.slice(0, -suffix.length));

  return activities.filter((activity) => {
    const id = activity.clientTxId ?? "";
    if (hasParent(id, SAVINGS_SUFFIX) || hasParent(id, CARD_SUFFIX)) return false;
    if (getTransferContext(activity)?.kind === TransferContextKind.DEPOSIT_DELIVERY) {
      return false;
    }
    if (
      INDEXER_ID.test(id) &&
      activity.type !== TransactionType.SWAP &&
      typeof activity.hash === "string" &&
      swapOutputs.has(activity.hash.toLowerCase())
    ) {
      return false;
    }
    return true;
  });
}
