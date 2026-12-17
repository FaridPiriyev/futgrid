import { verifyAnswer, type Answer, type GameKey, type Puzzle } from "@futgrid/game-core";

/**
 * Games whose solo result the server cannot check (a lot "won" against the bot, any text with two
 * letters in it). They are rated in duels only; a solo session of them never moves a rating.
 */
export const DUEL_ONLY_RATING: ReadonlySet<GameKey> = new Set<GameKey>(["auction", "twoLetters"]);

/**
 * The answers of a finished game as right/wrong, in the order they were given, for the bot-game
 * rating (runs of correct answers).
 *
 * - Wordle counts the whole word as one answer: solved is right, not found in 6 tries is wrong.
 * - Higher/Lower ends at the first wrong answer.
 * - A question that was already solved is not counted again, so sending the same right answer
 *   twice gives nothing. In X0X a player used in another cell is a wrong answer.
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
    if (solved.has(key)) continue;
    if (game === "pyramid" && (perLevel.get(round) ?? 0) >= (levels[round]?.need ?? 0)) continue;

    let ok = verifyAnswer(game, puzzle, answer);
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
