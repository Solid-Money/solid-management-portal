import CardSpendBlocksPanel from "@/components/support/card-spend-blocks-panel";

/**
 * Support → Card Blocks.
 *
 * Every Wirex card the backend declines before it reads the chain: arrears
 * from a failed sweep, and closure blocks — including the ones left on
 * accounts that were reopened without lifting them, which decline every
 * payment on an account that looks fine. Each row carries the action that fits
 * it, behind a preview and a confirm.
 */
export default function CardSpendBlocksPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Card blocks</h1>
        <p className="mt-1 text-sm text-gray-500">
          Cards the backend declines on every payment, however much the Safe
          holds. A leftover closure block means the account was reopened
          without lifting the block its closure placed: preview the lift, then
          confirm. Arrears are collected from the user&apos;s card panel before
          they are unblocked. Every lift is written to the user&apos;s audit
          trail and posted to Slack.
        </p>
      </div>

      <CardSpendBlocksPanel />
    </div>
  );
}
