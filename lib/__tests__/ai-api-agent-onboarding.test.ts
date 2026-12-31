import { describe, expect, it } from "vitest";
import {
  agentRows,
  clipText,
  describeAgentOnboardingValue,
  draftFrom,
  formatAgentStat,
  mergeAgentOnboardingDraft,
  moveAgent,
  parseAgentOnboardingDraft,
  parseAgentOnboardingField,
  savedSinceEditing,
  sameValue,
  shareOf,
  splitNumbers,
  toggleAgent,
} from "@/lib/ai-api-agent-onboarding";
import type {
  AiApiAgentOnboardingFieldSpec,
  AiApiAgentOnboardingSettings,
  AiApiAgentOption,
} from "@/types/ai-api";

const spec = (
  field: AiApiAgentOnboardingFieldSpec["field"],
  kind: AiApiAgentOnboardingFieldSpec["kind"],
  extra: Partial<AiApiAgentOnboardingFieldSpec> = {},
): AiApiAgentOnboardingFieldSpec => ({
  field,
  label: field,
  group: "card",
  kind,
  hint: "",
  stored: null,
  unreadable: false,
  ...extra,
});

const FIELDS = {
  enabled: spec("enabled", "boolean"),
  agents: spec("agents", "agents", { minItems: 1 }),
  promptTemplate: spec("promptTemplate", "text", {
    maxLength: 20,
    placeholders: ["{url}", "{agent}"],
  }),
  extraInstructions: spec("extraInstructions", "textarea", { maxLength: 2000 }),
  signInMinutes: spec("signInMinutes", "integer", { min: 5, max: 60 }),
  budgetPresetsUsd: spec("budgetPresetsUsd", "numbers", {
    min: 1,
    max: 10_000,
    minItems: 1,
    maxItems: 6,
    unit: "USD",
  }),
  defaultBudgetUsd: spec("defaultBudgetUsd", "number", {
    min: 1,
    max: 10_000,
    unit: "USD",
  }),
};
const FIELD_LIST = Object.values(FIELDS);

const SETTINGS: AiApiAgentOnboardingSettings = {
  enabled: true,
  connectorEnabled: false,
  agents: ["claude-code", "codex", "custom"],
  promptTemplate: "Read {url} now.",
  connectorHint: "In {app}, add this URL.",
  extraInstructions: "",
  claudeCodeModel: "claude-sonnet-5-5",
  claudeCodeFastModel: "",
  codexModel: "gpt-6.1-sol",
  defaultModel: "claude-sonnet-5-5",
  testModel: "",
  signInMinutes: 15,
  pollSeconds: 5,
  budgetPresetsUsd: [5, 10, 25, 50],
  defaultBudgetUsd: 10,
  connectorAccessMinutes: 60,
  connectorGrantDays: 30,
  connectorAskMaxTokens: 1024,
  chatAppRedirect: true,
  askTopUpFirst: true,
  creditsWaitMinutes: 15,
  creditsCheckSeconds: 15,
  connectorStartEnabled: false,
  connectorImagesEnabled: true,
  connectorImageModel: "",
  connectorVideosEnabled: true,
  connectorVideoModel: "",
  connectorVideoSeconds: 5,
  connectorVideoCheckSeconds: 15,
  connectorMediaHours: 24,
};

const OPTIONS: AiApiAgentOption[] = [
  { id: "claude-code", label: "Claude Code", kind: "prompt" },
  { id: "codex", label: "Codex", kind: "prompt" },
  { id: "custom", label: "Other agent", kind: "prompt" },
  { id: "chatgpt", label: "ChatGPT", kind: "connector" },
];

describe("agent onboarding drafts", () => {
  it("shows each kind as its input takes it", () => {
    const draft = draftFrom(SETTINGS, FIELD_LIST);
    expect(draft.enabled).toBe(true);
    expect(draft.agents).toEqual(["claude-code", "codex", "custom"]);
    // A copy: moving an agent never touches what is saved.
    expect(draft.agents).not.toBe(SETTINGS.agents);
    expect(draft.budgetPresetsUsd).toBe("5, 10, 25, 50");
    expect(draft.signInMinutes).toBe("15");
    expect(draft.extraInstructions).toBe("");
  });

  it("is not dirty when nothing changed", () => {
    const parsed = parseAgentOnboardingDraft(
      draftFrom(SETTINGS, FIELD_LIST),
      FIELD_LIST,
      SETTINGS,
    );
    expect(parsed).toEqual({ settings: SETTINGS, errors: {}, dirty: false });
  });

  it("reads a reordered agent list and a new preset list as changes", () => {
    const draft = {
      ...draftFrom(SETTINGS, FIELD_LIST),
      agents: moveAgent(SETTINGS.agents, 1, -1),
      budgetPresetsUsd: "5, 20,50",
    };
    const parsed = parseAgentOnboardingDraft(draft, FIELD_LIST, SETTINGS);
    expect(parsed.errors).toEqual({});
    expect(parsed.settings.agents).toEqual(["codex", "claude-code", "custom"]);
    expect(parsed.settings.budgetPresetsUsd).toEqual([5, 20, 50]);
    expect(parsed.dirty).toBe(true);
  });

  it("keeps the current value for a refused input, so nothing half-typed is sent", () => {
    const draft = {
      ...draftFrom(SETTINGS, FIELD_LIST),
      signInMinutes: "abc",
      budgetPresetsUsd: "5, x",
    };
    const parsed = parseAgentOnboardingDraft(draft, FIELD_LIST, SETTINGS);
    expect(parsed.errors.signInMinutes).toBeDefined();
    expect(parsed.errors.budgetPresetsUsd).toBeDefined();
    expect(parsed.settings.signInMinutes).toBe(15);
    expect(parsed.settings.budgetPresetsUsd).toEqual([5, 10, 25, 50]);
    expect(parsed.dirty).toBe(false);
  });

  it("trims text, and an emptied text is a value, not an error", () => {
    const draft = {
      ...draftFrom(SETTINGS, FIELD_LIST),
      extraInstructions: "  Be brief.\n",
    };
    const parsed = parseAgentOnboardingDraft(draft, FIELD_LIST, SETTINGS);
    expect(parsed.settings.extraInstructions).toBe("Be brief.");
    expect(parseAgentOnboardingField(FIELDS.promptTemplate, "   ")).toEqual({
      value: "",
    });
  });
});

describe("agent onboarding fields", () => {
  it("refuses numbers out of range, not whole, or not numbers", () => {
    expect(parseAgentOnboardingField(FIELDS.signInMinutes, "61")).toEqual({
      error: "From 5 to 60",
    });
    expect(parseAgentOnboardingField(FIELDS.signInMinutes, "7.5")).toEqual({
      error: "From 5 to 60, a whole number",
    });
    expect(parseAgentOnboardingField(FIELDS.signInMinutes, "")).toEqual({
      error: "From 5 to 60",
    });
    expect(parseAgentOnboardingField(FIELDS.signInMinutes, " 20 ")).toEqual({
      value: 20,
    });
  });

  it("takes dollars to the cent and refuses more decimals", () => {
    expect(parseAgentOnboardingField(FIELDS.defaultBudgetUsd, "12.5")).toEqual({
      value: 12.5,
    });
    expect(
      parseAgentOnboardingField(FIELDS.defaultBudgetUsd, "12.505"),
    ).toEqual({ error: "From 1 to 10,000, at most 2 decimals" });
    expect(parseAgentOnboardingField(FIELDS.defaultBudgetUsd, "20000")).toEqual(
      { error: "From 1 to 10,000" },
    );
  });

  it("refuses text past its length", () => {
    expect(
      parseAgentOnboardingField(FIELDS.promptTemplate, "x".repeat(21)),
    ).toEqual({ error: "At most 20 characters" });
    expect(
      parseAgentOnboardingField(FIELDS.promptTemplate, "Read {url}"),
    ).toEqual({ value: "Read {url}" });
  });

  it("checks each number in a list, how many there are, and their order", () => {
    const presets = FIELDS.budgetPresetsUsd;
    expect(parseAgentOnboardingField(presets, "5, 10,25 50,")).toEqual({
      value: [5, 10, 25, 50],
    });
    expect(parseAgentOnboardingField(presets, "5, ten")).toEqual({
      error: "“ten” is not a number",
    });
    expect(parseAgentOnboardingField(presets, "5, 20000")).toEqual({
      error: "20000: each from 1 to 10,000",
    });
    expect(parseAgentOnboardingField(presets, "0.5")).toEqual({
      error: "0.5: each from 1 to 10,000",
    });
    expect(parseAgentOnboardingField(presets, "5.555")).toEqual({
      error: "5.555: at most 2 decimals",
    });
    expect(parseAgentOnboardingField(presets, "")).toEqual({
      error: "1 to 6 values",
    });
    expect(parseAgentOnboardingField(presets, "1,2,3,4,5,6,7")).toEqual({
      error: "1 to 6 values",
    });
    expect(parseAgentOnboardingField(presets, "10, 5")).toEqual({
      error: "Smallest first, no repeats",
    });
    expect(parseAgentOnboardingField(presets, "5, 5")).toEqual({
      error: "Smallest first, no repeats",
    });
  });

  it("needs the least number of agents picked", () => {
    expect(parseAgentOnboardingField(FIELDS.agents, [])).toEqual({
      error: "Pick at least 1",
    });
    expect(parseAgentOnboardingField(FIELDS.agents, ["codex"])).toEqual({
      value: ["codex"],
    });
    expect(
      parseAgentOnboardingField({ ...FIELDS.agents, maxItems: 1 }, [
        "codex",
        "claude",
      ]),
    ).toEqual({ error: "Pick at most 1" });
  });

  it("splits a typed list on commas, spaces and lines", () => {
    expect(splitNumbers(" 5,10\n25  50 ,, ")).toEqual(["5", "10", "25", "50"]);
    expect(splitNumbers("")).toEqual([]);
  });
});

describe("edits held across a save made elsewhere", () => {
  it("keeps the admin's edits and follows a save made elsewhere for the rest", () => {
    const base = draftFrom(SETTINGS, FIELD_LIST);
    const edits = {
      signInMinutes: "20",
      agents: toggleAgent(SETTINGS.agents, "chatgpt"),
    };
    // Another admin saves new presets and a new agent list meanwhile.
    const saved = draftFrom(
      {
        ...SETTINGS,
        budgetPresetsUsd: [10, 20],
        agents: ["codex", "claude-code", "custom"],
      },
      FIELD_LIST,
    );
    expect(mergeAgentOnboardingDraft(saved, edits)).toEqual({
      ...saved,
      signInMinutes: "20",
      agents: ["claude-code", "codex", "custom", "chatgpt"],
    });
    expect(savedSinceEditing(saved, edits, base)).toEqual({
      changed: ["agents", "budgetPresetsUsd"],
      overridden: ["agents"],
    });
    expect(mergeAgentOnboardingDraft(saved, null)).toBe(saved);
    expect(savedSinceEditing(saved, null, null)).toEqual({
      changed: [],
      overridden: [],
    });
  });

  it("does not count an equal list read again as a save made elsewhere", () => {
    const base = draftFrom(SETTINGS, FIELD_LIST);
    // A refetch builds new arrays with the same items.
    const saved = draftFrom({ ...SETTINGS }, FIELD_LIST);
    expect(savedSinceEditing(saved, { signInMinutes: "20" }, base)).toEqual({
      changed: [],
      overridden: [],
    });
    // Saved elsewhere with the list this admin picked: no conflict.
    const picked = moveAgent(SETTINGS.agents, 0, 1);
    const same = draftFrom({ ...SETTINGS, agents: picked }, FIELD_LIST);
    expect(savedSinceEditing(same, { agents: [...picked] }, base)).toEqual({
      changed: ["agents"],
      overridden: [],
    });
  });
});

describe("the agent list", () => {
  it("picks at the end, takes off, and moves within bounds", () => {
    expect(toggleAgent(["codex"], "claude-code")).toEqual([
      "codex",
      "claude-code",
    ]);
    expect(toggleAgent(["codex", "claude-code"], "codex")).toEqual([
      "claude-code",
    ]);
    expect(moveAgent(["a", "b", "c"] as never, 2, -1)).toEqual(["a", "c", "b"]);
    const list = ["codex", "claude"] as const;
    expect(moveAgent([...list], 0, -1)).toEqual(["codex", "claude"]);
    expect(moveAgent([...list], 1, 1)).toEqual(["codex", "claude"]);
  });

  it("lists the picked agents in order, then the rest as offered", () => {
    expect(agentRows(["custom", "claude-code", "hermes"], OPTIONS)).toEqual([
      { id: "custom", label: "Other agent", kind: "prompt", position: 0 },
      { id: "claude-code", label: "Claude Code", kind: "prompt", position: 1 },
      // No longer offered: kept, under its id.
      { id: "hermes", label: "hermes", kind: null, position: 2 },
      { id: "codex", label: "Codex", kind: "prompt", position: null },
      { id: "chatgpt", label: "ChatGPT", kind: "connector", position: null },
    ]);
  });
});

describe("agent onboarding values in words", () => {
  const agentLabels = Object.fromEntries(OPTIONS.map((o) => [o.id, o.label]));

  it("describes each kind of value", () => {
    expect(describeAgentOnboardingValue(true)).toBe("On");
    expect(describeAgentOnboardingValue(false)).toBe("Off");
    expect(describeAgentOnboardingValue(15, { unit: "minutes" })).toBe(
      "15 minutes",
    );
    expect(describeAgentOnboardingValue(1024, { unit: "tokens" })).toBe(
      "1,024 tokens",
    );
    expect(describeAgentOnboardingValue(10, { unit: "USD" })).toBe("$10");
    expect(describeAgentOnboardingValue(12.5, { unit: "USD" })).toBe("$12.50");
    expect(describeAgentOnboardingValue([5, 10, 25.5], { unit: "USD" })).toBe(
      "$5, $10, $25.50",
    );
    expect(
      describeAgentOnboardingValue(["claude-code", "x"], { agentLabels }),
    ).toBe("Claude Code, x");
    expect(describeAgentOnboardingValue([])).toBe("None");
    expect(describeAgentOnboardingValue("")).toBe("Empty");
    expect(describeAgentOnboardingValue(null)).toBe("—");
  });

  it("clips long text", () => {
    expect(clipText("short", 10)).toEqual({ text: "short", clipped: false });
    expect(clipText("a long sentence here", 7)).toEqual({
      text: "a long…",
      clipped: true,
    });
  });

  it("compares lists item by item", () => {
    expect(sameValue([1, 2], [1, 2])).toBe(true);
    expect(sameValue([1, 2], [2, 1])).toBe(false);
    expect(sameValue("a", "a")).toBe(true);
    expect(sameValue([1], "1")).toBe(false);
  });
});

describe("agent onboarding stats", () => {
  it("formats counts and money", () => {
    expect(formatAgentStat("setupFileReads", 12345)).toBe("12,345");
    expect(formatAgentStat("paidUsd", 1234.5)).toBe("$1,234.50");
  });

  it("gives a share only when there is a whole", () => {
    expect(shareOf(3, 4)).toBe("75%");
    expect(shareOf(0, 0)).toBeNull();
  });
});
