"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ExternalLink,
  Eye,
  Loader2,
  Undo2,
} from "lucide-react";
import { toast } from "sonner";

import UserLink from "@/components/user-link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import {
  useBusinessPreorder,
  useConfirmBusinessPreorderRefund,
  usePreviewBusinessPreorderRefund,
} from "@/hooks/use-business-preorders";
import { describeApiError } from "@/lib/api";
import {
  BUSINESS_PREORDER_STATUS,
  formatPreorderUsd,
} from "@/lib/business-preorders";
import { countryName } from "@/lib/good-customers";
import { formatDateTime, getExplorerTxUrl } from "@/lib/utils";
import type {
  BusinessPreorderDetail,
  BusinessPreorderRefundInput,
  BusinessPreorderRefundPreview,
} from "@/types/business-preorders";

const TX_HASH = /^0x[0-9a-fA-F]{64}$/;

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium text-gray-500 uppercase">{label}</dt>
      <dd className="mt-1 text-sm break-words text-gray-900">
        {value ?? <span className="text-gray-400">—</span>}
      </dd>
    </div>
  );
}

function Tx({ hash, chainId }: { hash?: string; chainId?: number }) {
  if (!hash) return <span className="text-gray-400">—</span>;
  return (
    <a
      href={getExplorerTxUrl(hash, chainId)}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 font-mono text-xs text-blue-600 hover:underline"
    >
      {hash.slice(0, 10)}…{hash.slice(-8)}
      <ExternalLink className="h-3 w-3" />
    </a>
  );
}

/** One pre-order: who paid, the payment, the company and any refund. */
export default function BusinessPreorderDetailSheet({
  preorderId,
  canEdit,
  onClose,
}: {
  preorderId: string | null;
  canEdit: boolean;
  onClose: () => void;
}) {
  const { data, isLoading, error } = useBusinessPreorder(preorderId);

  return (
    <Sheet open={!!preorderId} onOpenChange={(open) => (open ? null : onClose())}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>
            {data?.company?.name ?? "Business pre-order"}
          </SheetTitle>
          <SheetDescription>
            {data ? (
              <>
                Paid {formatPreorderUsd(data.paidUsd)} on{" "}
                {formatDateTime(data.paidAt)}
              </>
            ) : (
              "Loading…"
            )}
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-6 px-4 pb-6">
          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
            </div>
          ) : !data ? (
            <p className="text-sm text-red-600">
              Could not load the pre-order: {describeApiError(error)}
            </p>
          ) : (
            <PreorderBody preorder={data} canEdit={canEdit} />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function PreorderBody({
  preorder,
  canEdit,
}: {
  preorder: BusinessPreorderDetail;
  canEdit: boolean;
}) {
  const status = BUSINESS_PREORDER_STATUS[preorder.status];
  const company = preorder.company ?? {};
  const payment = preorder.payment;

  return (
    <>
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Badge variant={status.variant}>{status.label}</Badge>
          <span className="text-xs text-gray-500">{status.description}</span>
        </div>
        <dl className="grid grid-cols-2 gap-4">
          <Fact
            label="User"
            value={
              <UserLink userId={preorder.userId} username={preorder.username} />
            }
          />
          <Fact label="Email" value={preorder.email} />
          <Fact
            label="Confirmation email"
            value={
              preorder.confirmationEmailSentAt
                ? `Sent ${formatDateTime(preorder.confirmationEmailSentAt)}`
                : "Not sent"
            }
          />
          <Fact
            label="Details sent"
            value={
              preorder.detailsSubmittedAt
                ? formatDateTime(preorder.detailsSubmittedAt)
                : undefined
            }
          />
        </dl>
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-gray-900">Payment</h3>
        <dl className="grid grid-cols-2 gap-4">
          <Fact label="Amount" value={formatPreorderUsd(preorder.paidUsd)} />
          <Fact
            label="Transaction"
            value={
              <Tx hash={preorder.transactionHash} chainId={preorder.chainId} />
            }
          />
          <Fact
            label="In revenue"
            value={
              payment?.voidedAt
                ? `Voided ${formatDateTime(payment.voidedAt)}`
                : payment?.revenueRecordedAt
                  ? `Since ${formatDateTime(payment.revenueRecordedAt)}`
                  : "Not yet (recorded within 30 minutes)"
            }
          />
          <Fact label="Fee row" value={payment?.feeId} />
        </dl>
      </section>

      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-gray-900">Company</h3>
        {Object.keys(company).length === 0 ? (
          <p className="text-sm text-gray-500">No details saved yet.</p>
        ) : (
          <dl className="grid grid-cols-2 gap-4">
            <Fact label="Legal name" value={company.name} />
            <Fact
              label="Country"
              value={
                company.countryCode
                  ? `${countryName(company.countryCode)} (${company.countryCode})`
                  : undefined
              }
            />
            <Fact label="Registration number" value={company.registrationNumber} />
            <Fact
              label="Website"
              value={
                company.website ? (
                  <a
                    href={company.website}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="text-blue-600 hover:underline"
                  >
                    {company.website}
                  </a>
                ) : undefined
              }
            />
            <Fact label="Contact person" value={company.contactName} />
            <Fact label="Contact email" value={company.contactEmail} />
            <Fact label="Monthly volume" value={company.monthlyVolume} />
            <div className="col-span-2">
              <Fact
                label="What the account is for"
                value={
                  company.useCase ? (
                    <span className="whitespace-pre-wrap">{company.useCase}</span>
                  ) : undefined
                }
              />
            </div>
          </dl>
        )}
      </section>

      {preorder.refund ? (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-gray-900">Refund</h3>
          <dl className="grid grid-cols-2 gap-4">
            <Fact label="Refunded" value={formatDateTime(preorder.refund.refundedAt)} />
            <Fact label="By" value={preorder.refund.adminEmail} />
            <Fact
              label="Payout"
              value={
                <Tx hash={preorder.refund.transactionHash} chainId={preorder.chainId} />
              }
            />
            <div className="col-span-2">
              <Fact label="Note" value={preorder.refund.note} />
            </div>
          </dl>
        </section>
      ) : (
        canEdit && <RefundForm preorder={preorder} />
      )}
    </>
  );
}

/**
 * Recording a refund the team has paid: the payout and why, previewed, then
 * confirmed exactly as previewed. Nothing is sent to the payer from here.
 */
function RefundForm({ preorder }: { preorder: BusinessPreorderDetail }) {
  const [transactionHash, setTransactionHash] = useState("");
  const [note, setNote] = useState("");
  const [preview, setPreview] = useState<{
    input: BusinessPreorderRefundInput;
    result: BusinessPreorderRefundPreview;
  } | null>(null);
  const previewMutation = usePreviewBusinessPreorderRefund(preorder.id);

  const hash = transactionHash.trim();
  const hashError = hash && !TX_HASH.test(hash) ? "Not a transaction hash" : null;
  const canPreview = note.trim().length > 0 && !hashError;

  const runPreview = () => {
    const input: BusinessPreorderRefundInput = {
      note: note.trim(),
      ...(hash ? { transactionHash: hash } : {}),
    };
    previewMutation.mutate(input, {
      onSuccess: (result) => setPreview({ input, result }),
    });
  };

  return (
    <section className="space-y-3 rounded-md border border-gray-200 p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-gray-900">
        <Undo2 className="h-4 w-4 text-gray-500" />
        Record a refund
      </h3>
      <p className="text-xs text-gray-500">
        Pay the refund first (from the treasury, to the wallet the user paid
        from), then record it here. Recording voids the payment&apos;s revenue
        and closes the pre-order.
      </p>
      <div className="space-y-1.5">
        <Label htmlFor="refund-tx">Payout transaction</Label>
        <Input
          id="refund-tx"
          value={transactionHash}
          onChange={(event) => setTransactionHash(event.target.value)}
          placeholder="0x… (optional)"
          disabled={previewMutation.isPending || !!preview}
          aria-invalid={hashError ? true : undefined}
          className="font-mono text-xs"
        />
        {hashError && <p className="text-xs text-red-600">{hashError}</p>}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="refund-note">Reason</Label>
        <Textarea
          id="refund-note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={500}
          placeholder="e.g. Asked for a refund by email on Jan 5"
          disabled={previewMutation.isPending || !!preview}
        />
      </div>
      <div className="flex justify-end">
        <Button
          size="sm"
          onClick={runPreview}
          disabled={!canPreview || previewMutation.isPending || !!preview}
          className="cursor-pointer"
        >
          {previewMutation.isPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Eye className="h-3.5 w-3.5" />
          )}
          Preview refund
        </Button>
      </div>
      {preview && (
        <ConfirmRefundDialog
          preorderId={preorder.id}
          input={preview.input}
          preview={preview.result}
          onClose={() => setPreview(null)}
          onRecorded={() => {
            setPreview(null);
            setNote("");
            setTransactionHash("");
          }}
        />
      )}
    </section>
  );
}

function ConfirmRefundDialog({
  preorderId,
  input,
  preview,
  onClose,
  onRecorded,
}: {
  preorderId: string;
  input: BusinessPreorderRefundInput;
  preview: BusinessPreorderRefundPreview;
  onClose: () => void;
  onRecorded: () => void;
}) {
  const mutation = useConfirmBusinessPreorderRefund(preorderId);
  const close = () => {
    if (!mutation.isPending) onClose();
  };
  const confirm = () =>
    mutation.mutate(
      { ...input, previewHash: preview.previewHash },
      {
        onSuccess: () => {
          toast.success("Refund recorded", {
            description: "The pre-order is closed and its revenue voided.",
          });
          onRecorded();
        },
        onError: (error) => {
          const status = (error as { response?: { status?: number } })
            ?.response?.status;
          if (status === 409) onClose();
        },
      },
    );

  return (
    <Dialog open onOpenChange={(open) => (open ? null : close())}>
      <DialogContent className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            Record a {formatPreorderUsd(preview.amountUsd)} refund
          </DialogTitle>
          <DialogDescription>
            {preview.preorder.company?.name ?? "This pre-order"}
            {preview.preorder.username ? ` (@${preview.preorder.username})` : ""}.
            Refund deadline {preview.refundDeadline}.
          </DialogDescription>
        </DialogHeader>
        {preview.warnings.length > 0 && (
          <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <ul className="list-disc space-y-1 pl-4">
              {preview.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          </div>
        )}
        <ul className="list-disc space-y-1 pl-5 text-sm text-gray-700">
          {preview.effects.map((effect) => (
            <li key={effect}>{effect}</li>
          ))}
        </ul>
        <dl className="grid grid-cols-2 gap-3 rounded-md bg-gray-50 p-3">
          <Fact
            label="Payout"
            value={
              <Tx
                hash={input.transactionHash}
                chainId={preview.preorder.chainId}
              />
            }
          />
          <Fact label="Reason" value={input.note} />
        </dl>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={close}
            disabled={mutation.isPending}
            className="cursor-pointer"
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={confirm}
            disabled={mutation.isPending}
            className="cursor-pointer"
          >
            {mutation.isPending && <Loader2 className="animate-spin" />}
            Confirm refund
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
