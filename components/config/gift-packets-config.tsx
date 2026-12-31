"use client";

import { useId } from "react";
import { Gift, Save } from "lucide-react";
import { toast } from "sonner";

import {
  ConfigGroup,
  ConfigSection,
  FieldHelp,
  InfoTooltip,
  InputField,
  ToggleField,
} from "@/components/config/config-fields";
import { NotAvailableYet } from "@/components/referral-v4/not-available";
import { Badge } from "@/components/ui/badge";
import type { ConfigEditor } from "@/hooks/use-config-editor";
import type { GiftPacketsConfig } from "@/types";

type Props = Pick<
  ConfigEditor,
  | "config"
  | "savedConfig"
  | "saving"
  | "hasChanges"
  | "updateConfig"
  | "handleNumericUpdate"
  | "saveSection"
>;

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});

/** The numeric fields, in the order they are checked and sent. */
const NUMBER_FIELDS = [
  "minPacketUsd",
  "maxPacketUsd",
  "maxDailySendUsd",
  "bonusUsd",
  "senderBonusUsd",
  "bonusMaxSoFuse",
  "bonusBudgetUsd",
  "bonusMinPacketUsd",
  "bonusMaxPerSender",
  "bonusSignupWindowDays",
  "bonusPurchaseWindowDays",
] as const satisfies readonly (keyof GiftPacketsConfig)[];

/**
 * Christmas gift links: send limits, and the soFUSE bonus a claim earns once
 * the new user makes their first card purchase. "Who gets the bonus" switches
 * between paying the new user alone and paying the sender as well; a change
 * applies to claims from then on, never to bonuses already credited.
 */
export default function GiftPacketsConfigSection({
  config,
  savedConfig,
  saving,
  hasChanges,
  updateConfig,
  handleNumericUpdate,
  saveSection,
}: Props) {
  const paidToId = useId();
  const gift = config?.giftPackets;
  const saved = savedConfig?.giftPackets;

  const save = async () => {
    if (!gift) return;
    // These size real transfers. A cleared box would go out as 0, so it is
    // refused instead.
    if (NUMBER_FIELDS.some((field) => (gift[field] as unknown) === "")) {
      toast.error("Fill in every Gift Packets field before saving");
      return;
    }
    await saveSection(
      "Gift Packets",
      "gift-packets",
      {
        enabled: gift.enabled,
        bonusEnabled: gift.bonusEnabled,
        bonusPaidTo: gift.bonusPaidTo,
        ...Object.fromEntries(
          NUMBER_FIELDS.map((field) => [field, Number(gift[field])]),
        ),
      },
      "giftPackets",
    );
  };

  const bothPaid = gift?.bonusPaidTo === "both";
  const perNewUserUsd = gift
    ? Number(gift.bonusUsd) + (bothPaid ? Number(gift.senderBonusUsd) : 0)
    : 0;
  const newUsersCovered =
    gift && perNewUserUsd > 0
      ? Math.floor(Number(gift.bonusBudgetUsd) / perNewUserUsd)
      : 0;

  return (
    <ConfigSection
      id="gift-packets"
      title="Gift Packets"
      description="Christmas gift links on Base, and the soFUSE bonus paid from the yield boost payout wallet once a new user who claimed one makes their first card purchase"
      icon={<Gift className="h-5 w-5 text-rose-600" />}
    >
      {!gift ? (
        <NotAvailableYet what="The gift packets config" />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={saved?.enabled ? "success" : "muted"}>
              {saved?.enabled ? "Gifts on" : "Gifts off"}
            </Badge>
            <Badge variant={saved?.bonusEnabled ? "info" : "muted"}>
              {!saved?.bonusEnabled
                ? "Bonus off"
                : saved.bonusPaidTo === "both"
                  ? "Bonus: recipient and sender"
                  : "Bonus: recipient only"}
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <ToggleField
              label="Gifts Enabled"
              value={gift.enabled}
              onChange={(v) => updateConfig("giftPackets", "enabled", v)}
              tooltip="Off hides Send a gift in the app. On shows it to the internal team only (Config → Internal Team) until GIFTS_COHORT_ONLY is set to false on the backend. Gifts already sent can still be claimed or taken back: the money is in the escrow, not with us."
            />
            <ToggleField
              label="Bonus Enabled"
              value={gift.bonusEnabled}
              onChange={(v) => updateConfig("giftPackets", "bonusEnabled", v)}
              tooltip="Off stops new claims earning a bonus. Bonuses already credited still pay when the new user makes their first card purchase."
            />
          </div>

          <ConfigGroup
            title="Bonus"
            tooltip="Earned when a new user (signed up after the gift was sent) claims a gift, and paid in soFUSE once they make their first card purchase. One per new user, ever."
          >
            <div className="mb-4 flex flex-col">
              <label
                htmlFor={paidToId}
                className="mb-1 text-sm font-medium text-gray-700"
              >
                Who Gets the Bonus
                <InfoTooltip text="Recipient and sender pays the new user and the person who sent them the gift, each their own amount below. Recipient only pays the new user. Applies to claims from the moment you save; bonuses already credited keep what they were credited with." />
              </label>
              <select
                id={paidToId}
                value={gift.bonusPaidTo}
                onChange={(e) =>
                  updateConfig("giftPackets", "bonusPaidTo", e.target.value)
                }
                className="w-full max-w-xs rounded-md border border-gray-300 px-3 py-2 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
              >
                <option value="both">Recipient and sender</option>
                <option value="recipient">Recipient only</option>
              </select>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <InputField
                label="Recipient Bonus"
                value={gift.bonusUsd}
                onChange={(v) =>
                  handleNumericUpdate("giftPackets", "bonusUsd", v)
                }
                type="number"
                suffix="$"
                tooltip="What the new user gets, paid in soFUSE at the price when it is sent."
              />
              <InputField
                label="Sender Bonus"
                value={gift.senderBonusUsd}
                onChange={(v) =>
                  handleNumericUpdate("giftPackets", "senderBonusUsd", v)
                }
                type="number"
                suffix="$"
                tooltip="What the sender gets for each new user their gifts bring, once that user makes their first card purchase. Only paid with Recipient and sender."
              />
              <InputField
                label="Total Budget"
                value={gift.bonusBudgetUsd}
                onChange={(v) =>
                  handleNumericUpdate("giftPackets", "bonusBudgetUsd", v)
                }
                type="number"
                suffix="$"
                tooltip="Everything the bonus may ever pay, counting bonuses credited and not yet expired. A claim that would go over it earns nothing, and payouts stop at it."
              />
              <InputField
                label="Max Per Bonus (soFUSE)"
                value={gift.bonusMaxSoFuse}
                onChange={(v) =>
                  handleNumericUpdate("giftPackets", "bonusMaxSoFuse", v)
                }
                type="number"
                suffix="soFUSE"
                tooltip="Ceiling on one bonus payment in tokens, so a wrong FUSE price cannot size an oversized transfer."
              />
              <InputField
                label="Min Gift for a Bonus"
                value={gift.bonusMinPacketUsd}
                onChange={(v) =>
                  handleNumericUpdate("giftPackets", "bonusMinPacketUsd", v)
                }
                type="number"
                suffix="$"
                tooltip="Gifts smaller than this earn nobody a bonus, so $0.01 gifts can't farm it."
              />
              <InputField
                label="Max New Users Per Sender"
                value={gift.bonusMaxPerSender}
                onChange={(v) =>
                  handleNumericUpdate("giftPackets", "bonusMaxPerSender", v)
                }
                type="number"
                step="1"
                tooltip="How many new users one sender's gifts may earn a bonus for, ever. Caps what one person can farm with accounts of their own."
              />
              <InputField
                label="Signup Window"
                value={gift.bonusSignupWindowDays}
                onChange={(v) =>
                  handleNumericUpdate("giftPackets", "bonusSignupWindowDays", v)
                }
                type="number"
                step="1"
                suffix="days"
                tooltip="The claim must come within this many days of the new user's signup."
              />
              <InputField
                label="Purchase Window"
                value={gift.bonusPurchaseWindowDays}
                onChange={(v) =>
                  handleNumericUpdate(
                    "giftPackets",
                    "bonusPurchaseWindowDays",
                    v,
                  )
                }
                type="number"
                step="1"
                suffix="days"
                tooltip="Days after the claim the new user's first card purchase may come in. Without one, the bonus expires unpaid."
              />
            </div>
            <FieldHelp>
              {perNewUserUsd > 0
                ? `Each new user costs up to ${usd.format(perNewUserUsd)}${
                    bothPaid
                      ? ` (${usd.format(Number(gift.bonusUsd))} to them, ${usd.format(Number(gift.senderBonusUsd))} to the sender)`
                      : ""
                  }; the budget covers about ${newUsersCovered.toLocaleString("en-US")} new users.`
                : "No bonus is paid."}
            </FieldHelp>
          </ConfigGroup>

          <ConfigGroup
            title="Send Limits"
            tooltip="A gift link is a bearer secret: whoever has it can claim it. These keep what one leaked link, or one sender, can put at risk small."
          >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <InputField
                label="Min Per Gift"
                value={gift.minPacketUsd}
                onChange={(v) =>
                  handleNumericUpdate("giftPackets", "minPacketUsd", v)
                }
                type="number"
                suffix="$"
                tooltip="Smallest gift the app offers."
              />
              <InputField
                label="Max Per Gift"
                value={gift.maxPacketUsd}
                onChange={(v) =>
                  handleNumericUpdate("giftPackets", "maxPacketUsd", v)
                }
                type="number"
                suffix="$"
                tooltip="Largest gift the app offers."
              />
              <InputField
                label="Max Per Sender Per Day"
                value={gift.maxDailySendUsd}
                onChange={(v) =>
                  handleNumericUpdate("giftPackets", "maxDailySendUsd", v)
                }
                type="number"
                suffix="$"
                tooltip="Most one sender may put into gifts in a rolling 24 hours. A gift over it still goes out but earns nobody a bonus."
              />
            </div>
          </ConfigGroup>

          <button
            onClick={save}
            disabled={saving || !hasChanges("giftPackets")}
            className="mt-4 inline-flex cursor-pointer items-center rounded-md bg-indigo-600 px-4 py-2 text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Save className="mr-2 h-4 w-4" />
            Save Gift Packets Config
          </button>
        </>
      )}
    </ConfigSection>
  );
}
