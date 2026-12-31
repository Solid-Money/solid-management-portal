import { createRemoteJWKSet, errors, jwtVerify } from "jose";

import { isAllowedDomain, isAllowedSignInProvider } from "@/lib/auth";

/**
 * Server-side check, for the portal's own route handlers (`app/api/**`), that
 * a request comes from a signed-in admin.
 *
 * The caller's Firebase ID token is verified here with Google's public keys,
 * by the same rules as the backend's AdminTokenVerifier: signature, issuer,
 * audience and expiry, then a Google sign-in for a verified address on the
 * admin domain. It must not ask admins-service: that API only answers the
 * admins' own network, which these handlers, running on Vercel, are not on.
 */
const FIREBASE_PROJECT_ID = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;

const googleKeys = createRemoteJWKSet(
  new URL(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com",
  ),
);

/**
 * `refused`: not a signed-in admin. `unavailable`: the token could not be
 * checked, which signing in again does not fix.
 */
export type AdminCheck = "admin" | "refused" | "unavailable";

/** How far ahead of ours Google's clock may be, in seconds. */
const CLOCK_SKEW_SECONDS = 60;

/** Firebase requires `iat` and `auth_time` to be in the past; jose doesn't check. */
const isPast = (time: unknown): boolean =>
  typeof time === "number" && time <= Date.now() / 1000 + CLOCK_SKEW_SECONDS;

/** jose's errors for a token that is itself bad, not for keys it can't read. */
const isBadToken = (error: unknown): boolean =>
  error instanceof errors.JWTExpired ||
  error instanceof errors.JWTClaimValidationFailed ||
  error instanceof errors.JWTInvalid ||
  error instanceof errors.JWSInvalid ||
  error instanceof errors.JWSSignatureVerificationFailed ||
  error instanceof errors.JOSEAlgNotAllowed ||
  error instanceof errors.JOSENotSupported ||
  error instanceof errors.JWKSNoMatchingKey;

export const checkAdminRequest = async (
  authorization: string | null,
  label: string,
): Promise<AdminCheck> => {
  const token = /^Bearer\s+(\S+)$/i.exec(authorization ?? "")?.[1];
  if (!token) return "refused";
  if (!FIREBASE_PROJECT_ID) {
    console.error(`[${label}] NEXT_PUBLIC_FIREBASE_PROJECT_ID is not set`);
    return "unavailable";
  }

  try {
    const { payload } = await jwtVerify(token, googleKeys, {
      algorithms: ["RS256"],
      issuer: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
      audience: FIREBASE_PROJECT_ID,
      requiredClaims: ["sub", "iat", "exp"],
    });
    const { email, email_verified: emailVerified } = payload;
    const signIn = payload.firebase as
      | { sign_in_provider?: string }
      | undefined;

    const isAdmin =
      !!payload.sub &&
      isPast(payload.iat) &&
      isPast(payload.auth_time) &&
      typeof email === "string" &&
      emailVerified === true &&
      isAllowedDomain(email) &&
      isAllowedSignInProvider(signIn?.sign_in_provider);
    if (!isAdmin) console.warn(`[${label}] Refused: not an admin sign-in`);
    return isAdmin ? "admin" : "refused";
  } catch (error) {
    if (isBadToken(error)) {
      console.warn(
        `[${label}] Refused token: ${(error as errors.JOSEError).code}`,
      );
      return "refused";
    }
    console.error(`[${label}] Admin check failed:`, error);
    return "unavailable";
  }
};
