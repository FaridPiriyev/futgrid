// 20 sual, the other way round: you think of a player, the bot asks yes/no questions.
// Every well-known player starts as a candidate, the famous ones more likely; each answer
// re-weighs them (softly, so one wrong answer does not lose the game for the bot), and the
// bot asks the question that splits the remaining weight most evenly.
import { tr } from "../../i18n";
import { datasetFor } from "../data";
import { byFame } from "./fame";
import { QUESTIONS, answerOf } from "./questions";
import { countryName } from "./x0xCategories";

const POOL = 3000;
/** How much an answer that contradicts the data still keeps of a candidate's weight. */
const WRONG = 0.04;
/** ... and an answer the data cannot check (unknown club, no birth date). */
const UNKNOWN = 0.35;
export const GUESS_SHARE = 0.55;

const hasClubs = (p) => (p.club_history ?? []).length > 0;

/** The players the bot considers, best known first, with a prior weight. */
export function botPool(data, era = "all") {
  const key = `_botPool_${era}`;
  if (!data[key]) {
    const set = datasetFor(data, era);
    data[key] = set.players
      .filter((p) => p.position && p.nationality_code && hasClubs(p))
      .sort(byFame)
      .slice(0, POOL);
  }
  return data[key].map((p, rank) => ({ p, w: 1 / (1 + rank / 120) }));
}

function clubQuestion(data, id) {
  const club = data.clubsById.get(id);
  return {
    id: `club:${id}`,
    get text() {
      return tr("{club} klubunda oynayıb?", { club: club?.name ?? "" });
    },
    test: (p) => (hasClubs(p) ? p.club_history.includes(id) : null),
  };
}

function countryQuestion(data, code) {
  return {
    id: `nat:${code}`,
    get text() {
      return tr("{country} futbolçusudur?", { country: countryName(code, data) });
    },
    test: (p) => (p.nationality_code ? p.nationality_code === code : null),
  };
}

/** Questions about the clubs and countries most common among the candidates left. */
function liveQuestions(data, candidates) {
  const clubs = new Map();
  const countries = new Map();
  for (const { p, w } of candidates) {
    countries.set(p.nationality_code, (countries.get(p.nationality_code) ?? 0) + w);
    for (const id of new Set(p.club_history ?? [])) clubs.set(id, (clubs.get(id) ?? 0) + w);
  }
  const top = (map, n) => [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([key]) => key);
  return [
    ...top(countries, 8).filter(Boolean).map((code) => countryQuestion(data, code)),
    ...top(clubs, 10).filter((id) => data.clubsById.has(id)).map((id) => clubQuestion(data, id)),
  ];
}

/** The question that splits the candidates' weight most evenly (unknown answers count against it). */
export function nextQuestion(data, all, asked) {
  // The heaviest candidates decide; the long tail weighs almost nothing and costs time on a phone.
  const candidates = all.slice(0, 900);
  const total = candidates.reduce((s, c) => s + c.w, 0) || 1;
  let best = null;
  let bestScore = 0;
  for (const q of [...QUESTIONS.values(), ...liveQuestions(data, candidates)]) {
    if (asked.has(q.id)) continue;
    let yes = 0;
    let no = 0;
    for (const { p, w } of candidates) {
      const a = answerOf(q, p, data);
      if (a === true) yes += w;
      else if (a === false) no += w;
    }
    if (!yes || !no) continue;
    const balance = 1 - Math.abs(yes - no) / (yes + no);
    const score = balance * ((yes + no) / total);
    if (score > bestScore) {
      best = q;
      bestScore = score;
    }
  }
  return bestScore > 0.03 ? best : null;
}

/** Re-weighs the candidates after an answer (`null`: "I don't know", changes nothing). */
export function applyAnswer(data, candidates, question, answer) {
  if (answer === null) return candidates;
  const next = candidates.map(({ p, w }) => {
    const a = answerOf(question, p, data);
    return { p, w: w * (a === null ? UNKNOWN : a === answer ? 1 : WRONG) };
  });
  const top = Math.max(...next.map((c) => c.w));
  return next.filter((c) => c.w > top * 1e-4).sort((a, b) => b.w - a.w);
}

/** The bot's best guess and how sure it is (its share of the total weight). */
export function leader(candidates) {
  if (!candidates.length) return null;
  const total = candidates.reduce((s, c) => s + c.w, 0) || 1;
  return { player: candidates[0].p, share: candidates[0].w / total };
}

/** Where your answers and the data disagree about the player you had in mind. */
export function mismatches(data, player, items) {
  return items.filter((it) => it.question && it.answer !== null && answerOf(it.question, player, data) === !it.answer);
}
