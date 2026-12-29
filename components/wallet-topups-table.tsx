"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Loader2,
  Search,
} from "lucide-react";
import api from "@/lib/api";
import {
  walletTopupCardCharge,
  walletTopupMethodLabel,
  walletTopupPayoutLabel,
  walletTopupPayoutUrl,
  walletTopupPayoutVariant,
  walletTopupReceives,
  walletTopupSolidFee,
  walletTopupStatusLabel,
  walletTopupStatusVariant,
  walletTopupWirexOutcome,
} from "@/lib/wallet-topups";
import {
  WALLET_TOPUP_STATUSES,
  WalletTopup,
  WalletTopupFilters,
  WalletTopupsResponse,
} from "@/types";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useDebounce } from "@/hooks/use-debounce";

const COLUMN_COUNT = 8;

const formatDate = (dateString?: string | null) => {
  if (!dateString) return "-";
  return new Date(dateString).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
};

const truncate = (value: string): string =>
  value.length <= 14 ? value : `${value.slice(0, 8)}…${value.slice(-4)}`;

/**
 * Apple Pay / Google Pay top-ups through Wirex — every quote, the expired ones
 * included, with the estimation id Wirex support asks for, what Wirex said
 * about it and where our payout is.
 */
export default function WalletTopupsTable() {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [filters, setFilters] = useState<WalletTopupFilters>({
    status: "",
    search: "",
    order: "desc",
    page: 1,
    limit: 20,
  });
  const debouncedSearch = useDebounce(filters.search, 400);

  const { data, isLoading, error } = useQuery({
    queryKey: ["wallet-topups", { ...filters, search: debouncedSearch }],
    queryFn: async () => {
      const params = new URLSearchParams();
      params.set("page", filters.page.toString());
      params.set("limit", filters.limit.toString());
      params.set("order", filters.order);
      if (filters.status) params.set("status", filters.status);
      if (debouncedSearch.trim()) params.set("search", debouncedSearch.trim());

      const response = await api.get<WalletTopupsResponse>(
        `/admin/v1/wallet-topups?${params.toString()}`
      );
      return response.data;
    },
    placeholderData: keepPreviousData,
  });

  const handleFilterChange = (key: "status" | "search", value: string) => {
    setFilters((prev) => ({ ...prev, [key]: value, page: 1 }));
  };

  const toggleOrder = () => {
    setFilters((prev) => ({
      ...prev,
      order: prev.order === "desc" ? "asc" : "desc",
      page: 1,
    }));
  };

  const handlePageChange = (page: number) => {
    setFilters((prev) => ({ ...prev, page }));
  };

  const copyToClipboard = (text: string, e: React.MouseEvent) => {
    e.stopPropagation();
    void navigator.clipboard.writeText(text);
    setCopiedId(text);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const renderUser = (topup: WalletTopup) => {
    if (!topup.userId) {
      return <span className="text-gray-400 italic">No user</span>;
    }
    return (
      <div>
        <Link
          href={`/users/${topup.userId}`}
          className="text-indigo-600 hover:text-indigo-800 hover:underline font-medium"
        >
          {topup.username || topup.userId}
        </Link>
        {topup.email && (
          <div className="text-xs text-gray-500">{topup.email}</div>
        )}
      </div>
    );
  };

  const renderStatus = (topup: WalletTopup) => {
    const note = topup.reviewDetail || topup.lastError;
    return (
      <div className="space-y-1">
        <Badge variant={walletTopupStatusVariant(topup.status)}>
          {walletTopupStatusLabel(topup.status)}
        </Badge>
        {topup.reviewReason && (
          <div className="text-xs text-amber-700">{topup.reviewReason}</div>
        )}
        {note && (
          <div className="text-xs text-gray-500 max-w-xs truncate" title={note}>
            {note}
          </div>
        )}
      </div>
    );
  };

  const renderPayout = (topup: WalletTopup) => {
    const label = walletTopupPayoutLabel(topup.payoutStatus);
    const url = walletTopupPayoutUrl(topup);
    if (!label && !url) return <span className="text-gray-400">—</span>;
    return (
      <div className="space-y-1">
        {label && (
          <Badge variant={walletTopupPayoutVariant(topup.payoutStatus)}>
            {label}
          </Badge>
        )}
        {url && topup.payoutTxHash && (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 text-xs text-indigo-600 hover:text-indigo-800"
          >
            <span className="font-mono">{truncate(topup.payoutTxHash)}</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        )}
      </div>
    );
  };

  const renderEstimationId = (topup: WalletTopup) => (
    <div className="flex items-center space-x-1">
      <span className="font-mono text-xs" title={topup.estimationId}>
        {truncate(topup.estimationId)}
      </span>
      <button
        onClick={(e) => copyToClipboard(topup.estimationId, e)}
        className="text-gray-400 hover:text-gray-600 cursor-pointer"
        title="Copy estimation id"
      >
        {copiedId === topup.estimationId ? (
          <Check className="h-3 w-3 text-green-500" />
        ) : (
          <Copy className="h-3 w-3" />
        )}
      </button>
    </div>
  );

  return (
    <div className="bg-white shadow rounded-lg">
      <div className="p-4 border-b border-gray-200">
        <div className="flex flex-wrap gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">
              Status
            </label>
            <select
              value={filters.status}
              onChange={(e) => handleFilterChange("status", e.target.value)}
              className="block w-48 rounded-md border-gray-300 shadow-sm focus:border-indigo-500 focus:ring-indigo-500 text-sm"
            >
              {WALLET_TOPUP_STATUSES.map((status) => (
                <option key={status.value} value={status.value}>
                  {status.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">
              Estimation id, user, email or address
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input
                value={filters.search}
                onChange={(e) => handleFilterChange("search", e.target.value)}
                placeholder="e.g. d83c320d"
                className="w-72 pl-8"
              />
            </div>
          </div>
          <div className="ml-auto text-sm text-gray-500">
            {data?.meta.total ?? 0} total top-ups
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th
                className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                onClick={toggleOrder}
              >
                <div className="flex items-center">
                  Date
                  {filters.order === "asc" ? (
                    <ArrowUp className="h-4 w-4 ml-1 text-indigo-600" />
                  ) : (
                    <ArrowDown className="h-4 w-4 ml-1 text-indigo-600" />
                  )}
                </div>
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                User
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Method
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Amount
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Status
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Wirex
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Payout
              </th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Estimation id
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {isLoading ? (
              <tr>
                <td colSpan={COLUMN_COUNT} className="px-4 py-8 text-center">
                  <Loader2 className="h-8 w-8 animate-spin mx-auto text-indigo-600" />
                </td>
              </tr>
            ) : error ? (
              // Inside the card, so the filters and search stay usable: a
              // failed filter or page can be changed without a reload.
              <tr>
                <td
                  colSpan={COLUMN_COUNT}
                  className="px-4 py-8 text-center text-red-700 bg-red-50"
                >
                  Error loading wallet top-ups. Please try again.
                </td>
              </tr>
            ) : data?.data.length === 0 ? (
              <tr>
                <td
                  colSpan={COLUMN_COUNT}
                  className="px-4 py-8 text-center text-gray-500"
                >
                  No wallet top-ups found
                </td>
              </tr>
            ) : (
              data?.data.map((topup) => {
                const charge = walletTopupCardCharge(topup);
                const solidFee = walletTopupSolidFee(topup);
                const wirex = walletTopupWirexOutcome(topup);
                return (
                  <tr key={topup.id} className="hover:bg-gray-50 align-top">
                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                      {formatDate(topup.createdAt)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm">
                      {renderUser(topup)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                      <div>{walletTopupMethodLabel(topup.paymentMethod)}</div>
                      {topup.platform && (
                        <div className="text-xs text-gray-500">
                          {topup.platform}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900">
                      <div className="font-medium">
                        {walletTopupReceives(topup)}
                      </div>
                      {charge && (
                        <div className="text-xs text-gray-500">
                          Card {charge}
                        </div>
                      )}
                      {solidFee && (
                        <div className="text-xs text-gray-500">{solidFee}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm">{renderStatus(topup)}</td>
                    <td className="px-4 py-3 text-sm text-gray-700">
                      {wirex ?? (
                        <span className="text-gray-400">Not reported</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      {renderPayout(topup)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                      {renderEstimationId(topup)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {!error && data && data.meta.totalPages > 1 && (
        <div className="px-4 py-3 border-t border-gray-200 flex items-center justify-between">
          <div className="text-sm text-gray-500">
            Page {data.meta.page} of {data.meta.totalPages}
          </div>
          <div className="flex space-x-2">
            <button
              onClick={() => handlePageChange(data.meta.page - 1)}
              disabled={data.meta.page <= 1}
              className="px-3 py-1 border rounded text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              onClick={() => handlePageChange(data.meta.page + 1)}
              disabled={data.meta.page >= data.meta.totalPages}
              className="px-3 py-1 border rounded text-sm disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
