import WalletTopupsPayoutWallet from "@/components/wallet-topups-payout-wallet";
import WalletTopupsTable from "@/components/wallet-topups-table";

export default function WalletTopupsPage() {
  return (
    <div>
      <h1 className="text-2xl font-semibold text-gray-900 mb-2">
        Wallet Top-ups
      </h1>
      <p className="text-sm text-gray-500 mb-6">
        Apple Pay and Google Pay top-ups through Wirex. Every quote is listed,
        including ones that expired unpaid and never reached the activity feed.
        Give Wirex support the estimation id.
      </p>
      <WalletTopupsPayoutWallet />
      <WalletTopupsTable />
    </div>
  );
}
