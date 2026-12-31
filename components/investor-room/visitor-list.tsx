"use client";

import { formatDistanceToNow } from "date-fns";

import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { InvestorRoomVisitorTally } from "@/types/investor-room";

/** Whether an email isn't the one the link was made for (a forwarded link shows here). */
export function isOtherEmail(email: string, linkEmail: string | null): boolean {
  return !!linkEmail && linkEmail.toLowerCase() !== email.toLowerCase();
}

/**
 * The emails a link was opened with, at a glance: the latest two, how many
 * more, and a warning when more than one person (or someone other than the
 * link's investor) came in.
 */
export function OpenedBy({
  emails: given,
  linkEmail,
}: {
  /** Absent from a backend older than the room's door: nothing to show. */
  emails: InvestorRoomVisitorTally[] | undefined;
  linkEmail: string | null;
}) {
  const emails = given ?? [];
  if (!emails.length) return <span className="text-muted-foreground text-sm">—</span>;
  const others = emails.filter((tally) => isOtherEmail(tally.value, linkEmail)).length;
  return (
    <div className="space-y-0.5">
      {emails.slice(0, 2).map((tally) => (
        <p key={tally.value} className="max-w-56 truncate text-sm text-gray-700" title={tally.value}>
          {tally.value}
        </p>
      ))}
      <div className="flex flex-wrap gap-1">
        {emails.length > 2 && <span className="text-muted-foreground text-xs">+{emails.length - 2} more</span>}
        {(emails.length > 1 || others > 0) && (
          <Badge
            variant="warning"
            title={
              linkEmail
                ? `Opened with emails other than ${linkEmail}: it may have been forwarded`
                : "Opened with more than one email: it may have been forwarded"
            }
          >
            {emails.length} {emails.length === 1 ? "email" : "emails"}
          </Badge>
        )}
      </div>
    </div>
  );
}

/** Every email or address a link was opened with: how often, and when last. */
export function VisitorTallies({
  title,
  column,
  tallies: given,
  linkEmail = null,
  mono = false,
  empty,
}: {
  title: string;
  column: string;
  /** Absent from a backend older than the room's door: the empty state. */
  tallies: InvestorRoomVisitorTally[] | undefined;
  linkEmail?: string | null;
  mono?: boolean;
  empty: string;
}) {
  const tallies = given ?? [];
  return (
    <div>
      <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
      {tallies.length === 0 ? (
        <p className="text-muted-foreground mt-1 text-sm">{empty}</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{column}</TableHead>
              <TableHead>Visits</TableHead>
              <TableHead>Last opened</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {tallies.map((tally) => (
              <TableRow key={tally.value}>
                <TableCell className={mono ? "font-mono text-xs" : "text-sm break-all"}>
                  {tally.value}
                  {isOtherEmail(tally.value, linkEmail) && (
                    <Badge variant="warning" className="ml-1" title={`The link is for ${linkEmail}`}>
                      Not the link&apos;s email
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="text-sm tabular-nums">{tally.visits}</TableCell>
                <TableCell className="text-sm whitespace-nowrap text-gray-700">
                  {formatDistanceToNow(new Date(tally.lastOpenedAt), { addSuffix: true })}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
