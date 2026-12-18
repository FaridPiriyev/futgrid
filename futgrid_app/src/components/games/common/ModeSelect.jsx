import { play } from "../../../lib/sound";
import { ArrowRight, Lock, Monitor, User, Users, Wifi } from "lucide-react";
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

/** A small label on a mode card. On a phone it sits under the title (on the right it covered the text). */
function Tag({ children, tone }) {
  return (
    <span
      className={`mt-1.5 inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 sm:absolute sm:right-3 sm:top-3 sm:mt-0 ${FONT} text-[10px] font-bold uppercase tracking-wider ${tone}`}
    >
      {children}
    </span>
  );
}

/**
 * The first screen of a game. Playing alone needs no account, so it comes first and big; the
 * modes with a friend follow. `extra` adds game-specific modes ({ key, Icon, title, text }).
 */
export default function ModeSelect({ onPick, texts = {}, friends = false, hide = [], extra = [] }) {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const needsAccount = (key) => !loading && !user && (key === "friend" || key === "online");
  const modes = DEFAULT_MODES.filter((mode) => !hide.includes(mode.key)).map((mode) =>
    (mode.key === "friend" || mode.key === "online") && friends ? { ...mode, soon: false } : mode,
  );
  const solo = modes.find((mode) => mode.key === "solo");
  const others = [...extra, ...modes.filter((mode) => mode !== solo)].sort(
    (a, b) => Number(Boolean(a.soon)) - Number(Boolean(b.soon)),
  );

  const pick = (key) => {
    if (needsAccount(key)) {
      sendToAccount(navigate, `${location.pathname}?onlayn=1`);
      return;
    }
    play("tap");
    if (key === "online") {
      requestAutoMatch();
      onPick("friend");
    } else onPick(key);
  };

  return (
    <div>
      <h2 className={`${FONT} text-sm font-bold uppercase tracking-wide text-soft md:text-lg`}>{tr("Rejim seç")}</h2>

      {solo ? (
        <button
          type="button"
          onClick={() => pick("solo")}
          className="group relative mt-3 flex w-full items-center gap-3.5 overflow-hidden rounded-2xl border-2 border-accent/70 bg-accent/10 px-4 py-4 text-left transition-[border-color,background-color,translate] duration-300 hover:-translate-y-0.5 hover:border-accent hover:bg-accent/15 sm:gap-5 sm:px-6 sm:py-5 md:mt-4"
        >
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-accent text-white shadow-[0_10px_24px_-12px_var(--fg-accent)] sm:h-14 sm:w-14">
            <User className="h-6 w-6 sm:h-7 sm:w-7" strokeWidth={1.8} />
          </span>
          <span className="min-w-0 flex-1">
            <span className={`block ${FONT} text-lg font-black uppercase leading-tight tracking-wide text-ink sm:text-2xl`}>
              {solo.title}
            </span>
            <span className={`mt-0.5 block ${FONT} text-sm text-muted sm:text-base`}>{texts.solo ?? solo.text}</span>
          </span>
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2.5 ${FONT} text-sm font-bold uppercase tracking-wide text-white transition-[gap] duration-200 group-hover:gap-2.5 sm:px-5 sm:py-3 sm:text-base`}
          >
            {tr("Oyna")}
            <ArrowRight className="h-4 w-4" />
          </span>
        </button>
      ) : null}

      {others.length ? (
        <>
          {solo ? (
            <p className={`mt-6 ${FONT} text-xs font-bold uppercase tracking-[0.16em] text-faint md:text-sm`}>{tr("Başqa rejimlər")}</p>
          ) : null}
          <div
            className={`mt-2.5 grid grid-cols-1 gap-2.5 sm:gap-3 ${
              others.length >= 4 ? "sm:grid-cols-2 lg:grid-cols-4" : others.length === 3 ? "sm:grid-cols-3" : others.length === 2 ? "sm:grid-cols-2" : ""
            }`}
          >
            {others.map(({ key, Icon, title, text, soon }) => (
              <button
                key={key}
                type="button"
                disabled={soon}
                onClick={() => pick(key)}
                className="group relative flex items-center gap-3.5 rounded-xl border border-line/10 bg-surface/85 px-4 py-3.5 text-left transition-all duration-300 sm:flex-col sm:gap-2.5 sm:px-5 sm:py-6 sm:text-center enabled:hover:-translate-y-1 enabled:hover:border-accent enabled:hover:bg-accent/10 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-accent/10 sm:h-auto sm:w-auto sm:bg-transparent">
                  <Icon className="h-6 w-6 text-accent-hi transition-transform duration-300 group-enabled:group-hover:scale-110 sm:h-8 sm:w-8" strokeWidth={1.6} />
                </span>
                <span className="flex min-w-0 flex-col sm:contents">
                  <span className={`block ${FONT} text-base font-bold uppercase tracking-wide text-ink sm:text-lg`}>{title}</span>
                  <span className={`block ${FONT} text-xs text-muted sm:text-sm`}>{texts[key] ?? text}</span>
                  {!soon && needsAccount(key) ? (
                    <Tag tone="bg-accent/12 text-accent-hi">
                      <Lock className="h-3 w-3" />
                      {tr("Hesab lazımdır")}
                    </Tag>
                  ) : null}
                  {soon ? <Tag tone="bg-line/10 text-soft">{tr("Tezliklə")}</Tag> : null}
                </span>
              </button>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
