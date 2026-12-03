"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Play,
  Search,
  Wand2,
} from "lucide-react";
import { toast } from "sonner";

import api, { applyCategoryRecheck, previewCategoryRecheck } from "@/lib/api";
import {
  RECHECK_APPLY_SKIP_REASONS,
  RECHECK_SKIP_REASONS,
  defaultRecheckForm,
  formatRate,
  recheckFiltersFromForm,
  type CategoryRecheckForm,
} from "@/lib/category-recheck";
import { formatCashbackMoney, formatCashbackTotals } from "@/lib/card-transactions";
import { formatDateTime } from "@/lib/utils";
import type {
  CategoryRecheckApplyResult,
  CategoryRecheckFilters,
  CategoryRecheckPlan,
  CategoryRecheckRow,
  CategoryRecheckSkipReason,
  CategoryRecheckTotal,
  FullRewardsConfig,
} from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { CopyButton } from "@/components/ui/copy-button";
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

const TIER_LABEL: Record<CategoryRecheckRow["tier"], string> = {
  core: "Core",
  prime: "Prime",
  ultra: "Ultra",
};

/**
 * Re-check held card cashback against today's subscription category list.
 *
 * A purchase's category rate is decided when its cashback accrues, by its
 * merchant name against the list as it stood then, and written onto the row.
 * So when the list was wrong — Amazon Prime missing from Streaming, YouTube
 * Premium filed under Music (T-413, T-370) — fixing the list fixes the next
 * charge only. This finds the purchases the corrected list would have paid at
 * a category rate and, once approved, pays them that:
 *
 * - a **held** purchase becomes the subscription discount it should have been
 *   and pays the category figure on its usual payout date;
 * - a **paid** one (only with "include paid") gets a top-up for the difference
 *   on the next hourly payout run.
 *
 * Priced by the same rules as the accrual — the tier held that day, one
 * purchase per category per month, the tier's category limit and its monthly
 * cap — so the preview is what applying pays. Nothing moves until Apply, and
 * the backend re-checks every row before writing it.
 */
export default function CategoryCashbackRecheckBulk({
  open,
}: {
  open: boolean;
}) {
  const [form, setForm] = useState<CategoryRecheckForm>(() =>
    defaultRecheckForm(new Date()),
  );
  const [plan, setPlan] = useState<CategoryRecheckPlan | null>(null);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [result, setResult] = useState<CategoryRecheckApplyResult | null>(null);

  // The live categories, for the filter. Read once the section is opened.
  const categoriesQuery = useQuery({
    queryKey: ["rewards-config", "subscription-categories"],
    queryFn: async () =>
      (
        await api.get<FullRewardsConfig>("/admin/v1/rewards-config")
      ).data.subscriptionDiscount.categories.filter(
        (category) => category.enabled !== false,
      ),
    enabled: open,
  });
  const categories = categoriesQuery.data ?? [];

  const previewMutation = useMutation({
    mutationFn: async (filters: CategoryRecheckFilters) =>
      (await previewCategoryRecheck(filters)).data.data,
    onSuccess: (data) => {
      setPlan(data);
      setSelected(new Set());
      setSearch("");
    },
  });

  const applyMutation = useMutation({
    mutationFn: async ({
      filters,
      ids,
    }: {
      filters: CategoryRecheckFilters;
      ids: string[];
    }) => (await applyCategoryRecheck(filters, ids, reason.trim())).data.data,
    onSuccess: (data, { filters }) => {
      setResult(data);
      setIsConfirmOpen(false);
      setReason("");
      setSelected(new Set());

      if (data.applied.length > 0) {
        toast.success(
          `${data.applied.length} purchase${
            data.applied.length === 1 ? "" : "s"
          } corrected`,
          { description: totalsLabel(data.totals) },
        );
      } else {
        toast.warning("Nothing corrected — every row was skipped");
      }

      // Show what is left, against the same window.
      previewMutation.mutate(filters);
    },
  });

  const rows = useMemo(() => plan?.rows ?? [], [plan]);
  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter((row) =>
      [
        row.username,
        row.merchantName,
        row.matchedAlias,
        row.transactionId,
        row.userId,
        row.categoryLabel,
      ].some((value) => value?.toLowerCase().includes(term)),
    );
  }, [rows, search]);

  const selectedRows = useMemo(
    () => rows.filter((row) => selected.has(row.cashbackId)),
    [rows, selected],
  );
  const selectedTotals = useMemo(() => totalsOf(selectedRows), [selectedRows]);
  const selectedTopUps = selectedRows.filter((row) => row.action === "top_up");
  const visibleSelectedCount = visible.filter((row) =>
    selected.has(row.cashbackId),
  ).length;
  const headerChecked =
    visible.length > 0 && visibleSelectedCount === visible.length
      ? true
      : visibleSelectedCount > 0
        ? "indeterminate"
        : false;

  const toggleRow = (id: string, checked: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });

  const toggleAllVisible = () =>
    setSelected((current) => {
      const next = new Set(current);
      const selectAll = headerChecked !== true;
      for (const row of visible) {
        if (selectAll) next.add(row.cashbackId);
        else next.delete(row.cashbackId);
      }
      return next;
    });

  const runPreview = () => {
    const parsed = recheckFiltersFromForm(form);
    if ("error" in parsed) {
      toast.error(parsed.error);
      return;
    }
    setResult(null);
    previewMutation.mutate(parsed.filters);
  };

  const toggleCategory = (key: string, checked: boolean) =>
    setForm((current) => ({
      ...current,
      categoryKeys: checked
        ? [...new Set([...current.categoryKeys, key])]
        : current.categoryKeys.filter((entry) => entry !== key),
    }));

  if (!open && !plan) return null;

  const skipped = Object.entries(plan?.skippedByReason ?? {}) as [
    CategoryRecheckSkipReason,
    number,
  ][];

  return (
    <div className="space-y-4">
      {result && (
        <ApplyResult result={result} onDismiss={() => setResult(null)} />
      )}

      <div className="grid gap-4 rounded-md border border-gray-200 bg-gray-50 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor="category-recheck-from">Accrued from</Label>
          <Input
            id="category-recheck-from"
            type="date"
            value={form.fromDay}
            onChange={(event) =>
              setForm({ ...form, fromDay: event.target.value })
            }
            className="bg-white"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="category-recheck-to">Accrued to (inclusive)</Label>
          <Input
            id="category-recheck-to"
            type="date"
            value={form.toDay}
            onChange={(event) => setForm({ ...form, toDay: event.target.value })}
            className="bg-white"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="category-recheck-merchant">Merchant contains</Label>
          <Input
            id="category-recheck-merchant"
            value={form.merchantContains}
            onChange={(event) =>
              setForm({ ...form, merchantContains: event.target.value })
            }
            placeholder="e.g. Amazon Prime"
            maxLength={80}
            className="bg-white"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="category-recheck-user">User id</Label>
          <Input
            id="category-recheck-user"
            value={form.userId}
            onChange={(event) =>
              setForm({ ...form, userId: event.target.value })
            }
            placeholder="Every user"
            className="bg-white font-mono"
          />
        </div>

        <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
          <span className="text-sm font-medium text-gray-700">
            Categories{" "}
            <span className="font-normal text-gray-500">
              (none ticked: every live category)
            </span>
          </span>
          <div className="flex flex-wrap gap-x-4 gap-y-2 pt-1">
            {categoriesQuery.isLoading && (
              <span className="text-xs text-gray-500">Loading…</span>
            )}
            {categories.map((category) => (
              <label
                key={category.key}
                className="flex cursor-pointer items-center gap-2 text-sm text-gray-700"
              >
                <Checkbox
                  checked={form.categoryKeys.includes(category.key)}
                  onCheckedChange={(value) =>
                    toggleCategory(category.key, value === true)
                  }
                />
                {category.label}
              </label>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2 lg:justify-end">
          <Switch
            checked={form.includePaid}
            onCheckedChange={(checked) =>
              setForm({ ...form, includePaid: checked })
            }
            aria-labelledby="category-recheck-paid-label"
          />
          <span
            id="category-recheck-paid-label"
            className="text-sm text-gray-700"
            title="Purchases already paid at the regular rate get a top-up for the difference on the next hourly run. Dollar cashback only; euro rows are listed as skipped."
          >
            Include paid (top-ups)
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2 lg:col-span-4">
          <p className="text-xs text-gray-500">
            Priced by the accrual&apos;s own rules: the tier held that day, one
            purchase per category per month, the tier&apos;s category limit and
            its monthly cap. Preview writes nothing.
          </p>
          <Button
            onClick={runPreview}
            disabled={previewMutation.isPending || applyMutation.isPending}
            className="cursor-pointer"
          >
            {previewMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            Preview
          </Button>
        </div>
      </div>

      {plan && (
        <>
          <div className="space-y-1 text-sm text-gray-600">
            {plan.disabledReason ? (
              <p className="text-amber-700">{plan.disabledReason}</p>
            ) : (
              <p>
                {plan.scanned.toLocaleString()} purchase
                {plan.scanned === 1 ? "" : "s"} read · {plan.matched} match a
                category today ·{" "}
                <span className="font-semibold text-gray-900">
                  {plan.rows.length} to correct
                </span>
                {plan.totals.length > 0 && (
                  <>
                    {" "}
                    ·{" "}
                    <span className="font-semibold text-gray-900">
                      +{totalsLabel(plan.totals)}
                    </span>
                  </>
                )}
              </p>
            )}
            <p className="text-xs text-gray-500">
              {formatDateTime(plan.filters.from)} –{" "}
              {formatDateTime(plan.filters.to)}
              {plan.filters.includePaid
                ? " · held and paid purchases"
                : " · held purchases only"}{" "}
              · loaded {formatDateTime(plan.generatedAt)}
            </p>
            {plan.truncated && (
              <p className="text-xs text-amber-700">
                More corrections exist than are listed. Apply these, then
                preview again for the rest — or narrow the window.
              </p>
            )}
          </div>

          {skipped.length > 0 && (
            <details className="rounded-md border border-gray-200 px-3 py-2 text-sm">
              <summary className="cursor-pointer text-gray-700">
                {skipped.reduce((sum, [, count]) => sum + count, 0)} matched
                purchase(s) left as they are
              </summary>
              <ul className="mt-2 space-y-1 text-xs text-gray-600">
                {skipped.map(([reason, count]) => (
                  <li key={reason}>
                    <span className="font-medium text-gray-900">{count}</span>{" "}
                    — {RECHECK_SKIP_REASONS[reason] ?? reason}
                  </li>
                ))}
              </ul>
            </details>
          )}

          {rows.length === 0 ? (
            <p className="rounded-md border border-dashed border-gray-200 px-4 py-6 text-center text-sm text-gray-500">
              Nothing to correct in this window.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-72">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <Input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Username, merchant, category or tx id"
                    className="pl-8"
                    aria-label="Filter purchases to correct"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-gray-50 px-3 py-2 text-sm">
                <span className="text-gray-700">
                  {selectedRows.length === 0 ? (
                    "Pick rows to correct, or tick the header to pick every row shown."
                  ) : (
                    <>
                      <span className="font-semibold text-gray-900">
                        {selectedRows.length} selected
                      </span>{" "}
                      · {selectedTotals.users} user
                      {selectedTotals.users === 1 ? "" : "s"} · +
                      {formatCashbackTotals(
                        selectedTotals.usd,
                        selectedTotals.eur,
                      )}
                    </>
                  )}
                </span>
                <div className="flex items-center gap-2">
                  {selectedRows.length > 0 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setSelected(new Set())}
                      className="cursor-pointer"
                    >
                      Clear
                    </Button>
                  )}
                  <Button
                    size="sm"
                    onClick={() => setIsConfirmOpen(true)}
                    disabled={
                      selectedRows.length === 0 || applyMutation.isPending
                    }
                    className="cursor-pointer"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    Correct selected
                  </Button>
                </div>
              </div>

              <div className="max-h-[60vh] overflow-auto rounded-md border border-gray-200 [&_[data-slot=table-container]]:overflow-visible">
                <Table>
                  <TableHeader className="sticky top-0 z-10 bg-white shadow-[0_1px_0_0_var(--color-gray-200)]">
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="w-10">
                        <Checkbox
                          checked={headerChecked}
                          onCheckedChange={toggleAllVisible}
                          disabled={visible.length === 0}
                          aria-label="Select every row shown"
                        />
                      </TableHead>
                      <TableHead>User</TableHead>
                      <TableHead>Merchant</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead className="text-right">Now</TableHead>
                      <TableHead className="text-right">Corrected</TableHead>
                      <TableHead className="text-right">Difference</TableHead>
                      <TableHead>Purchased</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visible.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={8}
                          className="py-6 text-center text-gray-500"
                        >
                          No rows match the filter.
                        </TableCell>
                      </TableRow>
                    ) : (
                      visible.map((row) => (
                        <RecheckRow
                          key={row.cashbackId}
                          row={row}
                          checked={selected.has(row.cashbackId)}
                          onCheckedChange={(checked) =>
                            toggleRow(row.cashbackId, checked)
                          }
                        />
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </>
      )}

      <Dialog
        open={isConfirmOpen}
        onOpenChange={(next) => !applyMutation.isPending && setIsConfirmOpen(next)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Correct {selectedRows.length} purchase
              {selectedRows.length === 1 ? "" : "s"}
            </DialogTitle>
            <DialogDescription>
              Pays each the category rate today&apos;s list gives it, across{" "}
              {selectedTotals.users} user{selectedTotals.users === 1 ? "" : "s"}.
            </DialogDescription>
          </DialogHeader>

          <ul className="space-y-1.5 text-xs text-gray-600">
            <li>
              About{" "}
              <span className="font-semibold text-gray-900">
                +{formatCashbackTotals(selectedTotals.usd, selectedTotals.eur)}
              </span>{" "}
              more cashback in total.
            </li>
            {selectedRows.length - selectedTopUps.length > 0 && (
              <li>
                {selectedRows.length - selectedTopUps.length} held purchase
                {selectedRows.length - selectedTopUps.length === 1 ? "" : "s"}{" "}
                become category cashback and pay on their usual payout date.
                Each takes that month&apos;s slot in its category, so a later
                purchase there that month keeps the regular rate.
              </li>
            )}
            {selectedTopUps.length > 0 && (
              <li>
                {selectedTopUps.length} paid purchase
                {selectedTopUps.length === 1 ? "" : "s"} get a top-up on the
                next hourly payout run. The monthly cap and any cashback debt
                still apply.
              </li>
            )}
            <li>
              The backend re-checks every row first and skips any that changed
              since this preview. Each user&apos;s audit trail records it under
              your name.
            </li>
          </ul>

          <div className="space-y-2">
            <Label htmlFor="category-recheck-reason">Reason</Label>
            <Textarea
              id="category-recheck-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={500}
              placeholder="e.g. Amazon Prime added to Streaming — T-413"
              disabled={applyMutation.isPending}
            />
            <p className="text-muted-foreground text-xs">
              Optional. Recorded on every affected user&apos;s audit trail.
            </p>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsConfirmOpen(false)}
              disabled={applyMutation.isPending}
              className="cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              onClick={() =>
                plan &&
                applyMutation.mutate({
                  // The filters the preview ran with, as the backend echoed
                  // them, so the apply recomputes exactly the same plan.
                  filters: plan.filters,
                  ids: selectedRows.map((row) => row.cashbackId),
                })
              }
              disabled={applyMutation.isPending || selectedRows.length === 0}
              className="cursor-pointer"
            >
              {applyMutation.isPending && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              Correct {selectedRows.length}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function RecheckRow({
  row,
  checked,
  onCheckedChange,
}: {
  row: CategoryRecheckRow;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  const money = (value: number) => formatCashbackMoney(value, row.currency);

  return (
    <TableRow data-state={checked ? "selected" : undefined}>
      <TableCell>
        <Checkbox
          checked={checked}
          onCheckedChange={(value) => onCheckedChange(value === true)}
          aria-label={`Select ${row.username ?? row.userId}'s ${
            row.merchantName ?? "purchase"
          }`}
        />
      </TableCell>
      <TableCell>
        <Link
          href={`/users/${row.userId}`}
          className="font-medium text-indigo-600 hover:text-indigo-800 hover:underline"
        >
          {row.username ?? "Unknown user"}
        </Link>
        <div className="text-xs text-gray-500">
          {TIER_LABEL[row.tier]}
          <span
            title={
              row.tierSource === "snapshot"
                ? "From the daily tier snapshot for the purchase day"
                : "No snapshot for that day: the user's tier today"
            }
          >
            {row.tierSource === "snapshot" ? " that day" : " today"}
          </span>
        </div>
      </TableCell>
      <TableCell className="max-w-56 truncate" title={row.merchantName}>
        {row.merchantName ?? "—"}
        <div className="text-xs text-gray-500">
          matched “{row.matchedAlias}”
          {row.merchantCategoryCode && ` · MCC ${row.merchantCategoryCode}`}
        </div>
      </TableCell>
      <TableCell>
        <div className="text-gray-900">{row.categoryLabel}</div>
        <Badge variant={row.action === "top_up" ? "warning" : "info"}>
          {row.action === "top_up" ? "Top-up (paid)" : "Convert (held)"}
        </Badge>
      </TableCell>
      <TableCell className="text-right tabular-nums">
        <div className="text-gray-900">{money(row.currentAmount)}</div>
        <div className="text-xs text-gray-500">
          {row.action === "top_up" ? "paid" : `at ${formatRate(row.fromPercentage)}`}
        </div>
      </TableCell>
      <TableCell className="text-right tabular-nums">
        <div className="text-gray-900">{money(row.newAmount)}</div>
        <div className="text-xs text-gray-500">at {formatRate(row.rate)}</div>
      </TableCell>
      <TableCell className="text-right font-medium text-emerald-700 tabular-nums">
        +{money(row.additional)}
      </TableCell>
      <TableCell className="text-gray-600">
        {formatDateTime(row.purchasedAt)}
        {row.payoutAt && row.action === "convert" && (
          <div className="text-xs text-gray-500">
            pays {formatDateTime(row.payoutAt)}
          </div>
        )}
      </TableCell>
    </TableRow>
  );
}

/** What the last apply did: corrected, and what was skipped and why. */
function ApplyResult({
  result,
  onDismiss,
}: {
  result: CategoryRecheckApplyResult;
  onDismiss: () => void;
}) {
  const corrected = result.applied.length > 0;
  const skippedByReason = new Map<string, number>();
  for (const row of result.skipped) {
    skippedByReason.set(row.reason, (skippedByReason.get(row.reason) ?? 0) + 1);
  }

  return (
    <div
      className={`space-y-2 rounded-md border px-4 py-3 text-sm ${
        corrected
          ? "border-emerald-200 bg-emerald-50"
          : "border-amber-200 bg-amber-50"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="flex items-center gap-2 font-medium text-gray-900">
          {corrected ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          ) : (
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          )}
          {corrected
            ? `${result.applied.length} purchase${
                result.applied.length === 1 ? "" : "s"
              } corrected · +${totalsLabel(result.totals)}`
            : "Nothing was corrected"}
        </p>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-gray-500">
            {result.batchId}
          </span>
          <CopyButton value={result.batchId} label="Batch id" />
          <Button
            size="xs"
            variant="ghost"
            onClick={onDismiss}
            className="cursor-pointer"
          >
            Dismiss
          </Button>
        </div>
      </div>
      {result.expectedBy && (
        <p className="text-gray-600">
          Top-ups pay on the next hourly payout run, by{" "}
          {formatDateTime(result.expectedBy)}. Held purchases pay on their usual
          payout date.
        </p>
      )}
      {[...skippedByReason].map(([reason, count]) => (
        <p key={reason} className="text-gray-600">
          <span className="font-medium text-gray-900">{count} skipped</span> —{" "}
          {RECHECK_APPLY_SKIP_REASONS[
            reason as keyof typeof RECHECK_APPLY_SKIP_REASONS
          ] ?? reason}
        </p>
      ))}
    </div>
  );
}

/** Additional cashback per currency — never added across the two. */
function totalsOf(rows: CategoryRecheckRow[]) {
  let usd = 0;
  let eur = 0;
  for (const row of rows) {
    if (row.currency === "EUR") eur += row.additional;
    else usd += row.additional;
  }
  return {
    users: new Set(rows.map((row) => row.userId)).size,
    usd: Math.round(usd * 100) / 100,
    eur: Math.round(eur * 100) / 100,
  };
}

function totalsLabel(totals: CategoryRecheckTotal[]): string {
  const usd = totals.find((t) => t.currency === "USD")?.additional ?? 0;
  const eur = totals.find((t) => t.currency === "EUR")?.additional ?? 0;
  return formatCashbackTotals(usd, eur);
}
