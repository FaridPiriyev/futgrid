import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, Check, ChevronDown, Loader2, Swords, UserPlus, Users, X } from "lucide-react";
import { useAuth } from "../../lib/auth";
import { useSocial } from "../../lib/social";
import { DUEL_GAME_PATHS, gameName } from "../../lib/games/names";
import { play } from "../../lib/sound";
import { tr } from "../../i18n";

const FONT = "font-['Roboto_Condensed',sans-serif]";
const LABEL = `${FONT} text-[11px] font-bold uppercase tracking-[0.16em]`;

function Avatar({ person, online, size = "h-10 w-10" }) {
  const letter = (person?.displayName || person?.name || person?.username || "?").slice(0, 1).toUpperCase();
  return (
    <span className="relative shrink-0">
      {person?.avatarUrl ? (
        <img src={person.avatarUrl} alt="" className={`${size} rounded-full object-cover`} />
      ) : (
        <span className={`grid ${size} place-items-center rounded-full bg-linear-to-br from-accent/30 to-accent/10 ${FONT} text-sm font-extrabold text-accent`}>
          {letter}
        </span>
      )}
      {online !== undefined ? (
        <span className={`absolute -bottom-0.5 -right-0.5 grid h-3.5 w-3.5 place-items-center rounded-full ring-2 ring-surface ${online ? "bg-good" : "bg-line/30"}`}>
          {online ? <span className="absolute inset-0 animate-ping rounded-full bg-good/60" /> : null}
        </span>
      ) : null}
    </span>
  );
}

const ago = (at) => {
  const min = Math.floor((Date.now() - at) / 60_000);
  return min < 1 ? tr("indi") : tr("{n} dəq əvvəl", { n: min });
};

function Section({ title, count, tone = "text-muted", children }) {
  return (
    <section className="px-4 pt-3">
      <p className={`flex items-center gap-2 ${LABEL} ${tone}`}>
        {title}
        {count !== undefined ? <span className="rounded-full bg-line/10 px-1.5 py-px text-[10px] text-muted">{count}</span> : null}
        <span className="h-px flex-1 bg-line/10" />
      </p>
      {children}
    </section>
  );
}

/** "Çağır" on a friend: pick which duel game, the game opens with that friend pre-selected. */
function ChallengeButton({ username, onPick, open, setOpen }) {
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(open ? null : username)}
        aria-expanded={open}
        className={`inline-flex h-8 items-center gap-1 rounded-[9px] bg-accent-lo px-2.5 ${FONT} text-[11px] font-bold uppercase tracking-wider text-white transition-colors hover:bg-accent`}
      >
        <Swords className="h-3.5 w-3.5" />
        {tr("Çağır")}
        <ChevronDown className={`h-3 w-3 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
    </div>
  );
}

export default function FriendsDock() {
  const { user } = useAuth();
  const { friends, invites, acceptInvite, dismissInvite, setFriend, openProfile, refreshFriends } = useSocial();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(null);
  const [busy, setBusy] = useState("");
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [, tick] = useState(0);
  const [perm, setPerm] = useState(() => (typeof Notification === "undefined" ? "unsupported" : Notification.permission));
  const panelRef = useRef(null);
  const lastCount = useRef(0);
  const [bump, setBump] = useState(false);

  const incoming = friends?.incoming ?? [];
  const list = friends?.friends ?? [];
  const online = list.filter((f) => f.online);
  const offline = list.filter((f) => !f.online);
  const alerts = invites.length + incoming.length;

  // Small bounce on the tab whenever something new arrives.
  useEffect(() => {
    if (alerts > lastCount.current) {
      setBump(true);
      const id = setTimeout(() => setBump(false), 900);
      lastCount.current = alerts;
      return () => clearTimeout(id);
    }
    lastCount.current = alerts;
    return undefined;
  }, [alerts]);

  useEffect(() => {
    if (!open) return undefined;
    void refreshFriends();
    const id = setInterval(() => tick((n) => n + 1), 30_000);
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    const onDown = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target) && !e.target.closest?.("[data-friends-tab]")) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      clearInterval(id);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open, refreshFriends]);

  if (!user) return null;

  const answer = async (username, action) => {
    setBusy(username);
    try {
      await setFriend(username, action);
    } catch {
      setNote(tr("Alınmadı, yenidən cəhd et."));
    } finally {
      setBusy("");
    }
  };

  const add = async (event) => {
    event.preventDefault();
    const username = name.trim().replace(/^@/, "");
    if (!username) return;
    setBusy("@add");
    setNote("");
    try {
      const res = await setFriend(username, "add");
      setName("");
      setNote(res?.status === "friends" ? tr("Artıq dostsunuz!") : tr("İstək göndərildi."));
    } catch (error) {
      setNote(error?.status === 404 ? tr("Bu istifadəçi adı tapılmadı.") : tr("Alınmadı, yenidən cəhd et."));
    } finally {
      setBusy("");
    }
  };

  const challenge = (username, game) => {
    setPicking(null);
    setOpen(false);
    const path = DUEL_GAME_PATHS[game];
    const target = `${path}?dost=${encodeURIComponent(username)}`;
    if (window.location.pathname === path) window.location.assign(target);
    else navigate(target);
  };

  const askPermission = async () => {
    try {
      setPerm(await Notification.requestPermission());
    } catch {
      setPerm("denied");
    }
  };

  const friendRow = (friend) => (
    <li key={friend.username} className={`rounded-xl px-2 py-2 transition-colors hover:bg-line/5 ${friend.online ? "" : "opacity-60 hover:opacity-100"}`}>
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => openProfile(friend.username)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <Avatar person={friend} online={friend.online} size="h-9 w-9" />
          <span className="min-w-0">
            <span className={`block truncate ${FONT} text-sm font-extrabold uppercase text-ink`}>{friend.displayName || friend.username}</span>
            <span className={`block truncate ${FONT} text-xs ${friend.online ? "text-good-hi" : "text-faint"}`}>
              {friend.online ? tr("Onlayn") : `@${friend.username}`}
            </span>
          </span>
        </button>
        <ChallengeButton
          username={friend.username}
          open={picking === friend.username}
          setOpen={setPicking}
        />
      </div>
      {picking === friend.username ? (
        <div className="mt-2 grid grid-cols-2 gap-1.5 animate-[fgDockIn_0.18s_ease-out_both]">
          {Object.keys(DUEL_GAME_PATHS).map((game) => (
            <button
              key={game}
              type="button"
              onClick={() => challenge(friend.username, game)}
              className={`truncate rounded-[9px] border border-line/12 bg-line/4 px-2.5 py-2 text-left ${FONT} text-xs font-bold text-ink transition-colors hover:border-accent hover:text-accent`}
            >
              {gameName(game)}
            </button>
          ))}
        </div>
      ) : null}
    </li>
  );

  return (
    <>
      <style>{`
        @keyframes fgDockIn { from { opacity: 0; transform: translateY(10px) scale(.98) } to { opacity: 1; transform: none } }
        @keyframes fgDockBump { 0%,100% { transform: translateX(0) } 25% { transform: translateX(-6px) } 55% { transform: translateX(2px) } }
        @media (prefers-reduced-motion: reduce) { .fg-dock-anim { animation: none !important } }
      `}</style>

      <button
        type="button"
        data-friends-tab
        onClick={() => {
          setOpen((v) => !v);
          play("tap");
        }}
        aria-expanded={open}
        aria-label={tr("Dostlar")}
        className={`fg-dock-anim fixed bottom-24 right-0 z-40 flex items-center gap-1.5 rounded-l-lg border border-r-0 py-2 pl-1.5 pr-1 shadow-lg backdrop-blur transition-[padding,background-color,transform,opacity] hover:pr-3 md:pl-2 md:pr-1.5 ${FONT} text-[11px] font-bold uppercase tracking-[0.14em] ${
          alerts ? "border-accent/60 bg-accent-lo text-white" : "border-accent/35 bg-surface/90 text-accent"
        } ${bump ? "animate-[fgDockBump_0.6s_ease-in-out]" : ""} ${open ? "pointer-events-none translate-x-full opacity-0" : ""}`}
      >
        <span className="relative">
          <Users className="h-4 w-4" strokeWidth={2.2} />
          {alerts ? (
            <span className="absolute -right-2 -top-2 grid h-4 min-w-4 place-items-center rounded-full bg-yellow px-1 text-[9px] font-extrabold tracking-normal text-on-yellow ring-2 ring-surface">
              {alerts}
            </span>
          ) : online.length ? (
            <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-good ring-2 ring-surface" />
          ) : null}
        </span>
        <span className="hidden md:inline">{tr("Dostlar")}</span>
        {online.length ? (
          <span className={`hidden items-center gap-1 rounded-full px-1.5 py-px text-[10px] tracking-normal md:inline-flex ${alerts ? "bg-white/15" : "bg-good/15 text-good-hi"}`}>
            <span className="h-1.5 w-1.5 rounded-full bg-good" />
            {online.length}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          ref={panelRef}
          role="dialog"
          aria-label={tr("Dostlar")}
          className="fg-dock-anim fixed inset-x-3 bottom-[84px] z-[65] flex max-h-[min(34rem,calc(100dvh-140px))] animate-[fgDockIn_0.22s_cubic-bezier(0.2,0.8,0.2,1)_both] flex-col overflow-hidden rounded-2xl border border-line/12 bg-surface shadow-[0_24px_60px_-20px_rgba(0,0,0,0.65)] sm:inset-x-auto sm:right-5 sm:w-[23rem] md:bottom-5"
        >
          <header className="relative overflow-hidden border-b border-line/10 px-4 py-3.5">
            <span aria-hidden="true" className="absolute inset-0 bg-linear-to-br from-accent/20 via-transparent to-transparent" />
            <div className="relative flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent/15 text-accent">
                <Users className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className={`${FONT} text-lg font-extrabold uppercase leading-none text-ink`}>{tr("Dostlar")}</p>
                <p className={`mt-1 inline-flex items-center gap-1.5 ${FONT} text-xs text-muted`}>
                  <span className="h-1.5 w-1.5 rounded-full bg-good" />
                  {tr("{n} onlayn", { n: online.length })} · {tr("{n} dost", { n: list.length })}
                </p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label={tr("Bağla")} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-line/10 hover:text-ink">
                <X className="h-4.5 w-4.5" />
              </button>
            </div>
          </header>

          <div className="flex-1 overflow-y-auto pb-3">
            {invites.length ? (
              <Section title={tr("Oyun dəvətləri")} count={invites.length} tone="text-yellow">
                <ul className="mt-2 space-y-2">
                  {invites.map((invite) => (
                    <li key={invite.code} className="relative overflow-hidden rounded-xl border border-yellow/35 bg-yellow/8 p-2.5">
                      <div className="flex items-center gap-3">
                        <Avatar person={invite.from} />
                        <div className="min-w-0 flex-1">
                          <p className={`truncate ${FONT} text-sm font-extrabold uppercase text-ink`}>
                            {tr("{name} səni çağırır", { name: invite.from?.displayName || invite.from?.name || invite.from?.username || "?" })}
                          </p>
                          <p className={`truncate ${FONT} text-xs text-muted`}>
                            {gameName(invite.game)} · {ago(invite.receivedAt)}
                          </p>
                        </div>
                      </div>
                      <div className="mt-2 flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setOpen(false);
                            acceptInvite(invite);
                          }}
                          className={`inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[10px] bg-yellow ${FONT} text-xs font-extrabold uppercase tracking-wider text-on-yellow transition-transform hover:-translate-y-0.5`}
                        >
                          <Swords className="h-4 w-4" />
                          {tr("Qoşul")}
                        </button>
                        <button
                          type="button"
                          onClick={() => dismissInvite(invite.code)}
                          className={`h-9 rounded-[10px] border border-line/15 px-3 ${FONT} text-xs font-bold uppercase tracking-wider text-muted hover:text-ink`}
                        >
                          {tr("Rədd et")}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </Section>
            ) : null}

            {incoming.length ? (
              <Section title={tr("Dostluq istəkləri")} count={incoming.length} tone="text-accent">
                <ul className="mt-2 space-y-1">
                  {incoming.map((person) => (
                    <li key={person.username} className="flex items-center gap-3 rounded-xl bg-accent/6 px-2 py-2">
                      <button type="button" onClick={() => openProfile(person.username)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                        <Avatar person={person} size="h-9 w-9" />
                        <span className="min-w-0">
                          <span className={`block truncate ${FONT} text-sm font-extrabold uppercase text-ink`}>{person.displayName || person.username}</span>
                          <span className={`block truncate ${FONT} text-xs text-muted`}>@{person.username}</span>
                        </span>
                      </button>
                      <button type="button" disabled={busy === person.username} onClick={() => void answer(person.username, "add")} aria-label={tr("Qəbul et")} className="grid h-8 w-8 place-items-center rounded-[9px] bg-good/15 text-good-hi hover:bg-good/25 disabled:opacity-50">
                        {busy === person.username ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                      </button>
                      <button type="button" disabled={busy === person.username} onClick={() => void answer(person.username, "remove")} aria-label={tr("Rədd et")} className="grid h-8 w-8 place-items-center rounded-[9px] bg-line/8 text-muted hover:text-bad-hi disabled:opacity-50">
                        <X className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              </Section>
            ) : null}

            {online.length ? (
              <Section title={tr("Onlayn")} count={online.length} tone="text-good-hi">
                <ul className="mt-1">{online.map(friendRow)}</ul>
              </Section>
            ) : null}

            {offline.length ? (
              <Section title={tr("Oflayn")} count={offline.length}>
                <ul className="mt-1">{offline.map(friendRow)}</ul>
              </Section>
            ) : null}

            {!list.length && !incoming.length && !invites.length ? (
              <div className="px-6 pb-2 pt-6 text-center">
                <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-accent/10 text-accent">
                  <UserPlus className="h-7 w-7" />
                </span>
                <p className={`mt-3 ${FONT} text-sm text-muted`}>
                  {tr("Hələ dostun yoxdur. Reytinqdə və ya duelda oyunçunun adına toxun, profilindən əlavə et.")}
                </p>
              </div>
            ) : null}

            <form onSubmit={add} className="mx-4 mt-4 flex gap-2">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={tr("İstifadəçi adı ilə əlavə et")}
                maxLength={40}
                autoComplete="off"
                className={`h-9 min-w-0 flex-1 rounded-[10px] border border-line/15 bg-line/5 px-3 ${FONT} text-sm text-ink placeholder-faint outline-none focus:border-accent`}
              />
              <button type="submit" disabled={!name.trim() || busy === "@add"} aria-label={tr("Əlavə et")} className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-accent-lo text-white hover:bg-accent disabled:opacity-50">
                {busy === "@add" ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
              </button>
            </form>
            {note ? <p className={`mx-4 mt-2 ${FONT} text-xs text-muted`}>{note}</p> : null}
          </div>

          {perm === "default" ? (
            <button
              type="button"
              onClick={() => void askPermission()}
              className={`flex items-center justify-center gap-2 border-t border-line/10 bg-line/4 px-4 py-2.5 ${FONT} text-xs font-bold uppercase tracking-wider text-accent hover:bg-accent/10`}
            >
              <Bell className="h-4 w-4" />
              {tr("Dəvət gələndə bildiriş al")}
            </button>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
