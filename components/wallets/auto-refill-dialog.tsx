"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  AutoRefillLegs,
  AutoRefillSkipped,
  RUN_STATUS,
} from "@/components/wallets/auto-refill-legs";
import {
  confirmAutoRefill,
  formatAmount,
  formatDateTime,
  getAutoRefillHistory,
  getAutoRefillOverview,
  getAutoRefillRun,
  getTreasurySettings,
  previewAutoRefill,
  truncateAddress,
  updateTreasurySettings,
} from "@/lib/wallets";
import {
  AutoRefillOverview,
  AutoRefillRun,
  WalletTreasurySettings,
} from "@/types";

/** How often a confirmed run is re-read while it sends and bridges land. */
const RUN_POLL_MS = 4000;

/**
 * Auto-refill: the admin funds one master wallet with USDC on Base, previews
 * how it would be split, and confirms. The backend plans the split (emptiest
 * tokens first, within the caps on the Settings sheet), sends it, and logs
 * every run; this dialog only shows and confirms what it planned.
 */
export default function AutoRefillDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  /** The preview or run this dialog opened, if any. */
  const [runId, setRunId] = useState<string | null>(null);

  const { data: overview, isLoading: overviewLoading } =
    useQuery<AutoRefillOverview>({
      queryKey: ["auto-refill", "overview"],
      queryFn: getAutoRefillOverview,
      enabled: open,
    });
  const { data: settings } = useQuery<WalletTreasurySettings>({
    queryKey: ["treasury-settings"],
    queryFn: getTreasurySettings,
    enabled: open,
  });
  // A run still sending when the dialog opens is shown rather than hidden
  // behind a Preview button that would refuse.
  const { data: history } = useQuery<AutoRefillRun[]>({
    queryKey: ["auto-refill", "history"],
    queryFn: () => getAutoRefillHistory(20),
    enabled: open,
  });
  const runningId = history?.find((run) => run.status === "running")?.id;
  const shownId = runId ?? runningId ?? null;

  const { data: run } = useQuery<AutoRefillRun | null>({
    queryKey: ["auto-refill", "run", shownId],
    queryFn: () => getAutoRefillRun(shownId ?? ""),
    enabled: open && shownId != null,
    refetchInterval: (query) =>
      query.state.data?.status === "running" ? RUN_POLL_MS : false,
  });

  // Once a run settles, every balance and cap it touched is stale.
  const settled = run != null && run.status !== "preview" && run.status !== "running";
  useEffect(() => {
    if (!settled) return;
    void queryClient.invalidateQueries({ queryKey: ["wallets"] });
    void queryClient.invalidateQueries({ queryKey: ["auto-refill", "overview"] });
    void queryClient.invalidateQueries({ queryKey: ["auto-refill", "history"] });
    void queryClient.invalidateQueries({ queryKey: ["wallet-audit"] });
  }, [settled, queryClient]);

  /**
   * Which opening of the dialog this is. A preview that lands after the
   * dialog was closed is cached but never shown, so it cannot replace (and
   * be confirmed in place of) the preview asked for after reopening.
   */
  const session = useRef(0);
  // The variable is the session the preview was asked for in.
  const preview = useMutation<AutoRefillRun, Error, number>({
    mutationFn: () => previewAutoRefill(),
    onSuccess: (next, startedIn) => {
      queryClient.setQueryData(["auto-refill", "run", next.id], next);
      if (startedIn === session.current) setRunId(next.id);
    },
    // Failures are toasted by the API client with the backend's reason.
  });

  const confirm = useMutation({
    mutationFn: (id: string) => confirmAutoRefill(id),
    onSuccess: (next) => {
      queryClient.setQueryData(["auto-refill", "run", next.id], next);
      void queryClient.invalidateQueries({ queryKey: ["auto-refill", "overview"] });
      void queryClient.invalidateQueries({ queryKey: ["auto-refill", "history"] });
      void queryClient.invalidateQueries({ queryKey: ["wallet-audit"] });
      toast.success("Auto-refill started");
    },
  });

  // Any Fuse team member may switch auto-refill on or off, right here.
  const toggle = useMutation({
    mutationFn: (enabled: boolean) =>
      updateTreasurySettings({ autoRefillEnabled: enabled }),
    onSuccess: (next) => {
      queryClient.setQueryData(["treasury-settings"], next);
      void queryClient.invalidateQueries({ queryKey: ["auto-refill", "overview"] });
      void queryClient.invalidateQueries({ queryKey: ["wallet-audit"] });
      toast.success(
        next.autoRefillEnabled ? "Auto-refill is on" : "Auto-refill is off"
      );
    },
    // Failures are toasted by the API client with the backend's reason.
  });

  const close = () => {
    session.current += 1;
    setRunId(null);
    preview.reset();
    confirm.reset();
    onClose();
  };

  const blocked = overview?.blockedReason;
  const canPreview = overview?.configured && overview.enabled && !blocked;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            Auto-refill
            {run && (
              <Badge variant={RUN_STATUS[run.status].variant}>
                {RUN_STATUS[run.status].label}
              </Badge>
            )}
          </DialogTitle>
          <DialogDescription>
            Send USDC on Base to the master wallet, preview the split, then
            confirm. Fuse tokens stay manual.
          </DialogDescription>
        </DialogHeader>

        {overviewLoading ? (
          <div className="flex h-40 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
          </div>
        ) : (
          <div className="space-y-4">
            {overview && (
              <div className="flex items-center justify-between rounded-md border px-3 py-2">
                <div>
                  <Label htmlFor="auto-refill-on">Auto-refill on</Label>
                  <p className="text-muted-foreground text-xs">
                    Off, nothing can be previewed or sent. A run already
                    sending finishes the token it is on, then stops.
                  </p>
                </div>
                <Switch
                  id="auto-refill-on"
                  checked={toggle.isPending ? toggle.variables : overview.enabled}
                  disabled={toggle.isPending}
                  onCheckedChange={(enabled) => toggle.mutate(enabled)}
                />
              </div>
            )}
            <MasterWallet overview={overview} settings={settings} />

            {blocked && !run && (
              <p className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                {blocked}
              </p>
            )}

            {run && <RunDetail run={run} />}
          </div>
        )}

        <DialogFooter>
          {run?.status === "preview" ? (
            <>
              <Button
                variant="outline"
                onClick={() => preview.mutate(session.current)}
                disabled={preview.isPending || confirm.isPending}
              >
                {preview.isPending && <Loader2 className="animate-spin" />}
                Preview again
              </Button>
              <Button
                onClick={() => confirm.mutate(run.id)}
                disabled={
                  confirm.isPending || run.legs.length === 0 || !canPreview
                }
              >
                {confirm.isPending && <Loader2 className="animate-spin" />}
                Confirm and send {formatAmount(run.totalUsdc)} USDC
              </Button>
            </>
          ) : run?.status === "running" ? (
            <Button variant="outline" onClick={close}>
              Close (keeps running)
            </Button>
          ) : (
            <Button
              onClick={() => {
                setRunId(null);
                preview.mutate(session.current);
              }}
              disabled={!canPreview || preview.isPending}
            >
              {preview.isPending && <Loader2 className="animate-spin" />}
              Preview
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MasterWallet({
  overview,
  settings,
}: {
  overview?: AutoRefillOverview;
  settings?: WalletTreasurySettings;
}) {
  if (!overview?.master) return null;
  const { master } = overview;
  return (
    <div className="flex flex-col gap-4 rounded-md border p-3 sm:flex-row sm:items-center">
      <QRCodeSVG value={master.address} size={96} className="shrink-0" />
      <dl className="grid flex-1 grid-cols-2 gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted-foreground">Master wallet</dt>
        <dd className="flex items-center gap-1 font-mono">
          {truncateAddress(master.address)}
          <CopyButton value={master.address} label="Address" />
        </dd>
        <dt className="text-muted-foreground">USDC on {master.chainName}</dt>
        <dd className="font-medium">{formatAmount(master.usdcBalance)}</dd>
        <dt className="text-muted-foreground">Gas</dt>
        <dd>
          {formatAmount(master.gasBalance)} {master.gasSymbol}
        </dd>
        <dt className="text-muted-foreground">Sent in the last 24h</dt>
        <dd>
          ${formatAmount(overview.spentLast24hUsd)}
          {settings && (
            <span className="text-muted-foreground">
              {" "}
              of ${formatAmount(settings.maxPerDayUsd)} a day
            </span>
          )}
        </dd>
      </dl>
    </div>
  );
}

function RunDetail({ run }: { run: AutoRefillRun }) {
  const isPreview = run.status === "preview";
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span>
          <span className="font-medium">
            {formatAmount(run.totalUsdc)} USDC
          </span>{" "}
          to {run.legs.length} token{run.legs.length === 1 ? "" : "s"}
          <span className="text-muted-foreground">
            {" "}
            · up to {formatAmount(run.budgetUsdc)} allowed this run
          </span>
        </span>
        <span className="text-muted-foreground text-xs">
          {isPreview
            ? `Preview by ${run.createdBy}, valid until ${formatDateTime(run.expiresAt)}`
            : `Confirmed by ${run.confirmedBy ?? run.createdBy}, ${formatDateTime(run.confirmedAt)}`}
        </span>
      </div>

      {run.warnings.length > 0 && (
        <ul className="space-y-1 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {run.warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      )}

      <AutoRefillLegs legs={run.legs} live={!isPreview} />
      <AutoRefillSkipped skipped={run.skipped} />
    </div>
  );
}
