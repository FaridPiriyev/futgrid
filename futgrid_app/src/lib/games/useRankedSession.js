import { useCallback, useEffect, useRef, useState } from "react";
import { api, queuePendingResult } from "../api";
import { seeded } from "../random";
import { tr } from "../../i18n";
import { gameName } from "./names";
import { play } from "../sound";
import { checkAchievements } from "../achievements";

/** How long a game waits for the server before it starts as an unrated practice game. */
const START_TIMEOUT_MS = 2500;

const notice = (detail) => {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("fg:notice", { detail }));
};

/** Tell the player when a finished game earned no points, instead of failing silently. */
function announce(result, game) {
  if (result?.rating && typeof window !== "undefined") {
    const { after, delta, overallAfter, streak = 0, need } = result.rating;
    let detail;
    if (delta > 0 || !need) {
      if (delta > 0) play("coin");
      detail = tr("{game} reytinqi: {after} ({sign}{delta}) · Ümumi reytinq: {overall}", {
        game: gameName(game),
        after: Math.round(after),
        sign: delta > 0 ? "+" : "",
        delta: Math.round(delta),
        overall: Math.round(overallAfter),
      });
    } else if (streak > 0) {
      // Bot games: +1 per run of correct answers in a row; show how far the run is.
      detail = tr("{game}: ardıcıl {streak}/{need} düzgün cavab. Daha {left} düzgün cavab +1 reytinq verəcək.", {
        game: gameName(game),
        streak,
        need,
        left: need - streak,
      });
    } else {
      detail = tr("{game}: seriya qırıldı, reytinq dəyişmədi. Ardıcıl {need} düzgün cavab +1 reytinq verir.", {
        game: gameName(game),
        need,
      });
    }
    window.dispatchEvent(new CustomEvent("fg:notice", { detail }));
    return;
  }
  if (result?.counted && !result.rating && result.account === "unverified" && typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("fg:notice", {
        detail: tr("E-poçtunu təsdiqlə — xallar yalnız təsdiqlənmiş hesaba yazılır."),
      }),
    );
    return;
  }
  if (
    result?.counted &&
    !result.rating &&
    result.account !== "ok" &&
    result.reason === "session" &&
    typeof window !== "undefined"
  ) {
    // A guest finished a game: points aren't saved without an account.
    window.dispatchEvent(
      new CustomEvent("fg:notice", {
        detail: tr("Əla oyun! Hesab açsan, bu nəticələr reytinqinə yazılacaq — hamı 1000 xalla başlayır."),
      }),
    );
    return;
  }
  const text =
    result?.reason === "flagged"
      ? tr("Bu oyunun nəticəsi avtomatik yoxlamaya düşdü və xal verilmədi. Narahat olma, növbəti oyunlar adi qaydada sayılır.")
      : result?.reason === "daily_limit"
        ? tr("Bu oyun üçün bugünkü reytinq limiti doldu — xallar sabah yenidən sayılacaq.")
        : null;
  if (text && typeof window !== "undefined") window.dispatchEvent(new CustomEvent("fg:notice", { detail: text }));
}

export function useRankedSession({ game, mode = "ranked", difficulty = "normal", settings = {} }) {
  const sessionRef = useRef(null);
  const startedAtRef = useRef(0);
  const requestIdRef = useRef(0);
  const settingsRef = useRef(settings);
  const [session, setSession] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const start = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setBusy(true);
    try {
      const created = await api.post("/sessions", {
        game,
        mode,
        difficulty,
        settings: settingsRef.current,
      });
      if (requestId !== requestIdRef.current) return null;
      sessionRef.current = created;
      startedAtRef.current = Date.now();
      setSession(created);
      return created;
    } catch {
      if (requestId === requestIdRef.current) {
        sessionRef.current = null;
        setSession(null);
      }
      return null;
    } finally {
      if (requestId === requestIdRef.current) setBusy(false);
    }
  }, [game, mode, difficulty]);

  const cancel = useCallback(() => {
    requestIdRef.current++;
    sessionRef.current = null;
    setSession(null);
    setBusy(false);
  }, []);

  const finish = useCallback(async (answers, durationMs) => {
    const current = sessionRef.current;
    if (!current) return null;
    const payload = {
      answers,
      durationMs: durationMs ?? Math.max(0, Date.now() - startedAtRef.current),
    };
    try {
      const result = await api.post(`/sessions/${current.sessionId}/finish`, payload);
      announce(result, game);
      checkAchievements();
      return result;
    } catch (error) {
      if (!error?.status || error.status >= 500 || error.status === 429) {
        queuePendingResult({ sessionId: current.sessionId, answers: payload.answers });
        notice(tr("Nəticən saxlanıldı — server cavab verən kimi reytinqinə yazılacaq."));
      }
      return null;
    } finally {
      sessionRef.current = null;
      setSession(null);
    }
  }, [game]);

  const random = session ? seeded(session.seed) : null;

  const isOpen = useCallback(() => Boolean(sessionRef.current), []);

  return { start, finish, cancel, isOpen, session, random, busy, active: Boolean(session) };
}

export function useRankedGame({ game, difficulty = "normal", settings = {} }) {
  const session = useRankedSession({ game, difficulty, settings });
  const answersRef = useRef([]);

  const begin = useCallback(async ({ keepAnswers = false } = {}) => {
    answersRef.current = [];
    let timer;
    const timeout = new Promise((resolve) => {
      timer = setTimeout(() => resolve(null), START_TIMEOUT_MS);
    });
    const started = await Promise.race([session.start(), timeout]);
    clearTimeout(timer);
    if (!started) {
      session.cancel();
      return null;
    }
    // The board is dealt again from the server's seed, so an answer given to the board shown while
    // waiting must not be sent: the server would count it as wrong and break the run.
    if (!keepAnswers) answersRef.current = [];
    return seeded(started.seed);
  }, [session.start, session.cancel]);

  const record = useCallback((answer) => {
    answersRef.current = [...answersRef.current, answer];
  }, []);

  const complete = useCallback(async () => {
    const answers = answersRef.current;
    answersRef.current = [];
    if (!session.isOpen()) {
      if (answers.length) notice(tr("Bu oyun reytinqə yazılmadı: serverlə əlaqə qurulmadı. Növbəti oyun adi qaydada sayılacaq."));
      return null;
    }
    return session.finish(answers);
  }, [session.finish, session.isOpen]);

  return { begin, record, complete, session: session.session, busy: session.busy };
}

export function sessionSeed(session) {
  return session?.seed ?? null;
}
