import { gunzipSync } from "node:zlib";
import { RANKED_GAME_KEYS, buildPuzzle, createGameData } from "@futgrid/game-core";
import { describe, expect, it } from "vitest";
import { getGameData } from "../src/lib/data.js";
import { buildGameDataBundle } from "../src/modules/gamedata/routes.js";

const stable = (value: unknown): string =>
  JSON.stringify(value, (_key, item) => (item instanceof Set ? [...item] : item instanceof Map ? [...item] : item));

describe("mobil tətbiq üçün oyun məlumatı", () => {
  const bundle = buildGameDataBundle();
  const parsed = JSON.parse(gunzipSync(bundle.gzip).toString("utf8"));

  it("versiya məzmundan asılıdır və dəyişmir", () => {
    expect(parsed.version).toBe(bundle.version);
    expect(buildGameDataBundle().version).toBe(bundle.version);
    expect(bundle.etag).toBe(`"${bundle.version}"`);
    expect(parsed.players.length).toBe(getGameData().players.length);
    expect(parsed.players[0]).not.toHaveProperty("stats");
  });

  it("yığcam məlumatdan qurulan tapmaca serverinki ilə eynidir", () => {
    const slim = createGameData(parsed);
    const full = getGameData();
    for (const game of RANKED_GAME_KEYS) {
      for (const seed of [1, 42, 99_991, 2_147_483_647]) {
        for (const difficulty of ["easy", "normal", "hard"] as const) {
          let server: unknown;
          try {
            server = buildPuzzle(game, full, seed, { difficulty });
          } catch {
            continue;
          }
          expect(stable(buildPuzzle(game, slim, seed, { difficulty }))).toBe(stable(server));
        }
      }
    }
  });
});
