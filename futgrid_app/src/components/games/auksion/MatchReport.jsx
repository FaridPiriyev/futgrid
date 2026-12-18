import { useMemo, useState } from "react";
import {
  Activity,
  ArrowUpFromLine,
  Brain,
  CircleDot,
  CircleOff,
  Crosshair,
  Crown,
  Eye,
  Footprints,
  Goal,
  Hand,
  HeartPulse,
  Key,
  Move,
  Repeat,
  Rocket,
  ScanSearch,
  Shield,
  Target,
  Wind,
  Zap,
} from "lucide-react";
import { matchReport, playStyle, signatureSkills, statRows } from "../../../lib/games/matchStats";
import { initials } from "../../../lib/games/playerInfo";
import { FONT } from "../common/ui";
import { shortName } from "./AuctionParts";

import { shirtNumbers } from "../../../lib/games/shirtNumbers";
import { tr } from "../../../i18n";

const SKILL_ICON = {
  finish: Target,
  air: ArrowUpFromLine,
  long: Rocket,
  vision: Eye,
  dribble: Zap,
  pass: Crosshair,
  tackle: Shield,
  read: Brain,
  reflex: Hand,
  pen: CircleDot,
  pace: Wind,
  position: Move,
  calm: HeartPulse,
  stamina: Activity,
};

const STAT_ICON = {
  goals: Goal,
  assists: Footprints,
  onTarget: Crosshair,
  keyPasses: Key,
  dribbles: Zap,
  passes: Repeat,
  tackles: Shield,
  interceptions: ScanSearch,
  lost: CircleOff,
  saves: Hand,
  conceded: Goal,
  penSaved: Hand,
  aerials: ArrowUpFromLine,
};

/** A rating's colour: green for a great game, blue good, gold so-so, red poor. */
export function ratingTone(r) {
  if (r >= 8) return { text: "text-good-hi", chip: "bg-good text-white", stroke: "var(--fg-good)" };
  if (r >= 7) return { text: "text-accent-hi", chip: "bg-accent text-white", stroke: "var(--fg-accent)" };
  if (r >= 6) return { text: "text-gold-hi", chip: "bg-yellow text-on-yellow", stroke: "var(--fg-yellow)" };
  return { text: "text-bad-hi", chip: "bg-bad text-white", stroke: "var(--fg-bad)" };
}

const POS_LABEL = { GK: "GK", DF: "DF", MF: "MF", FW: "FW" };

function Photo({ player, className }) {
  const [broken, setBroken] = useState(null);
  const src = player?.photo_url;
  if (src && broken !== src) return <img src={src} alt="" loading="lazy" onError={() => setBroken(src)} className={`object-cover object-top ${className}`} />;
  return <span className={`grid place-items-center bg-white/10 ${FONT} text-4xl font-black text-white/80 ${className}`}>{initials(player?.name)}</span>;
}

function RatingRing({ value }) {
  const tone = ratingTone(value);
  const r = 44;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative block h-28 w-28 shrink-0 sm:h-32 sm:w-32">
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={r} fill="none" stroke="currentColor" strokeWidth="8" className="text-line/10" />
        <circle cx="50" cy="50" r={r} fill="none" stroke={tone.stroke} strokeWidth="8" strokeLinecap="round" strokeDasharray={`${(c * value) / 10} ${c}`} />
      </svg>
      <span className={`absolute inset-0 grid place-items-center ${FONT} text-4xl font-black text-ink sm:text-5xl`}>{value.toFixed(1)}</span>
    </span>
  );
}

function Label({ children }) {
  return <p className={`${FONT} text-[11px] font-bold uppercase tracking-[0.16em] text-muted`}>{children}</p>;
}

function PlayerCard({ stat, player, team, label, number, mvp }) {
  const style = playStyle(stat);
  const skills = signatureSkills(stat);
  const rows = statRows(stat);
  return (
    <div className="grid sm:grid-cols-[13rem_minmax(0,1fr)]">
      <div
        data-theme="dark"
        className="relative h-72 overflow-hidden sm:h-auto sm:min-h-80 bg-[linear-gradient(165deg,var(--fg-accent),var(--fg-navy)_78%)] text-white"
      >
        <span
          aria-hidden="true"
          className={`absolute left-2.5 top-1 ${FONT} text-6xl font-black leading-none text-transparent sm:text-8xl`}
          style={{ WebkitTextStroke: "2px rgb(255 255 255 / .75)" }}
        >
          {number ?? label}
        </span>
        {mvp ? (
          <span
            className={`absolute right-2 top-2 z-10 inline-flex items-center gap-1 rounded-md bg-gold px-2 py-0.5 ${FONT} text-xs font-black text-on-yellow`}
          >
            <Crown className="h-3.5 w-3.5" />
            MVP
          </span>
        ) : null}
        <span className="absolute bottom-16 left-1/2 top-12 w-44 -translate-x-1/2 sm:left-3 sm:right-3 sm:top-20 sm:w-auto sm:translate-x-0">
          <Photo player={player} className="h-full w-full rounded-2xl" />
        </span>
        <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-32 bg-linear-to-t from-[var(--fg-navy)] to-transparent" />
        <span className="absolute inset-x-0 bottom-0 p-3">
          <span className={`block truncate ${FONT} text-[11px] font-bold uppercase tracking-wider text-white/70`}>
            {number != null ? `${label} · ` : ""}
            {team}
          </span>
          <span className={`block break-words ${FONT} text-2xl font-black uppercase leading-[0.95] sm:text-4xl`}>{shortName(player?.name ?? "") || "—"}</span>
        </span>
      </div>

      <div className="min-w-0 space-y-4 p-3.5 sm:p-5 lg:grid lg:grid-cols-2 lg:gap-x-8 lg:space-y-0">
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <div className="flex flex-col items-center gap-1">
              <RatingRing value={stat.rating} />
              <Label>{tr("Matç reytinqi")}</Label>
            </div>
            <div className="min-w-0">
              <Label>{tr("Oyun tərzi")}</Label>
              <p className={`mt-1 inline-block rounded-lg bg-accent px-3 py-1 ${FONT} text-xl font-black uppercase leading-tight text-white sm:text-2xl`}>
                {style.title}
              </p>
              <p className={`mt-1 ${FONT} text-sm text-muted`}>{style.line}</p>
            </div>
          </div>

          <div>
            <Label>{tr("Xüsusi bacarıqlar")}</Label>
            <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-1">
              {skills.map((skill) => {
                const Icon = SKILL_ICON[skill.icon] ?? Activity;
                return (
                  <div key={skill.icon} className="flex items-center gap-2.5 rounded-xl border border-edge bg-surface-2 px-2.5 py-2">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-accent/50 text-accent-hi">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className={`min-w-0 truncate ${FONT} text-sm font-bold uppercase text-ink`}>{skill.title}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="min-w-0">
          <Label>{tr("Matç statistikası")}</Label>
          <ul className="mt-1.5 space-y-1.5 p-0">
            {rows.map((row) => {
              const Icon = STAT_ICON[row.key] ?? Activity;
              return (
                <li key={row.key} className="grid list-none grid-cols-[1.25rem_minmax(0,1fr)_4.5rem_3rem] items-center gap-2.5">
                  <Icon className="h-4 w-4 text-muted" />
                  <span className={`truncate ${FONT} text-sm text-ink-soft`}>{row.label}</span>
                  {row.of != null && row.of > 0 ? (
                    <span className="block h-1.5 overflow-hidden rounded-full bg-line/10">
                      <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.round((row.value / row.of) * 100)}%` }} />
                    </span>
                  ) : (
                    <span />
                  )}
                  <span className={`text-right ${FONT} text-base font-bold text-ink`}>{row.of != null ? `${row.value}/${row.of}` : row.value}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}

/**
 * Every player's numbers and rating after the match, with the player of the match (MVP).
 * @param teams [{ key, name }] left then right
 * @param squads the match teams by side key (lib/games/matchSim matchTeam)
 * @param lookup id -> player data (name, photo_url)
 * @param labels optional id -> position label for the card ("ST", "CM"…)
 */
export default function MatchReport({ match, squads, teams, lookup, labels }) {
  const report = useMemo(() => matchReport(match, squads), [match, squads]);
  const [pick, setPick] = useState(null);
  const stat = report.players.get(pick) ?? report.mvp;
  if (!stat) return null;
  const teamName = (side) => teams.find((t) => t.key === side)?.name ?? "";
  const labelOf = (s) => labels?.get?.(s.id) ?? POS_LABEL[s.pos] ?? s.pos;
  // The same shirt numbers as on the pitch during the match.
  const numberOf = (s) => shirtNumbers(squads?.[s.side]?.players ?? []).get(s.id);
  const mvpPlayer = lookup(report.mvp.id);

  return (
    <section className="mt-8 overflow-hidden rounded-2xl border border-edge bg-surface text-left">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-edge px-4 py-3">
        <h3 className={`${FONT} text-lg font-bold uppercase text-ink sm:text-xl`}>{tr("Oyunçu reytinqləri")}</h3>
        <button
          type="button"
          onClick={() => setPick(report.mvp.id)}
          className={`inline-flex items-center gap-1.5 rounded-full bg-gold/15 px-3 py-1 ${FONT} text-sm font-bold text-gold-hi`}
        >
          <Crown className="h-4 w-4" />
          {tr("MVP: {name} · {rating}", { name: shortName(mvpPlayer?.name ?? ""), rating: report.mvp.rating.toFixed(1) })}
        </button>
      </header>

      <div>
        <PlayerCard key={stat.id} stat={stat} player={lookup(stat.id)} team={teamName(stat.side)} label={labelOf(stat)} number={numberOf(stat)} mvp={stat.id === report.mvp.id} />

        <div className="grid gap-x-5 gap-y-3 border-t border-edge p-3 md:grid-cols-2">
          {teams.map((team) => {
            const list = report.bySide[team.key] ?? [];
            const avg = list.length ? list.reduce((s, x) => s + x.rating, 0) / list.length : 0;
            return (
              <div key={team.key} className="min-w-0">
                <div className="mb-1 flex items-baseline justify-between gap-2 px-1">
                  <span className={`truncate ${FONT} text-sm font-bold uppercase text-ink`}>{team.name}</span>
                  <span className={`shrink-0 ${FONT} text-xs text-muted`}>
                    {tr("ortalama")} <b className="text-ink">{avg.toFixed(1)}</b>
                  </span>
                </div>
                <ul className="space-y-0.5 p-0">
                  {list.map((s) => {
                    const p = lookup(s.id);
                    const on = s.id === stat.id;
                    return (
                      <li key={s.id} className="list-none">
                        <button
                          type="button"
                          aria-pressed={on}
                          onClick={() => setPick(s.id)}
                          className={`grid w-full grid-cols-[2.25rem_minmax(0,1fr)_auto_2.75rem] items-center gap-2 rounded-lg px-1.5 py-1 text-left transition-colors duration-150 ${
                            on ? "bg-accent/12 ring-1 ring-accent/50" : "hover:bg-line/5"
                          }`}
                        >
                          <span className={`${FONT} text-[11px] font-bold text-muted`}>{labelOf(s)}</span>
                          <span className={`truncate ${FONT} text-sm font-semibold text-ink`}>{shortName(p?.name ?? "") || "—"}</span>
                          <span className="flex items-center gap-1">
                            {s.id === report.mvp.id ? <Crown className="h-3.5 w-3.5 text-gold-hi" aria-label="MVP" /> : null}
                            {s.goals ? <Goal className="h-3.5 w-3.5 text-good-hi" aria-label={tr("Qol")} /> : null}
                            {s.red ? <span className="block h-3.5 w-2.5 rounded-[2px] bg-bad" aria-label={tr("Qırmızı vərəqə")} /> : null}
                          </span>
                          <span className={`rounded-md py-0.5 text-center ${FONT} text-sm font-black ${ratingTone(s.rating).chip}`}>{s.rating.toFixed(1)}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
