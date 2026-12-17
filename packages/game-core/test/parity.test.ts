// The site simulates local games itself, the server simulates online duels. These are two copies
// of the same rules (the site is plain JS), so check that they can't drift apart.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as server from "../src/index.js";
// @ts-expect-error plain JS module of the site
import * as siteColors from "../../../futgrid_app/src/lib/games/colorMath.js";
// @ts-expect-error plain JS module of the site
import * as siteMatch from "../../../futgrid_app/src/lib/games/matchSim.js";

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const colors = read("../data/club-colors.json") as { id: number; hex: string; level: number }[];

describe("Rəngi tap", () => {
  it("site and server read the same colour list", () => {
    expect(read("../../../futgrid_app/src/data/club-colors.json")).toEqual(colors);
    const clubs = new Set((read("../data/clubs.json") as { id: number }[]).map((club) => club.id));
    for (const entry of colors) {
      expect(clubs.has(entry.id)).toBe(true);
      expect(entry.hex).toMatch(/^[0-9a-f]{6}$/);
      expect([1, 2, 3]).toContain(entry.level);
    }
  });

  it("site and server give the same score, and the best spot is worth 100%", () => {
    const random = server.seeded(7);
    for (const { hex } of colors.slice(0, 40)) {
      const spot = server.bestSpot(hex);
      expect(server.accuracyOf(spot, hex)).toBe(100);
      for (let i = 0; i < 10; i++) {
        const pick = { x: random(), y: random() };
        const accuracy = server.accuracyOf(pick, hex);
        expect(siteColors.accuracyOf(pick, hex)).toBe(accuracy);
        expect(accuracy).toBeGreaterThanOrEqual(0);
        expect(accuracy).toBeLessThanOrEqual(100);
      }
    }
    expect(server.accuracyOf(null, "ff0000")).toBe(0);
  });
});

describe("match after the auction", () => {
  const players = (read("../data/players.json") as server.RawPlayer[]).filter(
    (p) => p.is_active !== false && server.playerRating(p) >= 82,
  );
  const sides = ["A", "B"] as const;
  const squad = (random: () => number, positions: string[]) => {
    const picks = positions.map((pos) => {
      const list = players.filter((p) => p.position === pos);
      return list[Math.floor(random() * list.length)]!;
    });
    return server.matchTeam(
      picks.map((p) => server.matchPlayer(p, server.playerRating(p))),
      picks.reduce((sum, p) => sum + server.playerRating(p), 0),
    );
  };

  it("site and server play the same match from the same seed", () => {
    for (let seed = 1; seed <= 60; seed++) {
      const setup = server.seeded(seed);
      const shape = seed % 5 === 0 ? ["FW", "FW", "FW", "FW", "FW"] : ["GK", "DF", "MF", "FW", "FW"];
      const teams = { A: squad(setup, shape), B: squad(setup, shape) };
      const play = (sim: typeof server) => {
        const random = server.seeded(seed * 31);
        const even = { A: "balance", B: "balance" } as const;
        const first = sim.playHalf({ sides, teams, tactics: even, half: 1 }, random);
        const second = sim.playHalf(
          { sides, teams, tactics: { A: "attack", B: "defend" }, half: 2, events: first },
          random,
        );
        const events = [...first, ...second];
        const shootout = sim.playShootout({ sides, teams, events }, random);
        return { events, shootout, winner: sim.matchWinner(sides, events, shootout) };
      };
      const result = play(server);
      expect(play(siteMatch)).toEqual(result);
      expect(result.winner).not.toBeNull();
      const minutes = result.events.map((e) => e.minute);
      expect(new Set(minutes).size).toBe(minutes.length);
      expect(result.events.every((e) => teams[e.side as "A" | "B"].players.some((p) => p.id === e.playerId))).toBe(true);
      const { kicks, score } = result.shootout;
      expect(score.A).not.toBe(score.B);
      expect(kicks.filter((k) => k.ok).length).toBe(score.A! + score.B!);
    }
  });

  it("the stronger squad wins more often, but not always", () => {
    const random = server.seeded(2026);
    let played = 0;
    let stronger = 0;
    for (let i = 0; i < 3000; i++) {
      const teams = {
        A: squad(random, ["GK", "DF", "MF", "FW", "FW"]),
        B: squad(random, ["GK", "DF", "MF", "FW", "FW"]),
      };
      if (Math.abs(teams.A.power - teams.B.power) < 1) continue;
      const tactics = { A: "balance", B: "balance" } as const;
      const first = server.playHalf({ sides, teams, tactics, half: 1 }, random);
      const events = [...first, ...server.playHalf({ sides, teams, tactics, half: 2, events: first }, random)];
      const winner = server.matchWinner(sides, events, server.playShootout({ sides, teams, events }, random));
      played++;
      if (winner === (teams.A.power > teams.B.power ? "A" : "B")) stronger++;
    }
    expect(stronger / played).toBeGreaterThan(0.64);
    expect(stronger / played).toBeLessThan(0.86);
  });
});
