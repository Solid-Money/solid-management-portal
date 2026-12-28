"use client";

import { useState } from "react";
import {
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RefreshCw,
  Search,
} from "lucide-react";

import BusinessPreorderDetailSheet from "@/components/business-preorders/preorder-detail-sheet";
import BusinessPreorderSettingsCard from "@/components/business-preorders/preorder-settings";
import UserLink from "@/components/user-link";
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
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useBusinessPreorders } from "@/hooks/use-business-preorders";
import { useDebounce } from "@/hooks/use-debounce";
import { describeApiError } from "@/lib/api";
import {
  BUSINESS_PREORDER_STATUS,
  BUSINESS_PREORDER_STATUSES,
  formatPreorderUsd,
} from "@/lib/business-preorders";
import { formatDateTime } from "@/lib/utils";
import type { BusinessPreorderStatus } from "@/types/business-preorders";

const PAGE_SIZE = 25;
const ALL = "all";

/**
 * Solid Business pre-orders: who paid the pre-order fee, the company details
 * they sent, refunds, and the offer's settings.
 *
 * The payment is taken in the app (Profile → Solid Business, or the
 * pre-order link) from the user's own balance on Fuse; the accounts service
 * reads it off the chain, books it as a product fee and creates the
 * pre-order. Company verification (KYB) and the business account itself come
 * later.
 */
export default function BusinessPreordersPage() {
  const [status, setStatus] = useState<BusinessPreorderStatus | typeof ALL>(ALL);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const debouncedSearch = useDebounce(search.trim(), 300);

  const { data, isLoading, error, refetch, isFetching } = useBusinessPreorders({
    status: status === ALL ? undefined : status,
    search: debouncedSearch,
    page,
    limit: PAGE_SIZE,
  });

  const pages = data ? Math.max(Math.ceil(data.total / data.limit), 1) : 1;
  const totals = data?.totals;
  const active = totals
    ? totals.paid.count + totals.details_submitted.count
    : 0;
  const activeUsd = totals
    ? totals.paid.paidUsd + totals.details_submitted.paidUsd
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
            <Briefcase className="h-5 w-5 text-gray-400" />
            Business pre-orders
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-gray-500">
            Users who paid to reserve a Solid Business account, paid in the app
            from their Solid balance. After paying they send their company
            details; company verification and the account itself come at
            launch. Refunds are paid by hand and recorded here.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void refetch()}
          disabled={isFetching}
          className="cursor-pointer"
        >
          <RefreshCw className={isFetching ? "animate-spin" : undefined} />
          Refresh
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Reserved"
          value={totals ? active.toLocaleString("en-US") : "—"}
          hint={totals ? `${formatPreorderUsd(activeUsd)} paid` : undefined}
        />
        {BUSINESS_PREORDER_STATUSES.map((key) => (
          <Stat
            key={key}
            label={BUSINESS_PREORDER_STATUS[key].label}
            value={totals ? totals[key].count.toLocaleString("en-US") : "—"}
            hint={
              totals ? formatPreorderUsd(totals[key].paidUsd) : undefined
            }
          />
        ))}
      </div>

      <Card id="business-preorders">
        <CardHeader>
          <CardTitle>Pre-orders</CardTitle>
          <CardDescription>
            Newest payment first. Open one for the company details and refunds.
          </CardDescription>
          <CardAction className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
              <Input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Username, email, company…"
                className="h-8 w-56 pl-8 text-sm"
                aria-label="Search pre-orders"
              />
            </div>
            <Select
              value={status}
              onValueChange={(value) => {
                setStatus(value as BusinessPreorderStatus | typeof ALL);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-8 w-40" aria-label="Status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All statuses</SelectItem>
                {BUSINESS_PREORDER_STATUSES.map((key) => (
                  <SelectItem key={key} value={key}>
                    {BUSINESS_PREORDER_STATUS[key].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardAction>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
            </div>
          ) : !data ? (
            <p className="text-sm text-red-600">
              Could not load pre-orders: {describeApiError(error)}
            </p>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User</TableHead>
                    <TableHead>Company</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Paid</TableHead>
                    <TableHead>Paid on</TableHead>
                    <TableHead>
                      <span className="sr-only">Details</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.items.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-gray-500">
                        {debouncedSearch || status !== ALL
                          ? "No pre-orders match."
                          : "No pre-orders yet."}
                      </TableCell>
                    </TableRow>
                  ) : (
                    data.items.map((row) => {
                      const rowStatus = BUSINESS_PREORDER_STATUS[row.status];
                      // The row click is a pointer shortcut; the View button is the
                      // control that keyboard and screen reader users reach.
                      return (
                        <TableRow
                          key={row.id}
                          onClick={() => setOpenId(row.id)}
                          className="cursor-pointer"
                        >
                          <TableCell>
                            <div className="flex flex-col">
                              <UserLink userId={row.userId} username={row.username} />
                              {row.email && (
                                <span className="text-xs text-gray-500">
                                  {row.email}
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            {row.companyName ? (
                              <span>
                                {row.companyName}
                                {row.countryCode && (
                                  <span className="ml-1 text-xs text-gray-500">
                                    {row.countryCode}
                                  </span>
                                )}
                              </span>
                            ) : (
                              <span className="text-gray-400">Not given yet</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge variant={rowStatus.variant}>{rowStatus.label}</Badge>
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatPreorderUsd(row.paidUsd)}
                          </TableCell>
                          <TableCell className="text-sm text-gray-600">
                            {formatDateTime(row.paidAt)}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={`View the pre-order of ${row.companyName || row.username || "this user"}`}
                              onClick={(event) => {
                                event.stopPropagation();
                                setOpenId(row.id);
                              }}
                            >
                              View
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
              {data.total > data.limit && (
                <div className="mt-4 flex items-center justify-between text-sm text-gray-600">
                  <span>
                    {((data.page - 1) * data.limit + 1).toLocaleString("en-US")}–
                    {Math.min(data.page * data.limit, data.total).toLocaleString("en-US")}{" "}
                    of {data.total.toLocaleString("en-US")}
                  </span>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage((current) => Math.max(current - 1, 1))}
                      disabled={page <= 1 || isFetching}
                      className="cursor-pointer"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage((current) => Math.min(current + 1, pages))}
                      disabled={page >= pages || isFetching}
                      className="cursor-pointer"
                    >
                      Next
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <BusinessPreorderSettingsCard />

      <BusinessPreorderDetailSheet
        preorderId={openId}
        canEdit={data?.canEdit === true}
        onClose={() => setOpenId(null)}
      />
    </div>
  );
}

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <Card className="gap-1 py-4">
      <CardContent className="px-4">
        <p className="text-xs font-medium text-gray-500 uppercase">{label}</p>
        <p className="mt-1 text-2xl font-semibold text-gray-900 tabular-nums">
          {value}
        </p>
        {hint && <p className="text-xs text-gray-500">{hint}</p>}
      </CardContent>
    </Card>
  );
}
