"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { describeApiError } from "@/lib/api";
import {
  getIssuerClosureSettings,
  previewIssuerClosureSettings,
  saveIssuerClosureSettings,
} from "@/lib/card-issuer-api";
import {
  ISSUER_BLOCK_CODES,
  ISSUER_BLOCK_LABEL,
  ISSUER_COPY_LIMITS,
  isEmptyIssuerEdit,
  issuerClosureSettingsEdit,
  issuerFieldLabel,
} from "@/lib/card-issuer";
import type {
  IssuerClosureSettings,
  IssuerClosureSettingsEdit,
  IssuerClosureSettingsPreview,
  IssuerClosureSettingsView,
} from "@/types/card-issuer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  SettingsHistory,
  SettingsReviewDialog,
} from "@/components/config/settings-change-parts";

const QUERY_KEY = ["card-issuer-closure-settings"];

const clone = (settings: IssuerClosureSettings): IssuerClosureSettings => ({
  autoApplyFromWebhook: settings.autoApplyFromWebhook,
  copy: {
    ISSUER_ACCOUNT_CLOSED: { ...settings.copy.ISSUER_ACCOUNT_CLOSED },
    ISSUER_ACCOUNT_RESTRICTED: { ...settings.copy.ISSUER_ACCOUNT_RESTRICTED },
  },
});

/**
 * Config → General → Card partner closures.
 *
 * When Wirex closes or blocks a cardholder's account, the app shows a
 * dedicated screen instead of offering a new card, and the activation failure
 * reads "closed by our card partner" instead of blaming their country. This
 * is where the team words that screen and decides whether Wirex's webhook
 * records a closure on its own. Everything is previewed by the server before
 * it is saved.
 */
export function CardIssuerClosureConfigSection() {
  const settings = useQuery({
    queryKey: QUERY_KEY,
    queryFn: getIssuerClosureSettings,
  });

  if (settings.isPending) {
    return (
      <div className="flex justify-center py-6">
        <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
      </div>
    );
  }
  if (settings.isError) {
    return (
      <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
        Could not load the settings: {describeApiError(settings.error)}
      </p>
    );
  }
  // Keyed on the revision so a save (ours or anyone's) resets the form.
  return (
    <CardIssuerClosureForm
      key={settings.data.revision ?? "defaults"}
      view={settings.data}
    />
  );
}

function CardIssuerClosureForm({ view }: { view: IssuerClosureSettingsView }) {
  const [draft, setDraft] = useState<IssuerClosureSettings>(() =>
    clone(view.settings),
  );
  const [review, setReview] = useState<{
    edit: IssuerClosureSettingsEdit;
    preview: IssuerClosureSettingsPreview;
  } | null>(null);
  const queryClient = useQueryClient();

  const edit = issuerClosureSettingsEdit(view.settings, draft);
  const dirty = !isEmptyIssuerEdit(edit);

  const previewMutation = useMutation({
    mutationFn: () => previewIssuerClosureSettings(edit),
    onSuccess: (preview) => setReview({ edit, preview }),
    onError: (error) => toast.error(describeApiError(error)),
  });

  const saveMutation = useMutation({
    mutationFn: (reason: string) => {
      if (!review) throw new Error("Preview first.");
      return saveIssuerClosureSettings({
        edit: review.edit,
        expectedRevision: review.preview.revision,
        reason,
      });
    },
    onSuccess: (saved) => {
      toast.success("Card partner closure settings saved");
      setReview(null);
      queryClient.setQueryData(QUERY_KEY, saved);
    },
    onError: () => {
      // A 409: someone saved in between. Reload so the form shows theirs.
      setReview(null);
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
  });

  const setCopy = (
    code: (typeof ISSUER_BLOCK_CODES)[number],
    field: "reason" | "detail",
    value: string,
  ) =>
    setDraft((current) => {
      const next = clone(current);
      next.copy[code][field] = value;
      return next;
    });

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4 rounded-md border border-gray-200 p-3">
        <div>
          <Label htmlFor="issuer-auto-apply">
            Record closures from the Wirex webhook
          </Label>
          <p id="issuer-auto-apply-help" className="mt-1 text-xs text-gray-500">
            On: when Wirex tells us it deleted or blocked an account, the
            cardholder&apos;s record is updated at once (after re-reading the
            account from Wirex). Off: it is only recorded when they next try to
            activate a card, or when support re-checks them from their profile.
            Turn off only while Wirex is replaying webhooks in error.
          </p>
        </div>
        <Switch
          id="issuer-auto-apply"
          checked={draft.autoApplyFromWebhook}
          onCheckedChange={(checked) =>
            setDraft((current) => ({ ...clone(current), autoApplyFromWebhook: checked }))
          }
          aria-describedby="issuer-auto-apply-help"
        />
      </div>

      {ISSUER_BLOCK_CODES.map((code) => (
        <div key={code} className="space-y-3 rounded-md border border-gray-200 p-3">
          <div className="text-sm font-medium text-gray-900">
            {ISSUER_BLOCK_LABEL[code]}
          </div>
          {(["reason", "detail"] as const).map((field) => {
            const id = `issuer-copy-${code}-${field}`;
            const value = draft.copy[code][field];
            const isDefault = value.trim() === view.defaults.copy[code][field];
            const limit = ISSUER_COPY_LIMITS[field];
            return (
              <div key={field} className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor={id}>
                    {field === "reason" ? "Headline" : "Message"}
                  </Label>
                  <div className="flex items-center gap-2">
                    {view.customised.includes(`copy.${code}.${field}`) && (
                      <Badge variant="info">customised</Badge>
                    )}
                    {!isDefault && (
                      <button
                        type="button"
                        onClick={() =>
                          setCopy(code, field, view.defaults.copy[code][field])
                        }
                        className="inline-flex cursor-pointer items-center gap-1 text-xs text-gray-500 hover:text-gray-900"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Default
                      </button>
                    )}
                  </div>
                </div>
                {field === "reason" ? (
                  <Input
                    id={id}
                    value={value}
                    maxLength={limit}
                    onChange={(event) => setCopy(code, field, event.target.value)}
                  />
                ) : (
                  <Textarea
                    id={id}
                    value={value}
                    maxLength={limit}
                    rows={3}
                    onChange={(event) => setCopy(code, field, event.target.value)}
                  />
                )}
                <p className="text-right text-xs text-gray-400">
                  {value.length}/{limit}
                </p>
              </div>
            );
          })}
        </div>
      ))}

      <p className="text-xs text-gray-500">
        Shown in the app on the card screen and as the reason a card could not
        be activated. Do not name a country: the account was closed by the card
        partner, not refused for where the cardholder lives. Emptying a field
        returns it to the default.
      </p>

      <div className="flex justify-end gap-2">
        <Button
          variant="outline"
          onClick={() => setDraft(clone(view.settings))}
          disabled={!dirty || previewMutation.isPending}
          className="cursor-pointer"
        >
          Discard
        </Button>
        <Button
          onClick={() => previewMutation.mutate()}
          disabled={!dirty || previewMutation.isPending}
          className="cursor-pointer"
        >
          {previewMutation.isPending && (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          )}
          Preview changes
        </Button>
      </div>

      <SettingsHistory history={view.history} fieldLabel={issuerFieldLabel} />

      {review && (
        <SettingsReviewDialog
          title="Review card partner closure settings"
          description="What the server says this save would change. Nothing is saved until you confirm."
          changes={review.preview.changes}
          warnings={review.preview.warnings}
          fieldLabel={issuerFieldLabel}
          pending={saveMutation.isPending}
          onConfirm={(reason) => saveMutation.mutate(reason)}
          onClose={() => setReview(null)}
        />
      )}
    </div>
  );
}
