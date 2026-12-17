import { soloRule } from "../../../lib/games/soloRules";
import { FONT } from "./ui";
import { tr } from "../../../i18n";

/** One line under a rated solo game: what right and wrong answers do to the rating. */
export default function SoloRule({ difficulty = "normal", className = "mt-6" }) {
  const { right, wrong } = soloRule(difficulty);
  return (
    <p className={`text-center ${FONT} text-sm text-faint ${className}`}>
      {tr("Reytinq: hər {right} düz cavab", { right })} <span className="font-bold text-good-hi">+1</span>
      <span className="mx-1.5 text-dim">·</span>
      {tr("hər {wrong} səhv cavab", { wrong })} <span className="font-bold text-bad-hi">−1</span>
    </p>
  );
}
