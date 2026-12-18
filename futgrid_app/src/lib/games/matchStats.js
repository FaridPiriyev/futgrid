// After the match (and live, while it is played): every player's numbers and a 0–10 rating,
// like a football app's match centre. The big moments come straight from the match events
// (goals, assists, shots, saves, cards, penalties); the everyday work that the engine does not
// play out (passes, tackles, duels) is filled in around them from the player's position, his
// strength and how his side played. The fill-in is seeded by the match itself, so the same
// match always gives the same numbers, on every screen of an online duel too.
import { tr } from "../../i18n";
import { isGoal, matchWinner, scoreOf } from "./matchSim";

/* ---------- a small seeded random ---------- */

function hashOf(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const between = (random, lo, hi) => lo + Math.floor(random() * (hi - lo + 1));
const round1 = (v) => Math.round(v * 10) / 10;

/** Everyday work per 90 minutes by position: [min, max]. */
const WORK = {
  GK: { passes: [16, 30], acc: 0.74, dribbles: [0, 0], lost: [0, 2], tackles: [0, 0], interceptions: [0, 1], aerials: [0, 2] },
  DF: { passes: [32, 62], acc: 0.86, dribbles: [0, 1], lost: [1, 5], tackles: [1, 5], interceptions: [0, 4], aerials: [1, 5] },
  MF: { passes: [36, 74], acc: 0.85, dribbles: [0, 3], lost: [2, 8], tackles: [0, 4], interceptions: [0, 3], aerials: [0, 2] },
  FW: { passes: [12, 30], acc: 0.75, dribbles: [1, 4], lost: [3, 10], tackles: [0, 1], interceptions: [0, 1], aerials: [0, 4] },
};

function blank(player, side) {
  return {
    id: player.id,
    side,
    pos: player.pos,
    strength: player.rating,
    minutes: 90,
    goals: 0,
    assists: 0,
    shots: 0,
    onTarget: 0,
    keyPasses: 0,
    dribbles: 0,
    dribblesTried: 0,
    passes: 0,
    passesTried: 0,
    lost: 0,
    tackles: 0,
    tacklesTried: 0,
    interceptions: 0,
    aerials: 0,
    aerialsTried: 0,
    saves: 0,
    conceded: 0,
    yellow: 0,
    red: 0,
    offsides: 0,
    fouls: 0,
    penScored: 0,
    penMissed: 0,
    penSaved: 0,
    penConceded: 0,
    headerGoals: 0,
    longGoals: 0,
    soloGoals: 0,
    runs: 0,
    rating: 6,
  };
}

/**
 * @param match the match state (or anything with `sides`, `events` and `shootout`)
 * @param squads match teams by side key ({ players: [{ id, pos, rating }] })
 * @param upTo only the events seen so far (live ratings); default: all of them
 * @returns {{ players: Map<id, stat>, bySide: Record<side, stat[]>, mvp: stat | null }}
 */
export function matchReport(match, squads, upTo = match.events) {
  const sides = match.sides;
  const events = upTo;
  const random = seeded(hashOf(match.events.map((e) => `${e.minute}${e.type}${e.playerId}`).join("|") + sides.join("")));
  const players = new Map();
  for (const side of sides) for (const p of squads[side]?.players ?? []) players.set(p.id, blank(p, side));
  const get = (id) => (id == null ? null : players.get(id) ?? null);
  const other = (side) => (side === sides[0] ? sides[1] : sides[0]);
  const keeperOf = (side) => [...players.values()].find((s) => s.side === side && s.pos === "GK" && !s.red) ?? null;

  // How far into the match we are: the everyday numbers grow with it.
  const last = events.length ? Math.max(...events.map((e) => e.minute)) : 0;
  const played = match.phase === "over" || match.phase === "end" || match.shootout || upTo === match.events ? 90 : Math.max(1, last);

  for (const e of events) {
    const p = get(e.playerId);
    if (!p && e.type !== "goal") continue;
    switch (e.type) {
      case "goal": {
        if (p) {
          p.goals++;
          p.shots++;
          p.onTarget++;
          if (e.how === "header") {
            p.headerGoals++;
            p.aerials++;
            p.aerialsTried++;
          }
          if (e.how === "long") p.longGoals++;
          if (e.how === "solo") {
            p.soloGoals++;
            p.dribbles++;
            p.dribblesTried++;
          }
        }
        const helper = get(e.assistId);
        if (helper) {
          helper.assists++;
          helper.keyPasses++;
        }
        const keeper = keeperOf(other(e.side));
        if (keeper) keeper.conceded++;
        break;
      }
      case "penalty": {
        const fouler = get(e.foulerId);
        if (fouler) {
          fouler.fouls++;
          fouler.penConceded++;
        }
        if (e.ok === undefined) break;
        p.shots++;
        const keeper = get(e.keeperId);
        if (e.ok) {
          p.goals++;
          p.onTarget++;
          p.penScored++;
          if (keeper) keeper.conceded++;
        } else {
          p.penMissed++;
          if (e.how === "save") {
            p.onTarget++;
            if (keeper) {
              keeper.saves++;
              keeper.penSaved++;
            }
          }
        }
        break;
      }
      case "save": {
        p.shots++;
        p.onTarget++;
        const keeper = get(e.assistId);
        if (keeper) keeper.saves++;
        break;
      }
      case "post":
      case "miss":
        p.shots++;
        break;
      case "offside":
        p.offsides++;
        if (e.goal) p.shots++;
        break;
      case "chance":
        if (e.kind === "pass" || e.kind === "cross") p.keyPasses++;
        else {
          p.dribbles++;
          p.dribblesTried++;
          if (e.kind === "run") p.runs++;
        }
        break;
      case "corner":
        if (random() < 0.35) p.keyPasses++;
        break;
      case "freekick": {
        p.shots++;
        const fouler = get(e.foulerId);
        if (fouler) fouler.fouls++;
        break;
      }
      case "yellow":
        p.yellow++;
        p.fouls++;
        break;
      case "red":
        p.red++;
        p.minutes = e.minute;
        break;
      default:
        break;
    }
  }

  // The side that had the ball more passes more.
  const busy = Object.fromEntries(sides.map((s) => [s, events.filter((e) => e.side === s).length + 4]));
  const share = (side) => busy[side] / (busy[side] + busy[other(side)]);

  for (const s of players.values()) {
    const work = WORK[s.pos] ?? WORK.MF;
    const time = Math.min(s.minutes, played) / 90;
    const tilt = 0.7 + share(s.side) * 0.6;
    const skill = clamp((s.strength - 80) * 0.004, -0.06, 0.06);
    s.passesTried = Math.round(between(random, ...work.passes) * time * tilt);
    const acc = clamp(work.acc + skill + (random() - 0.5) * 0.1, 0.55, 0.97);
    s.passes = Math.min(s.passesTried, Math.round(s.passesTried * acc));
    const extraDribbles = Math.round(between(random, ...work.dribbles) * time);
    const won = Math.round(extraDribbles * clamp(0.35 + (s.strength - 75) * 0.012 + random() * 0.25, 0.15, 0.9));
    s.dribbles += won;
    s.dribblesTried += extraDribbles;
    s.lost = Math.round(between(random, ...work.lost) * time) + (extraDribbles - won);
    s.tacklesTried = Math.round(between(random, ...work.tackles) * time * (1.6 - share(s.side)));
    s.tackles = Math.round(s.tacklesTried * clamp(0.55 + skill * 2 + random() * 0.3, 0.3, 1));
    s.interceptions = Math.round(between(random, ...work.interceptions) * time * (1.5 - share(s.side)));
    const duels = Math.round(between(random, ...work.aerials) * time);
    s.aerialsTried += duels;
    s.aerials += Math.round(duels * clamp(0.45 + skill * 2 + random() * 0.3, 0.2, 1));
    if (s.pos !== "GK" && random() < 0.4 * time) s.keyPasses += s.pos === "DF" ? 0 : 1;
  }

  // Ratings.
  const score = scoreOf(sides, events);
  const done = upTo === match.events && (match.phase === "over" || match.phase === "end" || match.shootout?.done);
  const winner = done ? matchWinner(sides, events, match.shootout) : null;
  for (const s of players.values()) {
    const against = score[other(s.side)];
    const passWeight = Math.min(1, s.passesTried / 45);
    const acc = s.passesTried ? s.passes / s.passesTried : 0.8;
    let r = 6.1;
    r += s.goals * 0.95 + s.headerGoals * 0.1 + s.longGoals * 0.15 + s.soloGoals * 0.15;
    r += s.assists * 0.7;
    r += Math.max(0, s.keyPasses - s.assists) * 0.18;
    r += Math.max(0, s.onTarget - s.goals) * 0.15 + Math.max(0, s.shots - s.onTarget) * 0.02;
    r += s.dribbles * 0.12 - Math.max(0, s.dribblesTried - s.dribbles) * 0.05;
    r += (acc - 0.8) * 2.4 * passWeight;
    r += s.tackles * 0.1 + s.interceptions * 0.08 + s.aerials * 0.04;
    r -= s.lost * 0.05;
    if (s.pos === "GK") r += s.saves * 0.38 + s.penSaved * 0.7 - s.conceded * 0.32 + (against === 0 ? 0.7 : 0);
    if (s.pos === "DF") r += (against === 0 ? 0.35 : 0) - against * 0.12;
    if (s.pos === "MF") r += against === 0 ? 0.15 : 0;
    r -= s.yellow * 0.25 + s.red * 1.3 + s.penConceded * 0.6 + s.penMissed * 0.5 + s.offsides * 0.05 + s.fouls * 0.04;
    if (winner) r += winner === s.side ? 0.3 : -0.2;
    r += (random() - 0.5) * 0.3;
    s.rating = round1(clamp(r, 3.5, 10));
  }

  const all = [...players.values()];
  const best = all.reduce(
    (b, s) => (!b || s.rating > b.rating || (s.rating === b.rating && s.goals + s.assists > b.goals + b.assists) ? s : b),
    null,
  );
  const ORDER = { GK: 0, DF: 1, MF: 2, FW: 3 };
  const bySide = Object.fromEntries(
    sides.map((side) => [side, all.filter((s) => s.side === side).sort((a, b) => (ORDER[a.pos] ?? 2) - (ORDER[b.pos] ?? 2) || b.rating - a.rating)]),
  );
  return { players, bySide, mvp: best };
}

/* ---------- How a player played ---------- */

/** The one-word play style and its line, from what he did in this match. */
export function playStyle(s) {
  if (s.red) return { key: "hothead", title: tr("Qızğın"), line: tr("Emosiyalar üstün gəldi") };
  if (s.pos === "GK") {
    if (s.saves >= 3 || s.penSaved) return { key: "wall", title: tr("Divar"), line: tr("Hər zərbəni tutdu") };
    if (s.conceded === 0) return { key: "calm", title: tr("Sakit qapıçı"), line: tr("Qapı bağlı qaldı") };
    return { key: "keeper", title: tr("Son sədd"), line: tr("Qapının ağası") };
  }
  if (s.goals >= 2) return { key: "scorer", title: tr("Qolçu"), line: tr("Qolsuz yaşaya bilmir") };
  if (s.goals === 1 && s.pos === "FW") return { key: "finisher", title: tr("Bitirici"), line: tr("Qol üçün yaşayır") };
  if (s.assists + s.keyPasses >= 3) return { key: "playmaker", title: tr("Oyunqurucu"), line: tr("Hər şey ondan keçir") };
  if (s.dribbles >= 3) return { key: "dribbler", title: tr("Driblinqçi"), line: tr("Topu ayağından almaq olmur") };
  if (s.pos === "DF" && s.tackles + s.interceptions >= 6) return { key: "rock", title: tr("Qala"), line: tr("Yanından keçid yoxdur") };
  if (s.goals === 1) return { key: "finisher", title: tr("Bitirici"), line: tr("Fürsəti qaçırmır") };
  if (s.passesTried >= 30 && s.passes / s.passesTried >= 0.92) return { key: "metronome", title: tr("Metronom"), line: tr("Top itirmir") };
  if (s.pos === "DF") return { key: "defender", title: tr("Müdafiəçi"), line: tr("Yerini bilir") };
  if (s.pos === "MF") return { key: "engine", title: tr("Motor"), line: tr("Bütün meydanı qaçır") };
  return { key: "hunter", title: tr("Ovçu"), line: tr("Fürsət gözləyir") };
}

/** Two things he did best in this match (`icon` is a key MatchReport turns into a picture). */
export function signatureSkills(s) {
  const acc = s.passesTried ? s.passes / s.passesTried : 0;
  const list = [
    [s.goals * 3 + (s.goals && s.headerGoals < s.goals ? 1 : 0), "finish", tr("Soyuqqanlı bitirmə")],
    [s.headerGoals * 3 + (s.aerials >= 4 ? 2 : 0), "air", tr("Hava topu")],
    [s.longGoals * 3, "long", tr("Uzaqdan zərbə")],
    [s.assists * 2.5 + s.keyPasses, "vision", tr("Görmə")],
    [s.dribbles >= 2 ? s.dribbles : 0, "dribble", tr("Driblinq")],
    [acc >= 0.9 && s.passesTried >= 20 ? 2.2 : 0, "pass", tr("Dəqiq ötürmə")],
    [s.tackles >= 3 ? s.tackles * 0.7 : 0, "tackle", tr("Top qapma")],
    [s.interceptions >= 3 ? s.interceptions * 0.7 : 0, "read", tr("Oyunu oxuma")],
    [s.pos === "GK" ? s.saves * 1.5 + s.penSaved * 3 : 0, "reflex", tr("Refleks")],
    [s.penScored * 2, "pen", tr("Penalti ustası")],
    [s.runs * 1.5, "pace", tr("Sürət")],
  ]
    .filter(([w]) => w > 0)
    .sort((a, b) => b[0] - a[0]);
  const fallback = {
    GK: [["position", tr("Yer seçimi")], ["calm", tr("Soyuqqanlılıq")]],
    DF: [["air", tr("Hava topu")], ["tackle", tr("Top qapma")]],
    MF: [["stamina", tr("Dözümlülük")], ["pass", tr("Dəqiq ötürmə")]],
    FW: [["pace", tr("Sürət")], ["finish", tr("Soyuqqanlı bitirmə")]],
  }[s.pos] ?? [["stamina", tr("Dözümlülük")], ["pass", tr("Dəqiq ötürmə")]];
  const picked = list.map(([, icon, title]) => ({ icon, title }));
  for (const [icon, title] of fallback) if (picked.length < 2 && !picked.some((p) => p.icon === icon)) picked.push({ icon, title });
  return picked.slice(0, 2);
}

/** The numbers worth showing for his position: { key, label, value, of? } (of: shown as a bar). */
export function statRows(s) {
  if (s.pos === "GK")
    return [
      { key: "saves", label: tr("Qurtarma"), value: s.saves },
      { key: "conceded", label: tr("Buraxılan qol"), value: s.conceded },
      ...(s.penSaved ? [{ key: "penSaved", label: tr("Qurtarılan penalti"), value: s.penSaved }] : []),
      { key: "passes", label: tr("Dəqiq ötürmə"), value: s.passes, of: s.passesTried },
      { key: "aerials", label: tr("Havada qazanılan top"), value: s.aerials, of: s.aerialsTried },
      { key: "lost", label: tr("Top itkisi"), value: s.lost },
    ];
  const rows = [
    { key: "goals", label: tr("Qol"), value: s.goals },
    { key: "assists", label: tr("Qol ötürməsi"), value: s.assists },
    { key: "onTarget", label: tr("Qapıya zərbə"), value: s.onTarget, of: s.shots },
    { key: "keyPasses", label: tr("Açar ötürmə"), value: s.keyPasses },
    { key: "dribbles", label: tr("Uğurlu driblinq"), value: s.dribbles, of: s.dribblesTried },
    { key: "passes", label: tr("Dəqiq ötürmə"), value: s.passes, of: s.passesTried },
    { key: "tackles", label: tr("Top qapma"), value: s.tackles, of: s.tacklesTried },
    { key: "interceptions", label: tr("Top kəsmə"), value: s.interceptions },
    { key: "lost", label: tr("Top itkisi"), value: s.lost },
  ];
  // Keep what matters for him: a defender's tackles, a forward's shots; no rows of zeros that say nothing.
  const keep = {
    DF: ["goals", "tackles", "interceptions", "passes", "dribbles", "lost"],
    MF: ["goals", "assists", "keyPasses", "passes", "dribbles", "tackles", "lost"],
    FW: ["goals", "assists", "onTarget", "keyPasses", "dribbles", "passes", "lost"],
  }[s.pos] ?? ["goals", "assists", "onTarget", "keyPasses", "passes", "lost"];
  return rows.filter((r) => keep.includes(r.key) && !(r.of === 0 && r.key !== "passes") && !(r.key === "goals" && !r.value && s.pos === "DF"));
}

/** Live numbers for the scoreboard tiles. */
export function teamTotals(sides, events) {
  const count = (side, test) => events.filter((e) => e.side === side && test(e)).length;
  return Object.fromEntries(
    sides.map((side) => [
      side,
      {
        shots: count(side, (e) => ["goal", "save", "post", "miss", "freekick"].includes(e.type) || (e.type === "penalty" && e.ok !== undefined) || (e.type === "offside" && e.goal)),
        onTarget: count(side, (e) => e.type === "goal" || e.type === "save" || (e.type === "penalty" && (e.ok || e.how === "save"))),
        corners: count(side, (e) => e.type === "corner"),
        cards: count(side, (e) => e.type === "yellow" || e.type === "red"),
        goals: count(side, isGoal),
      },
    ]),
  );
}
