"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Eye, Info, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { FallbackNote, SourceBadge } from "@/components/config/rain-rtf-config";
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
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  CARD_NAME_RETRY_QUERY_KEY,
  useCardNameRetryConfig,
} from "@/hooks/use-general-config";
import {
  previewCardNameRetryConfig,
  saveCardNameRetryConfig,
} from "@/lib/api";
import {
  CARD_NAME_RETRY_FIELDS,
  cardNameRetryEdit,
  describeCardNameRetry,
  describeFailureSource,
  describeRetryAt,
  NAME_RETRY_STATES,
  type CardNameRetryDraft,
  type CardNameRetryField,
} from "@/lib/card-name-retry";
import { settingsSaveWarning } from "@/lib/wirex-recheck";
import { formatDateTime } from "@/lib/utils";
import type {
  CardNameRetryConfig,
  CardNameRetryPreview,
  CardNameRetrySetting,
  UpdateCardNameRetryConfig,
} from "@/types";

/**
 * Card name errors, on Config → General.
 *
 * Wirex's card system can refuse a card with "first name must not be empty"
 * while the profile it shows us holds the name. Nothing on our side can tell
 * when Wirex has fixed that record, so the error used to stand until an
 * engineer cleared it. These settings decide when such an error reopens
 * Activate by itself, and how often; the list shows every application stuck
 * on a name error and when each comes back. A change is saved only after its
 * preview is confirmed, and is refused if the settings changed since.
 */
export function CardNameRetrySection() {
  const { data, error } = useCardNameRetryConfig();

  if (!data) {
    if (error) {
      return (
        <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          Could not load the card name error settings.
        </div>
      );
    }
    return (
      <div className="flex h-32 items-center justify-center">
        <Loader2 className="h-5 w-5 animate-spin text-gray-400" aria-hidden />
      </div>
    );
  }
  return (
    <div className="space-y-6">
      {error ? (
        <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          Could not refresh the card name errors. Showing the last loaded list.
        </div>
      ) : null}
      <CardNameRetrySettings config={data} />
      <CardNameFailureList config={data} />
    </div>
  );
}

function CardNameRetrySettings({ config }: { config: CardNameRetryConfig }) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<CardNameRetryDraft>({});
  const [preview, setPreview] = useState<{
    changes: UpdateCardNameRetryConfig;
    result: CardNameRetryPreview;
  } | null>(null);

  const { changes, errors } = useMemo(
    () => cardNameRetryEdit(draft, config.settings, config.resolved),
    [config.resolved, config.settings, draft],
  );
  const changeCount = Object.keys(changes).length;
  const hasErrors = Object.keys(errors).length > 0;

  const previewMutation = useMutation({
    mutationFn: async (edit: UpdateCardNameRetryConfig) => ({
      changes: edit,
      result: (await previewCardNameRetryConfig(edit)).data,
    }),
    onSuccess: setPreview,
  });
  const locked = previewMutation.isPending || preview !== null;

  const settingFor = (name: string): CardNameRetrySetting | undefined =>
    config.settings.find((setting) => setting.name === name);

  const valueOf = (field: CardNameRetryField, setting: CardNameRetrySetting) => {
    const edited = draft[field];
    if (edited === null) return "";
    if (edited !== undefined) return edited;
    return setting.kind === "boolean"
      ? config.resolved.enabled
      : String(config.resolved[field]);
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-gray-500">
        In force: {describeCardNameRetry(config.resolved)} A name error our own
        check of Wirex&apos;s profile raised is not counted here: it reopens by
        itself the moment Wirex corrects the profile.
      </p>

      <div className="divide-y divide-gray-100 rounded-lg border border-gray-200 bg-white">
        {CARD_NAME_RETRY_FIELDS.map(({ name, field }) => {
          const setting = settingFor(name);
          if (!setting) return null;
          const id = `card-name-retry-${field}`;
          const value = valueOf(field, setting);
          const error = errors[field];
          return (
            <div key={name} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Label htmlFor={id} className="text-sm font-medium text-gray-900">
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

      <div className="flex items-center justify-end gap-3">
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

      {preview ? (
        <ConfirmCardNameRetryDialog
          changes={preview.changes}
          preview={preview.result}
          onClose={() => setPreview(null)}
          onSaved={(saved) => {
            setPreview(null);
            setDraft({});
            queryClient.setQueryData(CARD_NAME_RETRY_QUERY_KEY, saved);
          }}
          onStale={() => {
            setPreview(null);
            void queryClient.invalidateQueries({
              queryKey: CARD_NAME_RETRY_QUERY_KEY,
            });
          }}
        />
      ) : null}
    </div>
  );
}

function ConfirmCardNameRetryDialog({
  changes,
  preview,
  onClose,
  onSaved,
  onStale,
}: {
  changes: UpdateCardNameRetryConfig;
  preview: CardNameRetryPreview;
  onClose: () => void;
  onSaved: (saved: CardNameRetryConfig) => void;
  onStale: () => void;
}) {
  const [reason, setReason] = useState("");
  const mutation = useMutation({
    mutationFn: async () =>
      (
        await saveCardNameRetryConfig(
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
        toast.success("Card name error settings saved.");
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

  return (
    <Dialog open onOpenChange={(open) => (open ? null : close())}>
      <DialogContent className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Review changes to card name errors</DialogTitle>
          <DialogDescription>
            Worked out by the server against the settings and applications as
            they are now. Nothing is saved until you confirm.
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

        {preview.affected.length > 0 ? (
          <div className="space-y-2">
            <h4 className="text-sm font-medium text-gray-900">
              Applications this changes ({preview.affected.length})
            </h4>
            <div className="max-h-64 overflow-auto rounded-md border border-gray-200">
              <table className="w-full text-xs">
                <thead className="bg-gray-50 text-left text-gray-500">
                  <tr>
                    <th className="px-3 py-2 font-medium">User</th>
                    <th className="px-3 py-2 font-medium">Now</th>
                    <th className="px-3 py-2 font-medium">After</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {preview.affected.map((row) => (
                    <tr key={row.userId}>
                      <td className="px-3 py-2">
                        {row.username ?? row.userId}
                      </td>
                      <td className="px-3 py-2 text-gray-500">
                        {NAME_RETRY_STATES[row.stateBefore].label}
                        {row.retryAtBefore
                          ? ` · ${formatDateTime(row.retryAtBefore)}`
                          : ""}
                      </td>
                      <td className="px-3 py-2">
                        {NAME_RETRY_STATES[row.stateAfter].label}
                        {row.retryAtAfter
                          ? ` · ${formatDateTime(row.retryAtAfter)}`
                          : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        <div className="space-y-2">
          <Label htmlFor="card-name-retry-reason">Note (optional)</Label>
          <Textarea
            id="card-name-retry-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={500}
            placeholder="e.g. Wirex asked us to wait two days before retrying (T-414)"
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

function CardNameFailureList({ config }: { config: CardNameRetryConfig }) {
  const { failures, resolved, counts } = config;
  const needsSupport = counts.retries_used ?? 0;

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold text-gray-900">
          Applications stuck on a name error ({failures.length}
          {failures.length >= resolved.listLimit ? "+" : ""})
        </h3>
        <p className="mt-1 text-xs text-gray-500">
          Oldest error first. {needsSupport
            ? `${needsSupport} ${needsSupport === 1 ? "has" : "have"} used every automatic retry: clear ${needsSupport === 1 ? "it" : "them"} from the user's card panel once Wirex confirms the fix. `
            : ""}
          Names are never shown here: only their shape, as Wirex held them.
        </p>
      </div>

      {failures.length === 0 ? (
        <p className="rounded-md border border-gray-200 bg-gray-50 p-4 text-sm text-gray-500">
          No application is stuck on a card name error.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-md border border-gray-200">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs text-gray-500">
              <tr>
                <th className="px-3 py-2 font-medium">User</th>
                <th className="px-3 py-2 font-medium">Error recorded</th>
                <th className="px-3 py-2 font-medium">Raised by</th>
                <th className="px-3 py-2 font-medium">Retries</th>
                <th className="px-3 py-2 font-medium">Where it stands</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {failures.map((row) => {
                const state = NAME_RETRY_STATES[row.state];
                return (
                  <tr key={row.rowId} className="align-top">
                    <td className="px-3 py-2">
                      <Link
                        href={`/users/${row.userId}`}
                        className="text-indigo-600 hover:underline"
                      >
                        {row.username ?? row.userId}
                      </Link>
                    </td>
                    <td className="px-3 py-2 text-xs text-gray-600">
                      {row.failedAt ? formatDateTime(row.failedAt) : "—"}
                    </td>
                    <td className="px-3 py-2 text-xs text-gray-600">
                      {describeFailureSource(row.source)}
                      {row.issuerMessage ? (
                        <p className="mt-1 font-mono text-[11px] text-gray-400">
                          {row.issuerMessage}
                        </p>
                      ) : null}
                      {row.issuerState ? (
                        <p
                          className="mt-1 font-mono text-[11px] break-all text-gray-400"
                          title="What Wirex held when it failed: shapes, never values."
                        >
                          {row.issuerState}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-xs text-gray-600">
                      {row.attemptsUsed} of {resolved.maxAttempts}
                    </td>
                    <td className="px-3 py-2 text-xs">
                      <Badge variant={state.variant} title={state.hint}>
                        {state.label}
                      </Badge>
                      {row.retryAt ? (
                        <p className="mt-1 text-gray-500">
                          {formatDateTime(row.retryAt)} (
                          {describeRetryAt(row.retryAt)})
                        </p>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
