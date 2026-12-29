import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const PROJECT = "test-portal";

// The module reads its config once, on import.
vi.hoisted(() => {
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "test-portal";
  process.env.NEXT_PUBLIC_ALLOWED_DOMAIN = "fuse.io";
  process.env.NEXT_PUBLIC_ADMIN_API_BASE_URL = "https://admins.example.test";
});

type KeyPair = Awaited<ReturnType<typeof generateKeyPair>>;
let google: KeyPair;
let stranger: KeyPair;
const fetchMock = vi.fn();

const now = () => Math.floor(Date.now() / 1000);

const token = (
  claims: Record<string, unknown> = {},
  { key = google, issuer = `https://securetoken.google.com/${PROJECT}`, audience = PROJECT, expires = "1h", issuedAt = now() - 7200 } = {},
) =>
  new SignJWT({
    email: "ops@fuse.io",
    email_verified: true,
    auth_time: now() - 7200,
    firebase: { sign_in_provider: "google.com" },
    ...claims,
  })
    .setProtectedHeader({ alg: "RS256", kid: "k1" })
    .setSubject("uid-1")
    .setIssuedAt(issuedAt)
    .setIssuer(issuer)
    .setAudience(audience)
    .setExpirationTime(expires === "1h" ? "1h" : now() - 60)
    .sign(key.privateKey);

// A fresh module each time, so no test sees another's cached Google keys.
const check = async (authorization: string | null) => {
  vi.resetModules();
  const { checkAdminRequest } = await import("@/lib/admin-request");
  return checkAdminRequest(authorization, "test");
};

beforeAll(async () => {
  [google, stranger] = await Promise.all([
    generateKeyPair("RS256"),
    generateKeyPair("RS256"),
  ]);
});

beforeEach(async () => {
  const jwk = { ...(await exportJWK(google.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
  fetchMock.mockReset().mockImplementation(async () => Response.json({ keys: [jwk] }));
  vi.stubGlobal("fetch", fetchMock);
  for (const method of ["log", "warn", "error"] as const) {
    vi.spyOn(console, method).mockImplementation(() => {});
  }
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("checkAdminRequest", () => {
  it("accepts a Google sign-in on the admin domain without calling the admin API", async () => {
    expect(await check(`Bearer ${await token()}`)).toBe("admin");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(new URL(String(fetchMock.mock.calls[0][0])).hostname).toBe(
      "www.googleapis.com",
    );
  });

  it("refuses a missing or malformed header", async () => {
    for (const header of [null, "", "Bearer ", "Basic abc", "Bearer not-a-jwt"]) {
      expect(await check(header)).toBe("refused");
    }
  });

  it("refuses a token signed by anyone but Google", async () => {
    expect(await check(`Bearer ${await token({}, { key: stranger })}`)).toBe("refused");
  });

  it("refuses an unsigned token", async () => {
    const [, payload] = (await token()).split(".");
    const header = Buffer.from('{"alg":"none"}').toString("base64url");
    expect(await check(`Bearer ${header}.${payload}.`)).toBe("refused");
  });

  it("refuses an expired token and one for another Firebase project", async () => {
    expect(await check(`Bearer ${await token({}, { expires: "past" })}`)).toBe("refused");
    expect(await check(`Bearer ${await token({}, { audience: "other" })}`)).toBe("refused");
    expect(
      await check(`Bearer ${await token({}, { issuer: "https://securetoken.google.com/other" })}`),
    ).toBe("refused");
  });

  it.each([
    ["another domain", { email: "ops@example.org" }],
    ["an ambiguous address", { email: "ops@fuse.io@example.org" }],
    ["no email", { email: undefined }],
    ["an unverified email", { email_verified: false }],
    ["a password sign-in", { firebase: { sign_in_provider: "password" } }],
    ["no sign-in provider", { firebase: undefined }],
    ["a sign-in time in the future", { auth_time: now() + 600 }],
    ["no sign-in time", { auth_time: undefined }],
  ])("refuses %s", async (_name, claims) => {
    expect(await check(`Bearer ${await token(claims)}`)).toBe("refused");
  });

  it("refuses a token issued in the future, allowing a little clock skew", async () => {
    expect(await check(`Bearer ${await token({}, { issuedAt: now() + 600 })}`)).toBe("refused");
    expect(await check(`Bearer ${await token({}, { issuedAt: now() + 20 })}`)).toBe("admin");
  });

  it("never logs the caller's email", async () => {
    await check(`Bearer ${await token()}`);
    await check(`Bearer ${await token({ email: "someone@example.org" })}`);
    const logged = [console.log, console.warn, console.error].flatMap((method) =>
      vi.mocked(method).mock.calls.flat().map(String),
    );
    expect(logged.join(" ")).not.toMatch(/ops@|someone@/);
  });

  it("says unavailable, not refused, when Google's keys can't be read", async () => {
    const authorization = `Bearer ${await token()}`;
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    expect(await check(authorization)).toBe("unavailable");
    fetchMock.mockImplementation(async () => new Response("down", { status: 503 }));
    expect(await check(authorization)).toBe("unavailable");
  });
});
