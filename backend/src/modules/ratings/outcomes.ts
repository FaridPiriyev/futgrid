import { verifyAnswer, type Answer, type GameKey, type Puzzle } from "@futgrid/game-core";

/**
 * Bot games move the rating by what the player gets right and wrong, per level:
 * easy 5 right = +1, 2 wrong = −1 · normal 3 right = +1, 3 wrong = −1 · hard 2 right = +1, 4 wrong = −1.
 * Answers do not have to be in a row, and what is left over is kept for the next game.
 */
export const SOLO_RULES = {
  easy: { right: 5, wrong: 2 },
  normal: { right: 3, wrong: 3 },
  hard: { right: 2, wrong: 4 },
} as const;
export type SoloLevel = keyof typeof SOLO_RULES;
export const soloLevelOf = (difficulty: string): SoloLevel =>
  (difficulty in SOLO_RULES ? difficulty : "normal") as SoloLevel;

export interface SoloProgress {
  /** Right answers towards the next +1. */
  right: number;
  /** Wrong answers towards the next −1. */
  wrong: number;
}

const leftover = (value: unknown, need: number) =>
  Math.max(0, Math.min(need - 1, Math.floor(Number(value) || 0)));

export function soloDelta(
  outcomes: boolean[],
  difficulty: string,
  carried: Partial<SoloProgress> = {},
): SoloProgress & { delta: number; plus: number; minus: number } {
  const need = SOLO_RULES[soloLevelOf(difficulty)];
  const right = leftover(carried.right, need.right) + outcomes.filter(Boolean).length;
  const wrong = leftover(carried.wrong, need.wrong) + outcomes.filter((ok) => !ok).length;
  const plus = Math.floor(right / need.right);
  const minus = Math.floor(wrong / need.wrong);
  return { delta: plus - minus, plus, minus, right: right % need.right, wrong: wrong % need.wrong };
}

/**
 * Games whose solo result the server cannot check (a lot "won" against the bot, any text with two
 * letters in it). They are rated in duels only; a solo session of them never moves a rating.
 */
export const DUEL_ONLY_RATING: ReadonlySet<GameKey> = new Set<GameKey>(["auction", "twoLetters"]);

/**
 * The answers of a finished game as right/wrong, in the order they were given, for the bot-game
 * rating.
 *
 * - Wordle counts the whole word as one answer: solved is right, not found in 6 tries is wrong.
 * - Higher/Lower ends at the first wrong answer.
 * - A question that was already solved is not counted again, so sending the same right answer
 *   twice gives nothing. In X0X a player used in another cell is a wrong answer.
 * - "I don't know" (`skip`) is neither right nor wrong.
 */
export function soloOutcomes(
  game: GameKey,
  puzzle: Puzzle,
  answers: Answer[],
  breakdown: { correct: number },
): boolean[] {
  if (DUEL_ONLY_RATING.has(game)) return [];
  if (game === "wordle") return answers.length ? [breakdown.correct > 0] : [];

  const out: boolean[] = [];
  const solved = new Set<string>();
  const usedPlayers = new Set<number>();
  const perLevel = new Map<number, number>();
  const levels = game === "pyramid" ? (puzzle.levels as { need: number }[]) : [];

  for (const answer of answers) {
    const round = Number(answer.round ?? 0);
    const playerId = Number(answer.playerId);
    const key =
      game === "fiveClubs" ? `${playerId}` : game === "pyramid" ? `${round}:${playerId}` : `${round}`;
    let ok = verifyAnswer(game, puzzle, answer);
    if (!ok && answer.skip === true) continue;
    if (ok && solved.has(key)) continue;
    if (ok && game === "pyramid" && (perLevel.get(round) ?? 0) >= (levels[round]?.need ?? 0)) continue;
    if (ok && game === "xox") {
      ok = !usedPlayers.has(playerId);
      usedPlayers.add(playerId);
    }
    out.push(ok);
    if (ok) {
      solved.add(key);
      perLevel.set(round, (perLevel.get(round) ?? 0) + 1);
    } else if (game === "higherLower") break;
  }
  return out;
}
