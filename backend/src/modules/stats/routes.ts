import type { FastifyInstance } from "fastify";
import { RANKED_GAME_KEYS } from "@futgrid/game-core";
import { cachedJson } from "../../lib/cache.js";
import { dataVersion, getGameData } from "../../lib/data.js";
import { prisma } from "../../lib/prisma.js";
import { getRedis } from "../../lib/redis.js";
import { PRESENCE_KEY, PRESENCE_MS } from "../social/service.js";

async function loadStats() {
  const data = getGameData();
  const [activeUsers, goatVotes] = await Promise.all([
    prisma.user.count({ where: { deletedAt: null, blockedAt: null } }),
    prisma.goatVote.count({ where: { counted: true } }),
  ]);
  return {
    players: data.players.length,
    clubs: data.clubs.length,
    countries: data.countries.length,
    coaches: data.coaches.length,
    games: RANKED_GAME_KEYS.length + 1,
    activeUsers,
    goatVotes,
    dataVersion: dataVersion(),
  };
}

/** Every open tab pings every 30 s; a visitor counts as online for 75 s after the last ping. */
const VISITORS_KEY = "fg:visitors";
const VISITOR_MS = 75 * 1000;

/** "Who is playing right now": solo sessions started in the last 10 minutes + players in live duel rooms. */
async function loadLive() {
  const since = new Date(Date.now() - 10 * 60 * 1000);
  const solo = await prisma.gameSession.groupBy({
    by: ["gameId"],
    where: { status: "active", startedAt: { gte: since } },
    _count: { _all: true },
  });
  const games: Record<string, number> = {};
  for (const row of solo) games[row.gameId] = (games[row.gameId] ?? 0) + row._count._all;

  const redis = await getRedis();
  let cursor = "0";
  let scanned = 0;
  do {
    const [next, keys] = await redis.scan(cursor, "MATCH", "duel:room:*", "COUNT", 200);
    cursor = next;
    scanned += keys.length;
    if (keys.length) {
      const raws = await redis.mget(...keys);
      for (const raw of raws) {
        if (!raw) continue;
        try {
          const room = JSON.parse(raw) as { game?: string; status?: string; players?: unknown[] };
          if (room.status === "playing" && room.game) {
            games[room.game] = (games[room.game] ?? 0) + (room.players?.length ?? 0);
          }
        } catch {
          // ignore malformed rooms
        }
      }
    }
  } while (cursor !== "0" && scanned < 5000);

  const online = await redis.zcount(PRESENCE_KEY, Date.now() - PRESENCE_MS, "+inf");
  const visitors = await redis.zcount(VISITORS_KEY, Date.now() - VISITOR_MS, "+inf");
  const playing = Object.values(games).reduce((sum, n) => sum + n, 0);
  // Signed-in users with an open socket are visitors too, so never show fewer visitors than that.
  return { online, visitors: Math.max(visitors, online), playing, games };
}

export async function registerStatsRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.get("/stats/live", { schema: { tags: ["stats"] } }, async (_request, reply) => {
    reply.header("Cache-Control", "no-store");
    return cachedJson("cache:stats:live", 5, loadLive);
  });

  // Anonymous "I'm here" ping, keyed by the browser's guest id (no personal data).
  fastify.post("/stats/ping", { schema: { tags: ["stats"] } }, async (request, reply) => {
    const raw = request.headers["x-guest-id"];
    const id = (Array.isArray(raw) ? raw[0] : raw ?? "").trim();
    if (/^[A-Za-z0-9-]{8,64}$/.test(id)) {
      const redis = await getRedis();
      const now = Date.now();
      await redis
        .multi()
        .zadd(VISITORS_KEY, now, id)
        .zremrangebyscore(VISITORS_KEY, "-inf", now - VISITOR_MS)
        .exec();
    }
    return reply.code(204).send();
  });

  fastify.get("/stats", { schema: { tags: ["stats"] } }, async () =>
    cachedJson("cache:stats:home", 10 * 60, loadStats),
  );
}
