import { Suspense } from "react";
import { Loader2 } from "lucide-react";

import AuditLog from "@/components/audit-log/audit-log";

export default function AuditLogPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Audit log</h1>
        <p className="mt-1 text-sm text-gray-500">
          Every change made through this portal, and every attempt that failed:
          who made it, when, and what it moved. Nobody can edit or remove an
          entry here.
        </p>
      </div>
      <Suspense
        fallback={
          <div className="flex justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
          </div>
        }
      >
        <AuditLog />
      </Suspense>
      <p className="text-xs text-gray-500">
        Changes to portal settings are listed from the day this page went live;
        earlier entries cover actions on customers. The Support inbox and Tasks
        keep their own history, on each case and task.
      </p>
    </div>
  );
}
