"use client";

import { useRef, useState } from "react";
import { formatDistanceToNow } from "date-fns";
import {
  Bell,
  BellOff,
  Eye,
  Link2,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Unlink,
  Users,
} from "lucide-react";
import { toast } from "sonner";

import { KolConfirmDialog as ConfirmDialog } from "@/components/kols/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CopyButton } from "@/components/ui/copy-button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LinkDialog } from "@/components/investor-room/link-dialog";
import { OpenedBy } from "@/components/investor-room/visitor-list";
import {
  useInvestorLinks,
  useRestoreInvestorLink,
  useRevokeInvestorLink,
  useUpdateInvestorLink,
} from "@/hooks/use-investor-room";
import { LINK_STATUS_LABEL, LINK_STATUS_VARIANT, formatSeconds, topSlide } from "@/lib/investor-room";
import type { InvestorRoomLink } from "@/types/investor-room";

type Confirming =
  | { kind: "revoke"; link: InvestorRoomLink }
  | { kind: "restore"; link: InvestorRoomLink }
  | { kind: "mute"; link: InvestorRoomLink }
  | null;

/**
 * Investors: one link each, with their views at a glance. A row opens every
 * visit; revoking, restoring and muting each ask first.
 */
export function LinksTab({ onOpen }: { onOpen: (link: InvestorRoomLink) => void }) {
  const { data: links, isLoading, error } = useInvestorLinks();
  const revoke = useRevokeInvestorLink();
  const restore = useRestoreInvestorLink();
  const update = useUpdateInvestorLink();
  const [dialog, setDialog] = useState<{ link: InvestorRoomLink | null } | null>(null);
  const [confirming, setConfirming] = useState<Confirming>(null);
  const [showClosed, setShowClosed] = useState(false);
  const inFlight = useRef(false);

  const all = links ?? [];
  const shown = showClosed ? all : all.filter((link) => link.status === "active");
  const closedCount = all.length - all.filter((link) => link.status === "active").length;
  const pending = revoke.isPending || restore.isPending || update.isPending;

  const runConfirm = () => {
    if (!confirming || inFlight.current) return;
    inFlight.current = true;
    const { link } = confirming;
    const settle = {
      onSettled: () => {
        inFlight.current = false;
        setConfirming(null);
      },
    };
    if (confirming.kind === "revoke") {
      revoke.mutate(link.id, {
        onSuccess: () => toast.success(`${link.investorName}'s link no longer opens`),
        ...settle,
      });
    } else if (confirming.kind === "restore") {
      restore.mutate(link.id, {
        onSuccess: () => toast.success(`${link.investorName}'s link opens again`),
        ...settle,
      });
    } else {
      update.mutate(
        { id: link.id, input: { muted: !link.muted } },
        {
          onSuccess: () =>
            toast.success(
              link.muted
                ? `You'll hear about ${link.investorName}'s visits again`
                : `${link.investorName}'s visits are recorded quietly`,
            ),
          ...settle,
        },
      );
    }
  };

  return (
    <>
      <Card>
        <CardHeader>
          <div className="space-y-1">
            <CardTitle className="text-base">Investors</CardTitle>
            <CardDescription>
              Each investor gets their own link. Opening it is recorded with the time on each slide and
              section, and the team hears about it in Slack and by email (Settings).
            </CardDescription>
          </div>
          <CardAction>
            <Button onClick={() => setDialog({ link: null })} className="cursor-pointer">
              <Plus className="h-4 w-4" />
              New link
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className="space-y-3">
          {closedCount > 0 && (
            <div className="flex items-center gap-2">
              <Switch
                id="ir-show-closed"
                checked={showClosed}
                onCheckedChange={setShowClosed}
                aria-label="Show revoked and expired links"
              />
              <Label htmlFor="ir-show-closed" className="text-sm text-gray-600">
                Show revoked and expired ({closedCount})
              </Label>
            </div>
          )}
          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
            </div>
          ) : error ? (
            <p className="text-sm text-red-600">Failed to load the links.</p>
          ) : shown.length === 0 ? (
            <div className="text-muted-foreground flex flex-col items-center gap-2 py-12 text-sm">
              <Users className="h-10 w-10 text-gray-300" />
              No investor links yet. Create one per investor.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Investor</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Opened by</TableHead>
                  <TableHead>Visits</TableHead>
                  <TableHead>Last opened</TableHead>
                  <TableHead>Total time</TableHead>
                  <TableHead>Most time</TableHead>
                  <TableHead>Link</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((link) => (
                  <TableRow key={link.id} className="cursor-pointer" onClick={() => onOpen(link)}>
                    <TableCell>
                      <p className="font-medium text-gray-900">{link.investorName}</p>
                      {link.firm && <p className="text-muted-foreground text-xs">{link.firm}</p>}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        <Badge variant={LINK_STATUS_VARIANT[link.status]}>{LINK_STATUS_LABEL[link.status]}</Badge>
                        {link.stats.live && <Badge variant="info">Live now</Badge>}
                        {link.muted && <Badge variant="muted">Muted</Badge>}
                        {link.stats.places > 1 && (
                          <Badge
                            variant="warning"
                            title="Opened from more than one network: it may have been forwarded"
                          >
                            {link.stats.places} networks
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <OpenedBy emails={link.stats.emails} linkEmail={link.email} />
                    </TableCell>
                    <TableCell className="tabular-nums">{link.stats.visits}</TableCell>
                    <TableCell className="text-sm whitespace-nowrap text-gray-700">
                      {link.stats.lastOpenedAt
                        ? formatDistanceToNow(new Date(link.stats.lastOpenedAt), { addSuffix: true })
                        : "Not yet"}
                    </TableCell>
                    <TableCell className="tabular-nums">{formatSeconds(link.stats.totalSeconds)}</TableCell>
                    <TableCell className="text-sm text-gray-700">{topSlide(link.stats.slideSeconds) ?? "—"}</TableCell>
                    <TableCell onClick={(event) => event.stopPropagation()}>
                      <CopyButton value={link.url} label="Link" />
                    </TableCell>
                    <TableCell onClick={(event) => event.stopPropagation()}>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" aria-label="Actions" className="cursor-pointer">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => onOpen(link)} className="cursor-pointer">
                            <Eye className="h-4 w-4" />
                            Visits
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() =>
                              void navigator.clipboard
                                .writeText(link.url)
                                .then(() => toast.success("Link copied"))
                                .catch(() => toast.error("Failed to copy"))
                            }
                            className="cursor-pointer"
                          >
                            <Link2 className="h-4 w-4" />
                            Copy link
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setDialog({ link })} className="cursor-pointer">
                            <Pencil className="h-4 w-4" />
                            Edit details
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => setConfirming({ kind: "mute", link })}
                            className="cursor-pointer"
                          >
                            {link.muted ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
                            {link.muted ? "Unmute notifications" : "Mute notifications"}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          {link.status === "revoked" ? (
                            <DropdownMenuItem
                              onClick={() => setConfirming({ kind: "restore", link })}
                              className="cursor-pointer"
                            >
                              <RotateCcw className="h-4 w-4" />
                              Restore link
                            </DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem
                              variant="destructive"
                              onClick={() => setConfirming({ kind: "revoke", link })}
                              className="cursor-pointer"
                            >
                              <Unlink className="h-4 w-4" />
                              Revoke link
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {dialog && <LinkDialog link={dialog.link} onClose={() => setDialog(null)} />}

      <ConfirmDialog
        open={!!confirming}
        title={
          confirming?.kind === "revoke"
            ? `Revoke ${confirming.link.investorName}'s link?`
            : confirming?.kind === "restore"
              ? `Restore ${confirming.link.investorName}'s link?`
              : confirming?.link.muted
                ? `Unmute ${confirming.link.investorName}?`
                : `Mute ${confirming?.link.investorName ?? ""}?`
        }
        confirmText={
          confirming?.kind === "revoke"
            ? "Revoke"
            : confirming?.kind === "restore"
              ? "Restore"
              : confirming?.link.muted
                ? "Unmute"
                : "Mute"
        }
        destructive={confirming?.kind === "revoke"}
        pending={pending}
        onConfirm={runConfirm}
        onCancel={() => setConfirming(null)}
      >
        {confirming?.kind === "revoke" && (
          <p>
            The link stops opening within seconds. A page already open stays on their screen, but nothing
            more is recorded from it. Their visits stay on record, and you can restore the link later.
          </p>
        )}
        {confirming?.kind === "restore" && (
          <p>The same link opens the room again. Visits are recorded and notified as before.</p>
        )}
        {confirming?.kind === "mute" &&
          (confirming.link.muted ? (
            <p>Slack and email will tell the team about this investor&apos;s visits again.</p>
          ) : (
            <p>
              Visits through this link are still recorded here, but nobody is told about them in Slack or by
              email.
            </p>
          ))}
      </ConfirmDialog>
    </>
  );
}
