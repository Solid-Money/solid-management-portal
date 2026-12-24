import { describe, expect, it, vi } from "vitest";
import { openTaskQuestion } from "@/lib/support-api";

// `@/lib/support-api` imports the API client, which starts Firebase on load.
// (Hoisted above the imports by vitest.)
vi.mock("@/lib/api", () => ({
  default: {},
  describeApiError: (error: { response?: { data?: { message?: string } } }) =>
    error.response?.data?.message ?? "",
}));

const failure = (status: number, message: string) => ({
  response: { status, data: { message } },
});

describe("openTaskQuestion", () => {
  it("turns the service's 428 on resolve into the question to ask", () => {
    const message =
      'This case is on the open task T-497 "Fuel card hold". If you resolve it now, the chat won\'t come back to the queue when that task is done.';
    expect(openTaskQuestion(failure(428, message))).toBe(message);
  });

  it("leaves every other error alone", () => {
    expect(openTaskQuestion(failure(409, "Case is already resolved"))).toBeNull();
    expect(openTaskQuestion(new Error("Network Error"))).toBeNull();
    expect(openTaskQuestion(undefined)).toBeNull();
  });
});
