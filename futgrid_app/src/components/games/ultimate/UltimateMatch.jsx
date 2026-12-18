import { useMemo } from "react";
import { useAuth } from "../../../lib/auth";
import { teamScore, ultimateSquads } from "../../../lib/games/ultimate";
import LocalMatch from "../auksion/LocalMatch";
import { MATCH_KEYFRAMES } from "../auksion/MatchBoard";

import { tr } from "../../../i18n";

/** Your eleven against a legendary side, on the auction's match engine. */
export default function UltimateMatch({ data, lineup, opponent, onDone }) {
  const { user } = useAuth();
  const { squads, people } = useMemo(() => ultimateSquads(lineup, opponent.combo), [lineup, opponent]);
  const club = opponent.combo.club;
  const board = [
    {
      key: "A",
      name: user ? user.displayName || user.username || tr("Sənin 11-in") : tr("Sənin 11-in"),
      avatar: user?.avatarUrl,
      controls: true,
      total: teamScore(lineup).overall,
    },
    { key: "B", name: `${club.name} ${opponent.combo.eraText ?? ""}`.trim(), avatar: club.logo_url, logo: true, controls: false, total: opponent.rating },
  ];
  const lookup = (id) => (typeof id === "string" && id.startsWith("L:") ? people.get(id) : data.playersById.get(id));
  return (
    <>
      <style>{MATCH_KEYFRAMES}</style>
      <LocalMatch data={data} squads={squads} board={board} solo onDone={onDone} lookup={lookup} />
    </>
  );
}
