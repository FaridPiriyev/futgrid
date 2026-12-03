import { createHash } from "node:crypto";

/**
 * Google sign-in for the FutGrid mobile app.
 *
 * The app opens /auth/google?redirect=<app url>&challenge=<pkce challenge> in an in-app browser.
 * Google comes back to the usual callback; instead of setting cookies, the server sends a short
 * one-time code to the app's URL. The app swaps that code for tokens at /auth/mobile/exchange and
 * must prove it started the sign-in (PKCE: sha256(verifier) === challenge), so a code that is
 * caught by another app on the phone is useless.
 */

export const MOBILE_STATE_PREFIX = "auth:google:mobile:";
export const MOBILE_CODE_PREFIX = "auth:mobile:code:";
export const MOBILE_STATE_TTL = 10 * 60;
export const MOBILE_CODE_TTL = 2 * 60;

export type MobileState = { redirect: string; challenge: string };
export type MobileCode = { userId: string; challenge: string };

const PRIVATE_HOST = [
  /^localhost$/,
  /^127\.0\.0\.1$/,
  /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/,
  /^192\.168\.\d{1,3}\.\d{1,3}$/,
  /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/,
];

/**
 * Where a code may be sent: the installed app (futgrid://), or Expo Go on the developer's own
 * network (exp://192.168.x.x:8081/...). Expo Go on a public host is refused: anyone could run one.
 */
export function isAllowedMobileRedirect(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol === "futgrid:") return true;
  if (parsed.protocol === "exp:") return PRIVATE_HOST.some((re) => re.test(parsed.hostname));
  return false;
}

/** PKCE S256 challenge: 43 base64url characters. */
export const CHALLENGE_RE = /^[A-Za-z0-9_-]{43}$/;

export function challengeOf(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

export function verifierMatches(verifier: string, challenge: string): boolean {
  return challengeOf(verifier) === challenge;
}

/** Adds ?code=… or ?error=… to the app URL, keeping what is already there. */
export function withParams(url: string, params: Record<string, string>): string {
  const parsed = new URL(url);
  for (const [key, value] of Object.entries(params)) parsed.searchParams.set(key, value);
  return parsed.toString();
}
