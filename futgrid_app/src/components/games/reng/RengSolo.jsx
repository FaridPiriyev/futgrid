import { useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw, Settings2, Share2, Timer, Trophy } from "lucide-react";
import { accuracyOf, drawClubs, finalPraise, hexOf, loadLogo, readBest, starsOf, writeBest } from "../../../lib/games/reng";
import { play, useCountdownTicks } from "../../../lib/sound";
import { useInView } from "../../../lib/games/useInView";
import NextGames from "../common/NextGames";
import { FONT } from "../common/ui";
import { Board, ColorMap, ConfirmButton, LogoCard, MAP_SIZE, Reveal, RoundGrid, Stars } from "./RengParts";

import { tr } from "../../../i18n";

const BTN = `inline-flex h-12 items-center justify-center gap-2 rounded-xl px-5 ${FONT} text-base font-bold transition-colors duration-200`;

/** Seconds left of a round; null when there is no limit. */
export function useRoundTimer(limit, running, key, onEnd) {
  const [left, setLeft] = useState(limit);
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => setLeft(limit), [limit, key]);
  useEffect(() => {
    if (!limit || !running) return undefined;
    if (left <= 0) {
      end.current();
      return undefined;
    }
    const t = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [limit, running, left]);
  useCountdownTicks(left, Boolean(limit) && running);
  return limit ? left : null;
}

export function Clock({ left }) {
  if (left == null) return null;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 ${FONT} text-sm font-bold tabular-nums ${
        left <= 5 ? "bg-[#ff4d4f]/20 text-[#ff8587]" : "bg-white/10 text-white"
      }`}
    >
      <Timer className="h-4 w-4" />
      {left}
    </span>
  );
}

function Final({ rounds, data, best, record, onAgain, onSettings }) {
  const [copied, setCopied] = useState(false);
  const total = rounds.reduce((s, r) => s + r.accuracy, 0);
  const average = total / rounds.length;
  const score = Math.round(total);
  const top = rounds.reduce((a, b) => (b.accuracy > a.accuracy ? b : a));
  const share = async () => {
    const tiles = rounds.map((r) => ["⬛", "🟧", "🟨", "🟩"][starsOf(r.accuracy)]).join("");
    const text = `FutGrid · ${tr("Rəngi tap")}: ${score}/${rounds.length * 100}\n${tiles}\nhttps://futgrid.az/oyunlar/rengi-tap`;
    try {
      if (navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }
    } catch {
      // share sheet closed
    }
  };
  return (
    <div className="mx-auto max-w-2xl">
      <Board>
        <div className="p-2 sm:p-4">
          <Stars count={starsOf(average)} className="h-8 w-8" />
          <p className={`mt-2 ${FONT} text-7xl font-bold leading-none text-white sm:text-8xl`}>
            {score}
            <span className="text-3xl text-white/45 sm:text-4xl">/{rounds.length * 100}</span>
          </p>
          <p className={`mt-2 ${FONT} text-xl font-bold text-white`}>{finalPraise(average)}</p>
          <p className={`mt-3 inline-flex items-center gap-2 rounded-full px-3 py-1.5 ${FONT} text-sm font-bold ${record ? "bg-yellow/15 text-yellow" : "bg-white/8 text-white/70"}`}>
            <Trophy className="h-4 w-4" />
            {record ? tr("Yeni rekord!") : tr("Rekord: {n}", { n: best })}
          </p>
          <div className="mt-5">
            <RoundGrid rounds={rounds} data={data} />
          </div>
          <p className={`mt-3 ${FONT} text-sm text-white/55`}>
            {tr("Ən dəqiq rəngin: {club}, {n}%", { club: data.clubsById.get(top.clubId)?.name, n: Math.round(top.accuracy) })}
          </p>
          <div className="mt-5 grid gap-2.5 sm:grid-cols-[1fr_auto_auto]">
            <button type="button" onClick={onAgain} className={`${BTN} bg-white text-[#0b0d12] hover:bg-[#e8ebf2]`}>
              <RotateCcw className="h-4.5 w-4.5" />
              {tr("Yenidən oyna")}
            </button>
            <button type="button" onClick={() => void share()} className={`${BTN} bg-white/10 text-white hover:bg-white/20`}>
              <Share2 className="h-4.5 w-4.5" />
              {copied ? tr("Kopyalandı") : tr("Paylaş")}
            </button>
            <button type="button" onClick={onSettings} className={`${BTN} bg-white/10 text-white hover:bg-white/20`}>
              <Settings2 className="h-4.5 w-4.5" />
              {tr("Parametrlər")}
            </button>
          </div>
        </div>
      </Board>
      <NextGames className="mt-6" />
    </div>
  );
}

export default function RengSolo({ data, settings, onSettings }) {
  const bestKey = `${settings.level}-${settings.time}-${settings.rounds}`;
  const [clubs, setClubs] = useState(() => drawClubs(data, settings.level, settings.rounds));
  const [index, setIndex] = useState(0);
  const [pick, setPick] = useState(null);
  const [rounds, setRounds] = useState([]);
  const [phase, setPhase] = useState("play");
  const [ready, setReady] = useState(false);
  const [best, setBest] = useState(() => readBest(bestKey));
  const [record, setRecord] = useState(false);

  const club = clubs[index];
  const hex = hexOf(club.id);
  const playing = phase === "play";

  const board = useInView(`${index}-${phase}`);

  // The next logo is decoded ahead, so it appears at once.
  const following = clubs[index + 1];
  useEffect(() => {
    if (following) loadLogo(following.logo_url, hexOf(following.id)).catch(() => {});
  }, [following]);

  const confirm = () => {
    if (!playing || !ready) return;
    const accuracy = accuracyOf(pick, hex);
    play(accuracy >= 88 ? "streak" : accuracy >= 50 ? "correct" : "wrong");
    setRounds((list) => [...list, { clubId: club.id, hex, pick, accuracy }]);
    setPhase("reveal");
  };
  const left = useRoundTimer(settings.time, playing && ready, index, confirm);

  const next = () => {
    if (index + 1 < clubs.length) {
      play("tap");
      setIndex(index + 1);
      setPick(null);
      setReady(false);
      setPhase("play");
      return;
    }
    const score = Math.round(rounds.reduce((s, r) => s + r.accuracy, 0));
    if (score > best) {
      writeBest(bestKey, score);
      setBest(score);
      setRecord(true);
    }
    play("finish");
    setPhase("done");
  };

  const restart = () => {
    setClubs(drawClubs(data, settings.level, settings.rounds));
    setIndex(0);
    setPick(null);
    setRounds([]);
    setReady(false);
    setRecord(false);
    setPhase("play");
  };

  const enter = useRef(null);
  enter.current = playing && pick ? confirm : null;
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Enter" || e.target.closest?.("button, a, input")) return;
      enter.current?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const score = useMemo(() => Math.round(rounds.reduce((s, r) => s + r.accuracy, 0)), [rounds]);
  if (phase === "done")
    return <Final rounds={rounds} data={data} best={best} record={record} onAgain={restart} onSettings={onSettings} />;

  const last = rounds[rounds.length - 1];
  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className={`${FONT} text-sm font-bold uppercase tracking-wide text-ink`}>
          {tr("Loqo {n}/{total}", { n: index + 1, total: clubs.length })}
        </p>
        <p className={`${FONT} text-sm font-bold text-muted`}>
          {tr("Xal: {n}", { n: score })}
          {best > 0 ? <span className="ml-2 text-gold-hi">{tr("Rekord: {n}", { n: best })}</span> : null}
        </p>
      </div>
      <Board boardRef={board}>
        {playing ? (
          <div className="grid grid-cols-1 gap-3 sm:gap-4 md:h-[25rem] md:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)]">
            <LogoCard
              key={club.id}
              club={club}
              hex={hex}
              pick={pick}
              onReady={() => setReady(true)}
              onBroken={() => setClubs((list) => list.map((c, i) => (i === index ? drawClubs(data, settings.level, 1)[0] : c)))}
            />
            <div className="flex min-h-0 flex-col gap-3">
              <div className="flex min-h-8 items-center justify-between gap-3 px-1">
                <p className={`${FONT} text-base font-bold text-white`}>{tr("Loqonun əsl rəngini tap")}</p>
                <Clock left={left} />
              </div>
              <ColorMap value={pick} onChange={setPick} className={MAP_SIZE} />
              <ConfirmButton onClick={confirm} disabled={!pick || !ready} />
            </div>
          </div>
        ) : (
          <Reveal
            club={club}
            hex={hex}
            pick={last.pick}
            accuracy={last.accuracy}
            onNext={next}
            nextLabel={index + 1 < clubs.length ? tr("Növbəti loqo") : tr("Nəticəyə bax")}
          />
        )}
      </Board>
      <p className={`mt-3 text-center ${FONT} text-xs text-faint`}>
        {tr("Barmağını xəritədə gəzdir: soldan sağa rəng, yuxarıdan aşağı tünddən açığa dəyişir.")}
      </p>
    </div>
  );
}
