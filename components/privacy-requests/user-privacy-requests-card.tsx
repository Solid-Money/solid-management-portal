"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Plus, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { RecordPrivacyRequestDialog } from "@/components/privacy-requests/record-privacy-request-dialog";
import { describeApiError, getUserPrivacyRequests } from "@/lib/api";
import {
  PRIVACY_STATUS_LABELS,
  PRIVACY_TYPE_LABELS,
  describeDue,
  dueTone,
  privacyRequestHref,
  statusTone,
} from "@/lib/privacy-requests";
import { formatDateTime } from "@/lib/utils";

/**
 * The user's Support tab: their requests to erase their data or get a copy,
 * and a way to record one that came by chat or email. Each opens on Support →
 * Privacy requests, where it is answered.
 */
export default function UserPrivacyRequestsCard({ userId }: { userId: string }) {
  const [recording, setRecording] = useState(false);
  const requests = useQuery({
    queryKey: ["user-privacy-requests", userId],
    queryFn: async () => (await getUserPrivacyRequests(userId)).data.data,
    enabled: Boolean(userId),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-gray-400" />
          Privacy requests
        </CardTitle>
        <CardDescription>
          Requests to erase their data or get a copy of it (GDPR). Answered
          within the deadline from Support → Privacy requests.
        </CardDescription>
        <CardAction>
          <Button size="sm" variant="outline" onClick={() => setRecording(true)}>
            <Plus className="h-4 w-4" />
            Record a request
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        {requests.isPending ? (
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
        ) : requests.isError ? (
          <p className="text-sm text-red-700">
            Could not load: {describeApiError(requests.error)}
          </p>
        ) : requests.data.length === 0 ? (
          <p className="text-sm text-gray-500">No privacy requests.</p>
        ) : (
          <ul className="divide-y rounded-md border">
            {requests.data.map((request) => (
              <li key={request.id}>
                <Link
                  href={privacyRequestHref(request.id)}
                  className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm hover:bg-gray-50"
                >
                  <span className="font-medium text-gray-900">
                    {PRIVACY_TYPE_LABELS[request.type]}
                  </span>
                  <Badge variant={statusTone(request.status)}>
                    {PRIVACY_STATUS_LABELS[request.status]}
                  </Badge>
                  <Badge variant={dueTone(request)}>{describeDue(request)}</Badge>
                  <span className="ml-auto text-xs text-gray-500">
                    received {formatDateTime(request.receivedAt)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
      <RecordPrivacyRequestDialog
        userId={userId}
        open={recording}
        onOpenChange={setRecording}
        onRecorded={() => void requests.refetch()}
      />
    </Card>
  );
}
