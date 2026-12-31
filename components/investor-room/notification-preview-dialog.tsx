"use client";

import { Loader2 } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useInvestorRoomNotifyPreview } from "@/hooks/use-investor-room";
import type { InvestorRoomMessagePreview } from "@/types/investor-room";

function Message({ message }: { message: InvestorRoomMessagePreview }) {
  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold text-gray-900">Email · {message.emailSubject}</h3>
        {/* No scripts or links run inside: a sandboxed frame with the email as built. */}
        <iframe
          title={message.emailSubject}
          sandbox=""
          srcDoc={message.emailHtml}
          className="mt-2 h-80 w-full rounded-md border border-gray-200"
        />
      </div>
      <div>
        <h3 className="text-sm font-semibold text-gray-900">Slack (as sent to the webhook)</h3>
        <pre className="mt-2 max-h-64 overflow-auto rounded-md bg-gray-50 p-3 text-xs text-gray-700">
          {message.slack}
        </pre>
      </div>
    </div>
  );
}

/** The open notice and the summary, as they would go out, for a made-up visit. */
export function NotificationPreviewDialog({ onClose }: { onClose: () => void }) {
  const { data, isLoading, error } = useInvestorRoomNotifyPreview(true);
  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[calc(100vh-2rem)] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>What the team gets</DialogTitle>
          <DialogDescription>
            A made-up visit, with the time zone saved in Settings. Nothing is sent.
          </DialogDescription>
        </DialogHeader>
        {isLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
          </div>
        ) : error || !data ? (
          <p className="text-sm text-red-600">Failed to build the preview.</p>
        ) : (
          <Tabs defaultValue="open">
            <TabsList>
              <TabsTrigger value="open" className="cursor-pointer">
                When opened
              </TabsTrigger>
              <TabsTrigger value="summary" className="cursor-pointer">
                When they leave
              </TabsTrigger>
            </TabsList>
            <TabsContent value="open" className="mt-4">
              <Message message={data.open} />
            </TabsContent>
            <TabsContent value="summary" className="mt-4">
              <Message message={data.summary} />
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}
