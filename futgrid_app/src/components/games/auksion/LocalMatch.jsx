import { useEffect, useMemo, useRef, useState } from "react";
import { FastForward } from "lucide-react";
import { botDirection, botTactic, pickSpot, scoreOf, spotRole, startMatch } from "../../../lib/games/matchSim";
import { auctionSquads, finishMatch, runMatch } from "../../../lib/games/matchView";
import { teamStrength } from "../../../lib/games/auction";
import { useAuth } from "../../../lib/auth";
import { FONT } from "../common/ui";
import MatchBoard from "./MatchBoard";

import { tr } from "../../../i18n";

/**
 * A match on this device: against the bot (`solo`, the bot is side B) or two players on one
 * screen. `squads` are the match teams by side ("A", "B"), `board` how MatchBoard shows them.
 * Calls onDone(match) at the end.
 */
export default function LocalMatch({ data, squads, board, solo, onDone, lookup }) {
  const [match, setMatch] = useState(() => startMatch({ sides: ["A", "B"], teams: squads, now: Date.now() }, Math.random));
  const [picks, setPicks] = useState({});
  const [now, setNow] = useState(() => Date.now());
  const done = useRef(false);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, []);

  // Half-time: the bot answers the score, a player who did not choose keeps the balance.
  const tactics = (m) => {
    const score = scoreOf(m.sides, m.events);
    return {
      A: picks.A ?? "balance",
      B: solo ? botTactic(score.B - score.A, Math.random) : (picks.B ?? "balance"),
    };
  };

  useEffect(() => {
    if (match.phase === "over") {
      if (!done.current) {
        done.current = true;
        onDone(match);
      }
      return;
    }
    let next = runMatch(match, { teams: squads, now, tactics }, Math.random);
    // The bot chooses its corner or dive as soon as the penalty is given.
    if (solo && next.spot && !next.spot.result) {
      const role = spotRole(next, "B");
      if (role && !next.spot.picks[role]) next = pickSpot(next, "B", botDirection(Math.random), { teams: squads, now }, Math.random);
    }
    if (next !== match) setMatch(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, match]);

  const onTactic = (side, tactic) => {
    const next = { ...picks, [side]: tactic };
    setPicks(next);
    if (next.A && (solo || next.B)) setTimeout(() => setMatch((m) => (m.phase === "break" ? { ...m, endsAt: 0 } : m)), 450);
  };

  const onSpot = (side, dir) => setMatch((m) => pickSpot(m, side, dir, { teams: squads, now: Date.now() }, Math.random));

  // Straight to the score: whatever is left is played at once.
  const skip = () => setMatch((m) => ({ ...finishMatch(m, { teams: squads, tactics }, Math.random), phase: "over" }));

  return (
    <MatchBoard
      data={data}
      match={match.phase === "over" ? { ...match, phase: "end" } : match}
      squads={squads}
      now={now}
      teams={board}
      picks={picks}
      onTactic={onTactic}
      onSpot={onSpot}
      sameScreen={!solo}
      lookup={lookup}
      actions={
        <button
          type="button"
          onClick={skip}
          className={`inline-flex items-center gap-2 ${FONT} text-sm font-bold uppercase tracking-wide text-white/70 transition-colors duration-200 hover:text-white`}
        >
          <FastForward className="h-4 w-4" />
          {tr("Nəticəyə keç")}
        </button>
      }
    />
  );
}

/** The match after a local auction (against the bot or on one screen). */
export function AuctionMatch({ data, teams, names, solo, onDone }) {
  const { user } = useAuth();
  const squads = useMemo(() => auctionSquads(teams, data), [teams, data]);
  const board = [
    {
      key: "A",
      name: solo && user ? user.displayName || user.username || names.A : names.A,
      avatar: solo ? user?.avatarUrl : null,
      controls: true,
      total: teamStrength(teams.A, data).total,
    },
    { key: "B", name: names.B, bot: solo, controls: !solo, total: teamStrength(teams.B, data).total },
  ];
  return <LocalMatch data={data} squads={squads} board={board} solo={solo} onDone={onDone} />;
}
