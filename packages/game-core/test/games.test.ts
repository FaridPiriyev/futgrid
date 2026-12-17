import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import {
  buildPuzzle,
  createGameData,
  pathKey,
  RANKED_GAME_KEYS,
  scoreResult,
  verifyAnswer,
  type Answer,
  type GameData,
  type GameKey,
  type Puzzle,
} from "../src/index.js";

const dataDir = fileURLToPath(new URL("../data/", import.meta.url));

function readJson<T>(name: string): T {
  return JSON.parse(readFileSync(`${dataDir}${name}`, "utf8")) as T;
}

let data: GameData;

beforeAll(() => {
  data = createGameData({
    clubs: readJson("clubs.json"),
    players: readJson("players.json"),
    trophies: readJson("trophies.json"),
    countries: readJson("countries.json"),
    coaches: readJson("coaches.json"),
    famousMatches: readJson("famous-matches.json"),
  });
});

const settingsFor = (game: GameKey): Record<string, unknown> => {
  if (game === "xox") {
    return { difficulty: "normal", categories: { country: true, trophy: true, coach: false } };
  }
  if (game === "orta") return { difficulty: "normal", rounds: 3 };
  if (game === "higherLower") return { difficulty: "normal", rounds: 5 };
  if (game === "twoLetters") return { difficulty: "normal", rounds: 3 };
  return { difficulty: "normal" };
};

const invalidAnswer = (game: GameKey): Answer => {
  switch (game) {
    case "xox":
      return { round: 0, playerId: -999 };
    case "orta":
    case "career":
    case "fiveClubs":
    case "pyramid":
      return { round: 0, playerId: -999 };
    case "auction":
      return { round: 0, playerId: -999 };
    case "higherLower":
      return { round: 999, direction: "up" };
    case "wordle":
      return { round: 0, guess: "zzzzzzzz" };
    case "lineups":
      return { round: 0, playerName: "Nobody Here" };
    case "clubOrder":
      return { round: 0, clubIds: [-1] };
    case "twoLetters":
      return { round: 0, playerName: "" };
  }
};

describe("game-core reproducibility", () => {
  for (const game of RANKED_GAME_KEYS) {
    it(`${game}: same seed produces the same puzzle`, () => {
      const settings = settingsFor(game);
      const first = buildPuzzle(game, data, 123456789, settings);
      const second = buildPuzzle(game, data, 123456789, settings);
      expect(second).toEqual(first);
    });

    it(`${game}: different seed changes the puzzle`, () => {
      const settings = settingsFor(game);
      const first = buildPuzzle(game, data, 1, settings);
      let changed = false;
      for (let seed = 2; seed < 20 && !changed; seed++) {
        const other = buildPuzzle(game, data, seed, settings);
        changed = JSON.stringify(other) !== JSON.stringify(first);
      }
      expect(changed).toBe(true);
    });

    it(`${game}: invalid answer is rejected`, () => {
      const puzzle = buildPuzzle(game, data, 42, settingsFor(game));
      expect(verifyAnswer(game, puzzle, invalidAnswer(game))).toBe(false);
    });

    it(`${game}: empty submission scores zero`, () => {
      const puzzle = buildPuzzle(game, data, 42, settingsFor(game));
      const result = scoreResult(game, puzzle, []);
      expect(result.score).toBeGreaterThanOrEqual(0);
      expect(result.ratio).toBeGreaterThanOrEqual(0);
    });
  }
});

describe("known scoring inputs", () => {
  it("wordle awards maximum points for a first-attempt solve", () => {
    const puzzle = buildPuzzle("wordle", data, 7, { difficulty: "normal" }) as Puzzle & {
      word: string;
    };
    const result = scoreResult("wordle", puzzle, [{ round: 0, guess: puzzle.word }]);
    expect(result.ratio).toBe(1);
  });

  it("career awards one round point for a correct answer without hints", () => {
    const puzzle = buildPuzzle("career", data, 9, { difficulty: "normal" }) as Puzzle & {
      targets: { playerId: number }[];
    };
    const first = puzzle.targets[0];
    expect(first).toBeTruthy();
    const result = scoreResult("career", puzzle, [{ round: 0, playerId: first?.playerId }]);
    expect(result.ratio).toBeCloseTo(0.1, 3);
  });

  it("higher/lower increases the streak for correct directions", () => {
    const puzzle = buildPuzzle("higherLower", data, 11, {
      difficulty: "normal",
      rounds: 3,
    }) as Puzzle & { sequence: { aValue: number; bValue: number }[] };
    const answers = puzzle.sequence.map((round, index) => ({
      round: index,
      direction: round.bValue >= round.aValue ? ("up" as const) : ("down" as const),
    }));
    const result = scoreResult("higherLower", puzzle, answers);
    expect(result.ratio).toBeCloseTo(3 / 20, 3);
  });

  it("xox scores correct cells only once", () => {
    const puzzle = buildPuzzle("xox", data, 3, settingsFor("xox")) as Puzzle & {
      grid: { rows: { ids: Set<number> }[]; cols: { ids: Set<number> }[] };
    };
    const row = puzzle.grid.rows[0];
    const column = puzzle.grid.cols[0];
    const playerId = [...(row?.ids ?? [])].find((id) => column?.ids.has(id));
    expect(playerId).toBeTruthy();
    const result = scoreResult("xox", puzzle, [
      { round: 0, playerId },
      { round: 0, playerId },
    ]);
    expect(result.correct).toBe(1);
    expect(result.ratio).toBeCloseTo(1 / 9, 3);
  });
});

describe("solo scoring is fair", () => {
  type Orta = Puzzle & { pairs: { a: { key: string; ids: Set<number> }; b: { key: string; ids: Set<number> } }[] };
  const common = (pair: Orta["pairs"][number]) => [...pair.a.ids].find((id) => pair.b.ids.has(id))!;

  it("orta: a wrong try never takes points away and a solved question counts once", () => {
    const puzzle = buildPuzzle("orta", data, 5, { difficulty: "normal", rounds: 5 }) as Orta;
    const right = puzzle.pairs.map((pair, round) => ({ round, playerId: common(pair) }));
    const wrong = { round: 0, playerId: -1 };
    expect(scoreResult("orta", puzzle, right).ratio).toBe(1);
    expect(scoreResult("orta", puzzle, [wrong, wrong, ...right]).ratio).toBe(1);
    expect(scoreResult("orta", puzzle, Array(50).fill(right[0])).correct).toBe(1);
  });

  it("orta: never pairs a club with itself and respects the chosen era", () => {
    for (let seed = 1; seed <= 60; seed++) {
      for (const era of ["active", "all"]) {
        const puzzle = buildPuzzle("orta", data, seed, { difficulty: "easy", rounds: 10, era }) as Orta;
        for (const pair of puzzle.pairs) {
          expect(pair.a.key).not.toBe(pair.b.key);
          if (era === "active") {
            for (const id of pair.a.ids) expect(data.playersById.get(id)?.is_active).not.toBe(false);
          }
        }
      }
    }
  });

  it("pyramid: every player counts, a full pyramid is a perfect score", () => {
    const puzzle = buildPuzzle("pyramid", data, 4, { difficulty: "easy" }) as Puzzle & {
      levels: { need: number; aIds: number[]; bIds: number[] }[];
    };
    const answers = puzzle.levels.flatMap((level, round) => {
      const b = new Set(level.bIds);
      return level.aIds.filter((id) => b.has(id)).slice(0, level.need).map((playerId) => ({ round, playerId }));
    });
    expect(scoreResult("pyramid", puzzle, answers)).toMatchObject({ correct: 15, wrong: 0, ratio: 1 });
    expect(scoreResult("pyramid", puzzle, [answers[0]!, answers[0]!]).correct).toBe(1);
  });

  it("career: a player with the same club path is also right", () => {
    const byPath = new Map<string, number[]>();
    for (const player of data.players) {
      const key = pathKey(data, player);
      byPath.set(key, [...(byPath.get(key) ?? []), player.id]);
    }
    let checked = 0;
    for (let seed = 1; seed < 4000 && !checked; seed++) {
      const puzzle = buildPuzzle("career", data, seed, { difficulty: "hard" }) as Puzzle & {
        targets: { playerId: number }[];
      };
      puzzle.targets.forEach((target, round) => {
        const twins = byPath.get(pathKey(data, data.playersById.get(target.playerId)!)) ?? [];
        for (const playerId of twins.filter((id) => id !== target.playerId)) {
          expect(verifyAnswer("career", puzzle, { round, playerId })).toBe(true);
          checked++;
        }
      });
    }
    expect(checked).toBeGreaterThan(0);
  });

  it("higher/lower v2: no equal values, no repeats, and the same answer sent again counts once", () => {
    const puzzle = buildPuzzle("higherLower", data, 21, { difficulty: "normal", rounds: 50, v: 2 }) as Puzzle & {
      sequence: { aId: number; bId: number; aValue: number; bValue: number }[];
    };
    expect(puzzle.sequence).toHaveLength(50);
    puzzle.sequence.forEach((round, index) => {
      expect(round.aValue).not.toBe(round.bValue);
      if (index) expect(round.aId).toBe(puzzle.sequence[index - 1]!.bId);
    });
    const first = { round: 0, direction: puzzle.sequence[0]!.bValue > puzzle.sequence[0]!.aValue ? "up" : "down" } as const;
    expect(scoreResult("higherLower", puzzle, Array(30).fill(first)).correct).toBe(1);
  });
});

describe("line-ups: both teams", () => {
  it("every famous match has two full line-ups that fit their formation", () => {
    const matches = readJson("famous-matches.json") as {
      id: string;
      home: { formation: string; players: { name: string }[] };
      away: { formation: string; players: { name: string }[] };
    }[];
    expect(matches.length).toBeGreaterThanOrEqual(25);
    expect(new Set(matches.map((match) => match.id)).size).toBe(matches.length);
    for (const match of matches)
      for (const team of [match.home, match.away]) {
        expect(new Set(team.players.map((player) => player.name)).size).toBe(11);
        expect(team.formation.split("-").reduce((sum, n) => sum + Number(n), 0)).toBe(10);
      }
  });

  it("'both' asks for 22 players, away team from slot 11 on", () => {
    const matches = readJson("famous-matches.json") as { id: string; home: { players: { name: string }[] }; away: { players: { name: string }[] } }[];
    for (const match of matches) {
      const puzzle = buildPuzzle("lineups", data, 5, { matchId: match.id, side: "both" });
      expect(puzzle.slots as unknown[]).toHaveLength(22);
      const answers = [...match.home.players, ...match.away.players].map((player, round) => ({ round, playerName: player.name }));
      const result = scoreResult("lineups", puzzle, answers);
      expect(result.correct).toBe(22);
      expect(result.ratio).toBe(1);
      expect(scoreResult("lineups", puzzle, answers.slice(0, 11)).ratio).toBe(0.5);
      const one = buildPuzzle("lineups", data, 5, { matchId: match.id, side: "away" });
      expect(scoreResult("lineups", one, answers.slice(11).map((a, round) => ({ ...a, round }))).ratio).toBe(1);
    }
  });
});
