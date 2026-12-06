"use client";

import { useState } from "react";
import Image from "next/image";
import { ChevronDown, ChevronUp } from "lucide-react";

import {
  type CompanyGroup,
  formatModelCount,
  formatSaving,
  formatSavingsBasis,
  formatSellers,
  formatTokenPrice,
  type ModelListModel,
  type ModelListTab,
  modelSaving,
} from "@/lib/ai-api-model-list";
import type { AiApiSavingsBasis } from "@/types/ai-api";

/**
 * The app's Models card as users will see it (Figma "AI agents — model list
 * v3"), drawn from the layout being edited. Sizes and colours are the app's,
 * so what an operator checks here is what ships.
 */

const BRAND = "#94F27F";

const percent = (rate: number) => `${Math.round(rate * 1000) / 10}%`;

function CompanyLogo({ group }: { group: CompanyGroup }) {
  const [failed, setFailed] = useState<string | null>(null);
  const showImage = !!group.logoUrl && failed !== group.logoUrl;
  return (
    <span
      className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/[0.12]"
      style={{ backgroundColor: showImage ? "#2A2A2A" : group.color ?? "#2A2A2A" }}
    >
      {showImage ? (
        <Image
          src={group.logoUrl!}
          alt=""
          width={32}
          height={32}
          unoptimized
          className="size-full object-cover"
          onError={() => setFailed(group.logoUrl)}
        />
      ) : (
        <span className="text-[13px] font-semibold text-white">{group.initials}</span>
      )}
    </span>
  );
}

const Pill = ({ children }: { children: React.ReactNode }) => (
  <span className="shrink-0 rounded-full bg-[#94F27F]/[0.14] px-[9px] py-1 text-[13px] font-semibold leading-none text-[#94F27F]">
    {children}
  </span>
);

const Chevron = ({ expanded, size }: { expanded: boolean; size: number }) =>
  expanded ? (
    <ChevronUp size={size} className="shrink-0 text-white/50" strokeWidth={1.75} />
  ) : (
    <ChevronDown size={size} className="shrink-0 text-white/50" strokeWidth={1.75} />
  );

function ModelDetails({
  model,
  tab,
  cashbackRate,
  basis,
}: {
  model: ModelListModel;
  tab: ModelListTab;
  cashbackRate: number;
  basis: AiApiSavingsBasis;
}) {
  const modelId = (
    <div className="flex items-center gap-3 rounded-xl bg-white/5 py-2 pl-3 pr-2">
      <span className="min-w-0 flex-1 truncate font-mono text-[13px] text-white">{model.id}</span>
      <span className="rounded-full bg-white/10 px-2.5 py-1.5 text-[12px] font-medium text-white">
        Copy
      </span>
    </div>
  );

  if (tab === "free") {
    return (
      <div className="flex flex-col gap-2 pb-3">
        <div className="rounded-[14px] bg-white/5 px-3 py-1">
          {(["Input", "Output"] as const).map((label, index) => (
            <div
              key={label}
              className={`flex items-center py-[9px] text-[13px] ${index ? "border-t border-white/[0.06]" : ""}`}
            >
              <span className="flex-1 text-white/70">{label}</span>
              <span className="w-[90px] text-right font-semibold text-[#94F27F]">$0</span>
            </div>
          ))}
          <div className="flex items-center border-t border-white/[0.06] py-[9px] text-[13px]">
            <span className="flex-1 text-white/70">Served by</span>
            <span className="w-[160px] text-right text-white/85">
              {formatSellers(model.sellers)}
            </span>
          </div>
        </div>
        {modelId}
      </div>
    );
  }

  const hasOfficial = model.officialInputUsdPerMTok != null && model.officialOutputUsdPerMTok != null;
  const hasCashback = cashbackRate > 0;
  const saving = modelSaving(model, cashbackRate, basis);
  const rows = [
    { label: "Input", official: model.officialInputUsdPerMTok, solid: model.inputUsdPerMTok },
    { label: "Output", official: model.officialOutputUsdPerMTok, solid: model.outputUsdPerMTok },
  ];

  return (
    <div className="flex flex-col gap-2 pb-3">
      <div className="rounded-[14px] bg-white/5 px-3 py-1">
        <div className="flex items-center py-2 text-[11px] text-white/45">
          <span className="flex-1">Per 1M tokens</span>
          {hasOfficial ? <span className="w-[66px] text-right">Official</span> : null}
          <span className="w-[66px] text-right">Solid</span>
          {hasCashback ? (
            <span className="w-[84px] text-right text-[#94F27F]/80">With cashback</span>
          ) : null}
        </div>
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-center border-t border-white/[0.06] py-[9px] text-[13px]"
          >
            <span className="flex-1 text-white/70">{row.label}</span>
            {hasOfficial ? (
              <span className="w-[66px] text-right text-white/40 line-through">
                {formatTokenPrice(row.official)}
              </span>
            ) : null}
            <span className="w-[66px] text-right font-medium text-white">
              {formatTokenPrice(row.solid)}
            </span>
            {hasCashback ? (
              <span className="w-[84px] text-right font-semibold text-[#94F27F]">
                {formatTokenPrice(row.solid * (1 - cashbackRate))}
              </span>
            ) : null}
          </div>
        ))}
      </div>
      {saving !== null ? (
        <div className="flex items-center justify-between rounded-xl bg-[#94F27F]/10 px-3 py-2.5">
          <span className="text-[13px] font-medium text-[#94F27F]">
            You save {saving}%{hasCashback ? " with cashback" : ""}
          </span>
          <span className="text-[12px] text-white/55">vs official</span>
        </div>
      ) : null}
      {modelId}
    </div>
  );
}

export function ModelListPreview({
  groups,
  cashbackRate,
  isCapped,
  basis,
}: {
  groups: Record<ModelListTab, CompanyGroup[]>;
  cashbackRate: number;
  isCapped: boolean;
  basis: AiApiSavingsBasis;
}) {
  const counts = {
    paid: groups.paid.reduce((sum, group) => sum + group.models.length, 0),
    free: groups.free.reduce((sum, group) => sum + group.models.length, 0),
  };
  const [chosenTab, setTab] = useState<ModelListTab>("paid");
  const tab: ModelListTab = counts[chosenTab] > 0 ? chosenTab : chosenTab === "paid" ? "free" : "paid";
  const [openCompany, setOpenCompany] = useState<string | null>(null);
  const [openModel, setOpenModel] = useState<string | null>(null);
  const total = counts.paid + counts.free;
  const rate = percent(cashbackRate);

  if (total === 0) {
    return (
      <div className="rounded-[20px] bg-[#1C1C1C] p-4 text-[13px] text-white/50">
        No models are on, so the app shows no Models card.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1 rounded-[20px] bg-[#1C1C1C] px-4 pb-4 pt-[18px] text-white">
      <div className="flex flex-col gap-0.5 pb-2.5 leading-[1.4]">
        <span className="text-[16px] font-semibold">Models</span>
        <span className="text-[13px] text-white/50">
          {total} {total === 1 ? "model" : "models"} on one API key · per 1M tokens
        </span>
      </div>
      {counts.paid > 0 && counts.free > 0 ? (
        <div className="flex gap-1 rounded-full bg-white/[0.06] p-1">
          {(["paid", "free"] as const).map((key) => {
            const active = key === tab;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setTab(key);
                  setOpenCompany(null);
                  setOpenModel(null);
                }}
                className={`flex h-10 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full px-3 ${
                  active ? "bg-[#94F27F]" : ""
                }`}
              >
                {key === "free" ? (
                  <span
                    className="size-1.5 rounded-full"
                    style={{ backgroundColor: active ? "#111" : BRAND }}
                  />
                ) : null}
                <span
                  className={`text-[14px] font-semibold leading-[18px] ${active ? "text-[#111]" : "text-white/60"}`}
                >
                  {key === "paid" ? "Paid models" : "Free models"}
                </span>
                <span
                  className={`flex h-5 min-w-6 items-center justify-center rounded-full px-[7px] text-[11px] font-semibold ${
                    active ? "bg-[#111] text-white" : "bg-white/10 text-white/70"
                  }`}
                >
                  {counts[key]}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
      <span className="text-[12px] text-white/45">
        {tab === "free"
          ? "Free for input and output, on the same key as the paid models."
          : cashbackRate > 0
            ? `Savings include your ${rate} cashback, against official prices.`
            : "Savings against official prices."}
      </span>
      <div className="flex flex-col gap-2 pt-1.5">
        {groups[tab].map((group) => {
          const open = openCompany === group.key;
          return (
            <div key={group.key || "other"} className="rounded-2xl bg-white/[0.04] px-3.5">
              <button
                type="button"
                onClick={() => {
                  setOpenCompany(open ? null : group.key);
                  setOpenModel(null);
                }}
                className="flex w-full cursor-pointer items-center gap-3 py-3.5 text-left"
              >
                <CompanyLogo group={group} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate text-[15px] font-semibold">{group.name}</span>
                  <span className="text-[12px] text-white/50">
                    {formatModelCount(group.models.length, tab)}
                  </span>
                </span>
                {tab === "free" ? (
                  <Pill>Free</Pill>
                ) : group.bestSaving !== null ? (
                  <Pill>
                    {group.models.length > 1 ? "up to " : ""}
                    {formatSaving(group.bestSaving)}
                  </Pill>
                ) : null}
                <Chevron expanded={open} size={20} />
              </button>
              {open
                ? group.models.map((model) => {
                    const modelOpen = openModel === model.id;
                    const saving = modelSaving(model, cashbackRate, basis);
                    return (
                      <div key={model.id} className="border-t border-white/[0.07]">
                        <button
                          type="button"
                          onClick={() => setOpenModel(modelOpen ? null : model.id)}
                          className="flex w-full cursor-pointer items-center gap-2.5 py-3 text-left"
                        >
                          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span className="truncate text-[14px] font-medium">{model.name}</span>
                            <span className="truncate font-mono text-[11px] text-white/40">
                              {model.id}
                            </span>
                          </span>
                          {tab === "free" ? (
                            <Pill>Free</Pill>
                          ) : saving !== null ? (
                            <Pill>{formatSaving(saving)}</Pill>
                          ) : null}
                          <Chevron expanded={modelOpen} size={18} />
                        </button>
                        {modelOpen ? (
                          <ModelDetails
                            model={model}
                            tab={tab}
                            cashbackRate={cashbackRate}
                            basis={basis}
                          />
                        ) : null}
                      </div>
                    );
                  })
                : null}
            </div>
          );
        })}
      </div>
      <p className="pt-2.5 text-[12px] leading-[1.4] text-white/40">
        {tab === "free"
          ? "Free models cost $0 for input and output, on the same API key as the paid ones."
          : `${
              cashbackRate > 0
                ? `Saving with cashback compares your price after ${rate} back with the official price`
                : "Saving compares your price with the official price"
            }, per ${formatSavingsBasis(basis)}.${
              cashbackRate > 0 && isCapped ? ` ${rate} back applies up to your tier's monthly cap.` : ""
            }`}
      </p>
    </div>
  );
}
