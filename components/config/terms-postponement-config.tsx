"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CalendarClock,
  Eye,
  Loader2,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { ConfigSection, InfoTooltip } from "@/components/config/config-fields";
import { Group, Stat } from "@/components/config/tier-balance-config";
import { NotAvailableYet } from "@/components/referral-v4/not-available";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  describeApiError,
  getTermsPostponements,
  previewPreviousTerms,
  previewRemoveTermsPostponement,
  previewTermsPostponement,
  removeTermsPostponement,
  savePreviousTerms,
  saveTermsPostponement,
} from "@/lib/api";
import { formatBandUsd, formatCashbackRate } from "@/lib/cashback-percentage";
import { CASHBACK_BANDS_TIER_LABELS } from "@/lib/cashback-bands";
import {
  POSTPONEMENT_ROUTE_LABELS,
  POSTPONEMENT_TIERS,
  describeTermsField,
  formatTermsValue,
  TERMS_POSTPONEMENT_OVERVIEW_KEY,
  postponementInputErrors,
  postponementRequest,
  sameRequest,
  type PostponementForm,
} from "@/lib/terms-postponement";
import { formatUtc, isNotAvailable, statusOf } from "@/lib/referral-v4";
import { cn } from "@/lib/utils";
import type {
  CashbackBandsTier,
  PostponementRoute,
  PreviousTermsPreview,
  PreviousTermsView,
  TermsBandSettings,
  TermsCardPaymentFee,
  TermsPostponementInput,
  TermsPostponementOverview,
  TermsPostponementPreview,
  TermsPostponementRemovePreview,
  TermsPostponementRule,
} from "@/types";

const OVERVIEW_KEY = TERMS_POSTPONEMENT_OVERVIEW_KEY;

const EMPTY_FORM: PostponementForm = {
  kind: "users",
  identifiers: "",
  referrer: "",
  includeReferrer: false,
  tiers: [1, 2, 3],
  hadTierEnabled: false,
  hadTierBefore: "",
  hadTierRoutes: ["subscription", "lock"],
  until: "",
  note: "",
};

/**
 * Config → Rewards → Postponed terms: keep chosen members, groups or a
 * referrer's referrals on the previous card terms (the cashback bands' rates
 * and limits, and the card payment fee) until a date, while everyone else
 * moves to the new ones.
 *
 * Every change goes Preview → Confirm: the server lists who a rule matches,
 * or what a change would do, and saves only what it previewed.
 */
export default function TermsPostponementConfigSection() {
  const overview = useQuery({
    queryKey: OVERVIEW_KEY,
    queryFn: async () => (await getTermsPostponements()).data.data,
    retry: false,
  });

  return (
    <ConfigSection
      id="postponed-terms"
      title="Postponed terms"
      description="Keep chosen members, or a referrer's referrals, on the previous card terms (cashback band rates and limits, and the card payment fee) until a date. Everyone else gets today's terms."
      icon={<CalendarClock className="h-5 w-5 text-indigo-600" />}
    >
      {overview.isPending ? (
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading postponed terms…
        </div>
      ) : overview.data ? (
        <PostponementBody overview={overview.data} />
      ) : isNotAvailable(overview.error) ? (
        <NotAvailableYet what="Postponed terms" />
      ) : (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          Postponed terms could not be loaded.
          <Button
            size="sm"
            variant="outline"
            onClick={() => void overview.refetch()}
            className="cursor-pointer"
          >
            Retry
          </Button>
        </div>
      )}
    </ConfigSection>
  );
}

function PostponementBody({
  overview,
}: {
  overview: TermsPostponementOverview;
}) {
  const queryClient = useQueryClient();
  const onSaved = (next: TermsPostponementOverview) => {
    if (next.audited === false) {
      toast.warning(
        "Saved, but the admin audit log entry could not be written. Don't repeat the change; let the dev team know.",
        { duration: 15000 },
      );
    }
    void queryClient
      .cancelQueries({ queryKey: OVERVIEW_KEY })
      .then(() => queryClient.setQueryData(OVERVIEW_KEY, next));
  };
  const active = overview.rules.filter((rule) => rule.status === "active");
  const past = overview.rules.filter((rule) => rule.status !== "active");

  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Stat label="Members kept today" value={overview.postponedMembers} />
        <Stat label="Active rules" value={active.length} />
        <Stat
          label="Previous terms"
          value={
            overview.previous ? (
              overview.differs ? (
                <Badge variant="info">Differ from today&apos;s</Badge>
              ) : (
                <Badge variant="muted">Same as today&apos;s</Badge>
              )
            ) : (
              <Badge variant="warning">Not saved yet</Badge>
            )
          }
        />
      </dl>

      <PreviousTermsGroup overview={overview} onSaved={onSaved} />
      <AddRuleGroup onSaved={onSaved} />

      <Group
        title="Rules"
        description="Who keeps the previous terms. A member in two rules keeps them until the later date. Referral rules and rules with a “had the tier before” date are matched again every hour."
      >
        {active.length === 0 ? (
          <p className="text-sm text-gray-500">No active rules.</p>
        ) : (
          <RulesTable rules={active} onSaved={onSaved} />
        )}
        {past.length > 0 && (
          <details className="mt-4">
            <summary className="cursor-pointer text-sm text-gray-600">
              Ended or removed ({past.length})
            </summary>
            <div className="mt-2">
              <RulesTable rules={past} onSaved={onSaved} />
            </div>
          </details>
        )}
      </Group>
    </div>
  );
}

function TermsTable({
  rows,
}: {
  rows: Array<{
    label: string;
    band: TermsBandSettings;
    fee: TermsCardPaymentFee;
  }>;
}) {
  const ranks = [1, 2, 3] as const;
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead />
          {ranks.map((rank) => (
            <TableHead key={rank}>{tierLabel(rank)}</TableHead>
          ))}
          <TableHead>After the band</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.label}>
            <TableCell className="font-medium">{row.label}</TableCell>
            {ranks.map((rank) => (
              <TableCell key={rank} className="text-xs">
                {formatCashbackRate(row.band[`tier${rank}Rate`])} on{" "}
                {formatBandUsd(row.band[`tier${rank}LimitUsd`])}
                <br />
                <span className="text-gray-500">
                  Card fee{" "}
                  {row.fee.enabled
                    ? formatCashbackRate(row.fee[`tier${rank}`])
                    : "off"}
                </span>
              </TableCell>
            ))}
            <TableCell className="text-xs">
              {formatCashbackRate(row.band.baseRate)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function PreviousTermsGroup({
  overview,
  onSaved,
}: {
  overview: TermsPostponementOverview;
  onSaved: (next: TermsPostponementOverview) => void;
}) {
  const [preview, setPreview] = useState<PreviousTermsPreview | null>(null);
  const load = useMutation({
    mutationFn: async () => (await previewPreviousTerms()).data.data,
    onSuccess: setPreview,
    onError: (error) => toast.error(describeApiError(error)),
  });
  const rows = [
    ...(overview.previous
      ? [
          {
            label: "Previous",
            band: overview.previous.band,
            fee: overview.previous.cardPaymentFee,
          },
        ]
      : []),
    {
      label: "Today",
      band: overview.current.band,
      fee: overview.current.cardPaymentFee,
    },
  ];

  return (
    <Group
      title="Previous terms"
      description="What postponed members keep. Saved automatically from today's terms when the first rule is added, or before the first change to the band rates, limits or card payment fee."
    >
      <TermsTable rows={rows} />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-gray-500">
          {overview.previous ? (
            <>
              Saved {formatUtc(overview.previous.savedAt)} by{" "}
              {overview.previous.savedBy ?? "—"} (
              {sourceLabel(overview.previous)})
            </>
          ) : (
            "Not saved yet: today's terms are kept the moment one is needed."
          )}
        </p>
        <Button
          size="sm"
          variant="outline"
          onClick={() => load.mutate()}
          disabled={load.isPending}
          className="cursor-pointer"
        >
          {load.isPending ? <Loader2 className="animate-spin" /> : <Eye />}
          Keep today&apos;s terms as previous…
        </Button>
      </div>
      {preview && (
        <PreviousTermsDialog
          preview={preview}
          onClose={() => setPreview(null)}
          onSaved={(next) => {
            onSaved(next);
            setPreview(null);
          }}
        />
      )}
    </Group>
  );
}

function PreviousTermsDialog({
  preview,
  onClose,
  onSaved,
}: {
  preview: PreviousTermsPreview;
  onClose: () => void;
  onSaved: (next: TermsPostponementOverview) => void;
}) {
  const [reason, setReason] = useState("");
  const save = useMutation({
    mutationFn: async () =>
      (
        await savePreviousTerms({
          confirmation: preview.confirmation,
          reason: reason.trim() || undefined,
        })
      ).data.data,
    onSuccess: (next) => {
      toast.success("Today's terms are now the previous terms");
      onSaved(next);
    },
  });
  const nothingChanges =
    preview.stored !== null && preview.changes.length === 0;

  return (
    <Dialog
      open
      // Not while saving: its completion would land on whatever the form
      // holds by then.
      onOpenChange={(open) => (open || save.isPending ? null : onClose())}
    >
      <DialogContent className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            Keep today&apos;s terms as the previous terms
          </DialogTitle>
          <DialogDescription>
            Nothing is saved until you confirm.
          </DialogDescription>
        </DialogHeader>
        <Warnings warnings={preview.warnings} />
        {preview.changes.length > 0 && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Setting</TableHead>
                <TableHead>Previous now</TableHead>
                <TableHead>Becomes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {preview.changes.map((change) => (
                <TableRow key={change.field}>
                  <TableCell>{describeTermsField(change.field)}</TableCell>
                  <TableCell>
                    {formatTermsValue(change.field, change.from)}
                  </TableCell>
                  <TableCell>
                    {formatTermsValue(change.field, change.to)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {preview.stored === null && (
          <TermsTable
            rows={[
              {
                label: "Saved as previous",
                band: preview.proposed.band,
                fee: preview.proposed.cardPaymentFee,
              },
            ]}
          />
        )}
        <ReasonField
          value={reason}
          onChange={setReason}
          disabled={save.isPending}
          id="previous-terms-reason"
        />
        <SaveError error={save.error} />
        <DialogFooter>
          <Button
            variant="outline"
            onClick={onClose}
            disabled={save.isPending}
            className="cursor-pointer"
          >
            Cancel
          </Button>
          <Button
            onClick={() => save.mutate()}
            disabled={save.isPending || nothingChanges}
            className="cursor-pointer"
          >
            {save.isPending && <Loader2 className="animate-spin" />}
            Confirm and save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AddRuleGroup({
  onSaved,
}: {
  onSaved: (next: TermsPostponementOverview) => void;
}) {
  const [form, setForm] = useState<PostponementForm>(EMPTY_FORM);
  // A preview with the request it was read for: confirming saves exactly
  // that request, never the form as it is by then.
  const [preview, setPreview] = useState<{
    result: TermsPostponementPreview;
    request: TermsPostponementInput;
  } | null>(null);
  const errors = postponementInputErrors(form);
  const request = postponementRequest(form);
  const set = <K extends keyof PostponementForm>(
    key: K,
    value: PostponementForm[K],
  ) => setForm((prev) => ({ ...prev, [key]: value }));
  const load = useMutation({
    mutationFn: async (input: TermsPostponementInput) =>
      (await previewTermsPostponement(input)).data.data,
    onSuccess: (result, input) => setPreview({ result, request: input }),
    onError: (error) => toast.error(describeApiError(error)),
  });
  // Edited while the preview was loading: it is not this rule's.
  const stale = preview !== null && !sameRequest(preview.request, request);

  const toggleTier = (rank: 1 | 2 | 3, on: boolean) =>
    set(
      "tiers",
      on
        ? [...new Set([...form.tiers, rank])].sort()
        : form.tiers.filter((tier) => tier !== rank),
    );
  const toggleRoute = (route: PostponementRoute, on: boolean) =>
    set(
      "hadTierRoutes",
      on
        ? [...new Set([...form.hadTierRoutes, route])]
        : form.hadTierRoutes.filter((value) => value !== route),
    );

  return (
    <Group
      title="Add a rule"
      description="Name members, or a referrer whose referrals keep the previous terms. Preview lists who matches before anything is saved."
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-4">
          {(["users", "referrals"] as const).map((kind) => (
            <label
              key={kind}
              className="flex cursor-pointer items-center gap-2 text-sm"
            >
              <input
                type="radio"
                name="postponement-kind"
                checked={form.kind === kind}
                onChange={() => set("kind", kind)}
              />
              {kind === "users" ? "Members I list" : "A referrer's referrals"}
            </label>
          ))}
        </div>

        {form.kind === "users" ? (
          <div className="space-y-1.5">
            <Label htmlFor="postponement-identifiers">
              Usernames, emails or user ids
            </Label>
            <Textarea
              id="postponement-identifiers"
              value={form.identifiers}
              onChange={(event) => set("identifiers", event.target.value)}
              placeholder={
                "One per line or comma, e.g.\ndanfon\nrosa@example.com"
              }
              rows={5}
            />
            <FieldHelp
              error={errors.identifiers}
              help="Case doesn't matter. Names that match nobody are listed in the preview."
            />
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="postponement-referrer">Referrer</Label>
              <Input
                id="postponement-referrer"
                value={form.referrer}
                onChange={(event) => set("referrer", event.target.value)}
                placeholder="Username, email, user id or referral code"
              />
              <FieldHelp
                error={errors.referrer}
                help="Everyone who signed up with their link or code. New referees are added every hour."
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2 self-center text-sm">
              <Checkbox
                checked={form.includeReferrer}
                onCheckedChange={(checked) =>
                  set("includeReferrer", checked === true)
                }
              />
              The referrer keeps them too
            </label>
          </div>
        )}

        <div className="space-y-1.5">
          <Label>
            Tiers
            <InfoTooltip text="They keep the previous terms only while they hold one of these tiers. On another tier they get today's terms." />
          </Label>
          <div className="flex flex-wrap gap-4">
            {POSTPONEMENT_TIERS.map((rank) => (
              <label
                key={rank}
                className="flex cursor-pointer items-center gap-2 text-sm"
              >
                <Checkbox
                  checked={form.tiers.includes(rank)}
                  onCheckedChange={(checked) =>
                    toggleTier(rank, checked === true)
                  }
                />
                {tierLabel(rank)}
              </label>
            ))}
          </div>
          <FieldHelp error={errors.tiers} />
        </div>

        <div className="space-y-2">
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <Checkbox
              checked={form.hadTierEnabled}
              onCheckedChange={(checked) =>
                set("hadTierEnabled", checked === true)
              }
            />
            Only members who had the tier before a date
          </label>
          {form.hadTierEnabled && (
            <div className="grid gap-4 sm:grid-cols-2">
              <UtcDateField
                id="postponement-had-tier-before"
                label="Had the tier before"
                value={form.hadTierBefore}
                onChange={(value) => set("hadTierBefore", value)}
                error={errors.hadTierBefore}
                help="Members who get the tier before this date are added every hour until then; once matched, they keep the previous terms until the date below."
              />
              <div className="space-y-1.5">
                <Label>Held through</Label>
                <div className="flex flex-wrap gap-4 pt-2">
                  {(
                    Object.keys(
                      POSTPONEMENT_ROUTE_LABELS,
                    ) as PostponementRoute[]
                  ).map((route) => (
                    <label
                      key={route}
                      className="flex cursor-pointer items-center gap-2 text-sm"
                    >
                      <Checkbox
                        checked={form.hadTierRoutes.includes(route)}
                        onCheckedChange={(checked) =>
                          toggleRoute(route, checked === true)
                        }
                      />
                      {POSTPONEMENT_ROUTE_LABELS[route]}
                    </label>
                  ))}
                </div>
                <FieldHelp error={errors.hadTierRoutes} />
              </div>
            </div>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <UtcDateField
            id="postponement-until"
            label="Until"
            value={form.until}
            onChange={(value) => set("until", value)}
            error={errors.until}
            help="Purchases from this instant get today's terms."
          />
          <div className="space-y-1.5">
            <Label htmlFor="postponement-note">Note</Label>
            <Input
              id="postponement-note"
              value={form.note}
              maxLength={500}
              onChange={(event) => set("note", event.target.value)}
              placeholder="e.g. Complaints about the 4 Jan change (T-802)"
            />
            <FieldHelp help="Shown in the rules list and the audit log." />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            onClick={() => load.mutate(request)}
            disabled={load.isPending || Object.keys(errors).length > 0}
            className="cursor-pointer"
          >
            {load.isPending ? <Loader2 className="animate-spin" /> : <Eye />}
            Preview
          </Button>
          <Button
            variant="outline"
            onClick={() => setForm(EMPTY_FORM)}
            className="cursor-pointer"
          >
            <X />
            Clear
          </Button>
          {stale && (
            <span className="text-xs text-amber-700">
              The rule changed while its preview loaded: preview again.
            </span>
          )}
        </div>
      </div>

      {preview && !stale && (
        <RulePreviewDialog
          preview={preview.result}
          request={preview.request}
          onClose={() => setPreview(null)}
          onSaved={(next, saved) => {
            onSaved(next);
            setPreview(null);
            // Only the rule just saved: a later draft is kept.
            setForm((prev) =>
              sameRequest(postponementRequest(prev), saved) ? EMPTY_FORM : prev,
            );
          }}
        />
      )}
    </Group>
  );
}

function RulePreviewDialog({
  preview,
  request,
  onClose,
  onSaved,
}: {
  preview: TermsPostponementPreview;
  request: TermsPostponementInput;
  onClose: () => void;
  onSaved: (
    next: TermsPostponementOverview,
    saved: TermsPostponementInput,
  ) => void;
}) {
  const [reason, setReason] = useState("");
  const save = useMutation({
    mutationFn: async () =>
      (
        await saveTermsPostponement({
          rule: request,
          confirmation: preview.confirmation,
          reason: reason.trim() || undefined,
        })
      ).data.data,
    onSuccess: () => toast.success("Rule added"),
    onSettled: (next) => next && onSaved(next, request),
  });
  const named = preview.matchedCount + preview.excludedCount;

  return (
    <Dialog
      open
      // Not while saving: its completion would land on whatever the form
      // holds by then.
      onOpenChange={(open) => (open || save.isPending ? null : onClose())}
    >
      <DialogContent className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Review the rule</DialogTitle>
          <DialogDescription>
            {preview.rule.tiers.map(tierName).join(", ")} keep the previous
            terms until {formatUtc(preview.rule.until)}. Nothing is saved until
            you confirm.
          </DialogDescription>
        </DialogHeader>

        <Warnings warnings={preview.warnings} />

        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Stat
            label={preview.rule.kind === "referrals" ? "Referred" : "Named"}
            value={named}
          />
          <Stat label="Matched" value={preview.matchedCount} />
          <Stat label="On a covered tier now" value={preview.coveredNowCount} />
          <Stat label="Not found" value={preview.notFound.length} />
        </dl>
        <p className="text-xs text-gray-500">
          Matched by tier now:{" "}
          {(Object.keys(preview.byTier) as CashbackBandsTier[])
            .map(
              (tier) =>
                `${CASHBACK_BANDS_TIER_LABELS[tier]} ${preview.byTier[tier]}`,
            )
            .join(" · ")}
          {preview.rule.referrer && (
            <>
              {" "}
              · Referrer{" "}
              <Link
                href={`/users/${preview.rule.referrer.userId}`}
                className="text-indigo-600 hover:underline"
                target="_blank"
              >
                {preview.rule.referrer.username ?? preview.rule.referrer.userId}
              </Link>
            </>
          )}
        </p>

        {preview.notFound.length > 0 && (
          <p className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <strong>Matched nobody:</strong> {preview.notFound.join(", ")}
          </p>
        )}

        <TermsTable
          rows={[
            {
              label: preview.savesPreviousTerms
                ? "Previous (saved now)"
                : "Previous",
              band: preview.previousTerms.band,
              fee: preview.previousTerms.cardPaymentFee,
            },
          ]}
        />

        {preview.members.length > 0 && (
          <div className="max-h-72 overflow-y-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Member</TableHead>
                  <TableHead>Tier now</TableHead>
                  <TableHead>Keeps them until</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {preview.members.map((member) => (
                  <TableRow
                    key={member.userId}
                    className={cn(member.excluded && "text-gray-400")}
                  >
                    <TableCell>
                      <Link
                        href={`/users/${member.userId}`}
                        className="hover:underline"
                        target="_blank"
                      >
                        {member.username ?? member.userId}
                      </Link>
                    </TableCell>
                    <TableCell>
                      {member.tier
                        ? CASHBACK_BANDS_TIER_LABELS[member.tier]
                        : "Unknown"}
                      {!member.excluded && !member.coveredNow && (
                        <span className="ml-1 text-xs text-amber-700">
                          (not covered now)
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs">
                      {member.excluded
                        ? `Not matched: ${member.excluded}`
                        : formatUtc(member.until)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        {preview.members.length < named && (
          <p className="text-xs text-gray-500">
            Showing the first {preview.members.length} of {named}.
          </p>
        )}

        <ReasonField
          value={reason}
          onChange={setReason}
          disabled={save.isPending}
          id="postponement-reason"
        />
        <SaveError error={save.error} />
        <DialogFooter>
          <Button
            variant="outline"
            onClick={onClose}
            disabled={save.isPending}
            className="cursor-pointer"
          >
            Cancel
          </Button>
          <Button
            onClick={() => save.mutate()}
            disabled={save.isPending || named === 0}
            className="cursor-pointer"
          >
            {save.isPending && <Loader2 className="animate-spin" />}
            Confirm and add
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RulesTable({
  rules,
  onSaved,
}: {
  rules: TermsPostponementRule[];
  onSaved: (next: TermsPostponementOverview) => void;
}) {
  const [removal, setRemoval] = useState<TermsPostponementRemovePreview | null>(
    null,
  );
  const load = useMutation({
    mutationFn: async (id: string) =>
      (await previewRemoveTermsPostponement(id)).data.data,
    onSuccess: setRemoval,
    onError: (error) => toast.error(describeApiError(error)),
  });

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Who</TableHead>
            <TableHead>Tiers</TableHead>
            <TableHead>Until</TableHead>
            <TableHead>Matched</TableHead>
            <TableHead>Note</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rules.map((rule) => (
            <TableRow key={rule.id}>
              <TableCell className="text-sm">
                {rule.kind === "referrals" ? (
                  <>
                    Referrals of{" "}
                    {rule.referrer ? (
                      <Link
                        href={`/users/${rule.referrer.userId}`}
                        className="text-indigo-600 hover:underline"
                      >
                        {rule.referrer.username ?? rule.referrer.userId}
                      </Link>
                    ) : (
                      "—"
                    )}
                    {rule.includeReferrer && " (and the referrer)"}
                  </>
                ) : (
                  `${rule.userCount} member${rule.userCount === 1 ? "" : "s"} listed`
                )}
                {rule.hadTierBefore && (
                  <div className="text-xs text-gray-500">
                    Had the tier before {formatUtc(rule.hadTierBefore)} (
                    {rule.hadTierRoutes
                      .map((route) => POSTPONEMENT_ROUTE_LABELS[route])
                      .join(", ")}
                    )
                  </div>
                )}
                <div className="text-xs text-gray-400">
                  Added {formatUtc(rule.createdAt)} by {rule.createdBy}
                </div>
              </TableCell>
              <TableCell className="text-sm">
                {rule.tiers.map(tierName).join(", ")}
              </TableCell>
              <TableCell className="text-sm">
                {formatUtc(rule.until)}
                {rule.status !== "active" && (
                  <Badge variant="muted" className="ml-2">
                    {rule.status === "removed" ? "Removed" : "Ended"}
                  </Badge>
                )}
              </TableCell>
              <TableCell className="text-sm">
                {rule.matchedCount}
                {rule.matchedAt && (
                  <div className="text-xs text-gray-400">
                    checked {formatUtc(rule.matchedAt)}
                  </div>
                )}
              </TableCell>
              <TableCell className="max-w-56 text-xs text-gray-600">
                {rule.note || "—"}
              </TableCell>
              <TableCell className="text-right">
                {rule.status === "active" && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => load.mutate(rule.id)}
                    disabled={load.isPending}
                    className="cursor-pointer"
                  >
                    {load.isPending && load.variables === rule.id ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <Trash2 />
                    )}
                    Remove…
                  </Button>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {removal && (
        <RemoveRuleDialog
          removal={removal}
          onClose={() => setRemoval(null)}
          onSaved={(next) => {
            onSaved(next);
            setRemoval(null);
          }}
        />
      )}
    </>
  );
}

function RemoveRuleDialog({
  removal,
  onClose,
  onSaved,
}: {
  removal: TermsPostponementRemovePreview;
  onClose: () => void;
  onSaved: (next: TermsPostponementOverview) => void;
}) {
  const [reason, setReason] = useState("");
  const save = useMutation({
    mutationFn: async () =>
      (
        await removeTermsPostponement(removal.rule.id, {
          confirmation: removal.confirmation,
          reason: reason.trim() || undefined,
        })
      ).data.data,
    onSuccess: (next) => {
      toast.success("Rule removed");
      onSaved(next);
    },
  });

  return (
    <Dialog
      open
      // Not while saving: its completion would land on whatever the form
      // holds by then.
      onOpenChange={(open) => (open || save.isPending ? null : onClose())}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Remove this rule?</DialogTitle>
          <DialogDescription>
            Nothing is changed until you confirm.
          </DialogDescription>
        </DialogHeader>
        <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {removal.membersReturning} member
            {removal.membersReturning === 1 ? "" : "s"} move to today&apos;s
            terms from their next purchase, on the tiers no other rule covers
            them on. On a tier another rule also covers, they keep the previous
            terms.
          </span>
        </div>
        <p className="text-sm text-gray-600">
          {removal.rule.tiers.map(tierName).join(", ")} until{" "}
          {formatUtc(removal.rule.until)} · {removal.rule.matchedCount} matched
          {removal.rule.note && ` · ${removal.rule.note}`}
        </p>
        <ReasonField
          value={reason}
          onChange={setReason}
          disabled={save.isPending}
          id="postponement-remove-reason"
        />
        <SaveError error={save.error} />
        <DialogFooter>
          <Button
            variant="outline"
            onClick={onClose}
            disabled={save.isPending}
            className="cursor-pointer"
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => save.mutate()}
            disabled={save.isPending}
            className="cursor-pointer"
          >
            {save.isPending && <Loader2 className="animate-spin" />}
            Confirm and remove
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function UtcDateField({
  id,
  label,
  value,
  onChange,
  error,
  help,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  help: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {label}
        <InfoTooltip text="Typed and shown in UTC, not your local time." />
      </Label>
      <Input
        id={id}
        type="datetime-local"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
      />
      <FieldHelp error={error} help={help} />
    </div>
  );
}

function FieldHelp({ error, help }: { error?: string; help?: string }) {
  if (!error && !help) return null;
  return (
    <p className={cn("text-xs", error ? "text-red-600" : "text-gray-500")}>
      {error ?? help}
    </p>
  );
}

function Warnings({ warnings }: { warnings: string[] }) {
  if (warnings.length === 0) return null;
  return (
    <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <ul className="list-disc space-y-1 pl-4">
        {warnings.map((warning, index) => (
          <li key={`${index}-${warning}`}>{warning}</li>
        ))}
      </ul>
    </div>
  );
}

function ReasonField({
  id,
  value,
  onChange,
  disabled,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>Reason</Label>
      <Textarea
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={500}
        disabled={disabled}
      />
      <p className="text-muted-foreground text-xs">
        Optional. Saved with the change and your name.
      </p>
    </div>
  );
}

function SaveError({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <p className="flex gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-800">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <span>
        <strong>Not saved.</strong>{" "}
        {statusOf(error) === 409
          ? `${describeApiError(error)} Close this and preview again.`
          : describeApiError(error)}
      </span>
    </p>
  );
}

function tierLabel(rank: 1 | 2 | 3): string {
  return CASHBACK_BANDS_TIER_LABELS[
    rank === 3 ? "ultra" : rank === 2 ? "prime" : "core"
  ];
}

function tierName(tier: CashbackBandsTier): string {
  return CASHBACK_BANDS_TIER_LABELS[tier];
}

function sourceLabel(previous: PreviousTermsView): string {
  switch (previous.source) {
    case "first-rule":
      return "when the first rule was added";
    case "terms-change":
      return "before the first change to the terms";
    case "admin":
      return "by hand";
    default:
      return "—";
  }
}
