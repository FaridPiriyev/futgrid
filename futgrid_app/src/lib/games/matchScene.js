// What the pitch shows at any instant of the match: where the ball and the 22 players are.
// Every commentary line is played out: a pass, a dribble, a cross, a corner, a free kick, a foul
// and its card, a shot and where it ends (the net, the keeper's gloves, the post, the stands,
// a defender's clearance, out of play). Between those moments the side on the ball passes it
// around, and both teams move with the ball as a block. Pure: the same instant always gives the
// same picture (MatchPitch draws it ~60 times a second).
import { LAND_MS, MOMENT_MS } from "./matchView";
import { holdOf, minuteAt } from "./matchSim";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, f) => a + (b - a) * f;
const smooth = (t) => t * t * (3 - 2 * t);

function hashOf(value) {
  let h = 2166136261;
  for (const ch of String(value)) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** A stable small number from an event (same as the commentary's, so words and pictures agree). */
export const vary = (e, n) => (e.minute * 31 + String(e.playerId).length * 7 + String(e.playerId).charCodeAt(0)) % n;
/** How a chance ends, as the commentator says it: 0 cleared, 1 out of play, 2 the keeper has it. */
export const chanceEnd = (e) => vary(e, 3);

/** Point on a path of [t, x, y] at time t (eased between the points). */
function track(points, t) {
  if (t <= points[0][0]) return [points[0][1], points[0][2]];
  for (let i = 1; i < points.length; i++) {
    const [t1, x1, y1] = points[i];
    if (t <= t1) {
      const [t0, x0, y0] = points[i - 1];
      const f = smooth((t - t0) / Math.max(1, t1 - t0));
      return [lerp(x0, x1, f), lerp(y0, y1, f)];
    }
  }
  const last = points[points.length - 1];
  return [last[1], last[2]];
}

/* ---------- The shape of a team ---------- */

const LINE_X = { GK: 5, DF: 21, MF: 36, FW: 50 };
const LINE_RANGE = { GK: [3, 16], DF: [9, 62], MF: [18, 76], FW: [26, 88] };
const TACTIC_X = { attack: 5, balance: 0, defend: -6 };

/** Each player's place in his own team's frame (own goal at x = 0), before the ball moves them. */
function shapeOf(players, tactic) {
  const out = new Map();
  const lines = {};
  for (const p of players) (lines[LINE_X[p.pos] === undefined ? "MF" : p.pos] ??= []).push(p);
  for (const [pos, line] of Object.entries(lines)) {
    const gap = Math.min(22, 78 / Math.max(1, line.length));
    line.forEach((p, i) => {
      const x = LINE_X[pos] + (pos === "GK" ? 0 : TACTIC_X[tactic] ?? 0);
      out.set(p.id, { pos, x, y: 50 + (i - (line.length - 1) / 2) * gap, seed: hashOf(p.id) });
    });
  }
  return out;
}

/* ---------- The moments ---------- */

const LANES = [28, 50, 72];

/**
 * The script of one event in the frame of the side with the ball (it attacks to the right,
 * x = 100 is the goal it attacks). Times in ms from the start of the moment; the result lands
 * at LAND_MS (when the commentator says how it ended).
 * actors: id -> path; carrier: the player who has the ball until `release`.
 */
function scriptOf(e, cast) {
  const L = LAND_MS;
  const M = MOMENT_MS;
  const y = LANES[vary(e, 3)];
  const up = y < 50;
  const wing = up ? 8 : 92;
  const actors = new Map();
  const star = [];
  const s = { ball: null, actors, star, flag: null, card: null, off: null, next: "defend" };
  const mate = (n) => cast.mate(e.playerId, n);
  const keeper = cast.keeper;
  const defender = cast.defender(vary(e, 5));
  const keeperAt = (pts) => keeper && actors.set(keeper, pts);
  const shooter = (pts) => {
    actors.set(e.playerId, pts);
    star.push(e.playerId);
  };

  switch (e.type) {
    case "chance": {
      const end = chanceEnd(e);
      let to;
      if (e.kind === "pass") {
        const rx = mate(1);
        to = [72, up ? y + 8 : y - 8];
        s.ball = [[0, 42, y], [L * 0.3, 52, y], [L * 0.72, to[0], to[1]]];
        shooter([[0, 42, y], [L * 0.3, 52, y], [M, 56, y]]);
        if (rx) {
          actors.set(rx, [[0, 64, to[1]], [L * 0.72, to[0], to[1]], [M, to[0] + 4, to[1]]]);
          star.push(rx);
        }
      } else if (e.kind === "dribble") {
        to = [76, y];
        s.ball = [[0, 48, y], [L * 0.25, 57, y + 7], [L * 0.5, 66, y - 6], [L * 0.72, to[0], to[1]]];
        shooter([[0, 48, y], [L * 0.25, 57, y + 7], [L * 0.5, 66, y - 6], [L * 0.72, to[0], to[1]], [M, 79, y]]);
      } else if (e.kind === "cross") {
        to = [88, 46];
        s.ball = [[0, 70, wing], [L * 0.35, 82, wing], [L * 0.75, to[0], to[1]]];
        shooter([[0, 70, wing], [L * 0.35, 82, wing], [M, 83, up ? 12 : 88]]);
        const head = mate(2);
        if (head) {
          actors.set(head, [[0, 78, 50], [L * 0.75, 87, 47], [M, 86, 47]]);
          star.push(head);
        }
      } else {
        // run: a ball over the top, he sprints after it
        const passer = mate(3);
        to = [83, y];
        s.ball = [[0, 50, y], [L * 0.2, 52, y], [L * 0.75, to[0], to[1]]];
        if (passer) actors.set(passer, [[0, 50, y], [M, 52, y]]);
        shooter([[0, 64, y], [L * 0.75, to[0] - 1, to[1]], [M, 85, y]]);
      }
      if (end === 0) {
        // a defender gets there first and clears it
        const out = [58, clamp(to[1] + (up ? 26 : -26), 10, 90)];
        if (defender) actors.set(defender, [[0, to[0] + 6, to[1] + 6], [L, to[0] + 1, to[1]], [M, to[0] + 2, to[1]]]);
        s.ball.push([L, to[0] + 1, to[1]], [L + 650, out[0], out[1]], [M, out[0] - 3, out[1]]);
        if (defender) star.push(defender);
      } else if (end === 1) {
        // too strong: it runs out of play (over the touchline on a wing, over the goal line in the middle)
        if (to[1] < 40 || to[1] > 60) {
          const side = to[1] < 50 ? -4 : 104;
          s.ball.push([L, to[0] + 6, to[1] < 50 ? 2 : 98], [L + 500, to[0] + 8, side], [M, to[0] + 9, side]);
        } else {
          const gy = to[1] + (vary(e, 2) ? 9 : -9);
          s.ball.push([L, 101.5, gy], [L + 500, 104, gy + (gy < 50 ? -2 : 2)], [M, 104.5, gy]);
        }
      } else {
        // the keeper comes out and gathers it
        const grab = [Math.min(94, to[0] + 6), clamp(to[1], 36, 64)];
        keeperAt([[0, 96, 50], [L, grab[0], grab[1]], [M, grab[0] + 1, grab[1]]]);
        s.ball.push([L, grab[0], grab[1]], [M, grab[0] + 1, grab[1]]);
        if (keeper) star.push(keeper);
      }
      return s;
    }

    case "goal": {
      const gy = 42 + vary(e, 17);
      const helper = e.assistId;
      if (e.how === "header") {
        s.ball = [[0, 76, wing], [L * 0.45, 82, up ? 22 : 78], [L * 0.75, 89, 47], [L, 99, gy]];
        shooter([[0, 80, 52], [L * 0.75, 89, 47], [M, 92, up ? 8 : 92]]);
        if (helper) actors.set(helper, [[0, 74, wing], [L * 0.45, 82, up ? 14 : 86], [M, 86, up ? 16 : 84]]);
      } else if (e.how === "long") {
        s.ball = [[0, 54, y], [L * 0.45, 66, y], [L, 99, gy]];
        shooter([[0, 54, y], [L * 0.45, 66, y], [M, 86, up ? 8 : 92]]);
      } else if (e.how === "solo") {
        s.ball = [[0, 54, y], [L * 0.3, 66, y + 8], [L * 0.6, 79, y - 6], [L * 0.78, 87, 50], [L, 99, gy]];
        shooter([[0, 54, y], [L * 0.3, 66, y + 8], [L * 0.6, 79, y - 6], [L * 0.78, 87, 50], [M, 93, up ? 8 : 92]]);
      } else if (e.how === "tap") {
        s.ball = [[0, 84, 36], [L * 0.35, 90, 60], [L * 0.6, 92, 47], [L, 99, gy]];
        shooter([[0, 86, 52], [L * 0.6, 92, 47], [M, 94, up ? 10 : 90]]);
      } else {
        s.ball = [[0, 58, y], [L * 0.45, 78, y], [L * 0.62, 80, y], [L, 99, gy]];
        shooter([[0, 72, y], [L * 0.62, 80, y], [M, 92, up ? 8 : 92]]);
        if (helper) actors.set(helper, [[0, 58, y], [L * 0.45, 61, y], [M, 70, y]]);
      }
      if (helper && e.how !== "header" && !actors.has(helper)) actors.set(helper, [[0, 64, 100 - y], [M, 76, 100 - y]]);
      if (helper) star.push(helper);
      // the keeper goes the wrong way, or is too late
      keeperAt([[0, 96, 50], [L * 0.8, 96, 50], [L * 1.05, 96, gy + (gy < 50 ? 9 : -9)]]);
      s.ball.push([M, 98.6, gy + 2]);
      s.next = "kickoff";
      return s;
    }

    case "save": {
      const gy = 45 + vary(e, 11);
      s.ball = [[0, 60, y], [L * 0.45, 78, y], [L * 0.6, 80, y], [L, 94, gy]];
      shooter([[0, 70, y], [L * 0.6, 80, y], [M, 82, y]]);
      // he flies to it and holds it
      keeperAt([[0, 96, 50], [L * 0.7, 95.5, 50], [L, 94, gy], [M, 94.5, gy]]);
      s.ball.push([M, 94.5, gy]);
      if (keeper) star.push(keeper);
      return s;
    }

    case "miss": {
      const over = vary(e, 2) === 1;
      const end = over ? [101.5, 46 + vary(e, 9)] : [101.5, up ? 34 : 66];
      s.ball = [[0, 60, y], [L * 0.45, 78, y], [L * 0.6, 80, y], [L, end[0], end[1]], [M, 104, end[1] + (over ? 0 : up ? -6 : 6)]];
      shooter([[0, 70, y], [L * 0.6, 80, y], [M, 81, y]]);
      keeperAt([[0, 96, 50], [L, 96, up ? 44 : 56]]);
      return s;
    }

    case "post": {
      const py = up ? 41 : 59;
      s.ball = [[0, 60, y], [L * 0.45, 78, y], [L * 0.6, 80, y], [L, 98.4, py], [L + 550, 87, up ? 24 : 76], [M, 82, up ? 20 : 80]];
      shooter([[0, 70, y], [L * 0.6, 80, y], [M, 82, y]]);
      keeperAt([[0, 96, 50], [L, 96, py + (up ? 5 : -5)]]);
      if (defender) actors.set(defender, [[0, 88, up ? 30 : 70], [L + 550, 86, up ? 24 : 76], [M, 82, up ? 22 : 78]]);
      return s;
    }

    case "offside": {
      const passer = mate(3);
      if (passer) actors.set(passer, [[0, 52, y], [M, 54, y]]);
      if (e.goal) {
        s.ball = [[0, 52, y], [L * 0.35, 76, y], [L * 0.6, 84, y], [L, 99, 50]];
        shooter([[0, 72, y], [L * 0.6, 84, y], [M, 88, y]]);
        s.ball.push([L + 600, 99, 50], [M, 99, 51]);
        s.next = "free";
      } else {
        s.ball = [[0, 52, y], [L * 0.8, 80, y], [M, 81, y]];
        shooter([[0, 72, y], [L * 0.8, 80, y], [M, 81, y]]);
        s.next = "free";
      }
      s.flag = { x: 78, from: L * 0.75 };
      return s;
    }

    case "corner": {
      const cy = vary(e, 2) ? 1 : 99;
      const land = [88, 44 + vary(e, 12)];
      s.ball = [[0, 99, cy], [L * 0.45, 99, cy], [L * 0.95, land[0], land[1]]];
      shooter([[0, 92, cy < 50 ? 6 : 94], [L * 0.3, 98, cy < 50 ? 2 : 98], [M, 96, cy < 50 ? 4 : 96]]);
      const out = [66, cy < 50 ? 30 : 70];
      if (defender) {
        actors.set(defender, [[0, 90, 50], [L, land[0] + 1, land[1]], [M, land[0], land[1]]]);
        star.push(defender);
      }
      s.ball.push([L, land[0] + 1, land[1]], [L + 700, out[0], out[1]], [M, out[0] - 2, out[1]]);
      s.crowd = true;
      s.entry = 650;
      return s;
    }

    case "freekick": {
      const spot = [70, y];
      s.ball = [[0, spot[0] - 4, spot[1]], [L * 0.25, spot[0], spot[1]], [L * 0.55, spot[0], spot[1]], [L, 101.5, 44 + vary(e, 12)], [M, 104, 50]];
      shooter([[0, spot[0] - 6, spot[1] - 3], [L * 0.55, spot[0] - 1.5, spot[1]], [M, spot[0] + 3, spot[1]]]);
      const wall = cast.wall(3);
      wall.forEach((id, i) => actors.set(id, [[0, 80, spot[1] + (i - 1) * 4], [L * 0.3, 78.5, spot[1] + (i - 1) * 3.2], [M, 79, spot[1] + (i - 1) * 3.2]]));
      if (e.foulerId) {
        actors.set(e.foulerId, [[0, spot[0] - 2, spot[1] + 4], [M, spot[0] + 5, spot[1] + 8]]);
        star.push(e.foulerId);
      }
      keeperAt([[0, 96, 50], [L * 0.6, 96, 47], [L, 96, 46]]);
      s.entry = 560;
      return s;
    }

    case "yellow":
    case "red": {
      // Seen from the side that was fouled: it had the ball; the booked player comes from the other side.
      const spot = [46 + vary(e, 22), y];
      const victim = cast.victim(vary(e, 4));
      s.ball = [[0, spot[0] - 8, spot[1]], [L * 0.4, spot[0], spot[1]], [M, spot[0] + 1, spot[1] + 2]];
      if (victim) actors.set(victim, [[0, spot[0] - 8, spot[1]], [L * 0.4, spot[0], spot[1]], [M, spot[0], spot[1] + 3]]);
      actors.set(e.playerId, [[0, spot[0] + 8, spot[1] + 6], [L * 0.4, spot[0] + 1, spot[1] + 1.5], [L, spot[0] + 2, spot[1] - 2], ...(e.type === "red" ? [[M, spot[0] + 4, up ? -6 : 106]] : [[M, spot[0] + 3, spot[1] - 2]])]);
      star.push(e.playerId);
      s.card = { id: e.playerId, type: e.type, from: L * 0.45 };
      s.next = "free";
      return s;
    }

    default:
      return null;
  }
}

/* ---------- The whole picture ---------- */

const PASS_MS = 1150;
/** After a moment the players walk back into shape over this long. */
const SETTLE_MS = 1100;

/**
 * @param match the match state; `frame` from matchFrame(match, now)
 * @param squads match teams by side; `left` the side shown on the left (it attacks to the right)
 * @returns {{ ball: [x, y], players: [{ id, side, x, y, star, gk }], card, flag, live }}
 */
export function pitchScene({ match, frame, squads, left, now }) {
  const sides = match.sides;
  const right = sides[0] === left ? sides[1] : sides[0];
  const playing = (frame.phase === "first" || frame.phase === "second") && !frame.intro;
  const toAbs = (side, x) => (side === left ? x : 100 - x);
  const otherOf = (side) => (side === sides[0] ? sides[1] : sides[0]);
  const moment = playing ? frame.moment : null;
  const e = moment?.event ?? null;
  const t = moment ? now - moment.at : 0;

  // A player sent off leaves the pitch, but the one being sent off walks off first.
  const gone = new Set(frame.events.filter((x) => x.type === "red" && x !== e).map((x) => x.playerId));
  const roster = Object.fromEntries(sides.map((side) => [side, (squads?.[side]?.players ?? []).filter((p) => !gone.has(p.id))]));
  const shapes = Object.fromEntries(sides.map((side) => [side, shapeOf(roster[side], match.tactics?.[side])]));
  const attackOf = (ev) => (ev.type === "yellow" || ev.type === "red" ? otherOf(ev.side) : ev.side);

  const castFor = (attack) => {
    const defend = otherOf(attack);
    const outfield = (side) => roster[side].filter((p) => p.pos !== "GK");
    // the ones at the back clear it, the ones up front receive it
    const back = { DF: 0, MF: 1, FW: 2 };
    const defenders = outfield(defend).sort((a, b) => (back[a.pos] ?? 1) - (back[b.pos] ?? 1));
    return {
      keeper: roster[defend].find((p) => p.pos === "GK")?.id ?? null,
      mate: (id, n) => {
        const list = outfield(attack)
          .filter((p) => p.id !== id)
          .sort((a, b) => (back[b.pos] ?? 1) - (back[a.pos] ?? 1));
        return list.length ? list[n % Math.min(list.length, 3)].id : null;
      },
      defender: (n) => (defenders.length ? defenders[n % Math.min(defenders.length, defenders.length > 6 ? 4 : 2)].id : null),
      wall: (n) => defenders.slice(0, n).map((p) => p.id),
      victim: (n) => {
        const list = outfield(attack);
        return list.length ? list[n % list.length].id : null;
      },
    };
  };

  // The moment being played, and the one before it (its players walk back from where it left them,
  // even when the next moment has already started).
  const script = e ? scriptOf(e, castFor(attackOf(e))) : null;
  const attack = e ? attackOf(e) : null;
  const lastEvent = frame.events[frame.events.length - 1] ?? null;
  const prev = e ? [...frame.events].reverse().find((x) => x !== e && x.minute < e.minute) ?? null : lastEvent;
  const prevEnd = playing && prev ? minuteAt(match, prev.minute) + holdOf(prev) : (match.startAt ?? 0);
  const before = playing && prev && holdOf(prev) && now - prevEnd < SETTLE_MS ? scriptOf(prev, castFor(attackOf(prev))) : null;
  const beforeAttack = prev ? attackOf(prev) : null;
  const settleF = smooth(clamp((now - prevEnd) / SETTLE_MS, 0, 1));
  // Where the last moment left the ball (in the net after a goal: the restart is from the centre).
  const prevBall = (() => {
    if (!prev || !holdOf(prev)) return [50, 50];
    const end = track(scriptOf(prev, castFor(attackOf(prev))).ball, holdOf(prev));
    return [toAbs(beforeAttack, end[0]), end[1]];
  })();
  const restart = prev && isGoalEvent(prev) ? [50, 50] : prevBall;

  // Who has the ball between moments: the side about to attack, else the side that won it back.
  const nextEvent = playing ? match.events.find((x) => x.minute > (lastEvent?.minute ?? 0) && x !== e && !frame.events.includes(x)) : null;
  const possession = (() => {
    if (e) return attack;
    if (nextEvent && minuteAt(match, nextEvent.minute) - now < 6000) return attackOf(nextEvent);
    if (lastEvent) return otherOf(attackOf(lastEvent));
    return Math.floor(now / 9000) % 2 ? right : left;
  })();

  // The teams move with the ball as a block; between moments they drift back to the middle.
  const calmBlock = (time) => {
    const f = smooth(clamp((time - prevEnd) / 1500, 0, 1));
    return [lerp(prevBall[0], 50, f), lerp(prevBall[1], 50, f)];
  };
  const scriptBall = script
    ? (() => {
        const p = track(script.ball, t);
        return [toAbs(attack, p[0]), p[1]];
      })()
    : null;
  const block = script
    ? (() => {
        const from = calmBlock(moment.at);
        const f = smooth(clamp(t / 650, 0, 1));
        return [lerp(from[0], scriptBall[0], f), lerp(from[1], scriptBall[1], f)];
      })()
    : calmBlock(now);

  const place = (side, s, ballAt) => {
    const own = side === left ? ballAt[0] : 100 - ballAt[0];
    const shift = (own - 50) * 0.32;
    const range = LINE_RANGE[s.pos];
    let x = s.pos === "GK" ? s.x + Math.max(0, shift * 0.15) : clamp(s.x + shift, range[0], range[1]);
    let y = s.y + (ballAt[1] - 50) * (s.pos === "GK" ? 0.12 : 0.18);
    x += Math.sin(now / 900 + (s.seed % 100)) * 0.9;
    y += Math.cos(now / 1100 + (s.seed % 37)) * 1.3;
    return [toAbs(side, x), y];
  };

  // Where the last moment left everybody: its actors where their paths end, its crowd in the box,
  // the rest in shape around where the ball stopped.
  const endOf = (side, p, s) => {
    const path = before.actors.get(p.id);
    if (path) {
      const end = track(path, holdOf(prev));
      return [toAbs(beforeAttack, end[0]), end[1]];
    }
    if (before.crowd && side === beforeAttack && s.pos !== "GK" && s.pos !== "DF")
      return [toAbs(beforeAttack, clamp(s.x + 52, 76, 90)), lerp(s.y, 50, 0.45)];
    return place(side, s, prevBall);
  };

  const players = [];
  const stars = new Set(script?.star ?? []);
  const shaped = new Map();
  for (const side of sides) {
    for (const p of roster[side]) {
      const s = shapes[side].get(p.id);
      let at = place(side, s, block);
      if (before) {
        const end = endOf(side, p, s);
        at = [lerp(end[0], at[0], settleF), lerp(end[1], at[1], settleF)];
      }
      const path = script?.actors.get(p.id);
      if (path) {
        const target = track(path, t);
        const f = smooth(clamp(t / 450, 0, 1));
        at = [lerp(at[0], toAbs(attack, target[0]), f), lerp(at[1], target[1], f)];
      } else if (script?.crowd && side === attack && s.pos !== "GK" && s.pos !== "DF") {
        const f = smooth(clamp(t / 700, 0, 1));
        at = [lerp(at[0], toAbs(attack, clamp(s.x + 52, 76, 90)), f), lerp(at[1], lerp(s.y, 50, 0.45), f)];
      }
      shaped.set(p.id, at);
      players.push({ id: p.id, side, x: clamp(at[0], 1.5, 98.5), y: clamp(at[1], -8, 108), star: stars.has(p.id), gk: p.pos === "GK" });
    }
  }

  // The ball between moments: from where it stopped, player to player of the side that has it.
  const calmBall = (time, side) => {
    const carriers = roster[side].filter((p) => p.pos !== "GK");
    if (!carriers.length) return restart;
    // after a goal the ball is taken back to the centre spot first, then the kick-off
    const lead = prev && isGoalEvent(prev) && holdOf(prev) ? 800 : 0;
    const since = Math.max(0, time - prevEnd);
    if (since < lead) {
      const g = smooth(since / lead);
      return [lerp(prevBall[0], 50, g), lerp(prevBall[1], 50, g)];
    }
    const run = since - lead;
    const k = Math.floor(run / PASS_MS);
    const pick = (i) => carriers[hashOf(`${prevEnd}:${i}`) % carriers.length];
    const feet = (p) => {
      const at = shaped.get(p.id);
      return [at[0] + (side === left ? 1.2 : -1.2), at[1] + 1.5];
    };
    const f = smooth(clamp((run % PASS_MS) / (PASS_MS * 0.55), 0, 1));
    const from = k === 0 ? restart : feet(pick(k - 1));
    const to = feet(pick(k));
    return [lerp(from[0], to[0], f), lerp(from[1], to[1], f)];
  };

  let ball = [50, 50];
  if (script) {
    ball = scriptBall;
    // into the moment from wherever it was, without a jump
    const entry = script.entry ?? 380;
    if (t < entry && playing) {
      const from = calmBall(moment.at, attack);
      const f = smooth(t / entry);
      ball = [lerp(from[0], ball[0], f), lerp(from[1], ball[1], f)];
    }
  } else if (playing) ball = calmBall(now, possession);

  let card = null;
  if (script?.card && t >= script.card.from) {
    const who = players.find((p) => p.id === script.card.id);
    if (who) card = { type: script.card.type, x: who.x, y: who.y };
  }
  const flag = script?.flag && t >= script.flag.from ? { x: toAbs(attack, script.flag.x) } : null;
  return { ball, players, card, flag, live: Boolean(script), attack };
}

const isGoalEvent = (ev) => ev.type === "goal" || (ev.type === "penalty" && ev.ok === true);
