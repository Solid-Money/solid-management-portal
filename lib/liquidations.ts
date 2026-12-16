import api from "@/lib/api";
import type {
  LiquidationPositionView,
  LiquidationState,
  LiquidationsView,
} from "@/types/liquidations";

/**
 * Admin → Treasury → Liquidations: every card credit loan on the cash cores.
 * The solver service reads the chain every two minutes; the overview returns
 * its latest read, and one loan can be read again live.
 */
const BASE = "/admin/v1/liquidations";

export const getLiquidations = () =>
  api.get<LiquidationsView>(BASE, { quietErrors: true }).then((r) => r.data);

export const getLiquidationPosition = (coreKey: string, safe: string) =>
  api
    .get<LiquidationPositionView>(
      `${BASE}/${encodeURIComponent(coreKey)}/${encodeURIComponent(safe)}`
    )
    .then((r) => r.data);

// ---------- numbers ----------

const WAD = BigInt("1000000000000000000");
const TEN_THOUSAND = BigInt(10_000);

/** Micro-dollar integer string → dollars. */
export const usd = (micro: string | null | undefined): number =>
  micro ? Number(BigInt(micro)) / 1e6 : 0;

/** WAD string → plain number (health, thresholds); null stays null. */
export const wad = (value: string | null | undefined): number | null =>
  value == null ? null : Number((BigInt(value) * TEN_THOUSAND) / WAD) / 10_000;

/** Token units → whole tokens, trimmed to a readable precision. */
export const tokenAmount = (amount: string, decimals: number): string => {
  const value = Number(BigInt(amount)) / 10 ** decimals;
  return value.toLocaleString("en-US", {
    maximumFractionDigits: value >= 100 ? 2 : 6,
  });
};

export const formatHealth = (healthWad: string | null): string => {
  const value = wad(healthWad);
  return value === null ? "—" : value.toFixed(3);
};

// ---------- states ----------

export const STATE_LABEL: Record<LiquidationState, string> = {
  liquidatable: "Liquidatable",
  "below-line": "Below the line",
  blocked: "Blocked",
  "bad-debt": "Bad debt",
  "in-grace": "In grace",
  caution: "Getting close",
  healthy: "Healthy",
};

export const STATE_VARIANT: Record<
  LiquidationState,
  "danger" | "warning" | "info" | "muted" | "success"
> = {
  liquidatable: "danger",
  "below-line": "danger",
  blocked: "warning",
  "bad-debt": "warning",
  "in-grace": "warning",
  caution: "info",
  healthy: "success",
};

/** What each tab means, for the line under the tabs. */
export const STATE_HELP: Record<LiquidationState, string> = {
  liquidatable:
    "The core would accept a liquidation now. Proposing one arrives in the next phase.",
  "below-line":
    "Under 1.0 with no grace stamp: nothing can be sold and the user's 24 hours have not started. The keeper should stamp these within minutes; anything here for long means it is off or failing.",
  blocked:
    "Under 1.0, but the core refuses: liquidations paused, or a locked asset has no usable price.",
  "bad-debt":
    "Debt with no locked collateral left. Needs a write-off by governance.",
  "in-grace":
    "Stamped and waiting out the 24 hours. The user can still repay or add collateral.",
  caution: "Health 1.00 to 1.05: the user is warned.",
  healthy: "Health 1.05 or above.",
};

export const STATE_TABS: LiquidationState[] = [
  "liquidatable",
  "below-line",
  "blocked",
  "bad-debt",
  "in-grace",
  "caution",
  "healthy",
];

/** Seconds → "3 h 12 min" (or "now" once passed). */
export const formatCountdown = (seconds: number): string => {
  if (seconds <= 0) return "now";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return hours > 0 ? `${hours} h ${minutes} min` : `${minutes} min`;
};
