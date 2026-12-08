import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import SwapsPage from "@/components/swaps/swaps-page";

function SwapsPageFallback() {
  return (
    <div className="flex justify-center py-12">
      <Loader2 className="animate-spin h-8 w-8 text-indigo-600" />
    </div>
  );
}

export default function SwapsRoute() {
  return (
    <div>
      <h1 className="text-2xl font-semibold text-gray-900">Swaps</h1>
      <p className="mt-1 mb-6 text-sm text-gray-500">
        How swaps went over a period: successful, failed and stuck swaps over
        time, why they failed, and every swap behind the numbers.
      </p>
      {/* The page reads its filters from the query string. */}
      <Suspense fallback={<SwapsPageFallback />}>
        <SwapsPage />
      </Suspense>
    </div>
  );
}
