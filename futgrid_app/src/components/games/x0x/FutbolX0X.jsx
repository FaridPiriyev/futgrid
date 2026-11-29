import { useEffect, useMemo, useState } from "react";
import { datasetFor, loadData } from "../../../lib/data";
import { buildCategoryPool } from "../../../lib/games/x0xCategories";
import GameLayout from "../common/GameLayout";
import { Loader, Notice } from "../common/GameStatus";
import X0XMatch from "./X0XMatch";
import X0XModeSelect from "./X0XModeSelect";
import X0XSettings from "./X0XSettings";
import X0XSolo from "./X0XSolo";
import X0XDuel from "./X0XDuel";
import { loadSettings, saveSettings } from "./settings";
import { hasDuelEntry } from "../../../lib/games/useDuelRoom";

import { tr } from "../../../i18n";
const TITLE = "Futbol X0X";

export default function FutbolX0X() {
  const [invited] = useState(() => hasDuelEntry("xox"));
  // "?tez=1" (home page "Play in 10 seconds"): straight into a bot game with saved/default settings.
  const [quick] = useState(() => {
    try {
      return !invited && new URLSearchParams(window.location.search).has("tez");
    } catch {
      return false;
    }
  });
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [screen, setScreen] = useState(invited || quick ? "game" : "modes");
  const [mode, setMode] = useState(invited ? "friend" : quick ? "solo" : null);
  const [settings, setSettings] = useState(loadSettings);
  const [gameKey, setGameKey] = useState(0);

  useEffect(() => {
    loadData()
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [screen]);

  const gameData = useMemo(
    () => (data ? datasetFor(data, settings.era) : null),
    [data, settings.era],
  );

  const available = useMemo(() => {
    if (!gameData) return {};
    const pool = buildCategoryPool(gameData);
    return Object.fromEntries(
      Object.entries(pool).map(([k, v]) => [k, v.length > 0]),
    );
  }, [gameData]);

  const activeSettings = useMemo(
    () => ({
      ...settings,
      categories: Object.fromEntries(
        Object.entries(settings.categories).map(([k, v]) => [
          k,
          v && Boolean(available[k]),
        ]),
      ),
    }),
    [settings, available],
  );

  const changeSettings = (next) => {
    setSettings(next);
    saveSettings(next);
  };

  const pickMode = (key) => {
    setMode(key);
    setScreen(key === "friend" ? "game" : "settings");
  };

  const start = () => {
    setGameKey((k) => k + 1);
    setScreen("game");
  };

  const toSettings = () => setScreen("settings");

  let body;
  if (error) body = <Notice title={tr("Data yüklənmədi")} text={error} />;
  else if (!data) body = <Loader text={tr("Oyunçular yüklənir...")} />;
  else if (screen === "modes") body = <X0XModeSelect onPick={pickMode} />;
  else if (screen === "settings")
    body = (
      <X0XSettings
        mode={mode}
        settings={settings}
        onChange={changeSettings}
        onStart={start}
        onBack={() => setScreen("modes")}
        available={available}
      />
    );
  else if (mode === "solo")
    body = (
      <X0XSolo
        key={gameKey}
        data={gameData}
        settings={activeSettings}
        onSettings={toSettings}
      />
    );
  else if (mode === "friend")
    body = (
      <X0XDuel
        key={gameKey}
        data={gameData}
        settings={settings}
        onSettingsChange={changeSettings}
        available={available}
        onSettings={() => setScreen("modes")}
      />
    );
  else
    body = (
      <X0XMatch
        key={gameKey}
        data={gameData}
        settings={activeSettings}
        onSettings={toSettings}
      />
    );

  return (
    <GameLayout
      eyebrow={tr("Futbol bilik oyunu")}
      title={TITLE}
      description={tr("Rejim seç, parametrləri qur və oyuna başla.")}
      compact={Boolean(data) && screen !== "modes"}
      whistle={false}
    >
      {body}
    </GameLayout>
  );
}
