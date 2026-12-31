"use client";

import {
  ClipboardList,
  CloudRain,
  CreditCard,
  Hourglass,
  IdCard,
  Layers,
  Link2,
  Loader2,
  Moon,
  Smartphone,
} from "lucide-react";

import { CardNameRetrySection } from "@/components/config/card-name-retry-config";
import { CardSplitNoticeSection } from "@/components/config/card-split-notice-config";
import { ConfigSection } from "@/components/config/config-fields";
import { DormantCardCancelSection } from "@/components/config/dormant-card-cancel";
import { MinAppVersionSection } from "@/components/config/min-app-version-config";
import { RainRtfConfigSection } from "@/components/config/rain-rtf-config";
import { RainSunsetConfigSection } from "@/components/config/rain-sunset-config";
import { SumsubLinkSection } from "@/components/config/sumsub-link-config";
import { WirexQuestionnaireConfigSection } from "@/components/config/wirex-questionnaire-config";
import { WirexRecheckSection } from "@/components/config/wirex-recheck-config";
import { useGeneralConfig } from "@/hooks/use-general-config";
import { useWirexQuestionnaire } from "@/hooks/use-wirex-questionnaire";

/**
 * Config → General: the settings that are one of a kind.
 *
 * Grouped by "has no other home" rather than by subject. These are switches an
 * operator reaches for rarely and usually under pressure — a kill-switch
 * during an incident, an address a provider changed — and giving each one its
 * own nav entry makes it findable only by someone who already knows where it
 * is. New one-offs join this page rather than growing the Config menu.
 *
 * Every block here edits settings that also exist as deployment environment
 * variables, so each row says which layer the value in force came from.
 */
export default function GeneralConfigPage() {
  const { data, isLoading, error } = useGeneralConfig();
  const wirexQuestionnaire = useWirexQuestionnaire();

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">
          General settings
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          One-off operational switches that do not belong to any other config
          page. A value set here overrides what the deployment&apos;s
          environment supplies; clearing it hands the setting back.
        </p>
      </div>

      {error ? (
        <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          Could not load the general settings.
        </div>
      ) : null}

      {isLoading ? (
        <div className="flex h-48 items-center justify-center rounded-lg border border-gray-200 bg-white">
          <Loader2 className="h-5 w-5 animate-spin text-gray-400" aria-hidden />
        </div>
      ) : null}

      {data?.rainSunset ? (
        <ConfigSection
          id="rain-sunset"
          title="Rain sunset"
          description="No new Rain cards or accounts, and Rain users moving to Wirex"
          icon={<CloudRain className="h-5 w-5 text-indigo-600" />}
          defaultOpen
        >
          <RainSunsetConfigSection config={data.rainSunset} />
        </ConfigSection>
      ) : null}

      {/* Its own read: shown even when the general settings fail. */}
      <ConfigSection
        id="min-app-version"
        title="Minimum app version"
        description="The oldest iOS and Android build allowed to run; older ones show only “Update Solid”"
        icon={<Smartphone className="h-5 w-5 text-indigo-600" />}
        defaultOpen
      >
        <MinAppVersionSection />
      </ConfigSection>

      {/* Its own read: shown even when the general settings above fail. */}
      <ConfigSection
        id="sumsub-link"
        title="Existing Sumsub checks"
        description="Rain users whose move to Wirex waits on a Sumsub check they already had"
        icon={<Link2 className="h-5 w-5 text-indigo-600" />}
        defaultOpen
      >
        <SumsubLinkSection />
      </ConfigSection>

      {/* Its own read, like the Sumsub block: a failure here leaves the rest
          of the page working. */}
      <ConfigSection
        id="wirex-recheck"
        title="Waiting on Wirex"
        description="Users registered with Wirex after Sumsub passed them, still without Wirex's decision"
        icon={<Hourglass className="h-5 w-5 text-indigo-600" />}
        defaultOpen
      >
        <WirexRecheckSection />
      </ConfigSection>

      {/* Its own read: a failure here leaves the rest of the page working. */}
      <ConfigSection
        id="card-name-retry"
        title="Card name errors"
        description="When a card refused for a missing name reopens Activate by itself, and who is stuck on one"
        icon={<IdCard className="h-5 w-5 text-indigo-600" />}
        defaultOpen
      >
        <CardNameRetrySection />
      </ConfigSection>

      {/* Its own read: a failure here leaves the rest of the page working. */}
      <ConfigSection
        id="card-split-notice"
        title="Card balance split notice"
        description="Whether the card screen, card panel and Solid AI say when a card balance is split across Fuse and Base"
        icon={<Layers className="h-5 w-5 text-indigo-600" />}
        defaultOpen
      >
        <CardSplitNoticeSection />
      </ConfigSection>

      {/* Its own read: a failure here leaves the rest of the page working. */}
      <ConfigSection
        id="dormant-cards"
        title="Dormant cards"
        description="Close Wirex cards nobody uses: every rule is a setting here, and nothing closes before a preview is confirmed"
        icon={<Moon className="h-5 w-5 text-indigo-600" />}
        defaultOpen
      >
        <DormantCardCancelSection />
      </ConfigSection>

      {data ? (
        <ConfigSection
          id="rain-rtf"
          title="Rain Real-Time Funding"
          description="Card authorizations pulled from the cardholder's own wallet at the swipe"
          icon={<CreditCard className="h-5 w-5 text-indigo-600" />}
          defaultOpen
        >
          <RainRtfConfigSection config={data.rainRtf} />
        </ConfigSection>
      ) : null}

      {/* Its own read: a failure here leaves the rest of the page working. */}
      <ConfigSection
        id="wirex-questionnaire"
        title="Wirex questionnaire"
        description="Wirex's KYC questionnaire for card users: import, rollout, sends to Wirex and reminders"
        icon={<ClipboardList className="h-5 w-5 text-indigo-600" />}
        defaultOpen
      >
        {wirexQuestionnaire.data ? (
          <>
            {/* A failed background refetch must not unmount the editor and
                drop what is half typed; the data it holds is still shown. */}
            {wirexQuestionnaire.error ? (
              <div className="mb-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                Could not refresh the Wirex questionnaire settings. Showing the
                last loaded values.
              </div>
            ) : null}
            <WirexQuestionnaireConfigSection
              overview={wirexQuestionnaire.data}
            />
          </>
        ) : wirexQuestionnaire.error ? (
          <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            Could not load the Wirex questionnaire settings.
          </div>
        ) : (
          <div className="flex h-24 items-center justify-center">
            <Loader2
              className="h-4 w-4 animate-spin text-gray-400"
              aria-hidden
            />
          </div>
        )}
      </ConfigSection>
    </div>
  );
}
