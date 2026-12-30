"use client";

import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Eye, Info, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { FallbackNote, SourceBadge } from "@/components/config/rain-rtf-config";
import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";
import {
  CARD_SPLIT_NOTICE_QUERY_KEY,
  useCardSplitNoticeConfig,
} from "@/hooks/use-general-config";
import {
  previewCardSplitNoticeConfig,
  saveCardSplitNoticeConfig,
} from "@/lib/api";
import {
  CARD_SPLIT_NOTICE_FIELDS,
  cardSplitNoticeEdit,
  describeCardSplitNotice,
  describeSplit,
  formatUsd,
  valueAfterClearing,
  type CardSplitNoticeDraft,
  type CardSplitNoticeField,
} from "@/lib/card-split-notice";
import { settingsSaveWarning } from "@/lib/wirex-recheck";
import type {
  CardSplitNoticeConfig,
  CardSplitNoticePreview,
  CardSplitNoticeSetting,
  UpdateCardSplitNoticeConfig,
} from "@/types";

/** The longest cardholder reference the server takes. */
const MAX_CARDHOLDER_LENGTH = 100;

/**
 * Card balance split notice, on Config → General.
 *
 * One card payment is paid from one network (Fuse or Base), never both, so
 * Available to spend is the most one network can pay. A cardholder with $110
 * on Fuse and $9 on Base sees $110 (T-496). These settings decide whether the
 * card screen, the user's card panel and Solid AI also say what sits on the
 * other network, and from what amount. They never change what the card
 * approves. A change is saved only after its preview is confirmed, and is
 * refused if the settings changed since.
 */
export function CardSplitNoticeSection() {
  const { data, error } = useCardSplitNoticeConfig();

  if (!data) {
    if (error) {
      return (
        <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          Could not load the card balance split notice settings.
        </div>
      );
    }
    return (
      <div className="flex h-32 items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-gray-400" aria-hidden />
      </div>
    );
  }
  return <CardSplitNoticeSettings config={data} />;
}

function CardSplitNoticeSettings({
  config,
}: {
  config: CardSplitNoticeConfig;
}) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<CardSplitNoticeDraft>({});
  const [cardholder, setCardholder] = useState("");
  const [preview, setPreview] = useState<{
    changes: UpdateCardSplitNoticeConfig;
    result: CardSplitNoticePreview;
  } | null>(null);

  const { changes, errors } = useMemo(
    () => cardSplitNoticeEdit(draft, config.settings, config.resolved),
    [config.resolved, config.settings, draft],
  );
  const changeCount = Object.keys(changes).length;
  const hasErrors = Object.keys(errors).length > 0;

  const previewMutation = useMutation({
    mutationFn: async (edit: UpdateCardSplitNoticeConfig) => ({
      changes: edit,
      result: (
        await previewCardSplitNoticeConfig(edit, cardholder.trim() || undefined)
      ).data,
    }),
    onSuccess: setPreview,
  });
  const locked = previewMutation.isPending || preview !== null;

  const settingFor = (name: string): CardSplitNoticeSetting | undefined =>
    config.settings.find((setting) => setting.name === name);

  const valueOf = (
    field: CardSplitNoticeField,
    setting: CardSplitNoticeSetting,
  ) => {
    const edited = draft[field];
    // A cleared value shows what saving the clear puts in force, not the
    // stored value being cleared (which `resolved` still reflects).
    if (edited === null) return valueAfterClearing(setting) ?? "";
    if (edited !== undefined) return edited;
    return setting.kind === "boolean"
      ? config.resolved.enabled
      : String(config.resolved.minUsd);
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-gray-500">
        In force: {describeCardSplitNotice(config.resolved)} Available to spend
        is always the most one payment can use, whatever these say.
        {config.multiNetworkCardholders !== null
          ? ` ${config.multiNetworkCardholders.toLocaleString("en-US")} ${
              config.multiNetworkCardholders === 1
                ? "person has"
                : "people have"
            } card spending turned on for Fuse and another network.`
          : ""}
      </p>

      <div className="divide-y divide-gray-100 rounded-lg border border-gray-200 bg-white">
        {CARD_SPLIT_NOTICE_FIELDS.map(({ name, field }) => {
          const setting = settingFor(name);
          if (!setting) return null;
          const id = `card-split-notice-${field}`;
          const value = valueOf(field, setting);
          const error = errors[field];
          return (
            <div key={name} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Label
                      htmlFor={id}
                      className="text-sm font-medium text-gray-900"
                    >
                      {setting.label}
                    </Label>
                    <SourceBadge setting={setting} />
                    <code className="rounded bg-gray-50 px-1.5 py-0.5 text-xs text-gray-400">
                      {setting.name}
                    </code>
                  </div>
                  <p className="mt-1 max-w-2xl text-xs leading-relaxed text-gray-500">
                    {setting.description}
                  </p>
                  <FallbackNote setting={setting} />
                  {error ? (
                    <p className="mt-1 text-xs text-red-600">{error}</p>
                  ) : null}
                </div>

                <div className="flex items-center gap-2">
                  {setting.kind === "boolean" ? (
                    <Switch
                      id={id}
                      checked={value === true}
                      disabled={locked}
                      onCheckedChange={(checked) =>
                        setDraft((prev) => ({ ...prev, [field]: checked }))
                      }
                    />
                  ) : (
                    <input
                      id={id}
                      type="number"
                      min={setting.min}
                      max={setting.max}
                      step={1}
                      value={typeof value === "string" ? value : ""}
                      disabled={locked}
                      aria-invalid={error ? true : undefined}
                      onChange={(event) =>
                        setDraft((prev) => ({
                          ...prev,
                          [field]: event.target.value,
                        }))
                      }
                      className="w-28 rounded border border-gray-300 px-2 py-1.5 text-xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                    />
                  )}
                  {setting.source === "database" ? (
                    <button
                      type="button"
                      title="Clear this and fall back to the environment"
                      disabled={locked}
                      onClick={() =>
                        setDraft((prev) => ({ ...prev, [field]: null }))
                      }
                      className="cursor-pointer rounded p-1.5 text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-600 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  ) : (
                    <span className="w-[30px]" />
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <Label
            htmlFor="card-split-notice-cardholder"
            className="text-xs font-medium text-gray-700"
          >
            Preview for a cardholder (optional)
          </Label>
          <input
            id="card-split-notice-cardholder"
            type="text"
            value={cardholder}
            maxLength={MAX_CARDHOLDER_LENGTH}
            disabled={locked}
            placeholder="Username or user ID"
            onChange={(event) => setCardholder(event.target.value)}
            className="w-64 rounded border border-gray-300 px-2 py-1.5 text-xs focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
          />
          <p className="text-xs text-gray-400">
            Shows what their card screen says now and after.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {Object.keys(draft).length > 0 ? (
            <button
              type="button"
              disabled={locked}
              onClick={() => setDraft({})}
              className="cursor-pointer text-sm text-gray-500 transition-colors hover:text-gray-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Discard changes
            </button>
          ) : null}
          <Button
            onClick={() => previewMutation.mutate(changes)}
            disabled={changeCount === 0 || hasErrors || locked}
            className="cursor-pointer"
          >
            {previewMutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Eye className="h-4 w-4" aria-hidden />
            )}
            Preview{" "}
            {changeCount > 0
              ? `${changeCount} change${changeCount === 1 ? "" : "s"}`
              : "changes"}
          </Button>
        </div>
      </div>

      {preview ? (
        <ConfirmCardSplitNoticeDialog
          changes={preview.changes}
          preview={preview.result}
          onClose={() => setPreview(null)}
          onSaved={(saved) => {
            setPreview(null);
            setDraft({});
            queryClient.setQueryData(CARD_SPLIT_NOTICE_QUERY_KEY, saved);
          }}
          onStale={() => {
            setPreview(null);
            void queryClient.invalidateQueries({
              queryKey: CARD_SPLIT_NOTICE_QUERY_KEY,
            });
          }}
        />
      ) : null}
    </div>
  );
}

function ConfirmCardSplitNoticeDialog({
  changes,
  preview,
  onClose,
  onSaved,
  onStale,
}: {
  changes: UpdateCardSplitNoticeConfig;
  preview: CardSplitNoticePreview;
  onClose: () => void;
  onSaved: (saved: CardSplitNoticeConfig) => void;
  onStale: () => void;
}) {
  const [reason, setReason] = useState("");
  const mutation = useMutation({
    mutationFn: async () =>
      (
        await saveCardSplitNoticeConfig(
          changes,
          preview.previewToken,
          reason.trim() || undefined,
        )
      ).data,
    onSuccess: (saved) => {
      const warning = settingsSaveWarning(saved);
      if (warning) {
        toast.warning(warning, {
          duration: Number.POSITIVE_INFINITY,
          closeButton: true,
        });
      } else {
        toast.success("Card balance split notice settings saved.");
      }
      onSaved(saved);
    },
    onError: (error) => {
      // The API layer already shows the server's message. A stale preview
      // (409) closes this and reloads, so the next Preview is against the
      // settings as they are now.
      const status = (error as { response?: { status?: number } })?.response
        ?.status;
      if (status === 409) onStale();
    },
  });
  const close = () => {
    if (!mutation.isPending) onClose();
  };
  const cardholder = preview.cardholder;

  return (
    <Dialog open onOpenChange={(open) => (open ? null : close())}>
      <DialogContent className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            Review changes to the card balance split notice
          </DialogTitle>
          <DialogDescription>
            Worked out by the server against the settings as they are now.
            Nothing is saved until you confirm.
          </DialogDescription>
        </DialogHeader>

        <div className="flex gap-2 rounded-md border border-indigo-200 bg-indigo-50 p-3 text-sm text-indigo-900">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{preview.summary}</span>
        </div>

        <div className="overflow-x-auto rounded-md border border-gray-200">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs text-gray-500">
              <tr>
                <th className="px-3 py-2 font-medium">Setting</th>
                <th className="px-3 py-2 font-medium">Now</th>
                <th className="px-3 py-2 font-medium">After</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {preview.changes.map((change) => (
                <tr key={change.name}>
                  <td className="px-3 py-2 font-medium">{change.label}</td>
                  <td className="px-3 py-2 text-gray-500">{change.before}</td>
                  <td className="px-3 py-2">
                    {change.after}
                    {change.cleared ? (
                      <span className="ml-1 text-xs text-gray-400">
                        (from the environment)
                      </span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {cardholder ? (
          <div className="space-y-2">
            <h4 className="text-sm font-medium text-gray-900">
              {cardholder.username ?? cardholder.userId}&apos;s card screen
            </h4>
            <div className="overflow-x-auto rounded-md border border-gray-200">
              <table className="w-full text-xs">
                <tbody className="divide-y divide-gray-100">
                  <tr>
                    <td className="px-3 py-2 text-gray-500">
                      Available to spend
                    </td>
                    <td className="px-3 py-2 font-medium">
                      {formatUsd(cardholder.onePaymentUsd)}{" "}
                      <span className="font-normal text-gray-400">
                        (unchanged by these settings)
                      </span>
                    </td>
                  </tr>
                  {cardholder.networks.map((entry) => (
                    <tr key={entry.network}>
                      <td className="px-3 py-2 text-gray-500">
                        On {entry.network}
                      </td>
                      <td className="px-3 py-2">
                        {entry.readable
                          ? formatUsd(entry.usd)
                          : "Could not be read"}
                      </td>
                    </tr>
                  ))}
                  <tr>
                    <td className="px-3 py-2 text-gray-500">
                      Split notice now
                    </td>
                    <td className="px-3 py-2">
                      {describeSplit(cardholder.noticeBefore)}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 text-gray-500">
                      Split notice after
                    </td>
                    <td className="px-3 py-2 font-medium">
                      {describeSplit(cardholder.noticeAfter)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        <div className="space-y-2">
          <Label htmlFor="card-split-notice-reason">Note (optional)</Label>
          <Textarea
            id="card-split-notice-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={500}
            placeholder="e.g. Only mention balances of $5 or more on the other network (T-496)"
            disabled={mutation.isPending}
          />
          <p className="text-xs text-gray-500">
            Kept on the audit trail with your name and the change.
          </p>
        </div>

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
            onClick={() => mutation.mutate()}
            disabled={mutation.isPending}
            className="cursor-pointer"
          >
            {mutation.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : null}
            Confirm and save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
