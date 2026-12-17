import { useState } from "react";
import { EyeOff, RotateCcw, Trophy } from "lucide-react";
import { accuracyOf, drawClubs, hexOf } from "../../../lib/games/reng";
import { play } from "../../../lib/sound";
import { useInView } from "../../../lib/games/useInView";
import { SIDES } from "../ortaq/settings";
import { BTN_PRIMARY, FONT, SWEEP_WHITE } from "../common/ui";
import { Board, ColorMap, ConfirmButton, LogoCard, MAP_SIZE, NextButton, VersusReveal } from "./RengParts";
import { Clock, useRoundTimer } from "./RengSolo";

import { tr } from "../../../i18n";

export const RINGS = { A: "border-[#4d82ff]", B: "border-yellow" };

export function Scoreline({ names, scores, active, avatars = {} }) {
  return (
    <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 md:gap-4">
      {["A", "B"].map((side) => (
        <div
          key={side}
          className={`flex min-w-0 items-center gap-2 rounded-xl border-2 bg-surface px-2.5 py-2 md:px-4 md:py-2.5 ${side === "B" ? "order-3 flex-row-reverse text-right" : ""} ${
            active === side ? SIDES[side].border : "border-edge"
          }`}
        >
          {avatars[side] ?? (
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${SIDES[side].solid} ${FONT} text-sm font-black`}>
              {(names[side][0] ?? "?").toUpperCase()}
            </span>
          )}
          <span className={`min-w-0 truncate ${FONT} text-sm font-black uppercase text-ink md:text-lg`}>{names[side]}</span>
        </div>
      ))}
      <span className={`order-2 ${FONT} text-3xl font-black tabular-nums text-ink md:text-4xl`}>
        {scores.A}
        <span className="mx-1 text-faint">:</span>
        {scores.B}
      </span>
    </div>
  );
}

/** One device: the players recolour the same logo in turn, the second doesn't see the first colour. */
export default function RengDuo({ data, settings, names }) {
  const [clubs, setClubs] = useState(() => drawClubs(data, settings.level, settings.rounds));
  const [index, setIndex] = useState(0);
  const [picks, setPicks] = useState({});
  const [turn, setTurn] = useState("A");
  const [pick, setPick] = useState(null);
  const [scores, setScores] = useState({ A: 0, B: 0 });
  const [totals, setTotals] = useState({ A: 0, B: 0 });
  const [phase, setPhase] = useState("ready");
  const [result, setResult] = useState(null);
  const [loaded, setLoaded] = useState(false);

  const board = useInView(`${index}-${turn}-${phase}`);

  const club = clubs[index];
  const hex = hexOf(club.id);

  const confirm = () => {
    if (phase !== "play") return;
    const next = { ...picks, [turn]: pick };
    setPicks(next);
    setPick(null);
    if (Object.keys(next).length < 2) {
      play("tap");
      setTurn(turn === "A" ? "B" : "A");
      setPhase("ready");
      return;
    }
    const accuracy = { A: accuracyOf(next.A, hex), B: accuracyOf(next.B, hex) };
    const winner = accuracy.A === accuracy.B ? null : accuracy.A > accuracy.B ? "A" : "B";
    if (winner) setScores((s) => ({ ...s, [winner]: s[winner] + 1 }));
    setTotals((s) => ({ A: s.A + accuracy.A, B: s.B + accuracy.B }));
    setResult({ accuracy, winner });
    play("reveal");
    setPhase("reveal");
  };
  const left = useRoundTimer(settings.time, phase === "play" && loaded, `${index}-${turn}`, confirm);

  const startRound = (i) => {
    setIndex(i);
    setPicks({});
    setPick(null);
    setResult(null);
    setLoaded(false);
    setTurn(i % 2 ? "B" : "A");
    setPhase("ready");
  };
  const next = () => {
    if (index + 1 < clubs.length) startRound(index + 1);
    else {
      play("win");
      setPhase("done");
    }
  };
  const restart = () => {
    setClubs(drawClubs(data, settings.level, settings.rounds));
    setScores({ A: 0, B: 0 });
    setTotals({ A: 0, B: 0 });
    startRound(0);
  };

  if (phase === "done") {
    const by = scores.A !== scores.B ? scores : totals;
    const winner = Math.abs(by.A - by.B) < 0.05 ? null : by.A > by.B ? "A" : "B";
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-edge bg-surface p-6 text-center animate-[rgIn_0.35s_ease-out_both]">
        <Trophy className={`mx-auto h-12 w-12 ${winner ? SIDES[winner].text : "text-muted"}`} />
        <p className={`mt-3 ${FONT} text-3xl font-black uppercase md:text-4xl ${winner ? SIDES[winner].text : "text-ink"}`}>
          {winner ? tr("{name} qalib gəldi!", { name: names[winner] }) : tr("Bərabərlik!")}
        </p>
        <p className={`mt-2 ${FONT} text-5xl font-black tabular-nums text-ink`}>
          {scores.A} : {scores.B}
        </p>
        <p className={`mt-2 ${FONT} text-sm text-muted`}>
          {tr("Orta uyğunluq: {a}% – {b}%", { a: Math.round(totals.A / clubs.length), b: Math.round(totals.B / clubs.length) })}
        </p>
        <button type="button" onClick={restart} className={`${BTN_PRIMARY} mt-5`}>
          <span aria-hidden="true" className={SWEEP_WHITE} />
          <RotateCcw className="h-4 w-4" />
          {tr("Yenidən oyna")}
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      <Scoreline names={names} scores={scores} active={phase === "reveal" ? result?.winner : turn} />
      <p className={`mb-3 text-center ${FONT} text-xs font-bold uppercase tracking-[0.2em] text-accent`}>
        {tr("Loqo {n}/{total}", { n: index + 1, total: clubs.length })}
      </p>
      <Board boardRef={board}>
        {phase === "reveal" ? (
          <VersusReveal
            club={club}
            hex={hex}
            winner={result.winner}
            players={["A", "B"].map((side) => ({ key: side, name: names[side], pick: picks[side], accuracy: result.accuracy[side], ring: RINGS[side] }))}
            footer={
              <NextButton onClick={next} autoFocus>
                {index + 1 < clubs.length ? tr("Növbəti loqo") : tr("Nəticəyə bax")}
              </NextButton>
            }
          />
        ) : (
          <div className="relative grid grid-cols-1 gap-3 sm:gap-4 md:h-[25rem] md:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)]">
            <LogoCard
              key={club.id}
              club={club}
              hex={hex}
              pick={pick}
              onReady={() => setLoaded(true)}
              onBroken={() => setClubs((list) => list.map((c, i) => (i === index ? drawClubs(data, settings.level, 1)[0] : c)))}
            />
            <div className="flex min-h-0 flex-col gap-3">
              <div className="flex min-h-8 items-center justify-between gap-3 px-1">
                <p className={`min-w-0 truncate ${FONT} text-base font-bold text-white`}>{tr("{name} seçir", { name: names[turn] })}</p>
                <Clock left={left} />
              </div>
              <ColorMap value={pick} onChange={setPick} disabled={phase !== "play"} className={MAP_SIZE} />
              <ConfirmButton onClick={confirm} disabled={!pick || phase !== "play"} />
            </div>
            {phase === "ready" ? (
              <div className="absolute inset-0 grid place-items-center rounded-2xl bg-[#0a0c10]/85 p-4 text-center backdrop-blur-sm animate-[rgIn_0.25s_ease-out]">
                <div>
                  <EyeOff className="mx-auto h-9 w-9 text-white/60" />
                  <p className={`mt-3 ${FONT} text-2xl font-bold text-white sm:text-3xl`}>{tr("Növbə: {name}", { name: names[turn] })}</p>
                  <p className={`mx-auto mt-1 max-w-xs ${FONT} text-sm text-white/60`}>{tr("Rəqib baxmasın. Rənglər ikiniz də seçəndən sonra açılır.")}</p>
                  <button
                    type="button"
                    onClick={() => setPhase("play")}
                    autoFocus
                    className={`mt-5 inline-flex h-12 items-center rounded-xl bg-white px-8 ${FONT} text-base font-bold text-[#0b0d12] hover:bg-[#e8ebf2]`}
                  >
                    {tr("Hazıram")}
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </Board>
    </div>
  );
}
