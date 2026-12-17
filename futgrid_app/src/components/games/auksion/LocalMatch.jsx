import { useEffect, useState } from "react";
import { FastForward } from "lucide-react";
import { useAuth } from "../../../lib/auth";
import { botTactic, scoreOf } from "../../../lib/games/matchSim";
import { advance, kickOff, secondHalf } from "../../../lib/games/matchView";
import { teamStrength } from "../../../lib/games/auction";
import { FONT } from "../common/ui";
import MatchBoard from "./MatchBoard";

import { tr } from "../../../i18n";

/** The match of a local auction (against the bot or on one screen). Calls onDone(match) at the end. */
export default function LocalMatch({ data, teams, names, solo, onDone }) {
  const { user } = useAuth();
  const [match, setMatch] = useState(() => kickOff(teams, data, Date.now()));
  const [picks, setPicks] = useState({});
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 120);
    return () => clearInterval(id);
  }, []);

  const play2 = (chosen) => {
    const score = scoreOf(match.sides, match.events);
    const tactics = {
      A: chosen.A ?? "balance",
      B: solo ? botTactic(score.B - score.A, Math.random) : (chosen.B ?? "balance"),
    };
    setMatch(secondHalf(match, tactics, Date.now()));
  };

  useEffect(() => {
    if (match.phase === "over") {
      onDone(match);
      return;
    }
    if (now < match.endsAt) return;
    if (match.phase === "break") play2(picks);
    else setMatch(advance(match, now));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, match]);

  const onTactic = (side, tactic) => {
    const next = { ...picks, [side]: tactic };
    setPicks(next);
    if (next.A && (solo || next.B)) setTimeout(() => setMatch((m) => (m.phase === "break" ? { ...m, endsAt: 0 } : m)), 450);
  };

  // Straight to the score: whatever is left is played at once.
  const skip = () => {
    const full = match.phase === "first" || match.phase === "break" ? secondHalf(match, { A: picks.A ?? "balance", B: "balance" }, 0) : match;
    setMatch({ ...full, phase: "over" });
  };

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

  return (
    <MatchBoard
      data={data}
      match={match.phase === "over" ? { ...match, phase: "end" } : match}
      now={now}
      teams={board}
      picks={picks}
      onTactic={onTactic}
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
