import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/whats-new/video-upload/route";
import { checkAdminRequest } from "@/lib/admin-request";

vi.mock("@/lib/admin-request", () => ({ checkAdminRequest: vi.fn() }));

const requestToken = () =>
  POST(
    new Request("https://portal.example.test/api/whats-new/video-upload", {
      method: "POST",
      body: JSON.stringify({
        type: "blob.generate-client-token",
        payload: { pathname: "whats-new/a.mp4", multipart: false, clientPayload: null },
      }),
    }),
  );

beforeEach(() => {
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "vercel_blob_rw_store_secret");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("POST /api/whats-new/video-upload", () => {
  it.each([
    ["admin", 200],
    ["refused", 400],
    ["unavailable", 503],
  ] as const)("answers %s with %i", async (check, status) => {
    vi.mocked(checkAdminRequest).mockResolvedValue(check);
    expect((await requestToken()).status).toBe(status);
  });
});
