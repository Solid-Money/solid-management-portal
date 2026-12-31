"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, Pencil, RotateCcw, X } from "lucide-react";
import { toast } from "sonner";

import { useSettingsReview } from "@/components/settings-review/settings-review-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatAmount, setWalletThreshold } from "@/lib/wallets";
import { WalletAsset } from "@/types";

/**
 * A token's full amount (100%), editable in place.
 *
 * Red and yellow are percentages of this figure, and auto-refill tops a token
 * back up to it, so it is the one number per token an admin tunes.
 */
export default function ThresholdEditor({
  walletName,
  chainId,
  asset,
  symbol,
  full,
  override,
}: {
  walletName: string;
  chainId: number;
  asset: WalletAsset;
  symbol: string;
  full: string;
  /** Set when an admin changed it, rather than the configured default. */
  override?: { updatedBy: string; updatedAt: string };
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(full);
  const queryClient = useQueryClient();
  const review = useSettingsReview();

  const save = useMutation({
    mutationFn: (next: { threshold?: string; reset?: boolean }) =>
      setWalletThreshold(walletName, { chainId, asset, ...next }),
    onSuccess: (result) => {
      setEditing(false);
      setValue(result.threshold);
      void queryClient.invalidateQueries({ queryKey: ["wallets"] });
      void queryClient.invalidateQueries({ queryKey: ["wallet-audit"] });
      void queryClient.invalidateQueries({ queryKey: ["auto-refill"] });
      toast.success(
        result.source === "registry"
          ? `${symbol} full amount reset to ${formatAmount(result.threshold)}`
          : `${symbol} full amount set to ${formatAmount(result.threshold)}`
      );
    },
    // Failures are toasted by the API client with the backend's reason.
  });

  if (!editing) {
    return (
      <span className="inline-flex items-center gap-1">
        <span title={override ? `Set by ${override.updatedBy}` : "Default"}>
          {formatAmount(full)}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={(event) => {
            event.stopPropagation();
            setValue(full);
            setEditing(true);
          }}
          aria-label={`Edit the ${symbol} full amount`}
        >
          <Pencil />
        </Button>
      </span>
    );
  }

  const confirmed = (to: string) =>
    review({
      title: `${symbol} full amount`,
      changes: [{ label: `${symbol} on ${walletName}`, from: full, to }],
    });

  // Enter and the Save button share these guards.
  const submit = async () => {
    const threshold = value.trim();
    if (threshold === "" || save.isPending) return;
    if (await confirmed(threshold)) save.mutate({ threshold });
  };

  const reset = async () => {
    if (await confirmed("the default")) save.mutate({ reset: true });
  };

  return (
    <span
      className="inline-flex items-center gap-1"
      onClick={(event) => event.stopPropagation()}
    >
      <Input
        value={value}
        autoFocus
        inputMode="decimal"
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") void submit();
          if (event.key === "Escape") setEditing(false);
        }}
        className="h-7 w-28 text-xs"
        aria-label={`${symbol} full amount`}
      />
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        onClick={() => void submit()}
        disabled={save.isPending || value.trim() === ""}
        aria-label="Save"
      >
        {save.isPending ? <Loader2 className="animate-spin" /> : <Check />}
      </Button>
      {override && (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          onClick={() => void reset()}
          disabled={save.isPending}
          aria-label="Reset to the default"
          title="Reset to the default"
        >
          <RotateCcw />
        </Button>
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        onClick={() => setEditing(false)}
        aria-label="Cancel"
      >
        <X />
      </Button>
    </span>
  );
}
