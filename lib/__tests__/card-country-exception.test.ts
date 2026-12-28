import { afterEach, describe, expect, it, vi } from "vitest";

import api, {
  changeCardCountryException,
  getCardCountryException,
} from "@/lib/api";

vi.mock("@/lib/firebase", () => ({ auth: null }));

describe("Wirex country exceptions", () => {
  afterEach(() => vi.restoreAllMocks());

  it("reads the application and sends grants only to the selected user", async () => {
    const get = vi.spyOn(api, "get").mockResolvedValue({ data: {} });
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: {} });
    await getCardCountryException("first");
    expect(get).toHaveBeenCalledWith(
      "/admin/v1/users/first/card/country-exception",
      { quietErrors: true },
    );
    const request = { countryCode: "IL", durationDays: 7, reason: "Approval 123" };
    await changeCardCountryException("first", { action: "grant", ...request });
    expect(post).toHaveBeenCalledWith(
      "/admin/v1/users/first/card/country-exception/grant",
      request,
    );
  });

  it("revokes the specific grant the operator saw", async () => {
    const post = vi.spyOn(api, "post").mockResolvedValue({ data: {} });
    const request = { grantId: "old-grant", reason: "Review completed" };
    await changeCardCountryException("second", { action: "revoke", ...request });
    expect(post).toHaveBeenCalledWith(
      "/admin/v1/users/second/card/country-exception/revoke",
      request,
    );
  });
});
