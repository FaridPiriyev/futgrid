import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { closeRedis, getRedis } from "../src/lib/redis.js";
import { applyRatingChanges, applySoloResult } from "../src/modules/ratings/service.js";

let app: Awaited<ReturnType<typeof buildApp>>;

async function makeUser(username: string) {
  return prisma.user.create({
    data: { email: `${username}@example.com`, username, emailVerifiedAt: new Date() },
  });
}

async function rating(userId: string, gameId: string) {
  const row = await prisma.userRating.findUnique({ where: { userId_gameId: { userId, gameId } } });
  return row?.rating ?? null;
}

beforeAll(async () => {
  app = await buildApp();
  await app.ready();
});

beforeEach(async () => {
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE "rating_events", "user_ratings", "users" RESTART IDENTITY CASCADE`);
  await (await getRedis()).flushdb();
});

afterAll(async () => {
  await app.close();
  await closeRedis();
  await prisma.$disconnect();
});

describe("unified rating", () => {
  it("leftover right and wrong answers are kept per game and level", async () => {
    const user = await makeUser("runner");
    const first = await applySoloResult(user.id, "orta", 0.5, "normal", [true, true, false, false]);
    expect(first).toMatchObject({ delta: 0, right: 2, wrong: 2, needRight: 3, needWrong: 3 });
    expect(await rating(user.id, "orta")).toBe(1000);
    // another level has its own count
    await applySoloResult(user.id, "orta", 0.5, "easy", [false, false]);
    expect(await rating(user.id, "orta")).toBe(999);
    expect(await rating(user.id, "overall")).toBe(999);
    // back on normal: 2 + 1 right = +1
    await applySoloResult(user.id, "orta", 1, "normal", [true]);
    expect(await rating(user.id, "orta")).toBe(1000);
    // and 2 + 1 wrong = −1
    await applySoloResult(user.id, "orta", 0, "normal", [false]);
    expect(await rating(user.id, "orta")).toBe(999);
    // other games are not touched
    await applySoloResult(user.id, "wordle", 1, "normal", [true]);
    expect(await rating(user.id, "wordle")).toBe(1000);
  });

  it("each game starts at 1000 and the overall rating sums every change", async () => {
    const user = await makeUser("rated");
    await applySoloResult(user.id, "xox", 1, "normal", [true, true, true, true, true, true]);
    expect(await rating(user.id, "xox")).toBe(1002);
    expect(await rating(user.id, "overall")).toBe(1002);

    await prisma.$transaction((tx) =>
      applyRatingChanges(tx, [{ userId: user.id, gameId: "auction", delta: 20, result: "wins", source: "duel" }]),
    );
    expect(await rating(user.id, "auction")).toBe(1020);
    expect(await rating(user.id, "xox")).toBe(1002);
    expect(await rating(user.id, "overall")).toBe(1022);
    expect(await prisma.ratingEvent.count({ where: { userId: user.id } })).toBe(2);
  });

  it("serves overall, per-game and weekly boards", async () => {
    const a = await makeUser("alpha");
    const b = await makeUser("bravo");
    await applySoloResult(a.id, "xox", 1, "hard", [true, true, true, true]);
    await applySoloResult(b.id, "wordle", 1, "normal", [true, true, true]);

    const all = await app.inject({ method: "GET", url: "/v1/ratings/leaderboard?period=all" });
    expect(all.statusCode, all.body).toBe(200);
    expect(all.json().entries.map((e: { username: string; rating: number }) => [e.username, e.rating])).toEqual([
      ["alpha", 1002],
      ["bravo", 1001],
    ]);

    const xox = await app.inject({ method: "GET", url: "/v1/ratings/leaderboard?period=all&game=xox" });
    expect(xox.json().entries.map((e: { username: string }) => e.username)).toEqual(["alpha"]);

    const week = await app.inject({ method: "GET", url: "/v1/ratings/leaderboard?period=week" });
    expect(week.json().entries[0]).toMatchObject({ username: "alpha", points: 2 });
  });
});
