"use client";

import { useRef, useState } from "react";
import { isAxiosError } from "axios";
import { Eye, Loader2, Mail, Plus, Save, Send, X } from "lucide-react";
import { toast } from "sonner";

import { KolConfirmDialog as ConfirmDialog } from "@/components/kols/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { NotificationPreviewDialog } from "@/components/investor-room/notification-preview-dialog";
import { useSaveInvestorRoomSettings, useTestInvestorRoomNotification } from "@/hooks/use-investor-room";
import { describeApiError } from "@/lib/api";
import {
  NUMERIC_FIELDS,
  draftOf,
  isEmail,
  isInternalEmailRule,
  isIpRule,
  isSlackWebhook,
  settingsChanges,
  settingsProblems,
  timeZones,
  type NumericField,
  type SettingsDraft,
} from "@/lib/investor-room";
import { formatDateTime } from "@/lib/utils";
import type { InvestorRoomOverview, InvestorRoomSettingsValues } from "@/types/investor-room";

type BooleanKey = {
  [K in keyof InvestorRoomSettingsValues]: InvestorRoomSettingsValues[K] extends boolean ? K : never;
}[keyof InvestorRoomSettingsValues];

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
        <Label htmlFor={id} className="text-sm font-medium text-gray-900">
          {label}
        </Label>
        <p className="text-muted-foreground text-xs">{help}</p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} aria-label={label} />
    </div>
  );
}

function NumberField({
  field,
  value,
  onChange,
}: {
  field: NumericField;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={`ir-${field.key}`} className="text-sm font-medium text-gray-900">
        {field.label}
      </Label>
      <div className="flex items-center gap-2">
        <Input
          id={`ir-${field.key}`}
          type="number"
          min={field.min}
          max={field.max}
          step={1}
          value={Number.isFinite(value) ? String(value) : ""}
          onChange={(event) => onChange(event.target.value === "" ? NaN : Number(event.target.value))}
          className="w-28"
        />
        <span className="text-muted-foreground text-sm">{field.unit}</span>
      </div>
      <p className="text-muted-foreground text-xs">{field.help}</p>
    </div>
  );
}

/** A list of emails or addresses, each removable, and a field to add one. */
function RuleList({
  id,
  label,
  help,
  placeholder,
  values,
  isValid,
  invalid,
  onChange,
}: {
  id: string;
  label: string;
  help: string;
  placeholder: string;
  values: string[];
  isValid: (value: string) => boolean;
  invalid: string;
  onChange: (values: string[]) => void;
}) {
  const [typed, setTyped] = useState("");
  const add = () => {
    const value = typed.trim().toLowerCase();
    if (!value) return;
    if (!isValid(value)) {
      toast.error(invalid);
      return;
    }
    if (!values.includes(value)) onChange([...values, value]);
    setTyped("");
  };
  return (
    <div className="space-y-2">
      <div>
        <Label htmlFor={id} className="text-sm font-medium text-gray-900">
          {label}
        </Label>
        <p className="text-muted-foreground text-xs">{help}</p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {values.length === 0 && <span className="text-muted-foreground text-sm">None yet.</span>}
        {values.map((value) => (
          <Badge key={value} variant="info" className="gap-1 pr-1">
            {value}
            <button
              type="button"
              aria-label={`Remove ${value}`}
              onClick={() => onChange(values.filter((other) => other !== value))}
              className="cursor-pointer rounded p-0.5 hover:bg-indigo-200"
            >
              <X className="h-3 w-3" />
            </button>
          </Badge>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Input
          id={id}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add();
            }
          }}
          placeholder={placeholder}
          className="max-w-xs"
        />
        <Button variant="outline" onClick={add} className="cursor-pointer">
          <Plus className="h-4 w-4" />
          Add
        </Button>
      </div>
    </div>
  );
}

const REMEMBER_FIELD = NUMERIC_FIELDS.find((field) => field.key === "rememberEmailDays")!;
const VISIT_FIELDS = NUMERIC_FIELDS.filter((field) => field.key !== "rememberEmailDays");

/**
 * Everything about the room the team can change: whether it is open, who
 * hears about visits and how, and the timings. Saving asks first, listing
 * each change; a save someone else made meanwhile is never overwritten.
 */
export function SettingsTab({
  overview,
  onReload,
}: {
  overview: InvestorRoomOverview;
  onReload: () => void;
}) {
  const latest = overview.settings;
  const save = useSaveInvestorRoomSettings();
  const test = useTestInvestorRoomNotification();
  // The settings the form was loaded at: changes are counted, and saved, against these.
  const [settings, setSettings] = useState(latest);
  const [draft, setDraft] = useState<SettingsDraft>(() => draftOf(latest));
  const [newRecipient, setNewRecipient] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const inFlight = useRef(false);

  const { changes, patch } = settingsChanges(settings, draft);
  const dirty = changes.length > 0;
  const problems = settingsProblems(draft, overview.allowedEmailDomain);
  const zones = timeZones(draft.timeZone);

  // Someone else saved (the page refreshes every 30 s): take their settings
  // when nothing is being edited here. While something is, the save answers
  // 409 instead of overwriting theirs.
  if (latest.version > settings.version && !dirty) {
    setSettings(latest);
    setDraft(draftOf(latest));
  }

  const set = <K extends keyof SettingsDraft>(key: K, value: SettingsDraft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const toggle = (key: BooleanKey) => (checked: boolean) => set(key, checked);

  const addRecipient = () => {
    const email = newRecipient.trim().toLowerCase();
    if (!email) return;
    if (!isEmail(email)) {
      toast.error("That email doesn't look right.");
      return;
    }
    if (!email.endsWith(`@${overview.allowedEmailDomain}`)) {
      toast.error(`Only @${overview.allowedEmailDomain} addresses can get these emails.`);
      return;
    }
    if (!draft.emailRecipients.includes(email)) set("emailRecipients", [...draft.emailRecipients, email]);
    setNewRecipient("");
  };

  const runSave = () => {
    if (inFlight.current) return;
    inFlight.current = true;
    save.mutate(
      { ...patch, expectedVersion: settings.version },
      {
        onSuccess: (saved) => {
          toast.success("Investor room settings saved");
          setSettings(saved);
          setDraft(draftOf(saved));
          setConfirming(false);
        },
        onError: (error) => {
          setConfirming(false);
          if (isAxiosError(error) && error.response?.status === 409) {
            toast.error("Someone changed these settings since you opened them. Reloaded: make your change again.");
            // Not dirty any more: the reload's settings replace the form's.
            setDraft(draftOf(settings));
            onReload();
          } else {
            toast.error(describeApiError(error));
          }
        },
        onSettled: () => {
          inFlight.current = false;
        },
      },
    );
  };

  const sendTest = (channel: "slack" | "email") => {
    const typed = draft.slackWebhookUrl.trim();
    test.mutate(
      { channel, ...(channel === "slack" && typed ? { slackWebhookUrl: typed } : {}) },
      {
        onSuccess: (result) => (result.sent ? toast.success(result.detail) : toast.error(result.detail)),
      },
    );
  };

  const webhookTyped = draft.slackWebhookUrl.trim();
  const canTestSlack =
    (webhookTyped ? isSlackWebhook(webhookTyped) : settings.slackWebhook.configured) && !draft.removeWebhook;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="space-y-1">
            <CardTitle className="text-base">Room</CardTitle>
            <CardDescription>
              Closed, every investor link shows &quot;This link isn&apos;t available&quot;. Previews from the
              Content tab still work.
          </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <SwitchRow
            id="ir-enabled"
            label="Room open to investors"
            help="Turn off to close the room for everyone at once, without revoking links."
            checked={draft.enabled}
            onChange={toggle("enabled")}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="space-y-1">
            <CardTitle className="text-base">The room&apos;s door</CardTitle>
            <CardDescription>
              Before the room opens, an investor link asks for the visitor&apos;s email. It isn&apos;t verified:
              it says who is behind a visit, and shows when a link was forwarded. Previews from the Content
              tab are never asked.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <SwitchRow
            id="ir-require-email"
            label="Ask for an email before the room opens"
            help="The email shows in Visits, on each investor and in the notices. Off, links open straight away."
            checked={draft.requireEmail}
            onChange={toggle("requireEmail")}
          />
          <NumberField
            field={REMEMBER_FIELD}
            value={draft.rememberEmailDays}
            onChange={(value) => set("rememberEmailDays", value)}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="space-y-1">
            <CardTitle className="text-base">Our own visits</CardTitle>
            <CardDescription>
              Visits with these emails or from these addresses are recorded and marked Internal, but never
              counted and nobody is told. The Visits tab hides them unless asked.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <RuleList
            id="ir-internal-emails"
            label="Emails"
            help="An address (luka@fuse.io) or a whole domain (@fuse.io)."
            placeholder={`@${overview.allowedEmailDomain}`}
            values={draft.internalEmails}
            isValid={isInternalEmailRule}
            invalid="An address (name@fuse.io) or a domain (@fuse.io)."
            onChange={(values) => set("internalEmails", values)}
          />
          <RuleList
            id="ir-internal-ips"
            label="IP addresses"
            help="An address (203.0.113.7) or a range (203.0.113.0/24); IPv6 too. The office's address is a good start."
            placeholder="203.0.113.0/24"
            values={draft.internalIps}
            isValid={isIpRule}
            invalid="That isn't an IP address or a range (like 203.0.113.0/24)."
            onChange={(values) => set("internalIps", values)}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="space-y-1">
            <CardTitle className="text-base">Slack</CardTitle>
            <CardDescription>
              Posted to the channel of an incoming webhook (Slack → Apps → Incoming Webhooks). The webhook is
              never shown again once saved.
          </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <SwitchRow
            id="ir-slack-open"
            label="When an investor opens the room"
            help="Who, when, which visit, from what device."
            checked={draft.slackOnOpen}
            onChange={toggle("slackOnOpen")}
          />
          <SwitchRow
            id="ir-slack-summary"
            label="When they leave"
            help="Total time and the seconds on each slide and section."
            checked={draft.slackOnSummary}
            onChange={toggle("slackOnSummary")}
          />
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Label htmlFor="ir-webhook" className="text-sm font-medium text-gray-900">
                Webhook
              </Label>
              {settings.slackWebhook.configured ? (
                <Badge variant={draft.removeWebhook ? "danger" : "success"}>
                  {draft.removeWebhook ? "Will be removed" : `Set (${settings.slackWebhook.hint ?? "…"})`}
                </Badge>
              ) : (
                <Badge variant="muted">Not set</Badge>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Input
                id="ir-webhook"
                type="password"
                autoComplete="off"
                value={draft.slackWebhookUrl}
                onChange={(event) => set("slackWebhookUrl", event.target.value)}
                placeholder={
                  settings.slackWebhook.configured
                    ? "Paste a new webhook to replace it"
                    : "https://hooks.slack.com/services/…"
                }
                className="max-w-md flex-1"
                disabled={draft.removeWebhook}
              />
              {settings.slackWebhook.configured && (
                <Button
                  variant="outline"
                  onClick={() => set("removeWebhook", !draft.removeWebhook)}
                  className="cursor-pointer"
                >
                  {draft.removeWebhook ? "Keep it" : "Remove"}
                </Button>
              )}
              <Button
                variant="outline"
                onClick={() => sendTest("slack")}
                disabled={!canTestSlack || test.isPending}
                className="cursor-pointer"
              >
                {test.isPending && test.variables?.channel === "slack" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Send a test
              </Button>
            </div>
            <p className="text-muted-foreground text-xs">
              The test posts a sample open and a sample summary, to the webhook typed here or the saved one.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="space-y-1">
            <CardTitle className="text-base">Email</CardTitle>
            <CardDescription>  Sent to team addresses (@{overview.allowedEmailDomain}) only.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <SwitchRow
            id="ir-email-open"
            label="When an investor opens the room"
            help="One email per open, to everyone below."
            checked={draft.emailOnOpen}
            onChange={toggle("emailOnOpen")}
          />
          <SwitchRow
            id="ir-email-summary"
            label="When they leave"
            help="The visit's summary, with time per slide."
            checked={draft.emailOnSummary}
            onChange={toggle("emailOnSummary")}
          />
          <div className="space-y-2">
            <Label htmlFor="ir-recipient" className="text-sm font-medium text-gray-900">
              Recipients
            </Label>
            <div className="flex flex-wrap gap-1.5">
              {draft.emailRecipients.length === 0 && (
                <span className="text-muted-foreground text-sm">Nobody yet.</span>
              )}
              {draft.emailRecipients.map((email) => (
                <Badge key={email} variant="info" className="gap-1 pr-1">
                  {email}
                  <button
                    type="button"
                    aria-label={`Remove ${email}`}
                    onClick={() =>
                      set(
                        "emailRecipients",
                        draft.emailRecipients.filter((value) => value !== email),
                      )
                    }
                    className="cursor-pointer rounded p-0.5 hover:bg-indigo-200"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <Input
                id="ir-recipient"
                type="email"
                value={newRecipient}
                onChange={(event) => setNewRecipient(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addRecipient();
                  }
                }}
                placeholder={`name@${overview.allowedEmailDomain}`}
                className="max-w-xs"
              />
              <Button variant="outline" onClick={addRecipient} className="cursor-pointer">
                <Plus className="h-4 w-4" />
                Add
              </Button>
              <Button
                variant="outline"
                onClick={() => sendTest("email")}
                disabled={test.isPending}
                className="cursor-pointer"
              >
                {test.isPending && test.variables?.channel === "email" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Mail className="h-4 w-4" />
                )}
                Email me a test
              </Button>
            </div>
          </div>
          <div>
            <Button variant="ghost" onClick={() => setPreviewing(true)} className="cursor-pointer px-0">
              <Eye className="h-4 w-4" />
              Preview the Slack messages and emails
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="space-y-1">
            <CardTitle className="text-base">Visits</CardTitle>
            <CardDescription>  How visits are measured, when the team is told, and what is kept.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <SwitchRow
            id="ir-skip-automated"
            label="Stay quiet about automated browsers"
            help="Link scanners and headless browsers that run the page are still recorded, marked as automated, but nobody is told."
            checked={draft.skipAutomated}
            onChange={toggle("skipAutomated")}
          />
          <div className="grid gap-5 sm:grid-cols-2">
            {VISIT_FIELDS.map((field) => (
              <NumberField
                key={field.key}
                field={field}
                value={draft[field.key]}
                onChange={(value) => set(field.key, value)}
              />
            ))}
            <div className="space-y-1.5">
              <Label className="text-sm font-medium text-gray-900">Time zone in emails</Label>
              <Select value={draft.timeZone} onValueChange={(value) => set("timeZone", value)}>
                <SelectTrigger className="w-64 cursor-pointer" aria-label="Time zone in emails">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {zones.map((zone) => (
                    <SelectItem key={zone} value={zone} className="cursor-pointer">
                      {zone}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-muted-foreground text-xs">
                Slack shows times in each reader&apos;s own time zone.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
        <div className="text-sm">
          {problems.length > 0 ? (
            <ul className="space-y-0.5 text-red-600">
              {problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          ) : dirty ? (
            <span className="text-gray-700">
              {changes.length} unsaved change{changes.length === 1 ? "" : "s"}
            </span>
          ) : (
            <span className="text-muted-foreground">
              {settings.updatedAt
                ? `Saved ${formatDateTime(settings.updatedAt)}${settings.updatedBy ? ` by ${settings.updatedBy}` : ""}`
                : "Using the defaults: nothing saved yet."}
            </span>
          )}
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => setDraft(draftOf(settings))}
            disabled={!dirty || save.isPending}
            className="cursor-pointer"
          >
            Discard
          </Button>
          <Button
            onClick={() => setConfirming(true)}
            disabled={!dirty || problems.length > 0 || save.isPending}
            className="cursor-pointer"
          >
            <Save className="h-4 w-4" />
            Save changes
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirming}
        title="Save these changes?"
        confirmText="Save"
        pending={save.isPending}
        onConfirm={runSave}
        onCancel={() => setConfirming(false)}
      >
        <ul className="space-y-1">
          {changes.map((change) => (
            <li key={change.key}>
              <span className="font-medium text-gray-900">{change.label}:</span> {change.from} →{" "}
              <span className="font-medium text-gray-900">{change.to}</span>
            </li>
          ))}
        </ul>
        <p>They apply to visits within a few seconds.</p>
      </ConfirmDialog>

      {previewing && <NotificationPreviewDialog onClose={() => setPreviewing(false)} />}
    </div>
  );
}
