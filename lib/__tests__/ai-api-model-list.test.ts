import { describe, expect, it } from "vitest";

import {
  companyGroups,
  EMPTY_MODEL_LIST,
  formatModelCount,
  formatSaving,
  formatSavingsBasis,
  formatSellers,
  formatTokenPrice,
  type ModelListModel,
  modelSaving,
  OTHER_COMPANY,
  parseModelListDraft,
  toModelListDraft,
} from "@/lib/ai-api-model-list";
import type { AiApiModelListConfig } from "@/types/ai-api";

const LOGO = "https://abc.public.blob.vercel-storage.com/ai-api/logos/anthropic.png";

const model = (overrides: Partial<ModelListModel>): ModelListModel => ({
  id: "m",
  name: "M",
  provider: null,
  logoUrl: null,
  inputUsdPerMTok: 1,
  outputUsdPerMTok: 5,
  officialInputUsdPerMTok: 2,
  officialOutputUsdPerMTok: 10,
  free: false,
  ...overrides,
});

// Usage order, as the app gets it: most used first.
const models = [
  model({ id: "deepseek-v4", provider: "DeepSeek", inputUsdPerMTok: 0.2, outputUsdPerMTok: 0.4, officialInputUsdPerMTok: 0.3, officialOutputUsdPerMTok: 1.2 }),
  model({ id: "claude-sonnet", provider: "Anthropic", logoUrl: LOGO }),
  model({ id: "glm-free", provider: "zhipu ai", inputUsdPerMTok: 0, outputUsdPerMTok: 0, free: true }),
  model({ id: "claude-opus", provider: "anthropic", inputUsdPerMTok: 1.5, outputUsdPerMTok: 7.5, officialInputUsdPerMTok: 5, officialOutputUsdPerMTok: 25 }),
  model({ id: "mystery", provider: null }),
  model({ id: "gpt-5", provider: "OpenAI", officialInputUsdPerMTok: null }),
];

const layout = (overrides: Partial<AiApiModelListConfig> = {}): AiApiModelListConfig => ({
  ...EMPTY_MODEL_LIST,
  ...overrides,
});

describe("modelSaving", () => {
  it("compares the price after cashback with the official one on the basis", () => {
    // 1M in + 1M out: we charge $6, $3 after 50% back, against $12 official.
    expect(modelSaving(model({}), 0.5, { inputMTok: 1, outputMTok: 1 })).toBe(75);
    // Without cashback, $6 against $12.
    expect(modelSaving(model({}), 0, { inputMTok: 1, outputMTok: 1 })).toBe(50);
  });

  it("weighs the basis: 3M in + 1M out", () => {
    // $8 → $4 after cashback, against $16 official.
    expect(modelSaving(model({}), 0.5, { inputMTok: 3, outputMTok: 1 })).toBe(75);
    expect(
      modelSaving(model({ outputUsdPerMTok: 10 }), 0, { inputMTok: 3, outputMTok: 1 }),
    ).toBe(18);
  });

  it("rounds down and never claims a saving it can't back", () => {
    // 1 - 0.61 / 1 = 0.39 exactly in decimal, never 38 from float error.
    expect(
      modelSaving(
        model({ inputUsdPerMTok: 0.61, outputUsdPerMTok: 0.61, officialInputUsdPerMTok: 1, officialOutputUsdPerMTok: 1 }),
        0,
        { inputMTok: 1, outputMTok: 1 },
      ),
    ).toBe(39);
    expect(modelSaving(model({ officialInputUsdPerMTok: null }), 0.5, { inputMTok: 1, outputMTok: 1 })).toBeNull();
    expect(modelSaving(model({ free: true }), 0.5, { inputMTok: 1, outputMTok: 1 })).toBeNull();
    expect(
      modelSaving(model({ inputUsdPerMTok: 4, outputUsdPerMTok: 20 }), 0, { inputMTok: 1, outputMTok: 1 }),
    ).toBeNull();
  });
});

describe("companyGroups", () => {
  it("groups a tab's models by company, by use when nothing is pinned, Other last", () => {
    const groups = companyGroups(models, layout(), "paid", 0.5);
    expect(groups.map((group) => group.name)).toEqual([
      "DeepSeek",
      "Anthropic",
      "OpenAI",
      OTHER_COMPANY,
    ]);
    expect(groups[1].models.map((entry) => entry.id)).toEqual(["claude-sonnet", "claude-opus"]);
  });

  it("puts pinned companies first, in order, whatever their case", () => {
    const groups = companyGroups(
      models,
      layout({ paidOrder: ["openai", "Anthropic"] }),
      "paid",
      0.5,
    );
    expect(groups.map((group) => group.name)).toEqual([
      "OpenAI",
      "Anthropic",
      "DeepSeek",
      OTHER_COMPANY,
    ]);
  });

  it("keeps the Free tab to free models", () => {
    const groups = companyGroups(models, layout(), "free", 0.5);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ name: "zhipu ai", initials: "Z", bestSaving: null });
  });

  it("takes the logo, colour, initials and name from the layout", () => {
    const groups = companyGroups(
      models,
      layout({
        companies: [
          { name: "Zhipu AI", color: "#FF6900", initials: "Zh" },
          { name: "DeepSeek", logoUrl: LOGO },
        ],
      }),
      "free",
      0.5,
    );
    expect(groups[0]).toMatchObject({
      name: "Zhipu AI",
      color: "#FF6900",
      initials: "Zh",
      logoUrl: null,
    });
  });

  it("falls back to the first model's logo, and gives the best saving", () => {
    const anthropic = companyGroups(models, layout(), "paid", 0.5)[1];
    expect(anthropic.logoUrl).toBe(LOGO);
    // Sonnet saves 75%, Opus 1 - 4.5 / 30 = 85%.
    expect(anthropic.bestSaving).toBe(85);
  });
});

describe("formatting", () => {
  it("writes counts, savings, bases, sellers and prices as the app does", () => {
    expect(formatModelCount(12, "paid")).toBe("12 models");
    expect(formatModelCount(1, "paid")).toBe("1 model");
    expect(formatModelCount(4, "free")).toBe("4 free models");
    expect(formatModelCount(1, "free")).toBe("1 free model");
    expect(formatSaving(61)).toBe("−61%");
    expect(formatSavingsBasis({ inputMTok: 1, outputMTok: 1 })).toBe(
      "1M input + 1M output tokens",
    );
    expect(formatSavingsBasis({ inputMTok: 0.75, outputMTok: 0 })).toBe("0.75M input tokens");
    expect(formatSellers(2)).toBe("2 sellers on AntSeed");
    expect(formatSellers(1)).toBe("1 seller on AntSeed");
    expect(formatSellers(null)).toBe("AntSeed");
    expect(formatTokenPrice(3)).toBe("$3.00");
    expect(formatTokenPrice(0.072)).toBe("$0.072");
    expect(formatTokenPrice(0.05)).toBe("$0.05");
    expect(formatTokenPrice(0)).toBe("$0");
  });
});

describe("parseModelListDraft", () => {
  const saved = layout({
    companies: [{ name: "Anthropic", logoUrl: LOGO, color: "#D97757" }],
    paidOrder: ["Anthropic", "OpenAI"],
    freeOrder: ["Zhipu AI"],
    savingsBasis: { inputMTok: 1, outputMTok: 1 },
  });

  it("saves what was loaded unchanged", () => {
    expect(parseModelListDraft(toModelListDraft(saved))).toEqual({ config: saved });
  });

  it("reads an older backend's missing layout as empty", () => {
    expect(parseModelListDraft(toModelListDraft(undefined))).toEqual({
      config: EMPTY_MODEL_LIST,
    });
  });

  it("drops companies with nothing set and upper-cases colours", () => {
    const draft = toModelListDraft(saved);
    draft.companies.push(
      { name: "OpenAI", logoUrl: "", color: "", initials: "" },
      { name: " Xiaomi ", logoUrl: "", color: "#ff6900", initials: "Mi" },
    );
    const parsed = parseModelListDraft(draft);
    expect("config" in parsed && parsed.config.companies).toEqual([
      { name: "Anthropic", logoUrl: LOGO, color: "#D97757" },
      { name: "Xiaomi", color: "#FF6900", initials: "Mi" },
    ]);
  });

  it.each([
    [{ color: "red" }, "hex colour"],
    [{ initials: "ABC" }, "1 or 2 characters"],
    [{ initials: "M i" }, "1 or 2 characters"],
    [{ logoUrl: "https://evil.example/x.png" }, "upload the logo"],
  ])("refuses a company with %j", (patch, message) => {
    const draft = toModelListDraft(saved);
    draft.companies[0] = { ...draft.companies[0], ...patch };
    const parsed = parseModelListDraft(draft);
    expect("error" in parsed && parsed.error).toContain(message);
  });

  it("refuses a company twice and a basis that compares nothing", () => {
    const twice = toModelListDraft(saved);
    twice.companies.push({ name: "anthropic", logoUrl: "", color: "#000000", initials: "" });
    expect(parseModelListDraft(twice)).toEqual({ error: "anthropic is listed twice" });

    const none = { ...toModelListDraft(saved), inputMTok: "0", outputMTok: "0" };
    expect("error" in parseModelListDraft(none)).toBe(true);
    const tooMany = { ...toModelListDraft(saved), inputMTok: "101" };
    expect("error" in parseModelListDraft(tooMany)).toBe(true);
    const blank = { ...toModelListDraft(saved), outputMTok: "" };
    expect("error" in parseModelListDraft(blank)).toBe(true);
  });
});
