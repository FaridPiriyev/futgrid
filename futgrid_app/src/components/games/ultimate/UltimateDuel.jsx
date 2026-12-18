import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Check, Loader2, Swords } from "lucide-react";
import { buildCombos } from "../../../lib/games/ultimate";
import { matchResult } from "../../../lib/games/matchView";
import { countryName } from "../../../lib/games/x0xCategories";
import { play, useCountdownTicks } from "../../../lib/sound";
import { useTopWhen } from "../../../lib/games/useInView";
import { duelErrorText, useDuelRoom } from "../../../lib/games/useDuelRoom";
import DuelLobby from "../common/DuelLobby";
import OnlineSetup from "../common/OnlineSetup";
import { Field, Segmented } from "../common/controls";
import { DUEL_KEYFRAMES, DuelFooter, DuelScoreboard, nameOf, useDuelClock } from "../common/DuelKit";
import { FONT } from "../common/ui";
import MatchBoard, { MATCH_KEYFRAMES } from "../auksion/MatchBoard";
import MatchReport from "../auksion/MatchReport";
import { ClubMark, OptionCard, Pitch, Reels, reelLists } from "./UltimateGame";
import { tr } from "../../../i18n";

export const FORMATION_OPTS = ["4-3-3", "4-4-2", "3-5-2"].map((v) => ({ value: v, label: v }));
export const LEVELS = [
  { value: "easy", get label() { return tr("Asan"); }, get sub() { return tr("dünya nəhəngləri"); } },
  { value: "normal", get label() { return tr("Normal"); }, get sub() { return tr("tanınmış klublar"); } },
  { value: "hard", get label() { return tr("Çətin"); }, get sub() { return tr("bütün klublar"); } },
];
export const DUEL_TIMES = [15, 25, 40].map((v) => ({ value: v, label: tr("{n} san", { n: v }) }));

const labelOf = (list, value) => list.find((o) => o.value === value)?.label ?? String(value);

function summary(settings) {
  if (!settings) return [];
  return [
    { label: tr("Sxem"), value: settings.formation },
    { label: tr("Çətinlik"), value: labelOf(LEVELS, settings.level) },
    { label: tr("Vaxt"), value: labelOf(DUEL_TIMES, settings.time) },
  ];
}

function Setup({ settings, onChange, create, connected, onBack }) {
  const set = (key) => (value) => onChange({ ...settings, [key]: value });
  const time = [15, 25, 40].includes(settings.time) ? settings.time : 25;
  return (
    <OnlineSetup
      sub={tr("Hər raundda hər birinizə fərqli komanda və dövr düşür: birinə Barselona 2011, digərinə Real 2016. 11 raundda heyətinizi qurursunuz, sonra komandalarınız meydanda qarşılaşır.")}
      onCreate={() => create({ formation: settings.formation, level: settings.difficulty, time })}
      onBack={onBack}
      connected={connected}
    >
      <Field label={tr("Sxem")}>
        <Segmented label={tr("Sxem")} options={FORMATION_OPTS} value={settings.formation} onChange={set("formation")} />
      </Field>
      <Field label={tr("Çətinlik")}>
        <Segmented label={tr("Çətinlik")} options={LEVELS} value={settings.difficulty} onChange={set("difficulty")} />
      </Field>
      <Field label={tr("Vaxt")} hint={tr("hər seçim üçün")}>
        <Segmented label={tr("Vaxt")} options={DUEL_TIMES} value={time} onChange={set("time")} />
      </Field>
    </OnlineSetup>
  );
}

/**
 * The room's elevens as the solo game draws them: each pick with the player's full data where the
 * site has it, and national legends under their name in the site's language.
 */
function useLineups(raw, data) {
  return useMemo(() => {
    const out = {};
    for (const [seat, slots] of Object.entries(raw?.lineups ?? {}))
      out[seat] = slots.map((slot) => {
        if (!slot.pick) return slot;
        const { player, club } = slot.pick;
        const full = typeof player.id === "number" ? data.playersById.get(player.id) : null;
        return {
          ...slot,
          pick: {
            ...slot.pick,
            player: { ...(full ?? {}), ...player, position: player.position },
            club: club.nation ? { ...club, name: countryName(club.nation, data) } : club,
          },
        };
      });
    return out;
  }, [raw?.lineups, data]);
}

/** A spin from the room, with the site's names for a national side and full player data. */
function useSpin(spin, data) {
  return useMemo(() => {
    if (!spin) return null;
    const club = spin.combo.club.nation ? { ...spin.combo.club, name: countryName(spin.combo.club.nation, data) } : spin.combo.club;
    return {
      combo: { ...spin.combo, club },
      options: spin.options.map((p) => ({ ...(typeof p.id === "number" ? data.playersById.get(p.id) : null), ...p })),
    };
  }, [spin, data]);
}

function Draft({ duel, data, raw, now, lineups }) {
  const me = duel.myId;
  const them = duel.opponent?.id;
  const [view, setView] = useState("me");
  const [sent, setSent] = useState(0);
  const [error, setError] = useState("");
  const round = raw.round ?? 0;
  const spinning = now < (raw.startAt ?? 0);
  const mine = useSpin(raw.spins?.[me], data);
  const theirs = useSpin(raw.spins?.[them], data);
  const picked = raw.picked ?? [];
  const locked = picked.includes(me) || sent === round;
  const left = !spinning && raw.deadline ? Math.max(0, Math.ceil((raw.deadline - now) / 1000)) : null;
  useCountdownTicks(left, !spinning && !locked);
  const level = duel.room?.settings?.level ?? "normal";
  const reels = useMemo(() => reelLists(buildCombos(data, level)), [data, level]);

  // Where my last pick went (the seat lights up), and back to my own eleven every round.
  const lineup = lineups[view === "me" ? me : them] ?? [];
  const before = useRef({});
  const [lastSeat, setLastSeat] = useState(null);
  const filled = (seat) => (lineups[seat] ?? []).filter((s) => s.pick).length;
  useEffect(() => {
    const prev = before.current[view];
    const next = lineup.map((s) => Boolean(s.pick));
    if (prev && prev.length === next.length) setLastSeat(next.findIndex((on, i) => on && !prev[i]));
    before.current[view] = next;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filled(me), filled(them), view]);
  useEffect(() => {
    setError("");
    if (round > 1) play("reveal");
  }, [round]);

  const pick = async (player) => {
    if (locked || spinning || !mine) return;
    const index = mine.options.findIndex((p) => p.id === player.id);
    play("pop");
    setSent(round);
    setView("me");
    const res = await duel.move({ action: "pick", index });
    if (res?.error) {
      setSent(0);
      setError(duelErrorText(res.error.code));
    }
  };

  const total = raw.pickMs ?? 25000;
  return (
    <div className="space-y-4">
      <DuelScoreboard
        duel={duel}
        now={now}
        scores={{ [me]: filled(me), [them]: filled(them) }}
        marks={Object.fromEntries(picked.map((seat) => [seat, "✓"]))}
        label={tr("Raund {n}/{total}", { n: round, total: raw.rounds ?? 11 })}
        deadline={spinning ? null : raw.deadline}
        total={total}
      />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_480px]">
        <div className="min-w-0">
          <Reels round={mine} spinning={spinning} shuffleClubs={reels.clubs} shuffleEras={reels.eras} />

          {/* The rival's reels stop somewhere else every round. */}
          <div className="mt-6 flex min-h-11 items-center gap-2.5 rounded-xl border border-yellow/40 bg-yellow/8 px-3 py-2">
            <span className={`shrink-0 ${FONT} text-[11px] font-bold uppercase tracking-[0.16em] text-yellow`}>{tr("Rəqibə düşdü")}</span>
            {theirs && !spinning ? (
              <span className="flex min-w-0 items-center gap-2 animate-[u11In_0.35s_ease-out_both]">
                <ClubMark club={theirs.combo.club} size={theirs.combo.club.nation ? "w-7" : "h-7 w-7"} />
                <span className={`truncate ${FONT} text-sm font-bold text-ink`}>
                  {theirs.combo.club.name} · {theirs.combo.eraText}
                </span>
              </span>
            ) : (
              <span className={`${FONT} text-sm text-muted`}>{tr("baraban fırlanır…")}</span>
            )}
            {picked.includes(them) ? <Check className="ml-auto h-4 w-4 shrink-0 text-good-hi" strokeWidth={3} /> : null}
          </div>

          <div className="mt-4">
            {mine && !spinning ? (
              <>
                <p className={`mb-2 flex flex-wrap items-baseline gap-x-2 ${FONT} text-sm text-muted`}>
                  <b className="text-ink">{mine.combo.club.name}</b>
                  <span>· {mine.combo.eraText}</span>
                  <span className="text-faint">· {tr("Reytinqlər oyun sonunda açılacaq")}</span>
                </p>
                <div className="grid gap-2">
                  {mine.options.map((p, i) => (
                    <OptionCard key={`${mine.combo.key}-${p.id}`} data={data} player={p} index={i} onPick={pick} disabled={locked} />
                  ))}
                </div>
                {locked ? (
                  <p className={`mt-3 flex h-11 items-center justify-center gap-2 rounded-xl bg-line/8 ${FONT} text-sm font-bold text-ink`}>
                    {picked.includes(them) ? <Check className="h-4 w-4 text-good-hi" strokeWidth={3} /> : <Loader2 className="h-4 w-4 animate-spin" />}
                    {picked.includes(them) ? tr("Növbəti raund…") : tr("Seçimin qəbul olundu. Rəqib seçir…")}
                  </p>
                ) : null}
              </>
            ) : (
              <div className="grid gap-2">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-[72px] rounded-xl border-2 border-edge bg-surface/60 animate-[u11Pulse_1s_ease-in-out_infinite] md:h-[84px]"
                    style={{ animationDelay: `${i * 120}ms` }}
                  />
                ))}
              </div>
            )}
            <p className={`mt-2 min-h-5 text-center ${FONT} text-sm font-bold text-bad-hi`}>{error}</p>
          </div>
        </div>

        <div className="lg:sticky lg:top-24">
          <div className="mx-auto mb-2 max-w-[520px]">
            <Segmented
              label={tr("Heyət")}
              options={[
                { value: "me", label: tr("Mənim 11-im") },
                { value: "them", label: tr("Rəqibin 11-i") },
              ]}
              value={view}
              onChange={setView}
            />
          </div>
          <Pitch lineup={lineup} lastSeat={lastSeat} />
        </div>
      </div>
    </div>
  );
}

/** Both elevens with their ratings, then the kick-off. */
function Lineups({ duel, raw, now, lineups }) {
  const me = duel.myId;
  const them = duel.opponent?.id;
  const ready = raw.ready ?? [];
  const left = raw.deadline ? Math.max(0, Math.ceil((raw.deadline - now) / 1000)) : null;
  useCountdownTicks(left, true);
  const [sent, setSent] = useState(false);
  useEffect(() => play("finish"), []);
  const side = (seat, player, tone) => (
    <div className="min-w-0">
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className={`truncate ${FONT} text-lg font-black uppercase ${tone}`}>{seat === me ? tr("Sənin 11-in") : nameOf(player)}</p>
        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-gold text-black shadow-[0_12px_26px_-14px_var(--fg-gold)] animate-[u11Land_0.6s_cubic-bezier(.2,.9,.3,1.2)_both]">
          <span className="text-center">
            <span className={`block ${FONT} text-2xl font-black leading-none`}>{raw.strength?.[seat]?.total ?? "—"}</span>
            <span className={`block ${FONT} text-[9px] font-extrabold uppercase tracking-[0.16em]`}>{tr("güc")}</span>
          </span>
        </span>
      </div>
      <Pitch lineup={lineups[seat] ?? []} reveal />
    </div>
  );
  return (
    <div className="space-y-4">
      <div className="text-center">
        <p className={`${FONT} text-sm font-bold uppercase tracking-[0.28em] text-gold`}>{tr("Heyətlər hazırdır — reytinqlər açıldı")}</p>
        <button
          type="button"
          disabled={sent || ready.includes(me)}
          onClick={() => {
            setSent(true);
            play("tap");
            void duel.move({ action: "ready" });
          }}
          className={`mt-3 inline-flex h-12 items-center gap-2 rounded-xl bg-accent-lo px-6 ${FONT} text-base font-black uppercase tracking-[0.06em] text-white transition-colors duration-200 enabled:hover:bg-accent disabled:opacity-60`}
        >
          <Swords className="h-5 w-5" />
          {sent || ready.includes(me)
            ? ready.includes(them)
              ? tr("Başlayır…")
              : tr("Rəqib gözlənilir…")
            : tr("Matça başla")}
          {left != null ? <span className="tabular-nums opacity-70">{left}</span> : null}
        </button>
      </div>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {side(me, duel.me, "text-accent-hi")}
        {side(them, duel.opponent, "text-yellow")}
      </div>
    </div>
  );
}

/** Players on the pitch by the id the match gives them (the second side's twin of a star has "2:"). */
function usePeople(raw, lineups) {
  return useMemo(() => {
    const people = new Map();
    const labels = new Map();
    for (const [seat, team] of Object.entries(raw?.squads ?? {})) {
      const filled = (lineups[seat] ?? []).filter((s) => s.pick);
      team.players.forEach((p, i) => {
        const slot = filled[i];
        if (!slot) return;
        people.set(p.id, { ...slot.pick.player, id: p.id });
        labels.set(p.id, slot.label);
      });
    }
    return { people, labels };
  }, [raw?.squads, lineups]);
}

export function UltimateRoom({ duel, data }) {
  const raw = duel.room?.state ?? {};
  const playing = duel.room?.status === "playing";
  const finished = duel.room?.status === "finished";
  const now = useDuelClock(duel, playing, 150);
  const lineups = useLineups(raw, data);
  const { people, labels } = usePeople(raw, lineups);
  const me = duel.myId;
  const them = duel.opponent?.id;
  const [feedback, setFeedback] = useState("");
  useTopWhen(finished || raw.phase);
  const lookup = (id) => people.get(id) ?? data.playersById.get(id);
  const teams = [me, them].map((seat) => {
    const player = seat === me ? duel.me : duel.opponent;
    return { key: seat, name: seat === me ? nameOf(duel.me) : nameOf(player), avatar: player?.avatarUrl, controls: seat === me && playing, total: raw.strength?.[seat]?.total ?? 0 };
  });
  const send = async (payload) => {
    const res = await duel.move(payload);
    setFeedback(res?.error ? duelErrorText(res.error.code) : "");
  };

  if (!raw.phase) return null;
  if (raw.phase === "draft") return <Draft duel={duel} data={data} raw={raw} now={now} lineups={lineups} />;
  if (raw.phase === "lineups") return <Lineups duel={duel} raw={raw} now={now} lineups={lineups} />;

  const match = raw.match;
  if (!match || !raw.squads) return null;
  if (raw.phase === "match" && !finished)
    return (
      <div className="space-y-2">
        <MatchBoard
          data={data}
          match={match}
          squads={raw.squads}
          now={now}
          teams={teams}
          lookup={lookup}
          picks={Object.fromEntries((raw.ready ?? []).map((seat) => [seat, match.tactics[seat]]))}
          onTactic={(_seat, tactic) => void send({ action: "tactic", tactic })}
          onSpot={(_seat, dir) => void send({ action: "spot", dir })}
        />
        {feedback ? <p className={`text-center ${FONT} text-sm font-bold text-bad-hi`}>{feedback}</p> : null}
      </div>
    );

  // The final whistle: the ratings of everybody, then both elevens.
  return (
    <div className="space-y-6">
      <MatchReport match={{ ...match, phase: "end" }} squads={raw.squads} teams={teams} lookup={lookup} labels={labels} />
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {[me, them].map((seat) => (
          <div key={seat} className="min-w-0">
            <p className={`mb-2 truncate ${FONT} text-lg font-black uppercase ${seat === me ? "text-accent-hi" : "text-yellow"}`}>
              {seat === me ? tr("Sənin 11-in") : nameOf(duel.opponent)} · {raw.strength?.[seat]?.total ?? "—"}
            </p>
            <Pitch lineup={lineups[seat] ?? []} reveal />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function UltimateDuel({ data, settings, onSettingsChange, onSettings }) {
  const [params] = useSearchParams();
  const duel = useDuelRoom({ game: "ultimate", invitedCode: params.get("otaq") ?? "" });
  const raw = duel.room?.state;
  const me = duel.myId;
  const them = duel.opponent?.id;
  const forfeited = ["surrender", "left", "disconnect"].includes(duel.room?.endedReason);
  let detail = null;
  if (duel.room?.status === "finished" && raw?.match && !forfeited) {
    const { score, pens } = matchResult(raw.match);
    detail =
      tr("Hesab {a} : {b}", { a: score[me] ?? 0, b: score[them] ?? 0 }) +
      (pens ? ` · ${tr("penaltilər {a} : {b}", { a: pens[me], b: pens[them] })}` : "");
  }
  return (
    <DuelLobby
      duel={duel}
      onBack={onSettings}
      finishedDetail={detail}
      summary={summary(duel.room?.settings)}
      setup={({ create, connected }) => (
        <Setup settings={settings} onChange={onSettingsChange} create={create} connected={connected} onBack={onSettings} />
      )}
    >
      <style>{DUEL_KEYFRAMES + MATCH_KEYFRAMES}</style>
      <div className="space-y-4">
        <UltimateRoom duel={duel} data={data} />
        <DuelFooter duel={duel} onSettings={onSettings} />
      </div>
    </DuelLobby>
  );
}
