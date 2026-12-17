import { useEffect, useState } from "react";
import { ArrowLeft, Play } from "lucide-react";
import { loadClubs } from "../../../lib/data";
import { hasDuelEntry } from "../../../lib/games/useDuelRoom";
import { Field, Segmented, SETTINGS_CARD, SettingsHeader } from "../common/controls";
import GameLayout from "../common/GameLayout";
import { Loader, Notice } from "../common/GameStatus";
import ModeSelect from "../common/ModeSelect";
import { BTN_GHOST, BTN_PRIMARY, FONT, SWEEP_BLUE, SWEEP_WHITE } from "../common/ui";
import { SIDES } from "../ortaq/settings";
import { LEVELS, ROUNDS, TIMES, loadSettings, saveSettings } from "./options";
import RengDuel from "./RengDuel";
import RengDuo from "./RengDuo";
import { RENG_KEYFRAMES } from "./RengParts";
import RengSolo from "./RengSolo";

import { tr } from "../../../i18n";

function NameInput({ side, value, onChange }) {
  return (
    <label className={`flex items-center overflow-hidden rounded-xl border-2 bg-surface ${SIDES[side].border}`}>
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center ${SIDES[side].solid} ${FONT} text-lg font-bold`}>{side === "A" ? 1 : 2}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={side === "A" ? tr("Oyunçu 1") : tr("Oyunçu 2")}
        maxLength={16}
        autoComplete="off"
        spellCheck={false}
        className={`h-11 min-w-0 flex-1 bg-transparent px-3 ${FONT} text-base text-ink placeholder-faint outline-none`}
      />
    </label>
  );
}

export default function RengiTap() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [settings, setSettings] = useState(loadSettings);
  const [invited] = useState(() => hasDuelEntry("reng"));
  const [mode, setMode] = useState(invited ? "friend" : null);
  const [game, setGame] = useState(invited ? 1 : 0);

  useEffect(() => {
    // Only the clubs: this game starts without waiting for the big player file.
    loadClubs()
      .then((clubs) => setData({ clubs, clubsById: new Map(clubs.map((c) => [c.id, c])) }))
      .catch((e) => setError(e.message));
  }, []);

  const save = (next) => {
    setSettings(next);
    saveSettings(next);
  };
  const set = (key) => (value) => save({ ...settings, [key]: value });
  const setName = (side) => (value) => save({ ...settings, names: { ...settings.names, [side]: value } });
  const names = { A: settings.names.A.trim() || tr("Oyunçu 1"), B: settings.names.B.trim() || tr("Oyunçu 2") };
  const solo = mode === "solo";

  let body;
  if (error) body = <Notice title={tr("Data yüklənmədi")} text={error} />;
  else if (!data) body = <Loader text={tr("Klublar yüklənir...")} />;
  else if (!mode)
    body = (
      <div className="mx-auto max-w-5xl">
        <ModeSelect
          friends
          onPick={(key) => {
            setMode(key);
            if (key === "friend") setGame((g) => g + 1);
          }}
          texts={{
            same: tr("Növbə ilə rəng seçin, yaxın olan qazanır"),
            solo: tr("10 loqo, 1000 xal, öz rekordun"),
          }}
        />
      </div>
    );
  else if (!game && mode !== "friend")
    body = (
      <section className={`mx-auto max-w-5xl ${SETTINGS_CARD}`}>
        <SettingsHeader
          title={solo ? tr("Tək oyunçu") : tr("Eyni ekran")}
          accent={tr("parametrlər")}
          sub={
            solo
              ? tr("Loqonun əsas rəngi silinib. Rəng xəritəsində gəzdikcə loqo boyanır. Əsl rəngə nə qədər yaxınsansa, o qədər çox xal alırsan.")
              : tr("Eyni loqonu növbə ilə rəngləyirsiniz. Əsl rəngə daha yaxın olan raundu qazanır.")
          }
          step={solo ? tr("Tək oyunçu") : tr("2 oyunçu")}
        />
        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
          {!solo && (
            <Field label={tr("Oyunçular")}>
              <div className="space-y-2">
                <NameInput side="A" value={settings.names.A} onChange={setName("A")} />
                <NameInput side="B" value={settings.names.B} onChange={setName("B")} />
              </div>
            </Field>
          )}
          <Field label={tr("Çətinlik")}>
            <Segmented label={tr("Çətinlik")} options={LEVELS} value={settings.level} onChange={set("level")} />
          </Field>
          <Field label={tr("Vaxt")} hint={tr("hər loqo üçün")}>
            <Segmented label={tr("Vaxt")} options={TIMES} value={settings.time} onChange={set("time")} />
          </Field>
          <Field label={tr("Loqo sayı")}>
            <Segmented label={tr("Loqo sayı")} options={ROUNDS} value={settings.rounds} onChange={set("rounds")} />
          </Field>
        </div>
        <div className="mt-7 flex flex-wrap gap-3 border-t border-edge pt-5">
          <button type="button" onClick={() => setGame((g) => g + 1)} className={BTN_PRIMARY}>
            <span aria-hidden="true" className={SWEEP_WHITE} />
            <Play className="h-4 w-4" />
            {tr("Oyuna başla")}
          </button>
          <button type="button" onClick={() => setMode(null)} className={BTN_GHOST}>
            <span aria-hidden="true" className={SWEEP_BLUE} />
            <ArrowLeft className="h-4 w-4" />
            {tr("Rejimlər")}
          </button>
        </div>
      </section>
    );
  else if (mode === "friend")
    body = <RengDuel key={game} data={data} settings={settings} onSettingsChange={save} onSettings={() => setMode(null)} />;
  else
    body = (
      <>
        {!solo ? (
          <div className="mx-auto mb-4 flex max-w-4xl justify-end">
            <button type="button" onClick={() => setGame(0)} className={BTN_GHOST}>
              <span aria-hidden="true" className={SWEEP_BLUE} />
              <ArrowLeft className="h-4 w-4" />
              {tr("Parametrlər")}
            </button>
          </div>
        ) : null}
        {solo ? (
          <RengSolo key={game} data={data} settings={settings} onSettings={() => setGame(0)} />
        ) : (
          <RengDuo key={game} data={data} settings={settings} names={names} />
        )}
      </>
    );

  return (
    <GameLayout
      eyebrow={tr("Loqo oyunu")}
      title={tr("Rəngi tap")}
      description={tr("Klub loqosunun rəngi silinib. Rəng xəritəsində əsl rəngi tap: nə qədər yaxınsansa, o qədər çox xal.")}
      compact={Boolean(data) && game > 0}
    >
      <style>{RENG_KEYFRAMES}</style>
      {body}
    </GameLayout>
  );
}
