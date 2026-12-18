import { useEffect, useMemo, useState } from "react";
import { Link2, RotateCcw, Settings2, Shield, Trophy } from "lucide-react";
import { BUDGET, CHEM, money, pitchSpots, slotPos, teamStrength } from "../../../lib/games/auction";
import { isGoal } from "../../../lib/games/matchSim";
import { auctionSquads, matchResult } from "../../../lib/games/matchView";
import { countryOf } from "../../../lib/games/playerInfo";
import PlayerAvatar, { ClubLogo, Flag } from "../common/PlayerAvatar";
import { BTN_GHOST, BTN_PRIMARY, FONT, SWEEP_BLUE, SWEEP_WHITE } from "../common/ui";
import { shortName } from "./AuctionParts";
import MatchReport from "./MatchReport";
import { SIDES } from "./settings";

import { tr } from "../../../i18n";
function useCount(target, run, duration = 1200) {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!run) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setV(target);
      return;
    }
    let frame;
    let start;
    const step = (t) => {
      start ??= t;
      const p = Math.min(1, (t - start) / duration);
      setV(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, run, duration]);
  return v;
}

function Pitch({ team, side, hideRating = false, perPlayer }) {
  const positions = team.slots.map(slotPos);
  const spots = pitchSpots(positions);
  const crowded = positions.length > 0 && Math.max(...Object.values(positions.reduce((m, p) => ({ ...m, [p]: (m[p] ?? 0) + 1 }), {}))) >= 4;
  return (
    <div data-theme="dark" className="relative h-80 overflow-hidden border border-line/8 bg-linear-to-b from-[#0d2a1c] to-[#0a1f16] md:h-96">
      <span className="absolute left-1/2 top-0 h-32 w-32 -translate-x-1/2 -translate-y-1/2 rounded-full border border-line/12" />
      <span className="absolute bottom-0 left-1/2 h-12 w-32 -translate-x-1/2 border border-b-0 border-line/12" />
      <span className="absolute inset-x-0 top-0 h-px bg-line/12" />
      {team.slots.map((s, i) => {
        if (!s.pick) return null;
        const [x, y] = spots[i] ?? [50, 50];
        return (
          <div
            key={i}
            className={`absolute ${crowded ? "w-20" : "w-24"} -translate-x-1/2 -translate-y-1/2 text-center animate-[auLot_0.5s_cubic-bezier(.2,.8,.2,1)_both]`}
            style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${300 + i * 120}ms` }}
          >
            <span className="relative mx-auto block w-fit">
              <PlayerAvatar
                player={s.pick.player}
                className={`h-11 w-11 border-2 lg:h-14 lg:w-14 ${SIDES[side].border}`}
                textClass="text-sm"
              />
              {!hideRating && (
                <span className="absolute -bottom-1.5 -right-2.5 bg-gold px-1 text-[10px] font-bold text-black">
                  {s.pick.rating}
                </span>
              )}
              {perPlayer?.get(s.pick.player.id) ? (
                <span
                  title={tr("Kimya")}
                  className="absolute -left-2.5 -top-1.5 rounded-full bg-good px-1.5 text-[10px] font-bold leading-4 text-black shadow"
                >
                  +{perPlayer.get(s.pick.player.id)}
                </span>
              ) : null}
            </span>
            <span
              className={`mt-1.5 block truncate ${FONT} text-[11px] font-bold text-ink [text-shadow:0_1px_4px_#000]`}
            >
              {shortName(s.pick.player.name)}
            </span>
            <span className={`block ${FONT} text-[10px] text-muted`}>
              {s.pick.auto ? tr("avtomatik") : s.pick.gift ? tr("hədiyyə") : money(s.pick.price)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function Bar({ label, value, width, color }) {
  return (
    <div>
      <div className={`flex justify-between gap-2 ${FONT} text-sm text-soft`}>
        <span className="min-w-0 truncate">{label}</span>
        <span className="shrink-0 font-bold text-ink">{value}</span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden bg-line/8">
        <span
          className={`block h-full origin-left animate-[auGrow_1s_ease-out_0.4s_both] ${color}`}
          style={{ width: `${Math.max(0, Math.min(100, width))}%` }}
        />
      </div>
    </div>
  );
}

const CHEM_META = {
  club: { pts: CHEM.club, label: () => tr("Eyni klub") },
  country: { pts: CHEM.country, label: () => tr("Eyni ölkə") },
  league: { pts: CHEM.league, label: () => tr("Eyni liqa") },
};

function ChemGroup({ data, group }) {
  // ClubLogo expects { name, logo }, while clubs.json stores the URL as logo_url.
  const raw = group.type === "club" ? data.clubsById?.get(group.key) : null;
  const club = raw ? { name: raw.name, logo: raw.logo_url ?? null } : null;
  const country = group.type === "country" ? countryOf(data, group.players[0]) : null;
  const name = club?.name ?? country?.name ?? group.label ?? group.key;
  return (
    <li className="flex items-center gap-2.5 py-1.5">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-line/6">
        {club ? (
          <ClubLogo club={club} />
        ) : country ? (
          <Flag country={country} />
        ) : (
          <Shield className="h-4 w-4 text-sky-300" />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block truncate ${FONT} text-sm font-bold text-ink`}>{name}</span>
        <span className={`block truncate ${FONT} text-[11px] text-faint`}>
          {CHEM_META[group.type].label()} · {group.players.map((p) => shortName(p.name)).join(", ")}
        </span>
      </span>
      <span className={`shrink-0 rounded-md bg-good/15 px-2 py-0.5 ${FONT} text-sm font-bold text-good-hi`}>+{group.pts}</span>
    </li>
  );
}

function TeamCard({ data, side, name, team, res, place, delay }) {
  const best = team.slots
    .map((s) => s.pick)
    .filter((p) => p && !p.auto)
    .sort((a, b) => b.rating / Math.max(1, b.price) - a.rating / Math.max(1, a.price))[0];
  const total = useCount(res.total, true);

  return (
    // Lays itself out by its own width (container query), not the screen's: in the online duel
    // two cards sit side by side in a narrower column, where pitch + stats in a row don't fit.
    <div
      className={`@container min-w-0 border bg-surface/85 p-4 animate-[auIn_0.6s_ease-out_both] md:p-5 ${
        place === 1 ? `border-transparent ${SIDES[side].shadow}` : "border-line/10"
      }`}
      style={{ animationDelay: delay }}
    >
     <div className="grid grid-cols-1 gap-5 @xl:grid-cols-[240px_minmax(0,1fr)]">
      <Pitch team={team} side={side} perPlayer={res.perPlayer} />
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-2">
          <span className={`min-w-0 break-words ${FONT} text-xl font-bold uppercase ${SIDES[side].text}`}>{name}</span>
          {place === 1 && (
            <span
              className={`inline-flex shrink-0 items-center gap-1.5 bg-gold/15 px-2.5 py-1 ${FONT} text-xs font-bold uppercase tracking-[0.15em] text-gold-hi`}
            >
              <Trophy className="h-3.5 w-3.5" />
              {tr("Qalib")}
            </span>
          )}
        </div>
        <p className={`mt-2 ${FONT} text-5xl font-bold text-ink`}>
          {total}
          <span className="ml-2 text-sm font-normal text-faint">{tr("güc xalı")}</span>
        </p>
        <p className={`mt-1 ${FONT} text-sm text-muted`}>
          {res.ratings} <span className="text-faint">{tr("reytinq")}</span>
          <span className="mx-1.5 text-dim">+</span>
          <span className="font-bold text-good-hi">{res.chem}</span> <span className="text-faint">{tr("kimya")}</span>
        </p>
        <div className="mt-4 space-y-3">
          <Bar label={tr("Reytinq cəmi")} value={res.ratings} width={(res.ratings / 495) * 100} color={SIDES[side].bar} />
          <Bar
            label={tr("Kimya")}
            value={res.chemRaw > res.chem ? `+${res.chem} (${res.chemRaw}, maks. ${CHEM.cap})` : `+${res.chem} / ${CHEM.cap}`}
            width={(res.chem / CHEM.cap) * 100}
            color="bg-good"
          />
          <Bar label={tr("Xərclənən")} value={money(res.spent)} width={(res.spent / BUDGET) * 100} color="bg-violet-400" />
        </div>

        <div className="mt-4 border-t border-line/8 pt-3">
          <p className={`flex items-center gap-1.5 ${FONT} text-xs font-bold uppercase tracking-[0.16em] text-muted`}>
            <Link2 className="h-3.5 w-3.5 text-good-hi" />
            {tr("Kimya əlaqələri")}
          </p>
          {res.groups.length ? (
            <ul className="mt-1 divide-y divide-line/6">
              {res.groups.slice(0, 5).map((g) => (
                <ChemGroup key={`${g.type}:${g.key}`} data={data} group={g} />
              ))}
            </ul>
          ) : (
            <p className={`mt-1.5 ${FONT} text-sm text-muted`}>{tr("Kimya bonusu yoxdur — oyunçular fərqli klub, ölkə və liqalardandır.")}</p>
          )}
          {best && (
            <p className={`mt-2 ${FONT} text-sm text-muted`}>
              {tr("Ən sərfəli alış:")}{" "}
              <span className="font-bold text-gold-hi">
                {shortName(best.player.name)} · {money(best.price)}
              </span>{" "}
              ({best.rating})
            </p>
          )}
        </div>
      </div>
     </div>
    </div>
  );
}

/** Scorers of one side: "Haaland 12', 67'". */
function Scorers({ events, data, right }) {
  const byPlayer = new Map();
  for (const e of events) {
    if (!isGoal(e)) continue;
    byPlayer.set(e.playerId, [...(byPlayer.get(e.playerId) ?? []), `${e.minute}'${e.type === "penalty" ? ` (${tr("pen.")})` : ""}`]);
  }
  return (
    <ul className={`min-w-0 space-y-0.5 p-0 ${FONT} text-sm text-muted ${right ? "text-left" : "text-right"}`}>
      {[...byPlayer].map(([id, minutes]) => (
        <li key={id} className="list-none">
          <span className="font-bold text-ink">{shortName(data.playersById.get(id)?.name ?? "")}</span> {minutes.join(", ")}
        </li>
      ))}
    </ul>
  );
}

/** `match`: the match that followed the auction; its winner is the winner of the game. */
export default function AuctionResult({ data, state, match, sides = ["A", "B"], names, solo, onAgain, onSettings, header = true, actions = true }) {
  const res = { A: teamStrength(state.teams.A, data), B: teamStrength(state.teams.B, data) };
  const result = matchResult(match);
  const goals = { A: result.score[sides[0]], B: result.score[sides[1]] };
  const pens = result.pens ? { A: result.pens[sides[0]], B: result.pens[sides[1]] } : null;
  const winner = result.winner === sides[0] ? "A" : result.winner === sides[1] ? "B" : null;
  const squads = useMemo(() => {
    const both = auctionSquads(state.teams, data);
    return { [sides[0]]: both.A, [sides[1]]: both.B };
  }, [state.teams, data, sides]);
  const title = !winner
    ? tr("Bərabərlik!")
    : solo
      ? winner === "A"
        ? tr("Matçı qazandın!")
        : tr("Bot matçı qazandı")
      : tr("{winner} qalib gəldi", { winner: names[winner] });

  return (
    <div>
      <div className="text-center animate-[auIn_0.5s_ease-out_both]">
        {header && (
          <>
            <p className={`${FONT} text-sm font-bold uppercase tracking-[0.28em] text-gold`}>{tr("Matç bitdi")}</p>
            <h2 className={`mt-2 ${FONT} text-3xl font-bold uppercase text-ink md:text-5xl`}>{title}</h2>
          </>
        )}
        <div className="mx-auto mt-4 grid max-w-2xl grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-3 sm:gap-5">
          <div className="min-w-0 text-right">
            <p className={`truncate ${FONT} text-lg font-bold uppercase sm:text-2xl ${SIDES.A.text}`}>{names.A}</p>
            <Scorers data={data} events={result.events.filter((e) => e.side === sides[0])} />
          </div>
          <div className={`${FONT} font-bold`}>
            <p className="text-4xl leading-none text-ink sm:text-6xl">
              {goals.A} : {goals.B}
            </p>
            {pens ? <p className="mt-1 text-sm text-gold-hi">{tr("penaltilər {a} : {b}", { a: pens.A, b: pens.B })}</p> : null}
          </div>
          <div className="min-w-0 text-left">
            <p className={`truncate ${FONT} text-lg font-bold uppercase sm:text-2xl ${SIDES.B.text}`}>{names.B}</p>
            <Scorers data={data} events={result.events.filter((e) => e.side === sides[1])} right />
          </div>
        </div>
      </div>

      <MatchReport
        match={match}
        squads={squads}
        teams={[
          { key: sides[0], name: names.A },
          { key: sides[1], name: names.B },
        ]}
        lookup={(id) => data.playersById.get(id)}
      />

      <div className="mt-8 grid grid-cols-1 gap-5 xl:grid-cols-2">
        <TeamCard data={data} side="A" name={names.A} team={state.teams.A} res={res.A} place={winner === "A" ? 1 : 2} delay="150ms" />
        <TeamCard data={data} side="B" name={names.B} team={state.teams.B} res={res.B} place={winner === "B" ? 1 : 2} delay="300ms" />
      </div>
      <p className={`mx-auto mt-4 max-w-3xl text-center ${FONT} text-sm text-muted`}>
        {tr("Güc = reytinqlər + kimya: eyni klub +{club}, eyni ölkə +{country}, eyni liqa +{league} (maksimum +{cap}). Güclü heyət matçda daha çox qol şansı yaradır.", {
          club: CHEM.club,
          country: CHEM.country,
          league: CHEM.league,
          cap: CHEM.cap,
        })}
      </p>

      {actions && (
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={onAgain} className={BTN_PRIMARY}>
            <span aria-hidden="true" className={SWEEP_WHITE} />
            <RotateCcw className="h-4 w-4" />
            {tr("Yenidən oyna")}
          </button>
          <button type="button" onClick={onSettings} className={BTN_GHOST}>
            <span aria-hidden="true" className={SWEEP_BLUE} />
            <Settings2 className="h-4 w-4" />
            {tr("Parametrlər")}
          </button>
        </div>
      )}
    </div>
  );
}
