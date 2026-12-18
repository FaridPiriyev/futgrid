import { useEffect, useId, useRef, useState } from "react";
import { Bot, Check, CornerUpRight, Flag, Hand, Scale, Shield, Swords, Wind } from "lucide-react";
import { LAND_MS, matchFrame, MOMENT_MS } from "../../../lib/games/matchView";
import { DIRS, SIM, spotRole } from "../../../lib/games/matchSim";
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
@keyframes mtPath { 0% { left: var(--x0); top: var(--y0); } 42% { left: var(--x1); top: var(--y1); } 74% { left: var(--x2); top: var(--y2); } 100% { left: var(--x3); top: var(--y3); } }
@keyframes mtIdle { 0%,100% { left: 50%; top: 50%; } 22% { left: 57%; top: 37%; } 48% { left: 43%; top: 58%; } 74% { left: 53%; top: 66%; } }
@keyframes mtFlash { 0%,62% { opacity: 0; } 72% { opacity: .95; } 100% { opacity: 0; } }
@keyframes mtTag { 0%,48% { opacity: 0; transform: translate(-50%, 10px) scale(.9); } 60% { opacity: 1; transform: translate(-50%, 0) scale(1.06); } 70%,92% { opacity: 1; transform: translate(-50%, 0) scale(1); } 100% { opacity: 0; transform: translate(-50%, 0) scale(1); } }
@keyframes mtCard { 0% { opacity: 0; transform: translate(-50%,-50%) rotate(-35deg) scale(.4); } 22% { opacity: 1; transform: translate(-50%,-50%) rotate(9deg) scale(1.12); } 34%,86% { opacity: 1; transform: translate(-50%,-50%) rotate(0) scale(1); } 100% { opacity: 0; transform: translate(-50%,-50%) scale(1); } }
@keyframes mtFlag { 0%,100% { transform: rotate(0deg); } 25% { transform: rotate(-20deg); } 75% { transform: rotate(16deg); } }
@keyframes mtBurst { 0%,70% { opacity: 0; transform: translate(0,0) scale(1); } 74% { opacity: 1; } 100% { opacity: 0; transform: translate(var(--dx), var(--dy)) scale(.3); } }
@keyframes mtShake { 0%,62%,100% { transform: translateX(0); } 68% { transform: translateX(-4px); } 76% { transform: translateX(4px); } 84% { transform: translateX(-2px); } }
@keyframes mtFade { from { opacity: 0; } to { opacity: 1; } }
@keyframes spBall { 0% { transform: translate(-50%,-50%) translate(0,0) scale(1); } 100% { transform: translate(-50%,-50%) translate(var(--bx), var(--by)) scale(.5); } }
@keyframes spBounce { 0% { transform: translate(-50%,-50%) translate(0,0) scale(1); } 62% { transform: translate(-50%,-50%) translate(var(--bx), var(--by)) scale(.5); } 100% { transform: translate(-50%,-50%) translate(var(--rx), var(--ry)) scale(.6); } }
@keyframes spDive { 0%,18% { transform: translateX(-50%) translate(0,0) rotate(0); } 100% { transform: translateX(-50%) translate(var(--kx), var(--ky)) rotate(var(--kr)); } }
@keyframes spNet { 0%,55% { transform: scale(1); } 68% { transform: scale(1.03, 1.07); } 100% { transform: scale(1); } }
@keyframes spWord { 0%,52% { opacity: 0; transform: translate(-50%,-50%) scale(.5); } 66% { opacity: 1; transform: translate(-50%,-50%) scale(1.14); } 76%,100% { opacity: 1; transform: translate(-50%,-50%) scale(1); } }
@keyframes spTimer { from { transform: scaleX(1); } to { transform: scaleX(0); } }
@keyframes spPick { 0% { box-shadow: 0 0 0 0 rgb(166 240 74 / .55); } 100% { box-shadow: 0 0 0 14px rgb(166 240 74 / 0); } }
`;

const DIGITS = "font-['Tektur',sans-serif]";
const CREST = "M30 2 56 9v27c0 16-13 25-26 30C17 61 4 52 4 36V9Z";
const FILL = { A: "#2b5dff", B: "#f5b83d" };

/** "Oyunçu 1" and "Oyunçu 2" would both be an "O": unnamed players get their number. */
const mark = (name) => (/\s\d$/.test(String(name)) ? String(name).slice(-1) : (String(name)[0] ?? "?").toUpperCase());

/** The team's crest is the player's own profile photo. */
export function Crest({ side, name, avatar, bot = false, logo = false, className = "h-16 w-14" }) {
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
        {photo && logo ? <path d={CREST} fill="#f4f6fb" /> : null}
        {photo ? (
          <image
            href={avatar}
            x={logo ? 13 : 2}
            y={logo ? 12 : 0}
            width={logo ? 34 : 56}
            height={logo ? 38 : 68}
            preserveAspectRatio={logo ? "xMidYMid meet" : "xMidYMid slice"}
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

function PostIcon({ className = "h-4.5 w-4.5 sm:h-5 sm:w-5" }) {
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
      <path d="M4 21V4h16v17" />
      <circle cx="19" cy="9" r="3" fill="#fff" stroke="none" />
    </svg>
  );
}

/* ---------- Who did what ---------- */

/** A stable small number from an event, so the same moment always reads and moves the same way. */
const vary = (e, n) => (e.minute * 31 + String(e.playerId).length * 7 + String(e.playerId).charCodeAt(0)) % n;

function useNames(lookup) {
  return (id) => {
    const name = lookup(id)?.name ?? "";
    return shortName(name) || name;
  };
}

/**
 * The commentator's line for an event: `lead` while the ball is on its way, `end` once it has
 * arrived (so the line does not give away a goal before it happens).
 */
function commentary(e, nameOf, keeperOf) {
  const p = nameOf(e.playerId);
  const a = e.assistId ? nameOf(e.assistId) : "";
  const v = vary(e, 3);
  const line = (lead, end = "") => ({ lead, end });
  switch (e.type) {
    case "chance":
      return line(
        {
          pass: tr("{p} dəqiq ötürmə ilə hücumu başladır", { p }),
          dribble: [tr("{p} topla irəliləyir, rəqibi keçir", { p }), tr("{p} driblinqlə cərimə meydançasına yaxınlaşır", { p })][v % 2],
          cross: tr("{p} cinahdan topu cərimə meydançasına asır", { p }),
          run: tr("{p} müdafiənin arxasına qaçış edir", { p }),
        }[e.kind] ?? tr("{p} topla irəliləyir, rəqibi keçir", { p }),
      );
    case "goal": {
      const lead =
        e.how === "header"
          ? tr("{a} çarpaz ötürür, {p} başla vurur", { a, p })
          : e.how === "long"
            ? tr("{p} uzaqdan vurur", { p })
            : e.how === "solo"
              ? tr("{p} iki müdafiəçini keçir və vurur", { p })
              : e.how === "tap"
                ? tr("Qarışıqlıq! {p} topu qapıya itələyir", { p })
                : a
                  ? tr("{a} ötürür, {p} vurur", { a, p })
                  : tr("{p} vurur", { p });
      return line(lead, tr("QOL!"));
    }
    case "save":
      return line(tr("{p} qapıya zərbə endirir", { p }), [tr("{k} topu qurtarır!", { k: a }), tr("{k} yerindədir!", { k: a })][v % 2]);
    case "miss":
      return v % 2
        ? line(tr("{p} üstdən vurur", { p }), tr("top tribunaya uçdu"))
        : line(tr("{p} vurur", { p }), tr("top qapının yanından keçdi"));
    case "post":
      return line(tr("{p} vurur", { p }), tr("DİRƏK! Top qapı dirəyinə dəydi"));
    case "offside":
      return e.goal
        ? line(tr("{p} topu tora göndərir", { p }), tr("amma bayraq qalxır — ofsayd, qol sayılmır!"))
        : line(tr("{p} qapıya doğru qaçır", { p }), tr("ofsayd! Hakim oyunu dayandırır"));
    case "corner":
      return line(tr("Künc zərbəsi"), tr("{p} topu cərimə meydançasına göndərir", { p }));
    case "freekick":
      return line(tr("Kobud oyun, cərimə zərbəsi"), tr("{p} topu divarın üstündən vurur", { p }));
    case "yellow":
      return line(tr("Sarı vərəqə: {p} kobud oynadı", { p }));
    case "red":
      return line(e.second ? tr("İkinci sarı — qırmızı! {p} meydanı tərk edir", { p }) : tr("Qırmızı vərəqə! {p} meydanı tərk edir", { p }));
    case "penalty":
      if (e.ok === undefined) return line(tr("PENALTİ! Cərimə meydançasında kobud oyun — {p} topu ağ nöqtəyə qoyur", { p }));
      if (e.ok) return line(tr("{p} penaltini vurur", { p }), tr("QOL!"));
      if (e.how === "save") return line(tr("{p} penaltini vurur", { p }), tr("{k} qurtarır!", { k: keeperOf(e) }));
      if (e.how === "post") return line(tr("{p} penaltini vurur", { p }), tr("DİRƏK!"));
      return line(tr("{p} penaltini vurur", { p }), tr("top qapıdan kənara getdi"));
    default:
      return line("");
  }
}

const say = ({ lead, end }, landed = true) => (!end ? lead : landed ? `${lead} — ${end}` : `${lead}…`);

/** Events that get a row in the list; the rest is commentary only. */
const LISTED = new Set(["goal", "penalty", "save", "post", "yellow", "red"]);
const listed = (e) => LISTED.has(e.type) || (e.type === "offside" && e.goal);

function EventIcon({ e }) {
  if (e.type === "goal") return <Ball />;
  if (e.type === "penalty") {
    if (e.ok === undefined)
      return <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#e5322d] ${FONT} text-[11px] font-black text-white`}>P</span>;
    if (e.ok === false)
      return e.how === "save" ? <Hand className="h-4.5 w-4.5 shrink-0 text-white/85 sm:h-5 sm:w-5" /> : <PostIcon className="h-4.5 w-4.5 shrink-0 text-[#ffb07a] sm:h-5 sm:w-5" />;
    return (
      <span className="relative">
        <Ball />
        <span className={`absolute -bottom-1 -right-1.5 grid h-3.5 w-3.5 place-items-center rounded-full bg-[#10151f] ${FONT} text-[9px] font-black leading-none text-white`}>P</span>
      </span>
    );
  }
  if (e.type === "yellow" || e.type === "red")
    return <span className={`block h-5 w-3.5 shrink-0 rounded-[2px] shadow ${e.type === "red" ? "bg-[#e5322d]" : "bg-[#ffd52e]"}`} />;
  if (e.type === "post") return <PostIcon className="h-4.5 w-4.5 shrink-0 text-white/85 sm:h-5 sm:w-5" />;
  if (e.type === "offside") return <Flag className="h-4.5 w-4.5 shrink-0 text-[#ffd52e] sm:h-5 sm:w-5" />;
  return e.type === "save" ? <Hand className="h-4.5 w-4.5 shrink-0 text-white/85 sm:h-5 sm:w-5" /> : <Wind className="h-4.5 w-4.5 shrink-0 text-white/70 sm:h-5 sm:w-5" />;
}

function rowNote(e, nameOf, keeperOf) {
  const second = e.assistId ? nameOf(e.assistId) : "";
  switch (e.type) {
    case "goal":
      if (e.how === "header") return second ? tr("baş zərbəsi · ötürmə: {name}", { name: second }) : tr("baş zərbəsi");
      if (e.how === "long") return tr("uzaq məsafədən");
      return second ? tr("ötürmə: {name}", { name: second }) : "";
    case "penalty":
      if (e.ok === undefined) return tr("penalti…");
      if (e.ok) return tr("penaltidən");
      if (e.how === "save") return tr("{name} penaltini qurtardı", { name: keeperOf(e) });
      return e.how === "post" ? tr("penalti dirəyə dəydi") : tr("penalti yan keçdi");
    case "save":
      return tr("{name} qurtardı", { name: second });
    case "post":
      return tr("dirəyə dəydi");
    case "offside":
      return tr("qol sayılmadı: ofsayd");
    case "yellow":
      return tr("sarı vərəqə");
    case "red":
      return e.second ? tr("ikinci sarı, qırmızı") : tr("qırmızı vərəqə");
    default:
      return "";
  }
}

function EventRow({ e, left, lookup, nameOf, keeperOf }) {
  const player = lookup(e.playerId);
  const goal = e.type === "goal" || (e.type === "penalty" && e.ok);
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
        <EventIcon e={e} />
        <PlayerAvatar player={player} className="h-7 w-7 border-white/30 sm:h-9 sm:w-9" textClass="text-xs" />
        <span className="min-w-0">
          <span className={`block truncate ${FONT} font-bold leading-tight text-white [text-shadow:0_1px_3px_rgb(0_0_0/.6)] ${goal ? "text-base sm:text-xl" : "text-sm sm:text-lg"}`}>
            {/* A phone has room for the surname only. */}
            <span className="sm:hidden">{shortName(player?.name ?? "").replace(/^\S\.\s*/, "")}</span>
            <span className="hidden sm:inline">{shortName(player?.name ?? "")}</span>
          </span>
          <span className={`line-clamp-2 ${FONT} text-[11px] leading-tight text-white/70 sm:line-clamp-1 sm:text-xs`}>{rowNote(e, nameOf, keeperOf)}</span>
        </span>
      </div>
    </li>
  );
}

function PitchLines() {
  return (
    <svg viewBox="0 0 800 420" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden="true">
      <g fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth="2" vectorEffect="non-scaling-stroke">
        <rect x="24" y="18" width="752" height="384" />
        <line x1="400" y1="18" x2="400" y2="402" />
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

/* ---------- The pitch: where the ball goes in each kind of moment ---------- */

const LANES = [28, 50, 72];

/** Four points of the ball's path for a team attacking to the right (x, y in % of the pitch). */
function pathOf(e) {
  const y = LANES[vary(e, 3)];
  const wing = y < 50 ? 10 : 90;
  switch (e.type) {
    case "chance":
      if (e.kind === "cross") return [[56, y], [80, wing], [88, wing < 50 ? 14 : 86], [86, 46]];
      if (e.kind === "pass") return [[38, y], [54, 50], [66, y], [70, y]];
      return [[42, y], [56, y + (y < 50 ? 8 : -8)], [68, y], [73, y]];
    case "goal":
      if (e.how === "header") return [[66, wing], [84, wing < 50 ? 24 : 76], [90, 46], [98.5, 49]];
      if (e.how === "long") return [[52, y], [70, y], [96, 42], [98.5, 43]];
      if (e.how === "solo") return [[54, y], [74, y < 50 ? y + 10 : y - 10], [87, 50], [98.5, 51]];
      if (e.how === "tap") return [[82, 38], [90, 58], [93, 47], [98.5, 49]];
      return [[56, y], [78, y], [96, 48], [98.5, 50]];
    case "save":
      return [[58, y], [79, y], [95, 47], [86, y < 50 ? 30 : 70]];
    case "post":
      return [[58, y], [79, y], [96, 40], [85, 22]];
    case "miss":
      return [[58, y], [79, y], [97, y < 50 ? 30 : 70], [101, y < 50 ? 18 : 82]];
    case "offside":
      return e.goal ? [[54, y], [72, y], [90, 50], [98.5, 50]] : [[50, y], [66, y], [80, y], [82, y]];
    case "corner":
      return [[99, wing < 50 ? 4 : 96], [96, wing < 50 ? 10 : 90], [88, 36], [87, 48]];
    case "freekick":
      return [[70, y], [72, y], [90, 44], [96, 46]];
    default:
      return [[50, y], [52, y], [54, y], [55, y]];
  }
}

const GOALISH = new Set(["goal"]);

function MomentLayer({ moment, attackRight, nameOf }) {
  const e = moment.event;
  const points = pathOf(e).map(([x, y]) => [attackRight ? x : 100 - x, y]);
  const vars = Object.fromEntries(points.flatMap(([x, y], i) => [[`--x${i}`, `${x}%`], [`--y${i}`, `${y}%`]]));
  const card = e.type === "yellow" || e.type === "red";
  const goal = GOALISH.has(e.type) || (e.type === "offside" && e.goal);
  const end = points[3];
  const tag = {
    goal: tr("QOL!"),
    save: tr("QURTARDI!"),
    post: tr("DİRƏK!"),
    miss: tr("YAN KEÇDİ"),
    offside: e.goal ? tr("QOL SAYILMADI") : tr("OFSAYD"),
    corner: tr("KÜNC"),
    freekick: tr("CƏRİMƏ"),
  }[e.type];
  const tone = {
    goal: "bg-[#a6f04a] text-[#10151f]",
    save: "bg-white text-[#10151f]",
    post: "bg-[#ff9a52] text-[#10151f]",
    miss: "bg-black/70 text-white",
    offside: "bg-[#ffd52e] text-[#10151f]",
    corner: "bg-black/70 text-white",
    freekick: "bg-black/70 text-white",
  }[e.type];
  const goalX = attackRight ? "right-[1.2%]" : "left-[1.2%]";
  const dur = `${MOMENT_MS}ms`;

  return (
    <>
      {/* the net lights up */}
      {goal || e.type === "post" ? (
        <span
          aria-hidden="true"
          className={`absolute top-[38%] h-[24%] w-[3.5%] rounded-sm ${goalX} ${goal ? "bg-white" : "bg-[#ff9a52]"}`}
          style={{ animation: `mtFlash ${dur} ease-out both` }}
        />
      ) : null}
      {goal
        ? Array.from({ length: 10 }, (_, i) => {
            const angle = (i / 10) * Math.PI * 2;
            return (
              <span
                key={i}
                aria-hidden="true"
                className={`absolute h-1.5 w-1.5 rounded-full ${i % 2 ? "bg-[#ffd52e]" : "bg-white"}`}
                style={{
                  left: `${end[0]}%`,
                  top: `${end[1]}%`,
                  "--dx": `${Math.cos(angle) * 46}px`,
                  "--dy": `${Math.sin(angle) * 46}px`,
                  animation: `mtBurst ${dur} ease-out both`,
                }}
              />
            );
          })
        : null}
      {e.type === "offside" ? (
        <span
          aria-hidden="true"
          className={`absolute top-[2%] ${attackRight ? "left-[70%]" : "left-[30%]"}`}
          style={{ transformOrigin: "bottom left", animation: `mtFlag 0.5s ease-in-out 3`, animationDelay: "1.1s" }}
        >
          <Flag className="h-6 w-6 fill-[#ffd52e] text-[#ffd52e] drop-shadow" />
        </span>
      ) : null}
      {e.type === "corner" ? (
        <span aria-hidden="true" className={`absolute ${attackRight ? "right-[0.5%]" : "left-[0.5%]"} ${end[1] < 50 ? "top-[1%]" : "bottom-[1%]"}`}>
          <CornerUpRight className="h-5 w-5 text-[#ffd52e]" />
        </span>
      ) : null}
      {e.type === "freekick" ? (
        <span aria-hidden="true" className="absolute flex gap-0.5" style={{ left: `${attackRight ? 80 : 20}%`, top: "40%" }}>
          {[0, 1, 2].map((i) => (
            <span key={i} className="block h-4 w-1.5 rounded-sm bg-[#0b1430] ring-1 ring-white/60" />
          ))}
        </span>
      ) : null}

      {/* the ball */}
      {!card ? (
        <span
          aria-hidden="true"
          className="absolute z-10 -ml-2 -mt-2 block h-4 w-4"
          style={{ ...vars, animation: `mtPath ${Math.round(MOMENT_MS * 0.62)}ms cubic-bezier(.3,.7,.4,1) both` }}
        >
          <Ball className="h-4 w-4 drop-shadow-[0_2px_3px_rgba(0,0,0,.6)]" />
        </span>
      ) : (
        <span
          aria-hidden="true"
          className={`absolute left-1/2 top-1/2 z-10 block h-14 w-10 rounded-md shadow-[0_10px_24px_rgba(0,0,0,.55)] ${e.type === "red" ? "bg-[#e5322d]" : "bg-[#ffd52e]"}`}
          style={{ animation: `mtCard ${dur} ease-out both` }}
        />
      )}

      {/* the word */}
      {tag || card ? (
        <span
          className={`absolute z-20 whitespace-nowrap rounded-lg px-2.5 py-1 ${FONT} text-xs font-black uppercase tracking-wide shadow-lg sm:text-sm ${
            card ? (e.type === "red" ? "bg-[#e5322d] text-white" : "bg-[#ffd52e] text-[#10151f]") : tone
          }`}
          style={{
            left: `${Math.min(84, Math.max(16, card ? 50 : end[0]))}%`,
            top: card ? "82%" : `${Math.min(80, Math.max(8, end[1] - 22))}%`,
            animation: `mtTag ${dur} ease-out both`,
            animationDelay: card ? "-1s" : undefined,
          }}
        >
          {card ? nameOf(e.playerId) : tag}
        </span>
      ) : null}
    </>
  );
}

function MatchPitch({ frame, teams, nameOf }) {
  const moment = frame.moment;
  const attackRight = moment ? moment.event.side === teams[0].key : true;
  const shake = moment && (moment.event.type === "post" || moment.event.type === "goal");
  return (
    <div
      className="relative mx-auto aspect-[2/1] w-full max-w-3xl overflow-hidden rounded-xl border border-white/15 bg-[repeating-linear-gradient(90deg,#3f6b23_0_6.25%,#4a7a2a_6.25%_12.5%)] shadow-[inset_0_0_40px_rgba(0,0,0,.45)] sm:aspect-[5/2]"
    >
      <PitchLines />
      {/* goals */}
      <span aria-hidden="true" className="absolute left-0 top-[38%] h-[24%] w-[1.4%] border-y-2 border-r-2 border-white/70" />
      <span aria-hidden="true" className="absolute right-0 top-[38%] h-[24%] w-[1.4%] border-y-2 border-l-2 border-white/70" />
      {/* who attacks where */}
      <span className={`absolute bottom-1.5 left-[8%] max-w-[38%] truncate ${FONT} text-[10px] font-bold uppercase tracking-wider text-white/55 sm:text-xs`}>⟵ {teams[1].name}</span>
      <span className={`absolute bottom-1.5 right-[8%] max-w-[38%] truncate text-right ${FONT} text-[10px] font-bold uppercase tracking-wider text-white/55 sm:text-xs`}>{teams[0].name} ⟶</span>
      {moment ? (
        <span
          key={`${moment.event.minute}-${moment.event.type}-${moment.event.playerId}`}
          className="absolute inset-0"
          style={shake ? { animation: `mtShake ${MOMENT_MS}ms ease-out both` } : undefined}
        >
          <MomentLayer moment={moment} attackRight={attackRight} nameOf={nameOf} />
        </span>
      ) : (
        <span aria-hidden="true" className="absolute -ml-2 -mt-2 block h-4 w-4" style={{ animation: "mtIdle 7s ease-in-out infinite" }}>
          <Ball className="h-4 w-4 drop-shadow-[0_2px_3px_rgba(0,0,0,.6)]" />
        </span>
      )}
    </div>
  );
}

/* ---------- The penalty: choose a corner, then the kick ---------- */

const ZONE_X = { L: -30, C: 0, R: 30 }; // % of the goal's width from its middle
const DIR_LABEL = { L: () => tr("Sola"), C: () => tr("Ortaya"), R: () => tr("Sağa") };

function Keeper({ style, className = "" }) {
  return (
    <svg viewBox="0 0 60 80" className={`absolute bottom-[3%] left-1/2 h-[62%] ${className}`} style={style} aria-hidden="true">
      <circle cx="30" cy="11" r="8" fill="#f2c9a0" />
      <path d="M17 22h26l4 28H13Z" fill="#ffd52e" />
      <path d="M17 24 4 10M43 24l13-14" stroke="#ffd52e" strokeWidth="7" strokeLinecap="round" />
      <circle cx="4" cy="9" r="4.5" fill="#fff" />
      <circle cx="56" cy="9" r="4.5" fill="#fff" />
      <path d="M17 50h11v27H18ZM32 50h11l-1 27H32Z" fill="#0b1430" />
    </svg>
  );
}

function GoalView({ result, k, children }) {
  // Where the ball ends (relative to the spot) and how the keeper moves.
  const high = k % 2 === 0;
  let ball = null;
  let keeper = null;
  if (result) {
    const bx = ZONE_X[result.shot];
    const by = high ? -60 : -44;
    if (result.how === "post") {
      const side = result.shot === "R" ? 1 : -1;
      ball = { name: "spBounce", vars: { "--bx": `${side * 41}cqw`, "--by": "-48cqh", "--rx": `${side * 30}cqw`, "--ry": "-14cqh" } };
    } else if (result.how === "wide") {
      const side = result.shot === "R" ? 1 : result.shot === "L" ? -1 : 1;
      ball = { name: "spBall", vars: { "--bx": `${side * 50}cqw`, "--by": result.shot === "C" ? "-78cqh" : "-56cqh" } };
    } else if (result.how === "save") {
      ball = { name: "spBounce", vars: { "--bx": `${bx}cqw`, "--by": `${by}cqh`, "--rx": `${bx * 0.6}cqw`, "--ry": "-8cqh" } };
    } else ball = { name: "spBall", vars: { "--bx": `${bx}cqw`, "--by": `${by}cqh` } };
    const kx = result.dive === "C" ? "0cqw" : `${ZONE_X[result.dive]}cqw`;
    keeper = { "--kx": kx, "--ky": result.dive === "C" ? "-9cqh" : "-4cqh", "--kr": result.dive === "L" ? "-62deg" : result.dive === "R" ? "62deg" : "0deg" };
  }
  const goal = result?.ok;
  return (
    <div className="relative mx-auto aspect-[2/1] w-full max-w-xl overflow-hidden rounded-xl bg-[linear-gradient(#1f3d16,#2f5c1f_60%,#3f6b23)] [container-type:size]">
      {/* the goal */}
      <div
        className="absolute left-[12%] right-[12%] top-[10%] h-[52%] border-x-[5px] border-t-[5px] border-white bg-[repeating-linear-gradient(90deg,rgba(255,255,255,.18)_0_2px,transparent_2px_14px),repeating-linear-gradient(0deg,rgba(255,255,255,.18)_0_2px,transparent_2px_14px)] shadow-[0_6px_20px_rgba(0,0,0,.4)]"
        style={result && goal ? { animation: `spNet ${SIM.showMs}ms ease-out both` } : undefined}
      >
        {/* the three corners to choose from */}
        <span className="absolute inset-y-0 left-1/3 w-px bg-white/15" />
        <span className="absolute inset-y-0 left-2/3 w-px bg-white/15" />
        <Keeper
          style={
            keeper
              ? { ...keeper, transformOrigin: "50% 90%", animation: `spDive ${Math.round(SIM.showMs * 0.42)}ms cubic-bezier(.2,.8,.3,1) both`, animationDelay: "380ms" }
              : { transform: "translateX(-50%)" }
          }
        />
      </div>
      {/* the spot and the ball */}
      <span className="absolute bottom-[13%] left-1/2 h-1.5 w-3 -translate-x-1/2 rounded-full bg-white/70" />
      <span
        className="absolute bottom-[10%] left-1/2 block h-[16%] w-[8%]"
        style={
          ball
            ? { ...ball.vars, animation: `${ball.name} ${Math.round(SIM.showMs * (ball.name === "spBounce" ? 0.62 : 0.4))}ms cubic-bezier(.25,.75,.35,1) both`, animationDelay: "420ms" }
            : { transform: "translate(-50%,-50%)" }
        }
      >
        <Ball className="h-full w-full drop-shadow-[0_3px_4px_rgba(0,0,0,.6)]" />
      </span>
      {result ? (
        <span
          className={`absolute left-1/2 top-1/2 z-10 whitespace-nowrap rounded-xl px-4 py-1.5 ${FONT} text-2xl font-black uppercase italic shadow-2xl sm:text-4xl ${
            goal ? "bg-[#a6f04a] text-[#10151f]" : result.how === "save" ? "bg-white text-[#10151f]" : result.how === "post" ? "bg-[#ff9a52] text-[#10151f]" : "bg-[#e5322d] text-white"
          }`}
          style={{ animation: `spWord ${SIM.showMs}ms ease-out both` }}
        >
          {goal ? tr("QOL!") : result.how === "save" ? tr("QURTARDI!") : result.how === "post" ? tr("DİRƏK!") : tr("YAN KEÇDİ!")}
        </span>
      ) : null}
      {/* pick zones: exactly the three thirds of the goal mouth */}
      {children ? <div className="absolute left-[12%] right-[12%] top-[10%] z-20 grid h-[52%] grid-cols-3 gap-1 p-1">{children}</div> : null}
    </div>
  );
}

function SpotStage({ frame, match, now, teams, lookup, nameOf, onSpot, sameScreen }) {
  const spot = frame.spot;
  const kicker = teams.find((t) => t.key === spot.side);
  const keeperTeam = teams.find((t) => t.key !== spot.side);
  const taker = lookup(spot.takerId);
  const keeper = spot.keeperId != null ? lookup(spot.keeperId) : null;
  const shootout = spot.kind === "shootout";
  const event = shootout ? null : match.events[spot.index];

  // Who chooses now on this screen. On one screen the kicker goes first, then the keeper.
  const human = (team) => team?.controls;
  const needs = (team, role) => human(team) && !spot.picks[role];
  let chooser = null;
  if (!spot.result) {
    if (needs(kicker, "shot")) chooser = { team: kicker, role: "shot" };
    else if (needs(keeperTeam, "dive") && (!sameScreen || spot.picks.shot)) chooser = { team: keeperTeam, role: "dive" };
  }
  const waiting = !spot.result && !chooser;
  const total = SIM.spotMs;
  const leftMs = Math.max(0, spot.until - now);
  useCountdownTicks(Math.ceil(leftMs / 1000), Boolean(chooser));

  return (
    <div className="relative z-10 mx-auto max-w-2xl animate-[mtRow_0.35s_ease-out]">
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <p className={`${FONT} text-xl font-black uppercase italic text-white sm:text-2xl`}>
          {shootout ? tr("Penaltilər") : tr("Penalti!")}
          {event ? <span className={`ml-2 ${DIGITS} not-italic text-white/70`}>{event.minute}'</span> : null}
        </p>
        {shootout ? (
          <span className={`${DIGITS} text-xl font-bold text-white`}>
            {frame.made[teams[0].key]} : {frame.made[teams[1].key]}
          </span>
        ) : null}
      </div>
      {shootout ? <ShootoutTally frame={frame} teams={teams} nameOf={nameOf} /> : null}

      <div className="mt-2 grid grid-cols-2 gap-2">
        <div className="flex min-w-0 items-center gap-2 rounded-xl bg-black/35 px-2.5 py-2">
          <PlayerAvatar player={taker} className="h-9 w-9 border-white/40" textClass="text-xs" />
          <span className="min-w-0">
            <span className={`block truncate ${FONT} text-sm font-bold text-white`}>{nameOf(spot.takerId)}</span>
            <span className={`block truncate ${FONT} text-[11px] text-white/65`}>
              {tr("Vurur")} · {kicker?.name}
            </span>
          </span>
          {spot.picks.shot && !spot.result ? <Check className="ml-auto h-4 w-4 shrink-0 text-[#a6f04a]" strokeWidth={3} /> : null}
        </div>
        <div className="flex min-w-0 items-center justify-end gap-2 rounded-xl bg-black/35 px-2.5 py-2 text-right">
          {spot.picks.dive && !spot.result ? <Check className="mr-auto h-4 w-4 shrink-0 text-[#a6f04a]" strokeWidth={3} /> : null}
          <span className="min-w-0">
            <span className={`block truncate ${FONT} text-sm font-bold text-white`}>{keeper ? nameOf(spot.keeperId) : tr("Qapıçı yoxdur")}</span>
            <span className={`block truncate ${FONT} text-[11px] text-white/65`}>
              {tr("Qapıda")} · {keeperTeam?.name}
            </span>
          </span>
          <PlayerAvatar player={keeper} className="h-9 w-9 border-white/40" textClass="text-xs" />
        </div>
      </div>

      <div className="relative mt-2.5">
        <GoalView key={`${spot.kind}-${spot.index}-${Boolean(spot.result)}`} result={spot.result} k={spot.index + (event?.minute ?? 0)}>
          {chooser
            ? DIRS.map((dir) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() => {
                    play("tap");
                    onSpot?.(chooser.team.key, dir);
                  }}
                  className={`grid place-items-center rounded-lg border-2 border-dashed border-white/60 bg-white/10 ${FONT} text-sm font-black uppercase tracking-wide text-white backdrop-blur-[1px] transition-[background-color,border-color] duration-150 hover:border-[#a6f04a] hover:bg-[#a6f04a]/25 sm:text-lg`}
                  style={{ animation: "spPick 1.4s ease-out infinite" }}
                >
                  <span className="rounded-md bg-black/45 px-2 py-0.5">{DIR_LABEL[dir]()}</span>
                </button>
              ))
            : null}
        </GoalView>
      </div>

      {!spot.result ? (
        <div className="mt-2.5">
          <p className={`text-center ${FONT} text-sm font-bold text-white sm:text-base`}>
            {chooser
              ? chooser.role === "shot"
                ? sameScreen
                  ? tr("{team}: topu hara vurursan? (rəqib baxmasın)", { team: chooser.team.name })
                  : tr("Hara vurursan? Küncü seç")
                : sameScreen
                  ? tr("{team}: qapıçı hara tullanır?", { team: chooser.team.name })
                  : tr("Qapıçı hara tullansın? Tərəfi seç")
              : waiting && (human(kicker) || human(keeperTeam))
                ? tr("Seçimin qəbul olundu, rəqib seçir…")
                : tr("Oyunçular seçir…")}
          </p>
          <span aria-hidden="true" className="mt-2 block h-1.5 overflow-hidden rounded-full bg-white/15">
            <span
              key={`${spot.kind}-${spot.index}`}
              className="block h-full origin-left rounded-full bg-[#a6f04a]"
              style={{ animation: `spTimer ${total}ms linear both`, animationDelay: `${-(total - leftMs)}ms` }}
            />
          </span>
        </div>
      ) : (
        <p className={`mt-2.5 min-h-6 text-center ${FONT} text-sm text-white/80 sm:text-base`} style={{ animation: "mtFade .4s ease-out both", animationDelay: "1.6s" }}>
          {tr("Zərbə: {shot} · Qapıçı: {dive}", { shot: DIR_LABEL[spot.result.shot](), dive: DIR_LABEL[spot.result.dive]() })}
        </p>
      )}
    </div>
  );
}

function ShootoutTally({ frame, teams, nameOf }) {
  const rows = Math.max(5, Math.ceil(frame.kicks.length / 2));
  return (
    <div className="space-y-1.5">
      {teams.map((team) => {
        const kicks = frame.kicks.filter((k) => k.side === team.key);
        return (
          <div key={team.key} className="flex items-center gap-2.5">
            <span className={`w-24 shrink-0 truncate ${FONT} text-sm font-bold text-white sm:w-36`}>{team.name}</span>
            <span className="flex flex-wrap gap-1.5">
              {Array.from({ length: Math.max(rows, kicks.length) }, (_, i) => (
                <span
                  key={i}
                  title={kicks[i] ? nameOf(kicks[i].playerId) : undefined}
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
  );
}

/* ---------- Half-time ---------- */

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
    <div className="relative z-10 mx-auto max-w-xl rounded-2xl border border-white/20 bg-[#0b1a11]/95 p-3.5 animate-[mtRow_0.35s_ease-out] sm:p-5">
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

/**
 * @param teams two entries, left then right: { key, name, avatar, bot, controls, total }
 * @param picks tactic already chosen per team key (half-time)
 * @param onSpot (teamKey, "L" | "C" | "R") at a penalty: the kicker's corner or the keeper's dive
 * @param lookup id -> player (defaults to the game data); Ultimate 11's legends are not all in it
 */
export default function MatchBoard({ data, match, now, teams, picks = {}, onTactic, onSpot, sameScreen = false, lookup, actions = null }) {
  const frame = matchFrame(match, now);
  const { score, events } = frame;
  const [a, b] = teams;
  const find = lookup ?? ((id) => data.playersById.get(id));
  const nameOf = useNames(find);
  const keeperOf = (e) => (e.keeperId != null ? nameOf(e.keeperId) : tr("Müdafiəçi"));
  // The score on top matters most; the list below may run off a phone screen.
  const board = useInView(`${match.phase}`, 420);

  // Sounds follow what is on screen, so a reconnect in the 60th minute doesn't replay the first half.
  const seen = useRef(null);
  const count = events.length + frame.kicks.length;
  useEffect(() => {
    if (seen.current !== null && count > seen.current) {
      const kick = frame.kicks[frame.kicks.length - 1];
      const last = kick ? { type: kick.ok ? "goal" : "miss" } : events[events.length - 1];
      play(
        { goal: "goal", save: "ooh", miss: "ooh", post: "ooh", yellow: "whistle", red: "whistle", penalty: "whistle", offside: "whistle" }[last.type] ?? "pop",
      );
    }
    seen.current = count;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);
  const spotKey = frame.spot ? `${frame.spot.kind}-${frame.spot.index}-${frame.spot.result ? "r" : "o"}` : "";
  useEffect(() => {
    if (!frame.spot?.result) return;
    const t = setTimeout(() => play(frame.spot.result.ok ? "goal" : "ooh"), 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spotKey]);
  const whistleKey = frame.intro ? "intro" : frame.phase;
  const firstWhistle = useRef(true);
  useEffect(() => {
    if (!firstWhistle.current && whistleKey !== "intro") play("whistle");
    firstWhistle.current = false;
  }, [whistleKey]);

  const goal = frame.lastGoal;
  const live = !frame.intro && (frame.phase === "first" || frame.phase === "second");
  const splash = live && goal && frame.minute - goal.minute <= 4 ? goal : null;
  const scorer = splash ? find(splash.playerId) : null;
  const label = frame.intro
    ? tr("Başlayır")
    : { first: `${frame.minute}'`, second: `${frame.minute}'`, spot: `${frame.minute}'`, break: tr("Fasilə"), pens: tr("Penaltilər") }[frame.phase] ?? tr("Bitdi");

  const latest = [...events].reverse().find((e) => e.type !== "penalty" || e.ok !== undefined || frame.phase === "spot");
  const line = frame.moment
    ? say(commentary(frame.moment.event, nameOf, keeperOf), now - frame.moment.at >= LAND_MS)
    : latest
      ? say(commentary(latest, nameOf, keeperOf))
      : live
        ? tr("Oyun başladı, top ortadadır")
        : "";
  const list = events.filter(listed);

  const side = (team, right) => (
    <div className={`flex min-w-0 flex-col items-center gap-1 sm:gap-4 ${right ? "sm:flex-row" : "sm:flex-row-reverse"}`}>
      <Crest side={right ? "B" : "A"} name={team.name} avatar={team.avatar} bot={team.bot} logo={team.logo} className="h-14 w-12 sm:h-20 sm:w-18" />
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

      <div className="relative min-h-88 bg-[#24331c] px-2 py-3 sm:min-h-104 sm:px-4 sm:py-4">
        <span aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_30%,rgb(0_0_0/.45))]" />

        {frame.phase === "spot" || frame.phase === "pens" ? (
          frame.spot ? (
            <SpotStage
              frame={frame}
              match={match}
              now={now}
              teams={teams}
              lookup={find}
              nameOf={nameOf}
              onSpot={onSpot}
              sameScreen={sameScreen}
            />
          ) : null
        ) : frame.phase === "break" ? (
          <Break frame={frame} teams={teams} picks={picks} onTactic={onTactic} score={tr("Seçməsən, komandan olduğu kimi oynayacaq.")} />
        ) : (
          <div className="relative">
            <MatchPitch frame={frame} teams={teams} nameOf={nameOf} />
            {frame.intro ? (
              <div className="absolute inset-0 grid place-items-center rounded-xl bg-black/45 p-4 text-center">
                <div className="animate-[mtRow_0.5s_ease-out_both]">
                  <p className={`${FONT} text-2xl font-black uppercase text-white [text-shadow:0_3px_8px_#000] sm:text-5xl`}>{tr("Heyətlər meydanda!")}</p>
                  <p className={`mt-2 ${FONT} text-sm font-bold text-white/85 sm:text-xl`}>
                    {tr("Komanda gücü: {a} – {b}", { a: a.total, b: b.total })}
                  </p>
                  <p className={`mx-auto mt-1 max-w-sm ${FONT} text-xs text-white/70 sm:text-sm`}>{tr("Güclü heyətin şansı çoxdur, amma top dairəvidir.")}</p>
                </div>
              </div>
            ) : null}
          </div>
        )}

        {frame.phase === "end" && frame.kicks.length ? (
          <div className="relative z-10 mx-auto mt-3 max-w-xl">
            <ShootoutTally frame={frame} teams={teams} nameOf={nameOf} />
          </div>
        ) : null}

        {/* the commentator */}
        {line && !frame.intro && frame.phase !== "spot" && frame.phase !== "pens" ? (
          <p
            key={line}
            aria-live="polite"
            className={`relative z-10 mx-auto mt-3 flex max-w-3xl items-center gap-2 rounded-lg bg-black/45 px-3 py-2 ${FONT} text-sm font-bold leading-snug text-white sm:text-base`}
            style={{ animation: "mtFade .35s ease-out both" }}
          >
            <span className={`shrink-0 rounded bg-white/15 px-1.5 py-0.5 ${DIGITS} text-xs text-white/85`}>{(frame.moment?.event ?? latest)?.minute ?? 0}'</span>
            <span className="min-w-0">{line}</span>
          </p>
        ) : null}

        <div className="relative mt-2">
          <span aria-hidden="true" className="absolute inset-y-0 left-1/2 w-px bg-white/20" />
          <ol className="relative p-0">
            {[...list].reverse().map((e) => (
              <EventRow
                key={`${e.minute}-${e.playerId}-${e.type}`}
                e={e}
                left={e.side === a.key}
                lookup={find}
                nameOf={nameOf}
                keeperOf={keeperOf}
              />
            ))}
          </ol>
        </div>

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

export { spotRole };
