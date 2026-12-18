import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import * as server from "../src/index.js";
// @ts-expect-error plain JS module of the site
import { LEGEND_SQUADS as siteLegends } from "../../../futgrid_app/src/lib/games/legendSquads.js";

const dataDir = fileURLToPath(new URL("../data/", import.meta.url));
const readJson = <T>(name: string): T => JSON.parse(readFileSync(`${dataDir}${name}`, "utf8")) as T;

let data: server.GameData;
beforeAll(() => {
  data = server.createGameData({
    clubs: readJson("clubs.json"),
    players: readJson("players.json"),
    trophies: readJson("trophies.json"),
    countries: readJson("countries.json"),
    coaches: readJson("coaches.json"),
    famousMatches: readJson("famous-matches.json"),
  });
});

describe("Ultimate 11 on the server", () => {
  it("has the site's list of legendary sides", () => {
    expect(server.LEGEND_SQUADS).toEqual(siteLegends);
  });

  it("every level has club-and-era reel stops, legends among them", () => {
    for (const level of ["easy", "normal", "hard"] as const) {
      const combos = server.buildUltimateCombos(data, level);
      expect(combos.filter((c) => !c.legend).length).toBeGreaterThan(40);
      expect(combos.some((c) => c.legend)).toBe(true);
    }
  });

  it("eleven spins fill every formation with players that fit the open places", () => {
    for (const formation of ["4-3-3", "4-4-2", "3-5-2"]) {
      for (let seed = 1; seed <= 6; seed++) {
        const random = server.seeded(seed * 31 + formation.length);
        const combos = server.buildUltimateCombos(data, "normal");
        let lineup = server.newUltimateLineup(formation);
        const seen: string[] = [];
        for (let round = 0; round < server.ULTIMATE_ROUNDS; round++) {
          const spin = server.ultimateSpin(combos, lineup, random, seen);
          expect(spin).not.toBeNull();
          seen.push(spin!.combo.key);
          expect(spin!.options.length).toBeGreaterThan(0);
          expect(spin!.options.length).toBeLessThanOrEqual(server.ULTIMATE_OPTIONS);
          const before = lineup.filter((s) => s.pick).length;
          lineup = server.ultimatePlace(lineup, spin!.options[0]!, spin!.combo);
          expect(lineup.filter((s) => s.pick).length).toBe(before + 1);
        }
        expect(server.ultimateComplete(lineup)).toBe(true);
        const ids = lineup.map((s) => String(s.pick!.player.id));
        expect(new Set(ids).size).toBe(11);
        const team = server.ultimateTeam(lineup);
        expect(team.players).toHaveLength(11);
        expect(team.players.map((p) => p.label)).toEqual(lineup.map((s) => s.label));
        const { overall } = server.ultimateScore(lineup);
        expect(overall).toBeGreaterThan(50);
        expect(overall).toBeLessThanOrEqual(99);
      }
    }
  });
});
