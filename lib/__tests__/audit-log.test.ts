import { describe, expect, it } from "vitest";

import {
  auditActionLabel,
  auditActionName,
  auditChanges,
  auditDetail,
  auditPlace,
} from "@/lib/audit-actions";
import {
  NO_FILTERS,
  auditLogQuery,
  filterProblem,
  filtersFromParams,
  hasFilters,
  paramsFromFilters,
} from "@/lib/audit-log";

const portalChange = (metadata: Record<string, unknown>) => ({
  action: "portal_change",
  metadata,
});

describe("audit log filters", () => {
  it("survive a round trip through a link", () => {
    const filters = {
      ...NO_FILTERS,
      admin: "gideon@fuse.io",
      result: "failed" as const,
      from: "2026-12-27",
      to: "2026-12-30",
    };
    const query = paramsFromFilters(filters);
    expect(filtersFromParams(new URLSearchParams(query))).toEqual(filters);
    expect(hasFilters(filters)).toBe(true);
    expect(paramsFromFilters(NO_FILTERS)).toBe("");
  });

  it("drop what a link cannot mean", () => {
    expect(
      filtersFromParams(
        new URLSearchParams("result=maybe&from=2026-02-31&to=soon"),
      ),
    ).toEqual(NO_FILTERS);
  });

  it("ask for the last day whole, and only for what is set", () => {
    const query = auditLogQuery(
      { ...NO_FILTERS, result: "failed", from: "2026-12-30", to: "2026-12-30" },
      "1_a",
    );
    expect(query).toEqual({
      success: "false",
      from: new Date(2026, 11, 30).toISOString(),
      to: new Date(2026, 11, 31).toISOString(),
      cursor: "1_a",
    });
    expect(auditLogQuery(NO_FILTERS, null)).toEqual({});
  });

  it("say why they cannot be asked", () => {
    expect(filterProblem({ ...NO_FILTERS, user: "bob" })).toMatch(/user ID/);
    expect(
      filterProblem({ ...NO_FILTERS, from: "2026-12-30", to: "2026-12-29" }),
    ).toMatch(/first day/);
    expect(filterProblem({ ...NO_FILTERS, user: "a".repeat(24) })).toBeNull();
  });
});

describe("portal changes", () => {
  it("say where they were made, without the route's placeholders", () => {
    expect(
      auditPlace(
        portalChange({
          area: "rewards-config",
          route: "PATCH rewards-config/yield-boost",
        }),
      ),
    ).toBe("Rewards and fees › Yield boost");
    const article = portalChange({
      area: "support/help",
      route: "DELETE support/help/articles/:id",
    });
    expect(auditDetail(article)).toBe("Help center › Articles");
    expect(auditActionLabel(article).label).toBe("Removed");
    expect(auditPlace({ action: "card_frozen", metadata: {} })).toBeNull();
  });

  it("show what they moved, with stored switches as on and off", () => {
    expect(
      auditChanges(
        portalChange({
          changes: [
            { field: "yield_boost.enabled", from: "false", to: "true" },
            { field: "cap", from: null, to: "50" },
            { field: "blockedDomains", added: ["inboxkitten.com"], removed: [] },
            "not a change",
            { from: 1 },
          ],
        }),
      ),
    ).toEqual([
      { label: "Yield boost enabled", from: "off", to: "on" },
      { label: "Cap", from: "not set", to: "50" },
      { label: "Blocked domains", added: ["inboxkitten.com"], removed: [] },
    ]);
    expect(auditChanges(portalChange({}))).toEqual([]);
    expect(auditChanges({ action: "x", metadata: null })).toEqual([]);
  });
});

describe("other actions", () => {
  it("keep their own label, or their raw name until they have one", () => {
    expect(auditActionLabel({ action: "card_frozen" }).label).toBe("Card frozen");
    expect(auditActionLabel({ action: "new_thing" }).label).toBe("new_thing");
    expect(auditActionName("portal_change")).toBe("Portal change");
    expect(auditActionName("new_thing")).toBe("New thing");
  });
});
