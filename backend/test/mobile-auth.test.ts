import { describe, expect, it } from "vitest";
import {
  CHALLENGE_RE,
  challengeOf,
  isAllowedMobileRedirect,
  verifierMatches,
  withParams,
} from "../src/modules/auth/mobile.js";

describe("mobil Google girişi", () => {
  it("yalnız tətbiqə və lokal şəbəkədəki Expo Go-ya yönləndirir", () => {
    expect(isAllowedMobileRedirect("futgrid://auth")).toBe(true);
    expect(isAllowedMobileRedirect("exp://192.168.1.34:8081/--/auth")).toBe(true);
    expect(isAllowedMobileRedirect("exp://10.0.0.5:8081/--/auth")).toBe(true);
    expect(isAllowedMobileRedirect("exp://172.20.1.2:8081/--/auth")).toBe(true);
    expect(isAllowedMobileRedirect("exp://localhost:8081/--/auth")).toBe(true);

    expect(isAllowedMobileRedirect("exp://evil.example.com/--/auth")).toBe(false);
    expect(isAllowedMobileRedirect("exp://u.expo.dev/--/auth")).toBe(false);
    expect(isAllowedMobileRedirect("exp://172.32.0.1:8081/--/auth")).toBe(false);
    expect(isAllowedMobileRedirect("https://futgrid.az/hesab")).toBe(false);
    expect(isAllowedMobileRedirect("javascript:alert(1)")).toBe(false);
    expect(isAllowedMobileRedirect("not a url")).toBe(false);
  });

  it("PKCE: yalnız girişi başladan tətbiq kodu dəyişə bilər", () => {
    const verifier = "a".repeat(64);
    const challenge = challengeOf(verifier);
    expect(challenge).toMatch(CHALLENGE_RE);
    expect(verifierMatches(verifier, challenge)).toBe(true);
    expect(verifierMatches("b".repeat(64), challenge)).toBe(false);
    // RFC 7636 appendix B example
    expect(challengeOf("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe(
      "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
    );
  });

  it("kodu tətbiq ünvanına əlavə edir", () => {
    expect(withParams("futgrid://auth", { code: "x1" })).toBe("futgrid://auth?code=x1");
    expect(withParams("exp://192.168.1.34:8081/--/auth", { error: "cancelled" })).toBe(
      "exp://192.168.1.34:8081/--/auth?error=cancelled",
    );
  });
});
