// The match after the auction (and Ultimate 11's match against a legendary side): two squads
// play 90 minutes, minute by minute: attacks, shots, saves, corners, free kicks, offsides,
// cards and penalties. At a penalty the game stops: the kicker's side picks a corner, the
// other side the keeper's dive. Level after 90 minutes: a shoot-out, kick by kick the same way.
//
// Pure on purpose: packages/game-core/src/games/match.ts is the server's copy (online duels are
// played there) and packages/game-core/test/parity.test.ts checks that both agree.

export const TACTICS = ["attack", "balance", "defend"];
/** Where a penalty goes, seen from behind the kicker: left, centre, right. */
export const DIRS = ["L", "C", "R"];
export const SIM = {
  introMs: 3000,
  /** the 45 minutes of a half without the moments on the pitch */
  runMs: 12000,
  /** the clock stands still this long while an event is played on the pitch */
  momentMs: 3000,
  breakMs: 12000,
  /** time to choose a corner (kicker) or a dive (keeper) */
  spotMs: 8000,
  /** the kick on screen after both have chosen */
  showMs: 3200,
  endMs: 2200,
  goals: 1.45,
  edge: 0.23,
};

const SCORE_BASE = { FW: 1, MF: 0.62, DF: 0.22, GK: 0 };
const ASSIST_BASE = { FW: 0.8, MF: 1, DF: 0.5, GK: 0.05 };
const CARD_BASE = { FW: 0.5, MF: 1, DF: 1.2, GK: 0.12 };
const RATE = { FW: [0.35, 0.16], MF: [0.11, 0.13], DF: [0.05, 0.05], GK: [0, 0] };
const ATTACK_SHAPE = { FW: 1, MF: 0.6, DF: 0.2, GK: 0 };
const DEFENCE_SHAPE = { FW: 0.1, MF: 0.5, DF: 1, GK: 1.4 };
/** [own goals, goals conceded] */
const TACTIC = { attack: [1.3, 1.25], balance: [1, 1], defend: [0.72, 0.68] };
/** Chance per minute that the attacking side does one of these (after the goal chance). */
const BAND = { shot: 0.028, offside: 0.01, corner: 0.024, freekick: 0.016, card: 0.011, chance: 0.05 };
const GOAL_HOW = ["shot", "header", "long", "solo", "tap"];
const GOAL_HOW_WEIGHT = [0.45, 0.2, 0.12, 0.13, 0.1];
const CHANCE_KIND = ["pass", "dribble", "cross", "run"];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** One player as the match sees him: his real career numbers decide who scores and who gets booked. */
export function matchPlayer(player, rating) {
  const pos = SCORE_BASE[player?.position] === undefined ? "MF" : player.position;
  const career = player?.stats?.career;
  const games = career?.appearances ?? 0;
  const rate = (value, fallback, max) => (games >= 20 ? clamp((value ?? 0) / games, 0, max) : fallback);
  const goals = rate(career?.goals, RATE[pos][0], 1.1);
  const assists = rate(career?.assists, RATE[pos][1], 0.6);
  const cards = rate(career?.yellow_cards, 0.14, 0.4);
  return {
    id: player?.id ?? 0,
    pos,
    rating,
    score: SCORE_BASE[pos] * (0.3 + goals * 1.6) * (rating / 85) ** 3,
    assist: ASSIST_BASE[pos] * (0.25 + assists * 2.5),
    card: CARD_BASE[pos] * (0.4 + cards * 3),
  };
}

/** @param total the squad strength (auction: ratings + chemistry); power is per player */
export function matchTeam(players, total) {
  return { players, power: total / Math.max(1, players.length) };
}

const sum = (list, of) => list.reduce((s, item) => s + of(item), 0);

function pickBy(list, weight, random) {
  const total = sum(list, weight);
  if (!list.length) return null;
  if (total <= 0) return list[Math.floor(random() * list.length)];
  let r = random() * total;
  for (const item of list) {
    r -= weight(item);
    if (r < 0) return item;
  }
  return list[list.length - 1];
}

function pickIndex(weights, random) {
  let r = random() * sum(weights, (w) => w);
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r < 0) return i;
  }
  return weights.length - 1;
}

/** Expected goals over 90 minutes for `team` against `rival`. */
export function expectedGoals(team, rival, tactic = "balance", rivalTactic = "balance") {
  const attack = (sum(team.players, (p) => ATTACK_SHAPE[p.pos]) / 2.8) ** 0.5;
  const keeper = rival.players.some((p) => p.pos === "GK") ? 1 : 1.2;
  const leak = clamp((Math.max(0.3, sum(rival.players, (p) => DEFENCE_SHAPE[p.pos])) / 3.1) ** -0.5 * keeper, 0.6, 2);
  const edge = Math.exp(SIM.edge * clamp(team.power - rival.power, -6, 6));
  return clamp(SIM.goals * attack * leak * edge * TACTIC[tactic][0] * TACTIC[rivalTactic][1], 0.15, 5.5);
}

const otherOf = (sides, side) => (side === sides[0] ? sides[1] : sides[0]);
const sentOff = (events) => new Set(events.filter((e) => e.type === "red").map((e) => e.playerId));

/**
 * Plays one half. `sides` are the two keys of `teams`; `events` are those already played (the
 * first half, or this half up to `from`), so bookings and red cards carry over. `from`: the first
 * minute to play (a tactic changed during the half). Returns only the new events, at most one per
 * minute. A penalty comes back undecided (no `ok`): the players take it.
 */
export function playHalf({ sides, teams, tactics, half, events = [], from }, random) {
  const out = [];
  const all = () => [...events, ...out];
  const first = from ?? (half === 1 ? 1 : 46);
  const last = half === 1 ? 45 : 90;
  for (let minute = first; minute <= last; minute++) {
    const order = random() < 0.5 ? sides : [sides[1], sides[0]];
    for (const side of order) {
      const other = otherOf(sides, side);
      const off = sentOff(all());
      const team = { ...teams[side], players: teams[side].players.filter((p) => !off.has(p.id)) };
      const rivals = teams[other].players.filter((p) => !off.has(p.id));
      const reds = teams[side].players.length - team.players.length;
      const rivalReds = teams[other].players.length - rivals.length;
      const goal =
        (expectedGoals(teams[side], teams[other], tactics[side], tactics[other]) / 90) * 0.72 ** reds * 1.25 ** rivalReds;
      const r = random();
      const field = team.players.filter((p) => p.pos !== "GK");
      const shooters = field.length ? field : team.players;
      if (!shooters.length) continue;
      const keeper = rivals.find((p) => p.pos === "GK") ?? null;
      const rivalField = rivals.filter((p) => p.pos !== "GK");
      const push = (type, playerId, extra = {}) => out.push({ minute, side, type, playerId, assistId: null, ...extra });

      let band = goal;
      if (r < band) {
        if (random() < 0.09) {
          const taker = pickBy(shooters, (p) => p.score + 0.01, random);
          const fouler = pickBy(rivalField.length ? rivalField : rivals, (p) => p.card, random);
          push("penalty", taker.id, { foulerId: fouler?.id ?? null });
          break;
        }
        const scorer = pickBy(shooters, (p) => p.score + 0.01, random);
        const helper =
          random() < 0.72 ? pickBy(team.players.filter((p) => p.id !== scorer.id), (p) => p.assist, random) : null;
        const how = GOAL_HOW[pickIndex(GOAL_HOW_WEIGHT, random)];
        push("goal", scorer.id, { assistId: helper?.id ?? null, how: how === "header" && !helper ? "shot" : how });
        break;
      }
      band += BAND.shot;
      if (r < band) {
        const shooter = pickBy(shooters, (p) => p.score + 0.05, random);
        const saved = Boolean(keeper) && random() < 0.55;
        if (saved) push("save", shooter.id, { assistId: keeper.id });
        else push(random() < 0.22 ? "post" : "miss", shooter.id);
        break;
      }
      band += BAND.offside;
      if (r < band) {
        const runner = pickBy(shooters, (p) => p.score + 0.05, random);
        push("offside", runner.id, { goal: random() < 0.35 });
        break;
      }
      band += BAND.corner;
      if (r < band) {
        const taker = pickBy(field.length ? field : team.players, (p) => p.assist + 0.05, random);
        push("corner", taker.id);
        break;
      }
      band += BAND.freekick;
      if (r < band) {
        const taker = pickBy(shooters, (p) => p.score + p.assist, random);
        const fouler = pickBy(rivals, (p) => p.card, random);
        push("freekick", taker.id, { foulerId: fouler?.id ?? null });
        break;
      }
      band += BAND.card;
      if (r < band && team.players.length > 3) {
        const booked = pickBy(team.players, (p) => p.card, random);
        const before = all().some((e) => e.type === "yellow" && e.playerId === booked.id);
        // A second booking is rare: most of the time the referee only talks to him.
        if (before && random() > 0.35) break;
        const red = before || random() < 0.03;
        push(red ? "red" : "yellow", booked.id, red && before ? { second: true } : {});
        break;
      }
      band += BAND.chance;
      if (r < band) {
        const player = pickBy(field.length ? field : team.players, (p) => p.assist + p.score * 0.5 + 0.05, random);
        push("chance", player.id, { kind: CHANCE_KIND[Math.floor(random() * CHANCE_KIND.length)] });
        break;
      }
    }
  }
  return out;
}

export const isGoal = (event) => event.type === "goal" || (event.type === "penalty" && event.ok === true);
/** A penalty given but not taken yet. */
export const isPending = (event) => event.type === "penalty" && event.ok === undefined;

export function scoreOf(sides, events) {
  return Object.fromEntries(sides.map((side) => [side, events.filter((e) => e.side === side && isGoal(e)).length]));
}

/* ---------- Penalties ---------- */

/** What a bot (or a player who did not choose in time) does. */
export function botDirection(random) {
  const r = random();
  return r < 0.4 ? "L" : r < 0.6 ? "C" : "R";
}

/**
 * The kick. The keeper guessed the corner: mostly saved. He went the other way: mostly a goal,
 * but a corner aimed too fine can hit the post or go wide. A better kicker or keeper shifts it a little.
 * @returns {{ ok: boolean, how: "goal" | "save" | "post" | "wide" }}
 */
export function penaltyResult({ shot, dive, taker, keeper }, random) {
  const skill = clamp(((taker?.rating ?? 80) - (keeper?.rating ?? 72)) * 0.006, -0.1, 0.1);
  const r = random();
  if (shot === dive) {
    const save = ((shot === "C" ? 0.85 : 0.7) - skill) * (keeper ? 1 : 0.5);
    return r < save ? { ok: false, how: "save" } : { ok: true, how: "goal" };
  }
  const off = Math.max(0.01, (shot === "C" ? 0.03 : 0.09) - skill / 2);
  if (r < off) return { ok: false, how: r < off / 2 ? "post" : "wide" };
  return { ok: true, how: "goal" };
}

const findPlayer = (teams, side, id) => teams[side]?.players.find((p) => p.id === id) ?? null;

function keeperOf(teams, side, events) {
  const off = sentOff(events);
  return teams[side].players.find((p) => p.pos === "GK" && !off.has(p.id)) ?? null;
}

function shootScore(sides, kicks) {
  return Object.fromEntries(sides.map((side) => [side, kicks.filter((k) => k.side === side && k.ok).length]));
}

/** Five each, early end when one side can no longer catch up, then one by one until somebody misses. */
export function shootoutOver(sides, kicks) {
  const [a, b] = sides;
  const taken = (s) => kicks.filter((k) => k.side === s).length;
  const made = shootScore(sides, kicks);
  const ta = taken(a);
  const tb = taken(b);
  if (ta <= 5 && tb <= 5) {
    const left = (t) => Math.max(0, 5 - t);
    if (made[a] > made[b] + left(tb) || made[b] > made[a] + left(ta)) return true;
  }
  return (ta === tb && ta >= 5 && made[a] !== made[b]) || kicks.length >= 400;
}

/* ---------- The match, step by step ---------- */
// One state for the local match (LocalMatch) and the online one (the server): it moves on by
// the clock (matchDeadline/stepMatch) and by the players' penalty choices (pickSpot).

const inHalf = (event, half) => (half === 1 ? event.minute <= 45 : event.minute > 45);

/**
 * How long the clock stands still on an event: it is played out on the pitch meanwhile, so the
 * moments never overlap (a penalty has its own screen and does not stop the clock).
 */
export const holdOf = (e) => (e.type === "penalty" ? 0 : SIM.momentMs);

/** The length of a half: 45 minutes of play and every moment of it on the pitch. */
export function halfLength(events, half) {
  let ms = SIM.runMs;
  for (const e of events) if (inHalf(e, half)) ms += holdOf(e);
  return ms;
}

/** When `minute` comes up on the clock of the half being played (after the moments before it). */
export function minuteAt(match, minute) {
  let held = 0;
  for (const e of match.events) if (e.minute < minute && inHalf(e, match.half)) held += holdOf(e);
  return match.startAt + ((minute - (match.half === 1 ? 0 : 45)) / 45) * SIM.runMs + held;
}

/** The minute on the scoreboard. */
export function matchMinute(match, now) {
  if (match.phase === "first" || match.phase === "second") {
    const base = match.half === 1 ? 0 : 45;
    let minute = base;
    for (let m = base + 1; m <= base + 45 && minuteAt(match, m) <= now; m++) minute = m;
    return minute;
  }
  if (match.phase === "spot") return match.events[match.spot.index]?.minute ?? 0;
  if (match.phase === "break") return 45;
  return 90;
}

export function startMatch({ sides, teams, tactics, now }, random) {
  const even = tactics ?? Object.fromEntries(sides.map((side) => [side, "balance"]));
  const startAt = now + SIM.introMs;
  const match = {
    sides: [...sides],
    phase: "first",
    half: 1,
    startAt,
    endsAt: 0,
    paused: 0,
    events: playHalf({ sides, teams, tactics: even, half: 1 }, random),
    tactics: even,
    spot: null,
    shootout: null,
  };
  return { ...match, endsAt: startAt + halfLength(match.events, 1) };
}

/**
 * A side changes its tactic while the ball is rolling: what has been played stays, the rest of
 * the half is played again with the new tactic. At half-time or a penalty the tactic only waits.
 */
export function changeTactic(match, side, tactic, { teams, now }, random) {
  if (!TACTICS.includes(tactic) || !match.sides.includes(side) || match.tactics[side] === tactic) return match;
  const tactics = { ...match.tactics, [side]: tactic };
  if (match.phase !== "first" && match.phase !== "second") return { ...match, tactics };
  const minute = matchMinute(match, now);
  const last = match.half === 1 ? 45 : 90;
  if (minute >= last) return { ...match, tactics };
  const kept = match.events.filter((e) => e.minute <= minute || !inHalf(e, match.half));
  const rest = playHalf({ sides: match.sides, teams, tactics, half: match.half, events: kept, from: minute + 1 }, random);
  const events = [...kept, ...rest];
  return { ...match, tactics, events, endsAt: match.startAt + halfLength(events, match.half) };
}

/** The break is over: the second half is played with these tactics. */
export function secondHalf(match, { teams, tactics, now }, random) {
  const events = [
    ...match.events,
    ...playHalf({ sides: match.sides, teams, tactics, half: 2, events: match.events }, random),
  ];
  const startAt = now + 600;
  return { ...match, tactics, events, phase: "second", half: 2, startAt, endsAt: startAt + halfLength(events, 2), paused: 0 };
}

function openGameSpot(match, index, { teams, now }) {
  const event = match.events[index];
  const before = match.events.filter((e) => e.minute <= event.minute);
  const keeper = keeperOf(teams, otherOf(match.sides, event.side), before);
  return {
    ...match,
    phase: "spot",
    paused: minuteAt(match, event.minute) - match.startAt,
    spot: {
      kind: "game",
      index,
      side: event.side,
      takerId: event.playerId,
      keeperId: keeper?.id ?? null,
      picks: {},
      until: now + SIM.spotMs,
      result: null,
      showUntil: 0,
    },
  };
}

function openKick(match, { teams, now }) {
  const shootout = match.shootout;
  const n = shootout.kicks.length;
  const side = match.sides[n % 2];
  const takers = shootout.order[side];
  const keeper = keeperOf(teams, otherOf(match.sides, side), match.events);
  return {
    ...match,
    phase: "pens",
    spot: {
      kind: "shootout",
      index: n,
      side,
      takerId: takers[Math.floor(n / 2) % takers.length],
      keeperId: keeper?.id ?? null,
      picks: {},
      until: now + SIM.spotMs,
      result: null,
      showUntil: 0,
    },
  };
}

function startShootout(match, { teams, now }) {
  const off = sentOff(match.events);
  const order = Object.fromEntries(
    match.sides.map((side) => {
      const fit = teams[side].players.filter((p) => !off.has(p.id));
      const list = (fit.length ? fit : teams[side].players).slice().sort((a, b) => b.score - a.score || b.rating - a.rating);
      return [side, list.map((p) => p.id)];
    }),
  );
  const shootout = { order, kicks: [], score: shootScore(match.sides, []), done: false };
  return openKick({ ...match, shootout }, { teams, now });
}

function resolveSpot(match, { teams, now }, random) {
  const spot = match.spot;
  const shot = spot.picks.shot ?? botDirection(random);
  const dive = spot.picks.dive ?? botDirection(random);
  const outcome = penaltyResult(
    {
      shot,
      dive,
      taker: findPlayer(teams, spot.side, spot.takerId),
      keeper: findPlayer(teams, otherOf(match.sides, spot.side), spot.keeperId),
    },
    random,
  );
  return {
    ...match,
    spot: { ...spot, picks: { shot, dive }, result: { shot, dive, ok: outcome.ok, how: outcome.how }, showUntil: now + SIM.showMs },
  };
}

function closeSpot(match, { teams, now }) {
  const { spot } = match;
  if (spot.kind === "game") {
    const events = match.events.map((e, i) =>
      i === spot.index
        ? { ...e, keeperId: spot.keeperId, shot: spot.result.shot, dive: spot.result.dive, ok: spot.result.ok, how: spot.result.how }
        : e,
    );
    const startAt = now - match.paused;
    return {
      ...match,
      events,
      phase: match.half === 1 ? "first" : "second",
      startAt,
      endsAt: startAt + halfLength(events, match.half),
      paused: 0,
      spot: null,
    };
  }
  const kick = {
    side: spot.side,
    playerId: spot.takerId,
    keeperId: spot.keeperId,
    shot: spot.result.shot,
    dive: spot.result.dive,
    ok: spot.result.ok,
    how: spot.result.how,
  };
  const kicks = [...match.shootout.kicks, kick];
  const shootout = { ...match.shootout, kicks, score: shootScore(match.sides, kicks) };
  if (shootoutOver(match.sides, kicks))
    return { ...match, shootout: { ...shootout, done: true }, spot: null, phase: "end", startAt: now, endsAt: now + SIM.endMs };
  return openKick({ ...match, shootout }, { teams, now });
}

/** The next moment the match moves on by itself (the local timer, the server's deadline). */
export function matchDeadline(match) {
  if (match.phase === "first" || match.phase === "second") {
    const next = match.events.find((e) => isPending(e) && inHalf(e, match.half));
    return next ? Math.min(match.endsAt, minuteAt(match, next.minute)) : match.endsAt;
  }
  if ((match.phase === "spot" || match.phase === "pens") && match.spot)
    return match.spot.result ? match.spot.showUntil : match.spot.until;
  return match.endsAt;
}

/**
 * What happens at `now` without anybody's input; one step at a time (call again while
 * `matchDeadline` has passed). `tactics` are used when the break ends.
 */
export function stepMatch(match, { teams, now, tactics }, random) {
  if (match.phase === "first" || match.phase === "second") {
    const index = match.events.findIndex((e) => isPending(e) && inHalf(e, match.half));
    if (index >= 0 && minuteAt(match, match.events[index].minute) <= now) return openGameSpot(match, index, { teams, now });
    if (now < match.endsAt) return match;
    if (match.half === 1) return { ...match, phase: "break", startAt: now, endsAt: now + SIM.breakMs };
    const score = scoreOf(match.sides, match.events);
    if (score[match.sides[0]] === score[match.sides[1]]) return startShootout(match, { teams, now });
    return { ...match, phase: "end", startAt: now, endsAt: now + SIM.endMs };
  }
  if (match.phase === "break") {
    if (now < match.endsAt) return match;
    return secondHalf(match, { teams, tactics: tactics ?? match.tactics, now }, random);
  }
  if (match.phase === "spot" || match.phase === "pens") {
    if (!match.spot.result) return now < match.spot.until ? match : resolveSpot(match, { teams, now }, random);
    return now < match.spot.showUntil ? match : closeSpot(match, { teams, now });
  }
  if (match.phase === "end") return now < match.endsAt ? match : { ...match, phase: "over" };
  return match;
}

/** The role a side plays at the penalty on the spot: "shot" (kicker) or "dive" (keeper). */
export function spotRole(match, side) {
  if (!match.spot || !match.sides.includes(side)) return null;
  return side === match.spot.side ? "shot" : "dive";
}

/** A side chooses: the kicker's side a corner, the other side the keeper's dive. Both chosen: the kick. */
export function pickSpot(match, side, dir, { teams, now }, random) {
  const role = spotRole(match, side);
  if (!role || match.spot.result || !DIRS.includes(dir) || match.spot.picks[role]) return match;
  const next = { ...match, spot: { ...match.spot, picks: { ...match.spot.picks, [role]: dir } } };
  return next.spot.picks.shot && next.spot.picks.dive ? resolveSpot(next, { teams, now }, random) : next;
}

/** Penalties of a pre-played match taken at random (simulations and tests). */
export function settlePenalties({ sides, teams, events }, random) {
  return events.map((e, i) => {
    if (!isPending(e)) return e;
    const keeper = keeperOf(teams, otherOf(sides, e.side), events.slice(0, i + 1));
    const shot = botDirection(random);
    const dive = botDirection(random);
    const outcome = penaltyResult({ shot, dive, taker: findPlayer(teams, e.side, e.playerId), keeper }, random);
    return { ...e, keeperId: keeper?.id ?? null, shot, dive, ok: outcome.ok, how: outcome.how };
  });
}

/** A whole shoot-out with random choices (simulations and tests). */
export function playShootout({ sides, teams, events = [] }, random) {
  let match = startShootout({ sides: [...sides], events, phase: "second" }, { teams, now: 0 });
  while (match.phase === "pens") match = closeSpot(resolveSpot(match, { teams, now: 0 }, random), { teams, now: 0 });
  return match.shootout;
}

/** Winner's key; after a shoot-out the shoot-out decides. */
export function matchWinner(sides, events, shootout) {
  const score = scoreOf(sides, events);
  const by = score[sides[0]] !== score[sides[1]] ? score : shootout?.score;
  if (!by || by[sides[0]] === by[sides[1]]) return null;
  return by[sides[0]] > by[sides[1]] ? sides[0] : sides[1];
}

/** What a bot does at half-time. */
export function botTactic(diff, random) {
  if (diff < 0) return random() < 0.8 ? "attack" : "balance";
  if (diff > 1) return random() < 0.6 ? "defend" : "balance";
  if (diff > 0) return random() < 0.4 ? "defend" : "balance";
  return random() < 0.35 ? "attack" : "balance";
}
