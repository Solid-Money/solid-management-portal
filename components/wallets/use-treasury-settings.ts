"use client";

import { useQuery } from "@tanstack/react-query";

import { getTreasurySettings } from "@/lib/wallets";
import { WalletTreasurySettings } from "@/types";

/**
 * The Treasury settings in force: what counts as low or critical, the floor
 * and target days, and the heads-up window.
 *
 * Same query key the page's settings row reads and writes, so every component
 * that colours something by these numbers shares one cached copy, and a save
 * on the page reaches all of them at once without a refetch per card.
 * Undefined while loading: callers leave a colour neutral rather than guess a
 * number the operator may have changed.
 */
export function useTreasurySettings(): WalletTreasurySettings | undefined {
  const { data } = useQuery<WalletTreasurySettings>({
    queryKey: ["treasury-settings"],
    queryFn: getTreasurySettings,
    staleTime: 5 * 60 * 1000,
  });
  return data;
}
