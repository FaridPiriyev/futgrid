import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "./api";
import { useAuth } from "./auth";
import { socketBase } from "./games/duelStore";
import { DUEL_GAME_PATHS, gameName } from "./games/names";
import { play } from "./sound";
import { tr } from "../i18n";

const ProfileModal = lazy(() => import("../components/social/ProfileModal"));
const InviteToast = lazy(() => import("../components/social/InviteToast"));
const FriendToast = lazy(() => import("../components/social/FriendToast"));
const FriendsDock = lazy(() => import("../components/social/FriendsDock"));

const SocialContext = createContext({
  openProfile: () => {},
  friends: null,
  refreshFriends: async () => {},
  setFriend: async () => {},
  incomingCount: 0,
  invites: [],
  acceptInvite: () => {},
  dismissInvite: () => {},
});

const TOAST_MS = 60_000;
const KEEP_MS = 10 * 60_000;

/** Browser notification while the tab is in the background (only after the user allowed it). */
function backgroundNotify(title, body, tag) {
  try {
    if (typeof document === "undefined" || !document.hidden) return;
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    const n = new Notification(title, { body, tag, icon: "/icon-192.png" });
    n.onclick = () => {
      window.focus();
      n.close();
    };
  } catch {
    // notifications are optional
  }
}

/** "(2) FutGrid ..." in the tab title until the user comes back to the tab. */
function flashTitle(count) {
  if (typeof document === "undefined" || !document.hidden) return;
  const base = document.title.replace(/^\(\d+\)\s*/, "");
  document.title = `(${count}) ${base}`;
  const restore = () => {
    if (document.hidden) return;
    document.title = document.title.replace(/^\(\d+\)\s*/, "");
    document.removeEventListener("visibilitychange", restore);
  };
  document.addEventListener("visibilitychange", restore);
}

/**
 * App-wide social layer for signed-in users:
 * - one light socket so friends see you online and can invite you from any page
 * - friend list cache
 * - a profile modal any component can open with `openProfile(username)`
 */
export function SocialProvider({ children }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [friends, setFriends] = useState(null);
  const [friendsError, setFriendsError] = useState(null);
  const [invites, setInvites] = useState([]);
  const [notices, setNotices] = useState([]);
  const socketRef = useRef(null);
  const knownInvites = useRef(new Set());
  const dismissedInvites = useRef(new Set());

  const addInvite = useCallback((invite) => {
    if (!invite?.code || !DUEL_GAME_PATHS[invite.game] || dismissedInvites.current.has(invite.code)) return;
    const isNew = !knownInvites.current.has(invite.code);
    knownInvites.current.add(invite.code);
    setInvites((list) => {
      if (list.some((i) => i.code === invite.code)) return list;
      // Timing uses this device's clock: the server's `at` can be off by minutes on some phones.
      return [...list, { ...invite, receivedAt: Date.now(), toast: true }].slice(-6);
    });
    if (!isNew) return;
    const who = invite.from?.displayName || invite.from?.name || invite.from?.username || "?";
    play("turn");
    backgroundNotify(tr("{name} səni çağırır", { name: who }), gameName(invite.game), `invite-${invite.code}`);
    flashTitle(1);
    try {
      navigator.vibrate?.([60, 40, 60]);
    } catch {
      // vibration is optional
    }
  }, []);

  // Safety net for the live socket: ask the server for pending invites every 15 s while the tab
  // is visible and right when it becomes visible again (phones put background tabs to sleep).
  useEffect(() => {
    if (!user) return undefined;
    let alive = true;
    const poll = () => {
      if (document.visibilityState !== "visible") return;
      api
        .get("/invites")
        .then((res) => {
          if (!alive) return;
          const codes = new Set((res?.invites ?? []).map((i) => i.code));
          for (const invite of res?.invites ?? []) addInvite(invite);
          // Rooms that started or closed elsewhere drop out of the list.
          setInvites((list) => {
            const next = list.filter((i) => codes.has(i.code));
            return next.length === list.length ? list : next;
          });
        })
        .catch(() => {});
    };
    poll();
    const id = setInterval(poll, 15_000);
    document.addEventListener("visibilitychange", poll);
    window.addEventListener("focus", poll);
    return () => {
      alive = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", poll);
      window.removeEventListener("focus", poll);
    };
  }, [user, addInvite]);

  const refreshFriends = useCallback(async () => {
    if (!user) {
      setFriends(null);
      return null;
    }
    try {
      const list = await api.get("/friends");
      setFriends(list);
      setFriendsError(null);
      return list;
    } catch (error) {
      setFriendsError(error?.status ?? "network");
      return null;
    }
  }, [user]);

  useEffect(() => {
    void refreshFriends();
  }, [refreshFriends]);

  useEffect(() => {
    if (!user) return undefined;
    let socket = null;
    let cancelled = false;
    // socket.io is loaded lazily so visitors who never sign in don't download it.
    void import("socket.io-client").then(({ io }) => {
      if (cancelled) return;
      socket = io(socketBase(), {
      auth: (cb) => {
        api
          .get("/auth/socket-token")
          .then(({ token }) => cb({ token }))
          .catch(() => cb({}));
      },
      withCredentials: true,
      transports: ["websocket", "polling"],
      reconnectionDelayMax: 10_000,
      });
      socketRef.current = socket;
      // Friend requests arrive live, so the other player does not have to open their account page.
      const notice = (type) => (from) => {
        if (!from?.username) return;
        void refreshFriends();
        const who = from.displayName || from.username;
        if (type === "request") {
          play("pop");
          backgroundNotify("FutGrid", tr("{name} dostluq istəyir", { name: who }), `friend-${from.username}`);
          flashTitle(1);
        }
        setNotices((list) =>
          [...list.filter((n) => n.from?.username !== from.username), { id: `${type}-${from.username}-${Date.now()}`, type, from, at: Date.now() }].slice(-3),
        );
      };
      socket.on("friend:request", notice("request"));
      socket.on("friend:accepted", notice("accepted"));
      socket.on("invite:received", addInvite);
      // The server drops sockets it can't authenticate (e.g. an expired token after the laptop slept)
      // and socket.io does not reconnect those by itself: try again with a fresh token.
      const retry = () => setTimeout(() => !cancelled && !socket.connected && socket.connect(), 4_000);
      socket.on("disconnect", (reason) => {
        if (reason === "io server disconnect") retry();
      });
      socket.on("error", (payload) => {
        if (payload?.error?.code === "UNAUTHENTICATED") retry();
      });
      socket.on("invite:gone", ({ code } = {}) => setInvites((list) => list.filter((i) => i.code !== code)));
    });
    const refresh = setInterval(() => void refreshFriends(), 60_000);
    return () => {
      cancelled = true;
      clearInterval(refresh);
      socket?.disconnect();
      socketRef.current = null;
    };
  }, [user, refreshFriends, addInvite]);

  // "Accepted" notices fade after 12 s; requests stay a minute (they are also on the account page).
  useEffect(() => {
    if (!notices.length) return undefined;
    const id = setTimeout(
      () => setNotices((list) => list.filter((n) => Date.now() - n.at < (n.type === "request" ? 60_000 : 12_000))),
      2_000,
    );
    return () => clearTimeout(id);
  }, [notices]);

  // The toast hides after a minute; the invite stays in the friends dock for 10 minutes.
  useEffect(() => {
    if (!invites.length) return undefined;
    const id = setTimeout(() => {
      const now = Date.now();
      setInvites((list) => {
        const next = list
          .filter((i) => now - i.receivedAt < KEEP_MS)
          .map((i) => (i.toast && now - i.receivedAt >= TOAST_MS ? { ...i, toast: false } : i));
        const changed = next.length !== list.length || next.some((i, k) => i !== list[k]);
        return changed ? next : list;
      });
    }, 5_000);
    return () => clearTimeout(id);
  }, [invites]);

  const setFriend = useCallback(
    async (username, action) => {
      const path = `/friends/${encodeURIComponent(username)}`;
      const result = action === "remove" ? await api.delete(path) : await api.post(path);
      void refreshFriends();
      return result;
    },
    [refreshFriends],
  );

  const dismissInvite = useCallback((code) => {
    dismissedInvites.current.add(code);
    setInvites((list) => list.filter((i) => i.code !== code));
    api.delete(`/invites/${code}`).catch(() => socketRef.current?.emit("invite:dismiss", { code }));
  }, []);

  const acceptInvite = useCallback(
    (invite) => {
      dismissInvite(invite.code);
      // The game page remounts on a new ?otaq= (see DuelEntry in App), so this also works
      // when the friend is already on that game's page.
      navigate(`${DUEL_GAME_PATHS[invite.game]}?otaq=${invite.code}`);
    },
    [navigate, dismissInvite],
  );

  const dropNotice = useCallback((id) => setNotices((list) => list.filter((n) => n.id !== id)), []);
  const answerNotice = useCallback(
    (notice, action) => {
      dropNotice(notice.id);
      void setFriend(notice.from.username, action).catch(() => {});
    },
    [dropNotice, setFriend],
  );

  const incomingCount = friends?.incoming?.length ?? 0;
  const value = useMemo(
    () => ({ openProfile: setProfile, friends, friendsError, refreshFriends, setFriend, incomingCount, invites, acceptInvite, dismissInvite }),
    [friends, friendsError, refreshFriends, setFriend, incomingCount, invites, acceptInvite, dismissInvite],
  );

  return (
    <SocialContext.Provider value={value}>
      {children}
      <Suspense fallback={null}>
        {user ? <FriendsDock /> : null}
        {profile ? <ProfileModal username={profile} onClose={() => setProfile(null)} /> : null}
        {/* One stack at the top for everything that needs an answer: game invites first
            (they expire), then friend requests. Both answer with ✓ / ✕ in place. */}
        {notices.length || invites.some((i) => i.toast) ? (
          <div
            aria-live="polite"
            className="pointer-events-none fixed inset-x-3 top-20 z-[70] flex flex-col items-end gap-2 sm:inset-x-auto sm:right-5"
          >
            {invites.some((i) => i.toast) ? (
              <InviteToast invites={invites.filter((i) => i.toast)} onAccept={acceptInvite} onDecline={dismissInvite} />
            ) : null}
            {notices.length ? (
              <FriendToast
                notices={notices}
                onAccept={(n) => answerNotice(n, "add")}
                onDecline={(n) => answerNotice(n, "remove")}
                onOpen={(n) => {
                  dropNotice(n.id);
                  setProfile(n.from.username);
                }}
                onDismiss={dropNotice}
              />
            ) : null}
          </div>
        ) : null}
      </Suspense>
    </SocialContext.Provider>
  );
}

export const useSocial = () => useContext(SocialContext);
