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
        const events = sim.settlePenalties({ sides, teams, events: [...first, ...second] }, random);
        const shootout = sim.playShootout({ sides, teams, events }, random);
        return { events, shootout, winner: sim.matchWinner(sides, events, shootout) };
      };
      const result = play(server);
      expect(play(siteMatch as unknown as typeof server)).toEqual(result);
      expect(result.winner).not.toBeNull();
      const minutes = result.events.map((e) => e.minute);
      expect(new Set(minutes).size).toBe(minutes.length);
      expect(result.events.every((e) => teams[e.side as "A" | "B"].players.some((p) => p.id === e.playerId))).toBe(true);
      expect(result.events.some((e) => server.isPending(e))).toBe(false);
      const { kicks, score } = result.shootout;
      expect(score.A).not.toBe(score.B);
      expect(kicks.filter((k) => k.ok).length).toBe(score.A! + score.B!);
    }
  });

  it("the step-by-step match (clock, half-time, penalties chosen by a player) is the same on both", () => {
    const kinds = new Set<string>();
    let spots = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const setup = server.seeded(seed + 500);
      const teams = { A: squad(setup, ["GK", "DF", "MF", "FW", "FW"]), B: squad(setup, ["GK", "DF", "MF", "MF", "FW"]) };
      const run = (sim: typeof server) => {
        const random = server.seeded(seed * 17);
        let match = sim.startMatch({ sides, teams, now: 1000 }, random);
        let now = 1000;
        const steps: string[] = [];
        for (let i = 0; i < 4000 && match.phase !== "over"; i++) {
          // Side A always chooses the left corner (as kicker or keeper), at once; B never chooses.
          if (match.spot && !match.spot.result && sim.spotRole(match, "A") && !match.spot.picks[sim.spotRole(match, "A")!])
            match = sim.pickSpot(match, "A", "L", { teams, now }, random);
          now = Math.max(now, sim.matchDeadline(match));
          match = sim.stepMatch(match, { teams, now, tactics: { A: "attack", B: "balance" } }, random);
          steps.push(`${match.phase}:${match.spot?.index ?? "-"}`);
        }
        return { match, steps };
      };
      const result = run(server);
      expect(run(siteMatch as unknown as typeof server)).toEqual(result);
      const { match } = result;
      expect(match.phase).toBe("over");
      expect(match.events.some((e) => server.isPending(e))).toBe(false);
      expect(server.matchWinner(sides, match.events, match.shootout)).not.toBeNull();
      for (const e of match.events) kinds.add(e.type);
      spots += match.events.filter((e) => e.type === "penalty").length + (match.shootout?.kicks.length ?? 0);
      for (const e of match.events.filter((x) => x.type === "penalty")) expect(["L", "C", "R"]).toContain(e.shot);
    }
    for (const type of ["goal", "save", "miss", "post", "offside", "corner", "freekick", "yellow", "chance"]) expect(kinds).toContain(type);
    expect(spots).toBeGreaterThan(10);
  });

  it("a tactic changed during the half replays the rest of it the same way on both", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const setup = server.seeded(seed + 900);
      const teams = { A: squad(setup, ["GK", "DF", "MF", "FW", "FW"]), B: squad(setup, ["GK", "DF", "MF", "MF", "FW"]) };
      const run = (sim: typeof server) => {
        const random = server.seeded(seed * 13);
        let match = sim.startMatch({ sides, teams, now: 0 }, random);
        // Minute ~20 of the first half, then minute ~70: A attacks, B defends.
        const at = (minute: number) => sim.minuteAt(match, minute) + 1;
        const before = match.events.filter((e) => e.minute <= 20);
        match = sim.changeTactic(match, "A", "attack", { teams, now: at(20) }, random);
        expect(match.events.filter((e) => e.minute <= 20)).toEqual(before);
        match = sim.secondHalf(match, { teams, tactics: match.tactics, now: 50_000 }, random);
        match = sim.changeTactic(match, "B", "defend", { teams, now: at(70) }, random);
        return match;
      };
      const result = run(server);
      expect(run(siteMatch as unknown as typeof server)).toEqual(result);
      expect(result.tactics).toEqual({ A: "attack", B: "defend" });
      const minutes = result.events.map((e) => e.minute);
      expect(new Set(minutes).size).toBe(minutes.length);
    }
  });

  it("a guessed corner is mostly saved, the wrong way is mostly a goal", () => {
    const random = server.seeded(77);
    const taker = server.matchPlayer({ id: 1, position: "FW" } as server.RawPlayer, 85);
    const keeper = server.matchPlayer({ id: 2, position: "GK" } as server.RawPlayer, 85);
    let guessed = 0;
    let wrong = 0;
    for (let i = 0; i < 4000; i++) {
      if (server.penaltyResult({ shot: "L", dive: "L", taker, keeper }, random).ok) guessed++;
      if (server.penaltyResult({ shot: "L", dive: "R", taker, keeper }, random).ok) wrong++;
    }
    expect(guessed / 4000).toBeLessThan(0.4);
    expect(wrong / 4000).toBeGreaterThan(0.85);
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
      const events = server.settlePenalties(
        { sides, teams, events: [...first, ...server.playHalf({ sides, teams, tactics, half: 2, events: first }, random)] },
        random,
      );
      const winner = server.matchWinner(sides, events, server.playShootout({ sides, teams, events }, random));
      played++;
      if (winner === (teams.A.power > teams.B.power ? "A" : "B")) stronger++;
    }
    expect(stronger / played).toBeGreaterThan(0.64);
    expect(stronger / played).toBeLessThan(0.86);
  });
});
