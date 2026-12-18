import { play } from "../../../lib/sound";
import { useEffect, useMemo, useState } from "react";
import { Bot, Check, HelpCircle, RotateCcw, Sparkles, X } from "lucide-react";
import { GUESS_SHARE, applyAnswer, botPool, leader, mismatches, nextQuestion } from "../../../lib/games/sualBot";
import PlayerSearch from "../common/PlayerSearch";
import NextGames from "../common/NextGames";
import { BTN_PRIMARY, FONT, SWEEP_WHITE } from "../common/ui";
import { AnswerBoard, RevealCard } from "./SualParts";

import { tr } from "../../../i18n";

const THINK_MS = 700;

/** 20 sual the other way round: you think of a player, the bot asks and guesses. */
export default function SualBot({ data, settings }) {
  const max = settings.maxQuestions;
  const [game, setGame] = useState(0);
  const start = useMemo(() => botPool(data, settings.era), [data, settings.era, game]); // eslint-disable-line react-hooks/exhaustive-deps
  const [candidates, setCandidates] = useState(start);
  const [items, setItems] = useState([]);
  const [phase, setPhase] = useState("ready"); // ready | think | ask | guess | botWon | youWon
  const [question, setQuestion] = useState(null);
  const [guess, setGuess] = useState(null);
  const [secret, setSecret] = useState(null);

  const used = items.length;
  const left = max - used;

  // The bot thinks a moment, then asks or guesses.
  useEffect(() => {
    if (phase !== "think") return;
    const t = setTimeout(() => {
      const best = leader(candidates);
      const asked = new Set(items.map((it) => it.id));
      const q = left > 1 ? nextQuestion(data, candidates, asked) : null;
      if (!best) {
        setPhase("youWon");
        play("win");
        return;
      }
      if (!q || best.share >= GUESS_SHARE || left <= 1) {
        setGuess(best.player);
        setPhase("guess");
        play("pop");
        return;
      }
      setQuestion(q);
      setPhase("ask");
      play("tap");
    }, THINK_MS);
    return () => clearTimeout(t);
  }, [phase, candidates, items, left, data]);

  const answer = (value) => {
    if (phase !== "ask" || !question) return;
    setItems((list) => [...list, { id: question.id, text: question.text, answer: value, kind: "q", question }]);
    setCandidates((list) => applyAnswer(data, list, question, value));
    setQuestion(null);
    setPhase("think");
  };

  const judge = (right) => {
    if (phase !== "guess" || !guess) return;
    setItems((list) => [...list, { id: `g-${guess.id}`, text: tr("{name}?", { name: guess.name }), answer: right, kind: "guess" }]);
    if (right) {
      setSecret(guess);
      setPhase("botWon");
      play("lose");
      return;
    }
    const rest = candidates.filter((c) => c.p.id !== guess.id);
    setCandidates(rest);
    setGuess(null);
    if (used + 1 >= max || !rest.length) {
      setPhase("youWon");
      play("win");
    } else setPhase("think");
  };

  const restart = () => {
    setGame((g) => g + 1);
    setItems([]);
    setQuestion(null);
    setGuess(null);
    setSecret(null);
    setPhase("ready");
  };
  useEffect(() => setCandidates(start), [start]);

  const errors = secret && phase === "youWon" ? mismatches(data, secret, items) : [];
  const live = candidates.length;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-start">
        <section className="rounded-2xl border border-edge bg-surface p-4 md:p-5">
          <div className="flex items-center gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-accent text-white">
              <Bot className="h-7 w-7" />
            </span>
            <div className="min-w-0 flex-1">
              <p className={`${FONT} text-lg font-black uppercase leading-tight text-ink md:text-xl`}>{tr("Bot tapır")}</p>
              <p className={`${FONT} text-sm text-muted`}>
                {phase === "ready"
                  ? tr("Bir futbolçu fikirləş, bot {n} sualda tapmağa çalışacaq.", { n: max })
                  : tr("{n} sual qalıb · {k} namizəd", { n: Math.max(0, left), k: live })}
              </p>
            </div>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-line/10">
            <span className={`block h-full rounded-full bg-accent transition-[width] duration-500`} style={{ width: `${(Math.max(0, left) / max) * 100}%` }} />
          </div>

          {phase === "ready" ? (
            <div className="mt-5 animate-[sqIn_0.35s_ease-out_both]">
              <p className={`${FONT} text-base text-ink-soft md:text-lg`}>
                {tr("Tanınmış futbolçulardan birini fikirləş, amma adını heç yerə yazma. Bot sual verəcək, sən “Hə”, “Yox” və ya “Bilmirəm” deyəcəksən.")}
              </p>
              <button type="button" onClick={() => setPhase("think")} className={`mt-5 ${BTN_PRIMARY}`}>
                <span aria-hidden="true" className={SWEEP_WHITE} />
                <Sparkles className="h-4 w-4" />
                {tr("Fikirləşdim, başla")}
              </button>
            </div>
          ) : null}

          {phase === "think" ? (
            <div className="mt-6 flex items-center gap-3 animate-[sqIn_0.25s_ease-out_both]" aria-live="polite">
              <span className="flex gap-1">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="h-2.5 w-2.5 rounded-full bg-accent animate-[sqPulse_0.9s_ease-in-out_infinite]" style={{ animationDelay: `${i * 150}ms` }} />
                ))}
              </span>
              <span className={`${FONT} text-sm font-bold text-muted`}>{tr("Bot düşünür…")}</span>
            </div>
          ) : null}

          {phase === "ask" && question ? (
            <div key={question.id} className="mt-5 animate-[sqIn_0.3s_ease-out_both]">
              <p className={`${FONT} text-[11px] font-black uppercase tracking-[0.2em] text-faint`}>{tr("Sual {n}", { n: used + 1 })}</p>
              <p className={`mt-1 rounded-2xl rounded-tl-sm bg-accent/12 px-4 py-3 ${FONT} text-xl font-bold leading-snug text-ink md:text-2xl`}>
                {question.text}
              </p>
              <div className="mt-4 grid grid-cols-3 gap-2">
                <button type="button" onClick={() => answer(true)} className={`inline-flex h-12 items-center justify-center gap-1.5 rounded-xl bg-good/90 ${FONT} text-base font-bold uppercase text-white transition-[filter] hover:brightness-110`}>
                  <Check className="h-4 w-4" />
                  {tr("Hə")}
                </button>
                <button type="button" onClick={() => answer(false)} className={`inline-flex h-12 items-center justify-center gap-1.5 rounded-xl bg-bad/90 ${FONT} text-base font-bold uppercase text-white transition-[filter] hover:brightness-110`}>
                  <X className="h-4 w-4" />
                  {tr("Yox")}
                </button>
                <button type="button" onClick={() => answer(null)} className={`inline-flex h-12 items-center justify-center gap-1.5 rounded-xl border-2 border-line/15 ${FONT} text-sm font-bold uppercase text-muted transition-colors hover:border-line/30 hover:text-ink`}>
                  <HelpCircle className="h-4 w-4" />
                  {tr("Bilmirəm")}
                </button>
              </div>
            </div>
          ) : null}

          {phase === "guess" && guess ? (
            <div className="mt-5 animate-[sqIn_0.35s_ease-out_both]">
              <p className={`${FONT} text-[11px] font-black uppercase tracking-[0.2em] text-faint`}>{tr("Botun təxmini")}</p>
              <p className={`mt-1 ${FONT} text-xl font-bold text-ink md:text-2xl`}>{tr("Fikirləşdiyin futbolçu budur?")}</p>
              <div className="mt-3">
                <RevealCard data={data} player={guess} tone="border-accent" />
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button type="button" onClick={() => judge(true)} className={`inline-flex h-12 items-center justify-center gap-1.5 rounded-xl bg-good/90 ${FONT} text-base font-bold uppercase text-white hover:brightness-110`}>
                  <Check className="h-4 w-4" />
                  {tr("Bəli, tapdı")}
                </button>
                <button type="button" onClick={() => judge(false)} className={`inline-flex h-12 items-center justify-center gap-1.5 rounded-xl bg-bad/90 ${FONT} text-base font-bold uppercase text-white hover:brightness-110`}>
                  <X className="h-4 w-4" />
                  {tr("Xeyr")}
                </button>
              </div>
            </div>
          ) : null}

          {phase === "botWon" || phase === "youWon" ? (
            <div className="mt-5 animate-[sqIn_0.35s_ease-out_both]">
              <p className={`${FONT} text-2xl font-black uppercase leading-tight md:text-3xl ${phase === "youWon" ? "text-good" : "text-bad"}`}>
                {phase === "botWon" ? tr("Bot {n} sualda tapdı!", { n: used }) : tr("Botu məğlub etdin!")}
              </p>
              {phase === "botWon" && secret ? (
                <div className="mt-3">
                  <RevealCard data={data} player={secret} tone="border-bad" />
                </div>
              ) : null}
              {phase === "youWon" ? (
                <div className="mt-3">
                  <p className={`mb-1.5 ${FONT} text-sm text-muted`}>{tr("Kimi fikirləşmişdin? Botun harada yanıldığını göstərək.")}</p>
                  {secret ? (
                    <>
                      <RevealCard data={data} player={secret} tone="border-good" />
                      <p className={`mt-3 ${FONT} text-sm text-muted`}>
                        {errors.length
                          ? tr("Bu cavablar bazamızla üst-üstə düşmür: {list}", { list: errors.map((e) => e.text).join(" · ") })
                          : tr("Cavabların bazamızla düz gəlir — bot sadəcə tapa bilmədi.")}
                      </p>
                    </>
                  ) : (
                    <PlayerSearch data={data} onSelect={setSecret} placeholder={tr("Futbolçunun adı...")} />
                  )}
                </div>
              ) : null}
              <div className="mt-5 flex flex-wrap gap-3">
                <button type="button" onClick={restart} className={BTN_PRIMARY}>
                  <span aria-hidden="true" className={SWEEP_WHITE} />
                  <RotateCcw className="h-4 w-4" />
                  {tr("Yenidən")}
                </button>
              </div>
              <NextGames className="mt-6 border-t border-line/10 pt-5" />
            </div>
          ) : null}
        </section>

        <div className="lg:sticky lg:top-24">
          <AnswerBoard
            title={tr("Botun sualları")}
            items={items}
            used={used}
            max={max}
            empty={tr("Bot hələ sual verməyib.")}
          />
        </div>
      </div>
    </div>
  );
}

