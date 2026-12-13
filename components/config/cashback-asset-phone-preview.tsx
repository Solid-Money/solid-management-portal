"use client";

import { useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Sparkles,
  Users,
  X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  CASHBACK_ASSET_COPY_GROUPS,
  fillCashbackAssetCopy,
  fitCashbackAssetSample,
  formatCashbackAssetUsd,
  formatResetDate,
  type CashbackAssetCopyGroup,
  type CashbackAssetDraft,
  type CashbackAssetEntryDraft,
} from "@/lib/cashback-asset";
import { formatUtc, utcInputToIso } from "@/lib/referral-v4";
import { cn } from "@/lib/utils";
import type { CashbackAssetKey } from "@/types";

/** Stock assets wait for the market to open; the rest convert. */
const STOCKS: readonly CashbackAssetKey[] = ["ANT", "SPCX", "AAPL", "NVDA"];

/**
 * Amounts for the mock only, so a line with `{amount}` reads as it will. They
 * are not read from anywhere and never sent: the app shows the user's own.
 */
const SAMPLE_READY_USD = [32.1, 10.72, 4.5];
const SAMPLE_PENDING_USD = 9;
const SAMPLE_HELD_USD = 12.4;
/** The date the notice shows when none is set yet. */
const SAMPLE_CUTOFF = "2027-01-15T00:00:00.000Z";
const SAMPLE_RESET = "2027-04-01T00:00:00.000Z";

const COLOR = /^#[0-9A-Fa-f]{6}$/;
const tintOf = (entry: CashbackAssetEntryDraft | undefined) =>
  entry && COLOR.test(entry.color) ? entry.color : "#94F27F";
const nameOf = (entry: CashbackAssetEntryDraft | undefined) =>
  entry?.label.trim() || entry?.key || "";
const usd = formatCashbackAssetUsd;

/**
 * A rough phone mock of each screen with the form's copy, colours and rules,
 * so an admin sees a line in place before saving. The app is the real
 * rendering (Eli's design, T-506); amounts here are samples.
 */
export function CashbackAssetPhonePreview({
  draft,
  group,
}: {
  draft: CashbackAssetDraft;
  group: CashbackAssetCopyGroup;
}) {
  const offered = draft.assets.filter((entry) => entry.enabled);
  const [cardKey, setCardKey] = useState<CashbackAssetKey | null>(null);
  const [belowMinimum, setBelowMinimum] = useState(false);
  const card = offered.find((entry) => entry.key === cardKey) ?? offered[0];
  const fallback =
    draft.assets.find((entry) => entry.key === draft.defaultAsset) ?? card;
  const share = Number(draft.fuseShare);
  const sharePct = Number.isFinite(share) ? share : 0;
  const example = Number(draft.exampleUsd);
  const exampleUsd = Number.isFinite(example) && example > 0 ? example : 10;
  const minClaim = Number(draft.minClaimUsd);
  // The below-minimum state only exists with a minimum to be under.
  const hasMinimum = Number.isFinite(minClaim) && minClaim > 0;

  // The sample is fitted between the minimum and maximum claim, so the
  // claimable screens show an amount that could be claimed; the
  // below-minimum state has its own sample.
  const sample = fitCashbackAssetSample(
    SAMPLE_READY_USD.slice(0, offered.length),
    minClaim,
    Number(draft.maxClaimUsd),
  );
  const ready = offered
    .slice(0, sample.length)
    .map((entry, i) => ({ entry, usd: sample[i] }));
  const readyUsd = ready.reduce((sum, row) => sum + row.usd, 0);
  // A pending sample on an asset that isn't also ready, when there is one;
  // with three or fewer assets every one is ready, and an asset can have both,
  // so the sample falls back to one already shown as ready.
  const notReady = (entry: (typeof offered)[number]) =>
    !ready.some((r) => r.entry.key === entry.key);
  const pendingEntry =
    offered.find((entry) => STOCKS.includes(entry.key) && notReady(entry)) ??
    offered.find(notReady) ??
    offered.find((entry) => STOCKS.includes(entry.key)) ??
    offered[0];
  const pendingStock = pendingEntry ? STOCKS.includes(pendingEntry.key) : false;
  const copy = draft.copy;
  const fill = fillCashbackAssetCopy;
  // The app shows the cutoff notice only once a cutoff is set.
  const cutoff = utcInputToIso(draft.payout?.legacyPayoutsEndAt.trim() ?? "");
  const label = CASHBACK_ASSET_COPY_GROUPS.find((g) => g.key === group)?.label;

  const pickerScreen = (variant: "settings" | "onboarding" | "unavailable") => {
    const shown =
      variant === "unavailable"
        ? (offered.find((entry) => entry.blockedCountries.trim() !== "") ??
          card)
        : card;
    const isFuse = shown?.key === "FUSE";
    const name = nameOf(shown);
    const userUsd = isFuse ? exampleUsd : exampleUsd * (1 - sharePct / 100);
    const available = offered
      .filter((entry) => entry.blockedCountries.trim() === "")
      .map(nameOf);
    return (
      <div className="flex flex-col items-center gap-3">
        <TopBar
          title={
            variant === "onboarding" ? copy.onboardingTitle : copy.pickerTitle
          }
        />
        <AssetCardMock
          entry={shown}
          badge={
            variant === "unavailable"
              ? copy.unavailableBadge
              : isFuse
                ? copy.feeFreeBadge
                : `${formatPercent(100 - sharePct)}`
          }
          line={variant === "unavailable" ? copy.unavailableReason : undefined}
          selected={variant !== "unavailable"}
          dimmed={variant === "unavailable"}
        />
        <div className="flex gap-1">
          {offered.map((entry) => (
            <button
              key={entry.key}
              type="button"
              onClick={() => setCardKey(entry.key)}
              className={cn(
                "h-1 cursor-pointer rounded-full",
                entry.key === shown?.key ? "w-4 bg-white" : "w-1 bg-white/30",
              )}
              aria-label={`Show ${nameOf(entry)}`}
            />
          ))}
        </div>
        {variant === "unavailable" ? (
          <div className="space-y-1 text-center">
            <p className="text-[10px] text-white/50">
              {copy.unavailableReason}
            </p>
            <p className="text-base font-semibold">{copy.unavailableTitle}</p>
            <p className="text-[10px] text-white/50">
              {fill(copy.unavailableNote, { assets: joinNames(available) })}
            </p>
          </div>
        ) : (
          <div className="space-y-1 text-center">
            <p className="text-[10px] text-white/50">
              {fill(copy.exampleLead, { example: usd0(exampleUsd) })}
            </p>
            <p className="text-base font-semibold">
              {fill(copy.exampleResult, { amount: usd0(userUsd), asset: name })}
            </p>
            <p className="text-[10px] text-white/50">
              {isFuse
                ? fill(copy.feeFreeNote, { asset: name })
                : fill(copy.poolNote, { percent: formatPercent(sharePct) })}
            </p>
          </div>
        )}
        <div
          className={cn(
            "w-full rounded-full py-2 text-center text-xs font-semibold",
            variant === "unavailable"
              ? "bg-white/10 text-white/40"
              : "bg-white text-black",
          )}
        >
          {variant === "onboarding"
            ? copy.onboardingConfirmLabel
            : fill(copy.confirmLabel, { asset: name })}
        </div>
        <p className="text-center text-[9px] leading-snug text-white/40">
          {variant === "onboarding"
            ? copy.onboardingFootnote
            : copy.pickerFootnote}
        </p>
        {variant === "settings" && (
          <p className="text-center text-[9px] text-white/30">
            Also: “{fill(copy.selectedLabel, { asset: name })}” · “
            {fill(copy.limitReachedLabel, {
              date: formatResetDate(SAMPLE_RESET),
            })}
            ” · toast “{fill(copy.changedToast, { asset: name })}”
          </p>
        )}
      </div>
    );
  };

  const rewardsScreen = (variant: "full" | "minimum" | "empty") => {
    const shownReady =
      variant === "minimum"
        ? [{ entry: ready[0]?.entry, usd: Math.max(0, (minClaim || 1) / 2) }]
        : ready;
    const total = shownReady.reduce((sum, row) => sum + row.usd, 0);
    const isFuse = fallback?.key === "FUSE";
    return (
      <div className="flex flex-col gap-2">
        <TopBar title={copy.rewardsTitle} />
        {variant === "empty" ? (
          <div className="flex flex-col items-center gap-2 py-6 text-center">
            <p className="text-sm font-semibold">{copy.emptyTitle}</p>
            <p className="text-[10px] leading-snug text-white/50">
              {copy.emptyBody}
            </p>
            <Pill className="w-full bg-white text-black">
              {copy.emptyPickButton}
            </Pill>
            <Pill className="w-full bg-white/10">{copy.emptyInviteButton}</Pill>
          </div>
        ) : (
          <>
            <div className="text-center">
              <p className="text-[10px] text-white/50">{copy.readyLabel}</p>
              <p className="text-2xl font-semibold">{usd(total)}</p>
              <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[9px]">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                {fill(copy.pendingPill, { amount: usd(SAMPLE_PENDING_USD) })}
              </span>
            </div>
            {!draft.claimEnabled ? (
              <>
                <Pill className="bg-white/10 text-white/40">
                  {copy.claimAllLabel}
                </Pill>
                <p className="text-center text-[9px] text-white/30">
                  Claims are off: every Claim button is dimmed.
                </p>
              </>
            ) : variant === "minimum" ? (
              <>
                <Pill className="bg-white/10 text-white/40">
                  {copy.claimAllLabel}
                </Pill>
                <p className="text-center text-[9px] text-white/50">
                  {fill(copy.minClaimNote, {
                    min: usd(Number.isFinite(minClaim) ? minClaim : 0),
                    amount: usd(total),
                  })}
                </p>
              </>
            ) : (
              <Pill className="bg-white text-black">{copy.claimAllLabel}</Pill>
            )}
          </>
        )}
        <Row>
          <AssetDot entry={fallback} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[11px] font-medium">
              {fill(copy.assetRowTitle, { asset: nameOf(fallback) })}
            </p>
            <p className="text-[9px] text-white/50">
              {isFuse
                ? copy.assetRowFeeFree
                : fill(copy.assetRowPartial, {
                    percent: formatPercent(100 - sharePct),
                  })}
            </p>
          </div>
          <span className="text-[10px] text-white/60">{copy.changeLabel}</span>
          <ChevronRight className="h-3 w-3 text-white/60" />
        </Row>
        {variant !== "empty" && (
          <>
            <p className="text-[10px] text-white/50">{copy.readyLabel}</p>
            <div className="divide-y divide-white/5 rounded-xl bg-white/5">
              {shownReady.map((row) => (
                <div
                  key={row.entry?.key}
                  className="flex items-center gap-2 p-2"
                >
                  <AssetDot entry={row.entry} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-medium">
                      {nameOf(row.entry)}
                    </p>
                    {row.entry?.apyPercent.trim() && (
                      <Tag className="bg-green-500/15 text-green-400">
                        {fill(copy.apyTag, { apy: `${row.entry.apyPercent}%` })}
                      </Tag>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] font-semibold">{usd(row.usd)}</p>
                    <p className="text-[8px] text-white/40">
                      {row.entry?.payoutToken}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "rounded-full bg-white/10 px-2 py-1 text-[9px]",
                      !draft.claimEnabled && "text-white/40",
                    )}
                  >
                    {copy.claimLabel}
                  </span>
                </div>
              ))}
            </div>
            {pendingEntry && (
              <>
                <p className="text-[10px] text-white/50">
                  {copy.pendingSection}
                </p>
                <div className="rounded-xl bg-white/5 p-2">
                  <div className="flex items-center gap-2">
                    <AssetDot entry={pendingEntry} />
                    <div className="flex-1">
                      <p className="text-[11px] font-medium">
                        {nameOf(pendingEntry)}
                      </p>
                      <Tag className="bg-amber-500/15 text-amber-400">
                        {pendingStock
                          ? copy.marketClosedTag
                          : copy.convertingTag}
                      </Tag>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] font-semibold">
                        {usd(SAMPLE_PENDING_USD)}
                      </p>
                      <p className="text-[8px] text-white/40">
                        {copy.pendingStatus}
                      </p>
                    </div>
                  </div>
                  <p className="mt-1.5 border-t border-white/5 pt-1.5 text-[9px] text-white/50">
                    {fill(
                      pendingStock
                        ? copy.marketClosedNote
                        : copy.convertingNote,
                      {
                        asset: nameOf(pendingEntry),
                      },
                    )}
                  </p>
                </div>
              </>
            )}
            <Row>
              <span className="flex-1 text-[11px] font-medium">
                {copy.historyLink}
              </span>
              <ChevronRight className="h-3 w-3 text-white/60" />
            </Row>
            <p className="text-center text-[8px] leading-snug text-white/40">
              {copy.rewardsFootnote}
            </p>
          </>
        )}
      </div>
    );
  };

  const historyScreen = () => {
    // An older backend sends no AI API lines: its history has no such rows.
    const aiApi = !draft.copyNotServed.includes("sourceAiApi");
    const rows = [
      {
        source: "card",
        entry: ready[0]?.entry,
        usd: 1.2,
        status: copy.statusReady,
        ready: true,
      },
      {
        source: "card",
        entry: pendingEntry,
        usd: SAMPLE_PENDING_USD,
        status: copy.pendingStatus,
        pending: true,
      },
      {
        source: "referral",
        entry: offered.find((e) => e.key === "FUSE") ?? ready[0]?.entry,
        usd: 5,
        status: copy.statusReady,
        ready: true,
      },
      ...(aiApi
        ? [
            {
              // Held: in no asset until one is picked, so none is shown.
              source: "ai",
              entry: undefined,
              usd: 2.5,
              status: copy.statusHeld,
              pending: true,
              held: true,
            },
          ]
        : []),
      {
        source: "card",
        entry: ready[1]?.entry,
        usd: 3.6,
        status: copy.statusClaimed,
      },
    ];
    return (
      <div className="flex flex-col gap-2">
        <TopBar title={copy.historyTitle} />
        <div className="flex gap-1">
          <Pill className="bg-white px-2 text-black">{copy.filterAll}</Pill>
          <Pill className="bg-white/10 px-2">{copy.filterCard}</Pill>
          <Pill className="bg-white/10 px-2">{copy.filterReferral}</Pill>
          {aiApi && (
            <Pill className="bg-white/10 px-2">{copy.filterAiApi}</Pill>
          )}
        </div>
        <div className="divide-y divide-white/5 rounded-xl bg-white/5">
          {rows.map((row, i) => (
            <div key={i} className="flex items-center gap-2 p-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10">
                {row.source === "card" ? (
                  <CreditCard className="h-3 w-3" />
                ) : row.source === "ai" ? (
                  <Sparkles className="h-3 w-3" />
                ) : (
                  <Users className="h-3 w-3" />
                )}
              </span>
              <div className="flex-1">
                <p className="text-[11px] font-medium">
                  {row.source === "card"
                    ? copy.sourceCard
                    : row.source === "ai"
                      ? copy.sourceAiApi
                      : copy.sourceReferral}
                </p>
                <Tag
                  className={cn(
                    row.ready && "bg-green-500/15 text-green-400",
                    row.pending && "bg-amber-500/15 text-amber-400",
                    !row.ready && !row.pending && "bg-white/10 text-white/60",
                  )}
                >
                  {row.status}
                </Tag>
              </div>
              <div className="text-right">
                <p className="text-[11px] font-semibold">{usd(row.usd)}</p>
                <p className="text-[8px] text-white/40">
                  {row.held
                    ? ""
                    : row.pending
                      ? nameOf(row.entry)
                      : row.entry?.payoutToken}
                </p>
              </div>
            </div>
          ))}
        </div>
        <p className="text-center text-[9px] text-white/40">
          Empty filter: “{copy.historyEmpty}” · sent, not confirmed: “
          {copy.statusProcessing}”
        </p>
      </div>
    );
  };

  const sheet = (body: React.ReactNode) => (
    <div className="flex min-h-[420px] flex-col justify-end">
      <div className="rounded-t-2xl bg-[#1C1C1C] p-3">
        <div className="mx-auto mb-3 h-1 w-8 rounded-full bg-white/20" />
        {body}
      </div>
    </div>
  );
  const assetList = (
    <div className="divide-y divide-white/5 rounded-xl bg-white/5">
      {ready.map((row) => (
        <div key={row.entry.key} className="flex items-center gap-2 p-2">
          <AssetDot entry={row.entry} />
          <span className="flex-1 text-[11px] font-medium">
            {nameOf(row.entry)}
          </span>
          <span className="text-right text-[10px]">
            <span className="block font-semibold">{row.entry.payoutToken}</span>
            <span className="text-[8px] text-white/40">{usd(row.usd)}</span>
          </span>
        </div>
      ))}
    </div>
  );

  const screens: Record<CashbackAssetCopyGroup, () => React.ReactNode> = {
    picker: () => pickerScreen("settings"),
    onboarding: () => pickerScreen("onboarding"),
    unavailable: () => pickerScreen("unavailable"),
    entry: () => (
      <div className="flex min-h-[200px] flex-col justify-center">
        <Row>
          <div className="flex-1">
            <p className="text-[11px] font-medium">{copy.entryTitle}</p>
            <p className="text-[9px] text-white/50">
              {fill(copy.entrySubtitle, {
                ready: usd(readyUsd),
                pending: usd(SAMPLE_PENDING_USD),
              })}
            </p>
          </div>
          <span className="rounded-full bg-[#94F27F] px-3 py-1 text-[10px] font-semibold text-black">
            {copy.entryButton}
          </span>
        </Row>
      </div>
    ),
    settings: () => (
      <div className="flex min-h-[200px] flex-col justify-center">
        <Row>
          <AssetDot entry={fallback} />
          <p className="flex-1 text-[11px] font-medium">
            {copy.settingsRowTitle}
          </p>
          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[9px] text-white/70">
            {nameOf(fallback)}
          </span>
        </Row>
      </div>
    ),
    rewards: () =>
      rewardsScreen(belowMinimum && hasMinimum ? "minimum" : "full"),
    empty: () => rewardsScreen("empty"),
    history: historyScreen,
    claim: () =>
      sheet(
        <div className="space-y-2 text-center">
          <p className="text-sm font-semibold">{copy.claimTitle}</p>
          <p className="text-[10px] text-white/50">{copy.claimAllSubtitle}</p>
          {assetList}
          <div className="flex justify-between px-1 text-[11px]">
            <span className="text-white/50">{copy.totalLabel}</span>
            <span className="font-semibold">{usd(readyUsd)}</span>
          </div>
          <p className="text-[9px] text-white/50">
            {fill(copy.claimPendingNote, { pending: usd(SAMPLE_PENDING_USD) })}
          </p>
          <Pill className="bg-[#94F27F] text-black">
            {fill(copy.claimConfirmLabel, { amount: usd(readyUsd) })}
          </Pill>
          <Pill className="bg-white/10">{copy.cancelLabel}</Pill>
          {!draft.claimEnabled && (
            <p className="text-[9px] text-amber-400">
              Claims are off: users can&apos;t open this sheet until you turn
              them on.
            </p>
          )}
          <p className="text-[9px] text-white/30">
            One asset: “
            {fill(copy.claimOneSubtitle, { asset: nameOf(ready[0]?.entry) })}” ·
            nothing pending: “{copy.claimNote}” · more turned ready meanwhile: “
            {copy.claimChangedNote}”
          </p>
        </div>,
      ),
    success: () =>
      sheet(
        <div className="space-y-2 text-center">
          <span className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-[#94F27F]/20">
            <Check className="h-4 w-4 text-[#94F27F]" />
          </span>
          <p className="text-sm font-semibold">{copy.successTitle}</p>
          <p className="text-[10px] text-white/50">
            {fill(copy.successSubtitle, { amount: usd(readyUsd) })}
          </p>
          {assetList}
          <p className="text-[10px] underline">{copy.viewTransactionLabel} ↗</p>
          <Pill className="bg-[#94F27F] text-black">{copy.successButton}</Pill>
          <p className="text-[9px] text-white/30">
            Partly confirming: “{copy.processingNote}”
          </p>
          <p className="text-[9px] text-white/30">
            Partly not sent: “
            {fill(copy.claimPartialNote, {
              amount: usd(ready[ready.length - 1]?.usd ?? 0),
              assets: ready[ready.length - 1]?.entry.label ?? "",
            })}
            ”
          </p>
        </div>,
      ),
    failure: () =>
      sheet(
        <div className="space-y-2 text-center">
          <span className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-red-500/20">
            <X className="h-4 w-4 text-red-400" />
          </span>
          <p className="text-sm font-semibold">{copy.failureTitle}</p>
          <p className="text-[10px] text-white/50">{copy.failureBody}</p>
          <Pill className="bg-[#94F27F] text-black">{copy.retryLabel}</Pill>
          <Pill className="bg-white/10">{copy.closeLabel}</Pill>
        </div>,
      ),
    held: () => (
      <div className="flex flex-col gap-2">
        <TopBar title={copy.rewardsTitle} />
        <p className="text-[10px] text-white/50">
          {cutoff
            ? "Before the date"
            : "No cutoff is set, so the app shows no notice. Once one is, before the date (example date):"}
        </p>
        <Row>
          <Clock className="h-3 w-3 shrink-0 text-amber-400" />
          <p className="flex-1 text-[10px] leading-snug text-white/70">
            {fill(copy.cutoffNotice, {
              date: formatUtc(cutoff ?? SAMPLE_CUTOFF),
            })}
          </p>
        </Row>
        <p className="text-[10px] text-white/50">
          After it, with cashback held
        </p>
        <div className="space-y-2 rounded-xl bg-white/5 p-3 text-center">
          <p className="text-sm font-semibold">{copy.heldTitle}</p>
          <p className="text-[10px] leading-snug text-white/50">
            {fill(copy.heldBody, { amount: usd(SAMPLE_HELD_USD) })}
          </p>
          <Pill className="bg-white text-black">{copy.heldButton}</Pill>
        </div>
      </div>
    ),
    activity: () => (
      <div className="flex min-h-[200px] flex-col justify-center">
        <Row>
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#94F27F]/20">
            <Check className="h-3 w-3 text-[#94F27F]" />
          </span>
          <p className="flex-1 text-[11px] font-medium">
            {copy.claimActivityTitle}
          </p>
          <span className="text-right text-[10px]">
            <span className="block font-semibold text-[#94F27F]">
              +{ready[0]?.entry.payoutToken ?? ""}
            </span>
            <span className="text-[8px] text-white/40">
              {usd(ready[0]?.usd ?? 0)}
            </span>
          </span>
        </Row>
      </div>
    ),
    pendingSheet: () =>
      sheet(
        <div className="space-y-2 text-center">
          <span className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-amber-500/20">
            <Clock className="h-4 w-4 text-amber-400" />
          </span>
          <p className="text-sm font-semibold">
            {fill(copy.pendingSheetTitle, { asset: nameOf(pendingEntry) })}
          </p>
          <p className="text-[10px] leading-snug text-white/50">
            {fill(pendingStock ? copy.marketClosedBody : copy.convertingBody, {
              amount: usd(SAMPLE_PENDING_USD),
              asset: nameOf(pendingEntry),
            })}
          </p>
          <Pill className="bg-[#94F27F] text-black">{copy.gotItLabel}</Pill>
        </div>,
      ),
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-gray-500 uppercase">
          App preview · {label}
        </span>
        {group === "rewards" && hasMinimum && (
          <Button
            type="button"
            size="xs"
            variant="ghost"
            className="cursor-pointer"
            onClick={() => setBelowMinimum((on) => !on)}
          >
            {belowMinimum ? "Enough to claim" : "Below the minimum"}
          </Button>
        )}
        {(group === "picker" || group === "onboarding") &&
          offered.length > 1 && (
            <Button
              type="button"
              size="xs"
              variant="ghost"
              className="cursor-pointer"
              onClick={() => {
                const index = offered.findIndex(
                  (entry) => entry.key === card?.key,
                );
                setCardKey(offered[(index + 1) % offered.length].key);
              }}
            >
              Next card
            </Button>
          )}
      </div>
      <div className="overflow-hidden rounded-[28px] border-4 border-gray-900 bg-[#0F0F10] p-3 text-white">
        {offered.length === 0 ? (
          <p className="py-10 text-center text-xs text-white/50">
            No asset is offered.
          </p>
        ) : (
          screens[group]()
        )}
      </div>
      <p className="text-[11px] text-gray-500">
        {cutoff
          ? "Amounts are samples. Everything else is this form."
          : "Amounts and the cutoff date are samples. Everything else is this form."}
      </p>
    </div>
  );
}

function TopBar({ title }: { title: string }) {
  return (
    <div className="flex w-full items-center gap-2">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10">
        <ChevronLeft className="h-3 w-3" />
      </span>
      <span className="flex-1 truncate pr-8 text-center text-xs font-semibold">
        {title}
      </span>
    </div>
  );
}

/** Eli's glass card: tinted by the asset's colour, round icon, name and line. */
function AssetCardMock({
  entry,
  badge,
  line,
  selected,
  dimmed,
}: {
  entry: CashbackAssetEntryDraft | undefined;
  badge: string;
  line?: string;
  selected: boolean;
  dimmed: boolean;
}) {
  const tint = dimmed ? "#3A3A3A" : tintOf(entry);
  return (
    <div
      className="relative mt-2 flex h-44 w-40 flex-col items-center justify-end rounded-2xl border border-white/15 pb-4"
      style={{
        background: `linear-gradient(180deg, ${tint}66 0%, ${tint}22 100%)`,
      }}
    >
      <span className="absolute top-2 left-2 rounded-full border border-white/15 bg-white/10 px-1.5 py-0.5 text-[8px]">
        {badge}
      </span>
      {selected && (
        <span className="absolute top-2 right-2 flex h-4 w-4 items-center justify-center rounded-full bg-white">
          <Check className="h-2.5 w-2.5 text-black" />
        </span>
      )}
      <span
        className={cn(
          "absolute top-9 flex h-14 w-14 items-center justify-center rounded-full border border-white/20 bg-white/10 text-[10px] font-bold",
          dimmed && "text-white/40",
        )}
      >
        {entry?.key}
      </span>
      <span className={cn("text-lg font-semibold", dimmed && "text-white/50")}>
        {nameOf(entry)}
      </span>
      <span className="px-2 text-center text-[9px] text-white/60">
        {line ?? entry?.description}
      </span>
    </div>
  );
}

function AssetDot({ entry }: { entry: CashbackAssetEntryDraft | undefined }) {
  return (
    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/10 text-[6px] font-bold">
      {entry?.key}
    </span>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 rounded-xl bg-white/5 p-2">
      {children}
    </div>
  );
}

function Pill({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-full py-1.5 text-center text-[10px] font-semibold",
        className,
      )}
    >
      {children}
    </div>
  );
}

function Tag({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={cn("rounded px-1 py-0.5 text-[8px]", className)}>
      {children}
    </span>
  );
}

const usd0 = (value: number) =>
  `$${value.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

const formatPercent = (value: number) =>
  `${value.toLocaleString("en-US", { maximumFractionDigits: 2 })}%`;

function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
