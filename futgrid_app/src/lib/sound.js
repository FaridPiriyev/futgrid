// Synthesized sound effects (Web Audio) — no audio files to download.
// Everything goes through one master bus with a compressor, so effects are loud enough to
// notice on a phone speaker without clipping when several play at once.
// Muted state is remembered per device; components re-render via useSoundEnabled().
import { useEffect, useRef, useState } from "react";

const KEY = "fg-sound";
let ctx = null;
let master = null;
let noiseBuffer = null;
let enabled = (() => {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
})();
const listeners = new Set();

export const soundEnabled = () => enabled;

export function setSoundEnabled(value) {
  enabled = Boolean(value);
  try {
    localStorage.setItem(KEY, enabled ? "on" : "off");
  } catch {
    // private mode
  }
  listeners.forEach((fn) => fn(enabled));
  if (enabled) play("correct");
}

export function useSoundEnabled() {
  const [value, setValue] = useState(enabled);
  useEffect(() => {
    listeners.add(setValue);
    return () => listeners.delete(setValue);
  }, []);
  return value;
}

function audio() {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!ctx) {
    ctx = new Ctx();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 8;
    comp.ratio.value = 4;
    comp.attack.value = 0.003;
    comp.release.value = 0.2;
    master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(comp).connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function noise(ac) {
  if (noiseBuffer) return noiseBuffer;
  noiseBuffer = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return noiseBuffer;
}

/** Envelope: quick attack, exponential decay. */
function env(ac, t0, { attack = 0.006, dur, gain, hold = 0 }) {
  const amp = ac.createGain();
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(gain, t0 + attack);
  if (hold) amp.gain.setValueAtTime(gain, t0 + attack + hold);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + hold + dur);
  return amp;
}

function tone(ac, { freq, to = freq, start = 0, dur = 0.12, type = "sine", gain = 0.2, attack, hold, filter, vibrato, detune = 0 }) {
  const t0 = ac.currentTime + start;
  const osc = ac.createOscillator();
  osc.type = type;
  osc.detune.value = detune;
  osc.frequency.setValueAtTime(freq, t0);
  if (to !== freq) osc.frequency.exponentialRampToValueAtTime(to, t0 + (hold ?? 0) + dur);
  if (vibrato) {
    const lfo = ac.createOscillator();
    const depth = ac.createGain();
    lfo.frequency.value = vibrato.rate;
    depth.gain.value = vibrato.depth;
    lfo.connect(depth).connect(osc.frequency);
    lfo.start(t0);
    lfo.stop(t0 + (hold ?? 0) + dur + 0.05);
  }
  const amp = env(ac, t0, { attack, dur, gain, hold });
  let node = osc;
  if (filter) {
    const f = ac.createBiquadFilter();
    f.type = filter.type ?? "lowpass";
    f.frequency.value = filter.freq;
    f.Q.value = filter.q ?? 0.7;
    node = node.connect(f);
  }
  node.connect(amp).connect(master);
  osc.start(t0);
  osc.stop(t0 + (attack ?? 0.006) + (hold ?? 0) + dur + 0.05);
}

function hiss(ac, { start = 0, dur = 0.2, gain = 0.15, type = "bandpass", freq = 1200, to = freq, q = 1, attack = 0.01, hold = 0 }) {
  const t0 = ac.currentTime + start;
  const src = ac.createBufferSource();
  src.buffer = noise(ac);
  src.loop = true;
  const f = ac.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(freq, t0);
  if (to !== freq) f.frequency.exponentialRampToValueAtTime(to, t0 + hold + dur);
  const amp = env(ac, t0, { attack, dur, gain, hold });
  src.connect(f).connect(amp).connect(master);
  src.start(t0);
  src.stop(t0 + attack + hold + dur + 0.05);
}

const chord = (ac, freqs, opts) => freqs.forEach((freq) => tone(ac, { ...opts, freq }));

const SOUNDS = {
  /** Soft UI click. */
  tap: (ac) => {
    tone(ac, { freq: 1500, to: 1000, dur: 0.05, type: "triangle", gain: 0.4, attack: 0.002 });
    hiss(ac, { dur: 0.03, gain: 0.25, type: "highpass", freq: 3000, attack: 0.002 });
  },
  pop: (ac) => {
    tone(ac, { freq: 480, to: 1100, dur: 0.1, type: "triangle", gain: 0.55, attack: 0.003 });
  },
  /** Right answer: two bright bell notes with a sparkle on top. */
  correct: (ac) => {
    tone(ac, { freq: 880, dur: 0.16, type: "triangle", gain: 0.24 });
    tone(ac, { freq: 1320, start: 0.085, dur: 0.32, type: "triangle", gain: 0.26 });
    tone(ac, { freq: 2640, start: 0.085, dur: 0.25, type: "sine", gain: 0.06 });
    hiss(ac, { start: 0.08, dur: 0.18, gain: 0.03, type: "highpass", freq: 6000 });
  },
  /** Wrong answer: short game-show buzzer. */
  wrong: (ac) => {
    tone(ac, { freq: 146, dur: 0.12, hold: 0.16, type: "square", gain: 0.11, filter: { freq: 900 } });
    tone(ac, { freq: 155, dur: 0.12, hold: 0.16, type: "sawtooth", gain: 0.08, filter: { freq: 900 } });
    tone(ac, { freq: 90, to: 50, dur: 0.18, type: "sine", gain: 0.25 });
  },
  /** Your turn. */
  turn: (ac) => {
    tone(ac, { freq: 740, dur: 0.1, type: "sine", gain: 0.2 });
    tone(ac, { freq: 988, start: 0.1, dur: 0.18, type: "sine", gain: 0.22 });
  },
  /** Clock tick for the last seconds. */
  tick: (ac) => {
    tone(ac, { freq: 1800, to: 1200, dur: 0.05, type: "triangle", gain: 0.45, attack: 0.001 });
    hiss(ac, { dur: 0.03, gain: 0.35, type: "bandpass", freq: 2500, q: 2, attack: 0.001 });
  },
  tickUrgent: (ac) => {
    tone(ac, { freq: 2300, to: 1600, dur: 0.07, type: "triangle", gain: 0.55, attack: 0.001 });
    tone(ac, { freq: 1150, dur: 0.08, type: "sine", gain: 0.35, attack: 0.001 });
    hiss(ac, { dur: 0.03, gain: 0.3, type: "bandpass", freq: 3000, q: 2, attack: 0.001 });
  },
  /** Referee whistle: a match or round starts. */
  whistle: (ac) => {
    tone(ac, { freq: 2850, dur: 0.12, hold: 0.32, type: "sine", gain: 0.13, vibrato: { rate: 32, depth: 110 } });
    tone(ac, { freq: 2860, dur: 0.12, hold: 0.32, type: "triangle", gain: 0.05, vibrato: { rate: 29, depth: 90 } });
    hiss(ac, { dur: 0.12, hold: 0.32, gain: 0.06, type: "bandpass", freq: 2900, q: 4 });
  },
  /** Card flip / photo reveal. */
  reveal: (ac) => {
    hiss(ac, { dur: 0.22, gain: 0.7, type: "bandpass", freq: 500, to: 3500, q: 0.9, attack: 0.03 });
    tone(ac, { freq: 300, to: 650, dur: 0.14, type: "triangle", gain: 0.2 });
  },
  /** Several right in a row. */
  streak: (ac) => {
    [660, 880, 1100, 1320].forEach((freq, i) => tone(ac, { freq, start: i * 0.06, dur: 0.14, type: "triangle", gain: 0.2 }));
  },
  /** Bid in the auction: coins. */
  coin: (ac) => {
    tone(ac, { freq: 1975, dur: 0.12, type: "sine", gain: 0.16 });
    tone(ac, { freq: 2637, dur: 0.18, type: "sine", gain: 0.12 });
    tone(ac, { freq: 2637, start: 0.07, dur: 0.22, type: "sine", gain: 0.12 });
    tone(ac, { freq: 3520, start: 0.07, dur: 0.18, type: "sine", gain: 0.08 });
  },
  /** Sold: auctioneer's gavel. */
  gavel: (ac) => {
    tone(ac, { freq: 160, to: 55, dur: 0.16, type: "sine", gain: 0.45 });
    hiss(ac, { dur: 0.07, gain: 0.25, type: "lowpass", freq: 1800 });
    tone(ac, { freq: 150, to: 55, start: 0.16, dur: 0.14, type: "sine", gain: 0.3 });
    hiss(ac, { start: 0.16, dur: 0.05, gain: 0.15, type: "lowpass", freq: 1600 });
  },
  /** Won: brass fanfare over a stadium cheer. */
  win: (ac) => {
    const brass = { type: "sawtooth", gain: 0.09, filter: { freq: 2200 }, attack: 0.02 };
    [523, 659, 784].forEach((freq, i) => tone(ac, { ...brass, freq, start: i * 0.11, dur: 0.14 }));
    chord(ac, [523, 659, 784, 1047], { ...brass, start: 0.34, dur: 0.6, hold: 0.25, gain: 0.07 });
    hiss(ac, { start: 0.1, attack: 0.35, hold: 0.5, dur: 0.9, gain: 0.12, type: "bandpass", freq: 1100, q: 0.6 });
  },
  /** Lost: sad trombone. */
  lose: (ac) => {
    const bone = { type: "sawtooth", gain: 0.2, filter: { freq: 1000 }, attack: 0.03 };
    tone(ac, { ...bone, freq: 392, to: 380, dur: 0.24 });
    tone(ac, { ...bone, freq: 370, to: 358, start: 0.28, dur: 0.24 });
    tone(ac, { ...bone, freq: 349, to: 338, start: 0.56, dur: 0.24 });
    tone(ac, { ...bone, freq: 330, to: 300, start: 0.84, hold: 0.2, dur: 0.45, vibrato: { rate: 6, depth: 9 } });
  },
  /** A game ended (score, not win/lose): short cheer and chord. */
  finish: (ac) => {
    chord(ac, [523, 659, 784], { type: "triangle", gain: 0.12, dur: 0.6, hold: 0.1 });
    tone(ac, { freq: 1047, start: 0.12, dur: 0.5, type: "triangle", gain: 0.12 });
    hiss(ac, { attack: 0.2, hold: 0.25, dur: 0.6, gain: 0.08, type: "bandpass", freq: 1200, q: 0.6 });
  },
  /** Goal: the ball hits the net and the stand erupts. */
  goal: (ac) => {
    hiss(ac, { dur: 0.16, gain: 0.35, type: "highpass", freq: 2600 });
    hiss(ac, { start: 0.04, attack: 0.16, hold: 0.7, dur: 1.1, gain: 0.26, type: "bandpass", freq: 900, to: 1300, q: 0.5 });
    chord(ac, [392, 523, 659], { type: "sawtooth", gain: 0.06, filter: { freq: 1800 }, attack: 0.03, start: 0.06, hold: 0.25, dur: 0.5 });
  },
  /** A near miss: the stand groans. */
  ooh: (ac) => {
    hiss(ac, { attack: 0.14, hold: 0.1, dur: 0.5, gain: 0.12, type: "bandpass", freq: 900, to: 380, q: 0.8 });
  },
  achievement: (ac) => {
    [784, 988, 1175, 1568, 2093].forEach((freq, i) => tone(ac, { freq, start: i * 0.07, dur: 0.3, type: "triangle", gain: 0.15 }));
    hiss(ac, { start: 0.25, dur: 0.4, gain: 0.04, type: "highpass", freq: 7000 });
  },
};

/**
 * Plays one of: tap, pop, correct, wrong, turn, tick, tickUrgent, whistle, reveal, streak,
 * coin, gavel, win, lose, finish, goal, ooh, achievement. Silent when muted.
 */
export function play(name) {
  if (!enabled) return;
  try {
    const ac = audio();
    if (ac && SOUNDS[name]) SOUNDS[name](ac);
  } catch {
    // audio is optional
  }
}

/**
 * Plays the sound a game message calls for and returns the message, so it can wrap a
 * setter: setMessage(cue({ bad: true, text })). Understands the shapes the games use:
 * { bad }, { ok }, { type: "ok" | "correct" | "wrong" | "bad" | ... }.
 */
export function cue(message) {
  if (!message || typeof message !== "object") return message;
  const type = message.type ?? message.tone;
  if (message.bad === true || message.ok === false || type === "wrong" || type === "bad" || type === "error")
    play("wrong");
  else if (message.bad === false || message.ok === true || type === "ok" || type === "correct" || type === "good")
    play("correct");
  return message;
}

/**
 * Clock ticks for the last seconds of a countdown: call with the whole seconds left.
 * Ticks once per second from `from` down to 1, sharper for the last three.
 */
export function useCountdownTicks(secondsLeft, active = true, from = 5) {
  const last = useRef(null);
  useEffect(() => {
    const s = Math.ceil(Number(secondsLeft));
    if (!active || !Number.isFinite(s) || s < 1 || s > from || last.current === s) {
      if (!active || s > from) last.current = null;
      return;
    }
    last.current = s;
    play(s <= 3 ? "tickUrgent" : "tick");
  }, [secondsLeft, active, from, last]);
}
