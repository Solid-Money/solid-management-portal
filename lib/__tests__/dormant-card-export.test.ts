import { beforeEach, describe, expect, it, vi } from "vitest";

// The hooks module imports the API client, which starts Firebase on load.
// (Hoisted above the imports by vitest.)
const get = vi.fn();
vi.mock("@/lib/api", () => ({ default: { get: (...args: unknown[]) => get(...args) } }));

import { fetchAllDormantCardItems } from "@/hooks/use-dormant-card-cancel";

const page = (count: number, total: number) => ({
  data: {
    items: Array.from({ length: count }, (_, i) => ({ id: String(i) })),
    total,
    page: 1,
    limit: 200,
  },
});

describe("fetchAllDormantCardItems", () => {
  beforeEach(() => get.mockReset());

  it("exports what the list shows: the same tab and the same search, on every page", async () => {
    get.mockResolvedValueOnce(page(200, 250)).mockResolvedValueOnce(page(50, 250));
    const items = await fetchAllDormantCardItems("run-1", "close", "  alice ");
    expect(items).toHaveLength(250);
    expect(get).toHaveBeenCalledTimes(2);
    for (const [, options] of get.mock.calls as Array<[string, { params: Record<string, unknown> }]>) {
      expect(options.params).toMatchObject({ filter: "close", search: "alice", limit: 200 });
    }
  });

  it("sends no search when there is none", async () => {
    get.mockResolvedValueOnce(page(3, 3));
    await fetchAllDormantCardItems("run-1", "all", "  ");
    const [, options] = get.mock.calls[0] as [string, { params: Record<string, unknown> }];
    expect(options.params).not.toHaveProperty("search");
  });
});
