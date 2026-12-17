import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { hexOf } from "../../../lib/games/reng";
import { play, useCountdownTicks } from "../../../lib/sound";
import { useInView, useTopWhen } from "../../../lib/games/useInView";
import { useDuelRoom, duelErrorText } from "../../../lib/games/useDuelRoom";
import DuelLobby from "../common/DuelLobby";
import OnlineSetup from "../common/OnlineSetup";
import SideAvatar from "../common/SideAvatar";
import { Field, Segmented } from "../common/controls";
import { DuelFooter, nameOf, useDuelClock } from "../common/DuelKit";
import { FONT } from "../common/ui";
import { SIDES } from "../ortaq/settings";
import { Board, ColorMap, ConfirmButton, LogoCard, MAP_SIZE, NextButton, VersusReveal } from "./RengParts";
import { RINGS, Scoreline } from "./RengDuo";
import { Clock } from "./RengSolo";
import { DUEL_TIMES, LEVELS, ROUNDS } from "./options";
import { tr } from "../../../i18n";

const labelOf = (list, value) => list.find((o) => o.value === value)?.label ?? String(value);

function rengSummary(settings) {
  if (!settings) return [];
  return [
    { label: tr("Çətinlik"), value: labelOf(LEVELS, settings.level) },
    { label: tr("Vaxt"), value: labelOf(DUEL_TIMES, settings.time) },
    { label: tr("Loqo sayı"), value: String(settings.rounds) },
  ];
}

function Setup({ settings, onChange, create, connected, onBack }) {
  const set = (key) => (value) => onChange({ ...settings, [key]: value });
  // "No limit" exists only in solo: online somebody always waits for the other.
  const time = settings.time || 20;
  return (
    <OnlineSetup
      sub={tr("Hər ikinizə eyni loqo gəlir. Əsl rəngə daha yaxın rəng seçən raundu qazanır.")}
      onCreate={() => create({ level: settings.level, time, rounds: settings.rounds })}
      onBack={onBack}
      connected={connected}
    >
      <Field label={tr("Çətinlik")}>
        <Segmented label={tr("Çətinlik")} options={LEVELS} value={settings.level} onChange={set("level")} />
      </Field>
      <Field label={tr("Vaxt")} hint={tr("hər loqo üçün")}>
        <Segmented label={tr("Vaxt")} options={DUEL_TIMES} value={time} onChange={set("time")} />
      </Field>
      <Field label={tr("Loqo sayı")}>
        <Segmented label={tr("Loqo sayı")} options={ROUNDS} value={settings.rounds} onChange={set("rounds")} />
      </Field>
    </OnlineSetup>
  );
}

function Match({ duel, data }) {
  const state = duel.room?.state ?? {};
  const playing = duel.room?.status === "playing";
  const now = useDuelClock(duel, playing, 200);
  const [pick, setPick] = useState(null);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(0);

  const me = duel.myId;
  const opp = duel.opponent?.id;
  const names = { A: nameOf(duel.me), B: nameOf(duel.opponent) };
  const scores = { A: state.scores?.[me] ?? 0, B: state.scores?.[opp] ?? 0 };
  const round = state.round ?? 0;
  const board = useInView(playing ? `${round}-${state.phase}` : null);
  useTopWhen(duel.room?.status === "finished");
  const club = data.clubsById.get(state.clubId);
  const hex = hexOf(state.clubId);
  const live = playing && state.phase === "play";
  const started = live && now >= (state.startAt ?? 0);
  const locked = (state.picked ?? []).includes(me) || sent === round;
  const left = live && state.deadline ? Math.max(0, Math.ceil((state.deadline - now) / 1000)) : null;
  useCountdownTicks(left, live && started && !locked);

  useEffect(() => {
    setPick(null);
    setError("");
  }, [round]);

  const send = async (payload) => {
    const res = await duel.move(payload);
    if (res?.error) {
      setError(duelErrorText(res.error.code));
      return false;
    }
    return true;
  };
  const confirm = async () => {
    if (!pick || locked || !started) return;
    play("tap");
    setSent(round);
    if (!(await send({ action: "pick", x: pick.x, y: pick.y }))) setSent(0);
  };
  // Time is almost up: send the colour under the pointer instead of losing the round.
  const auto = useRef(null);
  auto.current = confirm;
  const closing = started && !locked && state.deadline && state.deadline - now < 700;
  useEffect(() => {
    if (closing) void auto.current();
  }, [closing]);

  const result = state.result;
  const resultKey = result ? round : 0;
  const won = result?.winner === me;
  useEffect(() => {
    if (resultKey) play(won ? "correct" : "reveal");
  }, [resultKey, won]);

  if (!club) return null;
  const avatars = Object.fromEntries(
    ["A", "B"].map((side) => [
      side,
      <SideAvatar
        key={side}
        url={(side === "A" ? duel.me : duel.opponent)?.avatarUrl}
        name={names[side]}
        className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${SIDES[side].solid} ${FONT} text-sm font-black`}
      />,
    ]),
  );
  const iReady = (state.ready ?? []).includes(me);
  const nextIn = playing && state.phase === "round" && state.deadline ? Math.max(0, Math.ceil((state.deadline - now) / 1000)) : null;

  return (
    <div className="mx-auto max-w-4xl">
      <Scoreline names={names} scores={scores} avatars={avatars} active={result ? (result.winner === me ? "A" : result.winner ? "B" : null) : null} />
      <p className={`mb-3 text-center ${FONT} text-xs font-bold uppercase tracking-[0.2em] text-accent`}>
        {tr("Loqo {n}/{total}", { n: round, total: state.rounds })}
      </p>
      <Board boardRef={board}>
        {result ? (
          <VersusReveal
            club={club}
            hex={result.hex}
            winner={result.winner === me ? "A" : result.winner ? "B" : null}
            players={[
              { key: "A", name: names.A, pick: result.picks[me], accuracy: result.accuracy[me] ?? 0, ring: RINGS.A },
              { key: "B", name: names.B, pick: result.picks[opp], accuracy: result.accuracy[opp] ?? 0, ring: RINGS.B },
            ]}
            footer={
              playing ? (
                <NextButton onClick={() => void send({ action: "next" })} disabled={iReady}>
                  {iReady ? tr("Rəqib gözlənilir…") : tr("Növbəti loqo")}
                  {nextIn != null ? <span className="tabular-nums opacity-60">{nextIn}</span> : null}
                </NextButton>
              ) : null
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:gap-4 md:h-[25rem] md:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)]">
            <LogoCard key={club.id} club={club} hex={hex} pick={pick} />
            <div className="flex min-h-0 flex-col gap-3">
              <div className="flex min-h-8 items-center justify-between gap-3 px-1">
                <p className={`${FONT} text-base font-bold text-white`}>{started ? tr("Loqonun əsl rəngini tap") : tr("Hazırlaş…")}</p>
                <Clock left={started ? left : null} />
              </div>
              <ColorMap value={pick} onChange={setPick} disabled={!started || locked} className={MAP_SIZE} />
              {locked ? (
                <p className={`flex h-12 items-center justify-center gap-2 rounded-xl bg-white/10 ${FONT} text-base font-bold text-white`}>
                  <Loader2 className="h-4.5 w-4.5 animate-spin" />
                  {tr("Rəqib gözlənilir…")}
                </p>
              ) : (
                <ConfirmButton onClick={() => void confirm()} disabled={!pick || !started} />
              )}
            </div>
          </div>
        )}
      </Board>
      <p className={`mt-3 min-h-5 text-center ${FONT} text-sm font-bold ${error ? "text-bad" : "text-yellow"}`}>
        {error || (live && !locked && (state.picked ?? []).includes(opp) ? tr("{opp} rəngini seçdi!", { opp: names.B }) : "")}
      </p>
    </div>
  );
}

export default function RengDuel({ data, settings, onSettingsChange, onSettings }) {
  const [params] = useSearchParams();
  const duel = useDuelRoom({ game: "reng", invitedCode: params.get("otaq") ?? "" });
  return (
    <DuelLobby
      duel={duel}
      onBack={onSettings}
      summary={rengSummary(duel.room?.settings)}
      setup={({ create, connected }) => (
        <Setup settings={settings} onChange={onSettingsChange} create={create} connected={connected} onBack={onSettings} />
      )}
    >
      <div className="space-y-4">
        <Match duel={duel} data={data} />
        <DuelFooter duel={duel} onSettings={onSettings} />
      </div>
    </DuelLobby>
  );
}
