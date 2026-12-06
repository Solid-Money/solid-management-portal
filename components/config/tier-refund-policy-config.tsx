"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Loader2, RotateCcw } from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

import { describeApiError } from "@/lib/api";
import {
  getTierRefundPolicy,
  listTierRefunds,
  previewTierRefundPolicy,
  saveTierRefundPolicy,
} from "@/lib/tier-refund-api";
import {
  TIER_REFUND_MODE_LABEL,
  TIER_REFUND_POLICY_FIELD_LABEL,
  TIER_REFUND_STATUS_LABEL,
  TIER_REFUND_STATUS_VARIANT,
  fillRefundTemplate,
  formatRefundUsd,
  parsePayoutSenders,
  tierRefundPolicyEdit,
} from "@/lib/tier-refund";
import { userSectionHref } from "@/lib/search-index";
import { cn, formatDateTime, getExplorerTxUrl } from "@/lib/utils";
import type {
  TierRefundDefaultMode,
  TierRefundListStatus,
  TierRefundPolicy,
  TierRefundPolicyEdit,
  TierRefundPolicyPreview,
  TierRefundPolicyView,
} from "@/types/tier-refunds";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import {
  SettingsHistory,
  SettingsReviewDialog,
} from "@/components/config/settings-change-parts";

const QUERY_KEY = ["tier-refund-policy"];

/** Text limits; the backend refuses anything longer. */
const TEXT_LIMITS = {
  endPushTitle: 80,
  endPushBodyWithRefund: 240,
  endPushBodyWithoutRefund: 240,
  payoutPushTitle: 80,
  payoutPushBody: 240,
  payoutInstructions: 1000,
} as const;
type TextField = keyof typeof TEXT_LIMITS;

const DEFAULT_MODES: TierRefundDefaultMode[] = ["prorated", "full", "none"];

/** What the samples are filled with, so the preview reads like a real push. */
const SAMPLE = { tier: "Prime", amount: "169.01" };

const fieldLabel = (field: string) =>
  TIER_REFUND_POLICY_FIELD_LABEL[field] ?? field;

/**
 * Config → General → Tier membership refunds.
 *
 * How support ends a paid membership early and refunds it: the refund the
 * dialog opens on, what the member is told, whether the support channel
 * hears about a refund owed, how to pay it, and which wallets a payout may
 * come from. Below it, every refund still owed, oldest first, so nothing
 * recorded goes unpaid.
 */
export function TierRefundPolicyConfigSection() {
  const policy = useQuery({ queryKey: QUERY_KEY, queryFn: getTierRefundPolicy });

  return (
    <div className="space-y-6">
      {policy.isPending ? (
        <div className="flex justify-center py-6">
          <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
        </div>
      ) : policy.isError ? (
        <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          Could not load the refund policy: {describeApiError(policy.error)}
        </p>
      ) : (
        <TierRefundPolicyForm
          key={policy.data.revision ?? "defaults"}
          view={policy.data}
        />
      )}
      <TierRefundsOwed />
    </div>
  );
}

function SwitchRow({
  id,
  label,
  help,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  help: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <Label htmlFor={id}>{label}</Label>
        <p id={`${id}-help`} className="mt-1 text-xs text-gray-500">
          {help}
        </p>
      </div>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onChange}
        aria-describedby={`${id}-help`}
      />
    </div>
  );
}

function TierRefundPolicyForm({ view }: { view: TierRefundPolicyView }) {
  const [draft, setDraft] = useState<TierRefundPolicy>(() => ({
    ...view.policy,
  }));
  const [sendersText, setSendersText] = useState(() =>
    view.policy.allowedPayoutSenders.join("\n"),
  );
  const [review, setReview] = useState<{
    edit: TierRefundPolicyEdit;
    preview: TierRefundPolicyPreview;
  } | null>(null);
  const queryClient = useQueryClient();

  const senders = parsePayoutSenders(sendersText);
  const current: TierRefundPolicy = {
    ...draft,
    allowedPayoutSenders: senders.addresses,
  };
  const edit = tierRefundPolicyEdit(view.policy, current);
  const dirty = Object.keys(edit).length > 0;
  const tooManySenders = senders.addresses.length > 10;
  const invalid = senders.invalid.length > 0 || tooManySenders;

  const set = <K extends keyof TierRefundPolicy>(
    key: K,
    value: TierRefundPolicy[K],
  ) => setDraft((previous) => ({ ...previous, [key]: value }));

  const previewMutation = useMutation({
    mutationFn: () => previewTierRefundPolicy(edit),
    onSuccess: (preview) => setReview({ edit, preview }),
    onError: (error) => toast.error(describeApiError(error)),
  });

  const saveMutation = useMutation({
    mutationFn: (reason: string) => {
      if (!review) throw new Error("Preview first.");
      return saveTierRefundPolicy({
        edit: review.edit,
        expectedRevision: review.preview.revision,
        reason,
      });
    },
    onSuccess: (saved) => {
      toast.success("Refund policy saved");
      setReview(null);
      queryClient.setQueryData(QUERY_KEY, saved);
    },
    onError: () => {
      setReview(null);
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
  });

  const textField = (field: TextField, rows = 2) => {
    const id = `tier-refund-${field}`;
    const value = draft[field];
    const isDefault = value.trim() === view.defaults[field];
    return (
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor={id}>{fieldLabel(field)}</Label>
          <div className="flex items-center gap-2">
            {view.customised.includes(field) && (
              <Badge variant="info">customised</Badge>
            )}
            {!isDefault && (
              <button
                type="button"
                onClick={() => set(field, view.defaults[field])}
                className="inline-flex cursor-pointer items-center gap-1 text-xs text-gray-500 hover:text-gray-900"
              >
                <RotateCcw className="h-3 w-3" />
                Default
              </button>
            )}
          </div>
        </div>
        {rows === 1 ? (
          <Input
            id={id}
            value={value}
            maxLength={TEXT_LIMITS[field]}
            onChange={(event) => set(field, event.target.value)}
          />
        ) : (
          <Textarea
            id={id}
            value={value}
            rows={rows}
            maxLength={TEXT_LIMITS[field]}
            onChange={(event) => set(field, event.target.value)}
          />
        )}
        <p className="text-right text-xs text-gray-400">
          {value.length}/{TEXT_LIMITS[field]}
        </p>
      </div>
    );
  };

  const sample = (template: string) => fillRefundTemplate(template, SAMPLE);

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Label>Refund the dialog opens on</Label>
        <div className="flex flex-wrap gap-2">
          {DEFAULT_MODES.map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => set("defaultMode", mode)}
              className={cn(
                "cursor-pointer rounded-md border px-3 py-1.5 text-sm",
                draft.defaultMode === mode
                  ? "border-indigo-500 bg-indigo-50"
                  : "border-gray-200 hover:bg-gray-50",
              )}
            >
              {TIER_REFUND_MODE_LABEL[mode]}
            </button>
          ))}
        </div>
        <p className="text-xs text-gray-500">
          Support can still pick another refund, or type an amount, for each
          member.
        </p>
      </div>

      <div className="space-y-3 rounded-md border border-gray-200 p-3">
        <SwitchRow
          id="tier-refund-notify-end"
          label="Push the member when support ends their membership"
          help="Uses the title and one of the two bodies below. {tier} and {amount} are filled in."
          checked={draft.notifyOnEnd}
          onChange={(checked) => set("notifyOnEnd", checked)}
        />
        {textField("endPushTitle", 1)}
        {textField("endPushBodyWithRefund")}
        {textField("endPushBodyWithoutRefund")}
        <div className="rounded-md bg-gray-50 p-2 text-xs text-gray-600">
          <div className="font-medium">Sample</div>
          <div className="font-semibold text-gray-900">
            {sample(draft.endPushTitle || view.defaults.endPushTitle)}
          </div>
          <div>
            {sample(
              draft.endPushBodyWithRefund || view.defaults.endPushBodyWithRefund,
            )}
          </div>
        </div>
      </div>

      <div className="space-y-3 rounded-md border border-gray-200 p-3">
        <SwitchRow
          id="tier-refund-notify-payout"
          label="Push the member when their refund is paid"
          help="Sent when support records the payout. {amount} is what reached their wallet."
          checked={draft.notifyOnPayout}
          onChange={(checked) => set("notifyOnPayout", checked)}
        />
        {textField("payoutPushTitle", 1)}
        {textField("payoutPushBody")}
      </div>

      <div className="space-y-3 rounded-md border border-gray-200 p-3">
        <SwitchRow
          id="tier-refund-slack"
          label="Post refunds owed to the support Slack channel"
          help="So whoever pays refunds sees a new one without checking this page."
          checked={draft.slackOnEnd}
          onChange={(checked) => set("slackOnEnd", checked)}
        />
        {textField("payoutInstructions", 3)}
        <div className="space-y-1">
          <Label htmlFor="tier-refund-senders">Payout wallets</Label>
          <Textarea
            id="tier-refund-senders"
            value={sendersText}
            rows={3}
            placeholder="0x… one per line. Leave empty to accept a payout from any wallet."
            onChange={(event) => setSendersText(event.target.value)}
            className="font-mono text-xs"
          />
          <p className="text-xs text-gray-500">
            A payout counts only from these wallets. Empty accepts any sender —
            the transfer must still reach the member&apos;s wallet in USDC.e.
            Up to 10.
          </p>
          {senders.invalid.length > 0 && (
            <p className="text-xs text-red-700">
              Not an address: {senders.invalid.join(", ")}
            </p>
          )}
          {tooManySenders && (
            <p className="text-xs text-red-700">At most 10 wallets.</p>
          )}
        </div>
      </div>

      <div className="flex justify-end gap-2">
        <Button
          variant="outline"
          onClick={() => {
            setDraft({ ...view.policy });
            setSendersText(view.policy.allowedPayoutSenders.join("\n"));
          }}
          disabled={!dirty || previewMutation.isPending}
          className="cursor-pointer"
        >
          Discard
        </Button>
        <Button
          onClick={() => previewMutation.mutate()}
          disabled={!dirty || invalid || previewMutation.isPending}
          className="cursor-pointer"
        >
          {previewMutation.isPending && (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          )}
          Preview changes
        </Button>
      </div>

      <SettingsHistory history={view.history} fieldLabel={fieldLabel} />

      {review && (
        <SettingsReviewDialog
          title="Review the refund policy"
          description="What the server says this save would change. It applies to memberships ended from now on; refunds already recorded keep their terms."
          changes={review.preview.changes}
          warnings={review.preview.warnings}
          fieldLabel={fieldLabel}
          pending={saveMutation.isPending}
          onConfirm={(reason) => saveMutation.mutate(reason)}
          onClose={() => setReview(null)}
        >
          <div className="rounded-md bg-gray-50 p-2 text-xs text-gray-600">
            <div className="font-medium">Ended push, as saved</div>
            <div className="font-semibold text-gray-900">
              {sample(review.preview.after.endPushTitle)}
            </div>
            <div>{sample(review.preview.after.endPushBodyWithRefund)}</div>
          </div>
        </SettingsReviewDialog>
      )}
    </div>
  );
}

const LIST_STATUSES: TierRefundListStatus[] = ["owed", "paid", "none", "all"];

/** Every recorded refund, owed ones oldest first, with the total still owed. */
function TierRefundsOwed() {
  const [status, setStatus] = useState<TierRefundListStatus>("owed");
  const list = useQuery({
    queryKey: ["tier-refunds", status],
    queryFn: () => listTierRefunds(status),
  });

  return (
    <div className="space-y-3 border-t border-gray-100 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-gray-900">
            Recorded refunds
          </h3>
          {list.data && (
            <p className="text-xs text-gray-500">
              {list.data.owedCount} owed,{" "}
              {formatRefundUsd(list.data.owedTotalUsd)} in total. Record each
              payout from the member&apos;s profile.
            </p>
          )}
        </div>
        <div className="flex gap-1">
          {LIST_STATUSES.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setStatus(option)}
              className={cn(
                "cursor-pointer rounded-md border px-2 py-1 text-xs",
                status === option
                  ? "border-indigo-500 bg-indigo-50"
                  : "border-gray-200 hover:bg-gray-50",
              )}
            >
              {option === "all"
                ? "All"
                : TIER_REFUND_STATUS_LABEL[option]}
            </button>
          ))}
        </div>
      </div>

      {list.isPending ? (
        <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
      ) : list.isError ? (
        <p className="text-xs text-red-700">
          Could not load refunds: {describeApiError(list.error)}
        </p>
      ) : list.data.rows.length === 0 ? (
        <p className="text-xs text-gray-500">None.</p>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Member</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead>Ended</TableHead>
                <TableHead>By</TableHead>
                <TableHead>Payout</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.data.rows.map((refund) => (
                <TableRow key={refund.id}>
                  <TableCell>
                    <Link
                      href={userSectionHref(refund.userId, "rewards", "user-tier")}
                      className="text-blue-600 hover:underline"
                    >
                      {refund.tier} member
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Badge variant={TIER_REFUND_STATUS_VARIANT[refund.status]}>
                      {TIER_REFUND_STATUS_LABEL[refund.status]}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {formatRefundUsd(refund.amountUsd)}
                    <span className="ml-1 text-xs text-gray-500">
                      ({TIER_REFUND_MODE_LABEL[refund.mode]})
                    </span>
                  </TableCell>
                  <TableCell className="text-xs">
                    {formatDateTime(refund.endedAt)}
                  </TableCell>
                  <TableCell className="text-xs">{refund.createdBy}</TableCell>
                  <TableCell className="text-xs">
                    {refund.paidTxHash ? (
                      <a
                        href={getExplorerTxUrl(refund.paidTxHash, refund.chainId)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-blue-600 hover:underline"
                      >
                        {formatRefundUsd(refund.paidAmountUsd)}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {list.data.total > list.data.rows.length && (
            <p className="mt-2 text-xs text-gray-500">
              Showing {list.data.rows.length} of {list.data.total}.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
