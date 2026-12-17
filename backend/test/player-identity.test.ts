import type { FastifyRequest } from "fastify";
import { describe, expect, it, vi } from "vitest";

vi.mock("../src/lib/prisma.js", () => ({ prisma: {} }));
const { requirePlayer } = await import("../src/lib/auth.js");

const request = (identity: Record<string, unknown>) => ({ identity }) as unknown as FastifyRequest;
const guestId = "6f1c2b5e-0d3a-4c52-9a43-0d8f0a5f7c11";

describe("requirePlayer", () => {
  it("accepts a signed-in user and a guest", () => {
    expect(requirePlayer(request({ userId: "u1" }))).toEqual({ userId: "u1" });
    expect(requirePlayer(request({ guestId }))).toEqual({ guestId });
  });

  it("asks for a new token instead of playing as a guest when the token ran out", () => {
    expect(() => requirePlayer(request({ guestId, expired: true }))).toThrow();
  });
});
