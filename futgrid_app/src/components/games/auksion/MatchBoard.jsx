import { useEffect, useId, useRef, useState } from "react";
import { Bot, Check, Hand, Scale, Shield, Swords, Wind } from "lucide-react";
import { matchFrame } from "../../../lib/games/matchView";
import { useInView } from "../../../lib/games/useInView";
import { play, useCountdownTicks } from "../../../lib/sound";
import PlayerAvatar from "../common/PlayerAvatar";
import { FONT } from "../common/ui";
import { shortName } from "./AuctionParts";

import { tr } from "../../../i18n";

export const MATCH_KEYFRAMES = `
@keyframes mtRow { from { opacity: 0; transform: translateY(-14px); } to { opacity: 1; transform: none; } }
@keyframes mtScore { 0% { transform: scale(1); } 35% { transform: scale(1.5); } 100% { transform: scale(1); } }
@keyframes mtGoal { 0% { opacity: 0; transform: scale(.6); } 14% { opacity: 1; transform: scale(1.06); } 22% { transform: scale(1); } 82% { opacity: 1; transform: scale(1); } 100% { opacity: 0; transform: scale(1.04); } }
@keyframes mtPulse { 0%,100% { opacity: 1; } 50% { opacity: .45; } }
`;

const DIGITS = "font-['Tektur',sans-serif]";
const CREST = "M30 2 56 9v27c0 16-13 25-26 30C17 61 4 52 4 36V9Z";
const FILL = { A: "#2b5dff", B: "#f5b83d" };

/** "Oyunçu 1" and "Oyunçu 2" would both be an "O": unnamed players get their number. */
const mark = (name) => (/\s\d$/.test(String(name)) ? String(name).slice(-1) : (String(name)[0] ?? "?").toUpperCase());

/** The team's crest is the player's own profile photo. */
export function Crest({ side, name, avatar, bot = false, className = "h-16 w-14" }) {
  const id = useId();
  const [broken, setBroken] = useState(false);
  const photo = avatar && !broken;
  return (
    <span className={`relative block shrink-0 ${className}`}>
      <svg viewBox="0 0 60 68" className="h-full w-full drop-shadow-[0_4px_8px_rgba(0,0,0,.45)]" aria-hidden="true">
        <defs>
          <clipPath id={`${id}c`}>
            <path d={CREST} />
          </clipPath>
          <linearGradient id={`${id}g`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff2c2" />
            <stop offset=".45" stopColor="#e2ad3c" />
            <stop offset="1" stopColor="#8a5a12" />
          </linearGradient>
        </defs>
        <path d={CREST} fill={bot ? "#1a2336" : FILL[side]} />
        {photo ? (
          <image
            href={avatar}
            x="2"
            y="0"
            width="56"
            height="68"
            preserveAspectRatio="xMidYMid slice"
            clipPath={`url(#${id}c)`}
            onError={() => setBroken(true)}
          />
        ) : null}
        <path d={CREST} fill="none" stroke={`url(#${id}g)`} strokeWidth="4" strokeLinejoin="round" />
      </svg>
      {!photo ? (
        <span className={`absolute inset-x-0 top-[44%] grid -translate-y-1/2 place-items-center ${FONT} text-2xl font-black ${side === "B" && !bot ? "text-[#1c1300]" : "text-white"}`}>
          {bot ? <Bot className="h-1/2 w-1/2 min-h-6 min-w-6" /> : mark(name)}
        </span>
      ) : null}
    </span>
  );
}

function Ball({ className = "h-4.5 w-4.5 sm:h-5 sm:w-5" }) {
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" fill="#fff" stroke="#10151f" strokeWidth="1.4" />
      <path d="m12 7.3 4.3 3.1-1.6 5H9.3l-1.6-5Z" fill="#10151f" />
      <path d="M12 7.3V2M16.3 10.4l5-1.8M14.7 15.4l3.2 4.3M9.3 15.4l-3.2 4.3M7.7 10.4l-5-1.8" stroke="#10151f" strokeWidth="1.4" />
    </svg>
  );
}

function EventIcon({ type }) {
  if (type === "goal") return <Ball />;
  if (type === "penalty")
    return (
      <span className="relative">
        <Ball />
        <span className={`absolute -bottom-1 -right-1.5 grid h-3.5 w-3.5 place-items-center rounded-full bg-[#10151f] ${FONT} text-[9px] font-black leading-none text-white`}>P</span>
      </span>
    );
  if (type === "yellow" || type === "red")
    return <span className={`block h-5 w-3.5 shrink-0 rounded-[2px] shadow ${type === "red" ? "bg-[#e5322d]" : "bg-[#ffd52e]"}`} />;
  return type === "save" ? <Hand className="h-4.5 w-4.5 shrink-0 sm:h-5 sm:w-5 text-white/85" /> : <Wind className="h-4.5 w-4.5 shrink-0 sm:h-5 sm:w-5 text-white/70" />;
}

const note = (e, data) => {
  const second = e.assistId ? shortName(data.playersById.get(e.assistId)?.name ?? "") : "";
  return {
    goal: second ? tr("ötürmə: {name}", { name: second }) : "",
    penalty: tr("penaltidən"),
    save: tr("{name} qurtardı", { name: second }),
    miss: tr("zərbə yan keçdi"),
    yellow: tr("sarı vərəqə"),
    red: tr("qırmızı vərəqə"),
  }[e.type];
};

function EventRow({ e, data, left }) {
  const player = data.playersById.get(e.playerId);
  const goal = e.type === "goal" || e.type === "penalty";
  return (
    <li className="relative grid list-none grid-cols-2 animate-[mtRow_0.4s_ease-out_both]">
      <div
        className={`flex min-w-0 items-center gap-1 py-1.5 sm:gap-2.5 ${
          left ? "col-start-1 flex-row-reverse pr-1.5 text-right sm:pr-2" : "col-start-2 pl-1.5 sm:pl-2"
        }`}
      >
        <span
          className={`grid h-7 w-8 shrink-0 place-items-center rounded-[5px] ${DIGITS} text-xs font-bold text-[#10151f] shadow sm:h-9 sm:w-11 sm:text-base ${
            goal ? "bg-[#a6f04a]" : "bg-[#dfe5ec]"
          }`}
        >
          {e.minute}'
        </span>
        <EventIcon type={e.type} />
        <PlayerAvatar player={player} className="h-7 w-7 border-white/30 sm:h-9 sm:w-9" textClass="text-xs" />
        <span className="min-w-0">
          <span className={`block truncate ${FONT} font-bold leading-tight text-white [text-shadow:0_1px_3px_rgb(0_0_0/.6)] ${goal ? "text-base sm:text-xl" : "text-sm sm:text-lg"}`}>
            {/* A phone has room for the surname only. */}
            <span className="sm:hidden">{shortName(player?.name ?? "").replace(/^\S\.\s*/, "")}</span>
            <span className="hidden sm:inline">{shortName(player?.name ?? "")}</span>
          </span>
          <span className={`line-clamp-2 ${FONT} text-[11px] leading-tight text-white/70 sm:line-clamp-1 sm:text-xs`}>{note(e, data)}</span>
        </span>
      </div>
    </li>
  );
}

function PitchLines() {
  return (
    <svg viewBox="0 0 800 420" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
      <g fill="none" stroke="#fff" strokeOpacity=".16" strokeWidth="2" vectorEffect="non-scaling-stroke">
        <rect x="24" y="18" width="752" height="384" />
        <circle cx="400" cy="210" r="62" />
        <rect x="24" y="104" width="112" height="212" />
        <rect x="24" y="158" width="44" height="104" />
        <path d="M136 172a52 52 0 0 1 0 76" />
        <rect x="664" y="104" width="112" height="212" />
        <rect x="732" y="158" width="44" height="104" />
        <path d="M664 172a52 52 0 0 0 0 76" />
      </g>
    </svg>
  );
}

const TACTIC_LIST = [
  { key: "attack", Icon: Swords, label: () => tr("Hücum"), sub: () => tr("çox qol, çox risk") },
  { key: "balance", Icon: Scale, label: () => tr("Balans"), sub: () => tr("olduğu kimi") },
  { key: "defend", Icon: Shield, label: () => tr("Müdafiə"), sub: () => tr("hesabı qoru") },
];

function TacticPicker({ team, value, done, onPick, many }) {
  return (
    <div className="min-w-0">
      {many ? <p className={`mb-1.5 truncate ${FONT} text-sm font-bold text-white`}>{team.name}</p> : null}
      <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
        {TACTIC_LIST.map(({ key, Icon, label, sub }) => {
          const on = value === key;
          return (
            <button
              key={key}
              type="button"
              disabled={done}
              aria-pressed={on}
              onClick={() => onPick(team.key, key)}
              className={`relative flex min-w-0 flex-col items-center gap-1 rounded-xl border-2 px-1 py-2.5 text-center transition-[border-color,background-color,opacity] duration-200 ${
                on ? "border-[#a6f04a] bg-[#a6f04a]/20" : "border-white/20 bg-black/30 enabled:hover:border-white/60"
              } ${done && !on ? "opacity-40" : ""}`}
            >
              <Icon className={`h-5 w-5 ${on ? "text-[#a6f04a]" : "text-white"}`} />
              <span className={`${FONT} text-sm font-bold leading-none text-white sm:text-base`}>{label()}</span>
              <span className={`${FONT} text-[11px] leading-tight text-white/65`}>{sub()}</span>
              {on ? <Check className="absolute right-1.5 top-1.5 h-3.5 w-3.5 text-[#a6f04a]" strokeWidth={3.5} /> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Break({ frame, teams, picks, onTactic, score }) {
  const mine = teams.filter((t) => t.controls);
  useCountdownTicks(frame.left, true);
  return (
    <div className="relative z-10 mx-auto mt-4 max-w-xl rounded-2xl border border-white/20 bg-[#0b1a11]/95 p-3.5 animate-[mtRow_0.35s_ease-out] sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <p className={`${FONT} text-lg font-bold text-white sm:text-xl`}>
          {mine.length ? tr("Fasilə: ikinci hissə üçün taktika seç") : tr("Fasilə")}
        </p>
        <span className={`shrink-0 ${DIGITS} text-xl font-bold ${frame.left <= 5 ? "text-[#ffb3b3]" : "text-white"}`}>{frame.left}</span>
      </div>
      <div className={`mt-3 grid gap-3 ${mine.length > 1 ? "sm:grid-cols-2" : ""}`}>
        {mine.map((team) => (
          <TacticPicker key={team.key} team={team} value={picks[team.key]} done={Boolean(picks[team.key])} onPick={onTactic} many={mine.length > 1} />
        ))}
      </div>
      <p className={`mt-3 ${FONT} text-sm text-white/65`}>
        {mine.some((t) => !picks[t.key])
          ? score
          : mine.length
            ? tr("Seçimin qəbul olundu, komandalar meydana qayıdır…")
            : tr("Komandalar taktika seçir…")}
      </p>
    </div>
  );
}

function Shootout({ frame, teams, data }) {
  const taker = frame.nextKick ? data.playersById.get(frame.nextKick.playerId) : null;
  const rows = Math.max(5, Math.ceil(frame.kicks.length / 2));
  return (
    <div className="relative z-10 mx-auto mt-4 max-w-xl rounded-2xl border border-white/20 bg-[#0b1a11]/95 p-3.5 animate-[mtRow_0.35s_ease-out] sm:p-5">
      <p className={`text-center ${FONT} text-lg font-bold text-white sm:text-xl`}>
        {tr("Penaltilər")} <span className={DIGITS}>{frame.made[teams[0].key]} : {frame.made[teams[1].key]}</span>
      </p>
      <div className="mt-3 space-y-2">
        {teams.map((team) => {
          const kicks = frame.kicks.filter((k) => k.side === team.key);
          return (
            <div key={team.key} className="flex items-center gap-2.5">
              <span className={`w-24 shrink-0 truncate ${FONT} text-sm font-bold text-white sm:w-36`}>{team.name}</span>
              <span className="flex flex-wrap gap-1.5">
                {Array.from({ length: Math.max(rows, kicks.length) }, (_, i) => (
                  <span
                    key={i}
                    title={kicks[i] ? data.playersById.get(kicks[i].playerId)?.name : undefined}
                    className={`grid h-6 w-6 place-items-center rounded-full ${FONT} text-xs font-black ${
                      !kicks[i] ? "border-2 border-white/25" : kicks[i].ok ? "bg-[#a6f04a] text-[#10151f]" : "bg-[#e5322d] text-white"
                    }`}
                  >
                    {kicks[i] ? (kicks[i].ok ? "✓" : "✕") : ""}
                  </span>
                ))}
              </span>
            </div>
          );
        })}
      </div>
      <p className={`mt-3 min-h-5 text-center ${FONT} text-sm text-white/75`}>
        {taker ? tr("Zərbəni vurur: {name}", { name: shortName(taker.name) }) : ""}
      </p>
    </div>
  );
}

/**
 * @param teams two entries, left then right: { key, name, avatar, bot, controls, total }
 * @param picks tactic already chosen per team key (half-time)
 */
export default function MatchBoard({ data, match, now, teams, picks = {}, onTactic, actions = null }) {
  const frame = matchFrame(match, now);
  const { score, events } = frame;
  const [a, b] = teams;
  // The score on top matters most; the list below may run off a phone screen.
  const board = useInView(`${match.phase}`, 420);

  // Sounds follow what is on screen, so a reconnect in the 60th minute doesn't replay the first half.
  const seen = useRef(null);
  const count = events.length + frame.kicks.length;
  useEffect(() => {
    if (seen.current !== null && count > seen.current) {
      const kick = frame.kicks[frame.kicks.length - 1];
      const last = kick ? { type: kick.ok ? "goal" : "miss" } : events[events.length - 1];
      play({ goal: "goal", penalty: "goal", save: "ooh", miss: "ooh" }[last.type] ?? "pop");
    }
    seen.current = count;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);
  const whistleKey = frame.intro ? "intro" : frame.phase;
  const firstWhistle = useRef(true);
  useEffect(() => {
    if (!firstWhistle.current && whistleKey !== "intro") play("whistle");
    firstWhistle.current = false;
  }, [whistleKey]);

  const goal = frame.lastGoal;
  const live = !frame.intro && (frame.phase === "first" || frame.phase === "second");
  const splash = live && goal && frame.minute - goal.minute <= 4 ? goal : null;
  const scorer = splash ? data.playersById.get(splash.playerId) : null;
  const label = frame.intro
    ? tr("Başlayır")
    : { first: `${frame.minute}'`, second: `${frame.minute}'`, break: tr("Fasilə"), pens: tr("Penaltilər") }[frame.phase] ?? tr("Bitdi");

  const side = (team, right) => (
    <div className={`flex min-w-0 flex-col items-center gap-1 sm:gap-4 ${right ? "sm:flex-row" : "sm:flex-row-reverse"}`}>
      <Crest side={right ? "B" : "A"} name={team.name} avatar={team.avatar} bot={team.bot} className="h-14 w-12 sm:h-20 sm:w-18" />
      <span
        className={`min-w-0 max-w-full flex-1 truncate text-center ${FONT} text-base font-bold leading-tight text-white [text-shadow:0_2px_4px_rgb(0_0_0/.5)] sm:text-3xl ${
          right ? "sm:text-left" : "sm:text-right"
        }`}
      >
        {team.name}
      </span>
    </div>
  );

  return (
    <section ref={board} data-theme="dark" className="overflow-hidden rounded-2xl border border-white/10 bg-[#1b1a2a] shadow-[0_40px_80px_-50px_#000]">
      <style>{MATCH_KEYFRAMES}</style>
      <header className="relative grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 bg-[linear-gradient(#7fb62c,#4e8a1c_55%,#3c7016)] px-3 py-3 shadow-[0_6px_14px_rgb(0_0_0/.5)] sm:gap-5 sm:px-6 sm:py-4">
        {side(a, false)}
        <div className="min-w-20 text-center">
          <p className={`flex items-center justify-center gap-1.5 ${DIGITS} text-4xl font-bold leading-none text-white [text-shadow:0_2px_5px_rgb(0_0_0/.45)] sm:text-5xl`}>
            <span key={`a${score[a.key]}`} className={score[a.key] ? "animate-[mtScore_0.6s_ease-out]" : ""}>{score[a.key]}</span>
            <span>:</span>
            <span key={`b${score[b.key]}`} className={score[b.key] ? "animate-[mtScore_0.6s_ease-out]" : ""}>{score[b.key]}</span>
          </p>
          <p className={`mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-0.5 ${FONT} text-xs font-bold text-white sm:text-sm`}>
            {live ? <span className="h-1.5 w-1.5 rounded-full bg-[#ff5252] animate-[mtPulse_1.2s_ease-in-out_infinite]" /> : null}
            {label}
          </p>
        </div>
        {side(b, true)}
        <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1 bg-black/30">
          <span className="block h-full bg-[#d7ff7a] transition-[width] duration-200 ease-linear" style={{ width: `${(frame.intro ? 0 : frame.minute / 90) * 100}%` }} />
        </span>
      </header>

      <div className="relative min-h-88 bg-[repeating-linear-gradient(90deg,#3e5a24_0_12.5%,#4a6a2b_12.5%_25%)] px-2 py-4 sm:min-h-104 sm:px-4">
        <PitchLines />
        <span aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,rgb(0_0_0/.45))]" />
        {frame.phase === "break" ? (
          <Break
            frame={frame}
            teams={teams}
            picks={picks}
            onTactic={onTactic}
            score={tr("Seçməsən, komandan olduğu kimi oynayacaq.")}
          />
        ) : null}
        {frame.phase === "pens" || (frame.phase !== "second" && frame.kicks.length) ? <Shootout frame={frame} teams={teams} data={data} /> : null}

        {frame.intro ? (
          <div className="absolute inset-0 grid place-items-center p-4 text-center">
            <div className="animate-[mtRow_0.5s_ease-out_both]">
              <p className={`${FONT} text-3xl font-black uppercase text-white [text-shadow:0_3px_8px_#000] sm:text-5xl`}>{tr("Heyətlər meydanda!")}</p>
              <p className={`mt-2 ${FONT} text-base font-bold text-white/85 sm:text-xl`}>
                {tr("Komanda gücü: {a} – {b}", { a: a.total, b: b.total })}
              </p>
              <p className={`mx-auto mt-1 max-w-sm ${FONT} text-sm text-white/70`}>{tr("Güclü heyətin şansı çoxdur, amma top dairəvidir.")}</p>
            </div>
          </div>
        ) : (
          <>
            <span aria-hidden="true" className="absolute inset-y-4 left-1/2 w-px bg-white/25" />
            <ol className="relative mt-3 p-0" aria-live="polite">
              {[...events].reverse().map((e) => (
                <EventRow key={`${e.minute}-${e.playerId}-${e.type}`} e={e} data={data} left={e.side === a.key} />
              ))}
              {!events.length && live ? (
                <li className={`relative list-none pt-16 text-center ${FONT} text-sm text-white/70`}>
                  <span className="rounded-full bg-black/45 px-3 py-1.5">{tr("Komandalar bir-birini yoxlayır…")}</span>
                </li>
              ) : null}
            </ol>
          </>
        )}

        {splash && scorer ? (
          <div key={`${splash.minute}-${splash.playerId}`} className="pointer-events-none absolute inset-x-0 top-3 z-20 grid place-items-center">
            <div
              className={`flex items-center gap-3 rounded-2xl border-2 bg-[#07130c]/92 py-2.5 pl-3 pr-6 shadow-2xl animate-[mtGoal_2.4s_ease-out_both] ${splash.side === a.key ? "border-accent" : "border-yellow"}`}
            >
              <PlayerAvatar player={scorer} className="h-14 w-14 border-2 border-white/60 sm:h-16 sm:w-16" />
              <span>
                <span className={`block ${FONT} text-2xl font-black italic uppercase leading-none text-[#a6f04a] sm:text-3xl`}>{tr("Qooool!")}</span>
                <span className={`mt-1 block ${FONT} text-lg font-bold leading-none text-white`}>{shortName(scorer.name)}</span>
              </span>
            </div>
          </div>
        ) : null}
      </div>
      {actions ? <footer className="flex flex-wrap items-center justify-center gap-3 px-4 py-3">{actions}</footer> : null}
    </section>
  );
}
