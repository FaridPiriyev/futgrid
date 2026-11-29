import { play } from "../../../lib/sound";
import { Lock, Monitor, User, Users, Wifi } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../../lib/auth";
import { sendToAccount } from "../../../lib/authGate";
import { FONT } from "./ui";

import { tr } from "../../../i18n";
import { requestAutoMatch } from "../../../lib/games/useDuelRoom";
const DEFAULT_MODES = [
  { key: "friend", Icon: Users, get title() {
    return tr("Dostla");
  }, get text() {
    return tr("Dostunu onlayn oyuna dəvət et");
  }, soon: true },
  { key: "online", Icon: Wifi, get title() {
    return tr("Onlayn rəqib");
  }, get text() {
    return tr("Başqa futbol azarkeşi ilə yarış");
  }, soon: true, live: true },
  { key: "same", Icon: Monitor, get title() {
    return tr("Eyni ekran");
  }, get text() {
    return tr("Dostunla eyni cihazda oyna");
  } },
  { key: "solo", Icon: User, get title() {
    return tr("Tək oyunçu");
  }, get text() {
    return tr("Sistemə qarşı oyna");
  } },
];

export default function ModeSelect({ onPick, texts = {}, friends = false, hide = [] }) {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const needsAccount = (key) => !loading && !user && (key === "friend" || key === "online");
  const modes = DEFAULT_MODES.filter((mode) => !hide.includes(mode.key)).map((mode) =>
    (mode.key === "friend" || mode.key === "online") && friends ? { ...mode, soon: false } : mode,
  );
  return (
    <div>
      <h2 className={`${FONT} text-sm font-bold uppercase tracking-wide text-soft md:text-lg`}>{tr("Rejim seç")}</h2>
      {/* As many columns as modes, so three modes don't leave an empty fourth slot. */}
      <div className={`mt-3 grid grid-cols-1 gap-2.5 sm:gap-4 md:mt-4 ${modes.length === 3 ? "sm:grid-cols-3" : modes.length === 2 ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-4"}`}>
        {[...modes].sort((a, b) => Number(Boolean(a.soon)) - Number(Boolean(b.soon))).map(({ key, Icon, title, text, soon }) => (
          <button
            key={key}
            type="button"
            disabled={soon}
            onClick={() => {
              if (needsAccount(key)) {
                sendToAccount(navigate, `${location.pathname}?onlayn=1`);
                return;
              }
              play("tap");
              if (key === "online") {
                requestAutoMatch();
                onPick("friend");
              } else onPick(key);
            }}
            className="group relative flex items-center gap-3.5 rounded-xl border border-line/10 bg-surface/85 px-4 py-3.5 text-left transition-all duration-300 sm:flex-col sm:gap-3 sm:rounded-none sm:px-5 sm:py-8 sm:text-center sm:order-none enabled:hover:-translate-y-1 enabled:hover:border-accent enabled:hover:bg-accent/10 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {!soon && needsAccount(key) ? (
              <span className={`absolute right-3 top-1/2 inline-flex -translate-y-1/2 items-center gap-1 rounded-full bg-accent/12 px-2 py-0.5 sm:top-3 sm:translate-y-0 ${FONT} text-[10px] font-bold uppercase tracking-wider text-accent`}>
                <Lock className="h-3 w-3" />
                {tr("Hesab lazımdır")}
              </span>
            ) : null}
            {soon && (
              <span className={`absolute right-3 top-1/2 -translate-y-1/2 bg-line/10 px-2 py-0.5 sm:top-3 sm:translate-y-0 ${FONT} text-[10px] font-bold uppercase tracking-wider text-soft`}>
                {tr("Tezliklə")}
              </span>
            )}
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-accent/10 sm:h-auto sm:w-auto sm:bg-transparent">
              <Icon className="h-6 w-6 text-accent-hi transition-transform duration-300 group-enabled:group-hover:scale-110 sm:h-9 sm:w-9" strokeWidth={1.6} />
            </span>
            <span className="min-w-0 sm:contents">
              <span className={`block ${FONT} text-base font-bold uppercase tracking-wide text-ink sm:text-xl`}>{title}</span>
              <span className={`block ${FONT} text-xs font-light text-muted sm:text-sm`}>{texts[key] ?? text}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
