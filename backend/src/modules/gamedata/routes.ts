import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import type { FastifyInstance } from "fastify";
import { careerPool, playerFame, type GameData } from "@futgrid/game-core";
import { getGameData } from "../../lib/data.js";

/**
 * GET /v1/game-data: the game data the mobile app plays with.
 *
 * It is the same data the server builds every puzzle from (getGameData), so a puzzle the app
 * builds from a session seed is the one the server checks. Only the fields the games and their
 * screens use are sent (~10.6 MB of JSON, ~1.9 MB gzipped). The app keeps it on the phone and
 * asks again with If-None-Match; an unchanged bundle answers 304 with no body.
 *
 * Club years (club_stints) are large, so they go only with the players who need them: the career
 * pools of Karyera yolu and Klubları sırala (all three levels), Ultimate 11's club eras (players
 * with a position and fame ≥ 0.6, its hard level) and Açıq Artırma's hidden-player clues (players
 * whose value reached €2m).
 */

const PLAYER_FIELDS = [
  "id",
  "name",
  "slug",
  "photo_url",
  "nationality_code",
  "position",
  "is_active",
  "birth_date",
  "current_club_id",
  "current_club_name",
  "club_history",
  "international",
  "coach_ids",
  "market_value",
  "trophies",
  "rating",
  "aka",
  "aliases",
  // 20 sual: "Sol ayaqlıdır?"
  "preferred_foot",
  // Ultimate 11: a short defender goes to the wing.
  "height_cm",
] as const;

const COACH_FIELDS = ["id", "name", "slug", "photo_url", "current_club_id"] as const;

function pick<T extends Record<string, unknown>>(item: T, fields: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of fields) {
    const value = item[field];
    if (value !== undefined && value !== null) out[field] = value;
  }
  return out;
}

/** Players whose club years a game reads (see the note at the top). */
function stintPlayerIds(data: GameData): Set<number> {
  const ids = new Set<number>();
  for (const level of ["easy", "normal", "hard"]) {
    for (const player of careerPool(data, level)) ids.add(player.id);
  }
  for (const player of data.players) {
    if (!player.position) continue;
    const value = Math.max(player.market_value?.highest_eur ?? 0, player.market_value?.amount_eur ?? 0);
    if (playerFame(player) >= 0.6 || value >= 2e6) ids.add(player.id);
  }
  return ids;
}

export function buildGameDataBundle() {
  const data = getGameData();
  const withYears = stintPlayerIds(data);
  const players = data.players.map((player) => {
    const slim = pick(player, PLAYER_FIELDS);
    const value = player.market_value;
    if (value) slim.market_value = { amount_eur: value.amount_eur, highest_eur: value.highest_eur };
    if (withYears.has(player.id) && player.club_stints?.length) {
      slim.club_stints = player.club_stints.map((stint) => pick(stint, ["club_id", "from", "to"]));
    }
    return slim;
  });
  const body = {
    clubs: data.clubs,
    players,
    trophies: data.trophies,
    countries: data.countries,
    coaches: data.coaches.map((coach) => pick(coach, COACH_FIELDS)),
    famousMatches: data.famousMatches,
  };
  const content = JSON.stringify(body);
  const version = createHash("sha256").update(content).digest("hex").slice(0, 16);
  const json = Buffer.from(`{"version":"${version}",${content.slice(1)}`, "utf8");
  return { version, etag: `"${version}"`, json, gzip: gzipSync(json, { level: 9 }) };
}

let bundle: ReturnType<typeof buildGameDataBundle> | null = null;

function currentBundle() {
  bundle ??= buildGameDataBundle();
  return bundle;
}

export async function registerGameDataRoutes(app: FastifyInstance): Promise<void> {
  app.get("/game-data/version", { schema: { tags: ["data"] } }, async () => {
    const { version, gzip, json } = currentBundle();
    return { version, bytes: gzip.length, rawBytes: json.length };
  });

  app.get("/game-data", { schema: { tags: ["data"] } }, async (request, reply) => {
    const { etag, json, gzip } = currentBundle();
    reply
      .header("ETag", etag)
      .header("Cache-Control", "public, max-age=300")
      .header("Vary", "Accept-Encoding");
    const sent = String(request.headers["if-none-match"] ?? "")
      .split(",")
      .map((tag) => tag.trim().replace(/^W\//, ""));
    if (sent.includes(etag)) return reply.status(304).send();
    reply.type("application/json; charset=utf-8");
    if (/\bgzip\b/.test(String(request.headers["accept-encoding"] ?? ""))) {
      return reply.header("Content-Encoding", "gzip").send(gzip);
    }
    return reply.send(json);
  });
}
