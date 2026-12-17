import { cue } from "../../../lib/sound";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  Eye,
  Flag,
  Settings2,
  Shuffle,
  Target,
} from "lucide-react";
import {
  cellCats,
  checkAnswer,
  generateGrid,
  isFull,
  multipleChoice,
} from "../../../lib/games/x0x";
import { seeded, seedFrom, todayKey, todayLabel } from "../../../lib/random";
import { useRankedGame } from "../../../lib/games/useRankedSession";
import PlayerSearch from "../common/PlayerSearch";
import SoloRule from "../common/SoloRule";
import ResultModal from "../common/ResultModal";
import { Notice } from "../common/GameStatus";
import {
  BTN_GHOST,
  BTN_PRIMARY,
  FONT,
  SWEEP_BLUE,
  SWEEP_WHITE,
} from "../common/ui";
import X0XBoard from "./X0XBoard";
import X0XChoices from "./X0XChoices";
import { catText } from "./CategoryHeader";

import { tr } from "../../../i18n";
const GUESSES = 9;
const emptyBoard = () => Array(9).fill(null);

function seedKey(settings) {
  const cats = Object.entries(settings.categories)
    .filter(([, v]) => v)
    .map(([k]) => k)
    .sort()
    .join(",");
  return `${todayKey()}|${settings.era}|${settings.difficulty}|${cats}`;
}

export default function X0XSolo({ data, settings, onSettings }) {
  const [daily, setDaily] = useState(true);
  const ranked = useRankedGame({
    game: "xox",
    difficulty: settings.difficulty,
    settings: { difficulty: settings.difficulty, categories: settings.categories },
  });
  const randomRef = useRef(Math.random);
  const finishedRef = useRef(false);
  const lastMoveRef = useRef(0);
  const [grid, setGrid] = useState(undefined);
  const [board, setBoard] = useState(emptyBoard);
  const [left, setLeft] = useState(GUESSES);
  const [activeCell, setActiveCell] = useState(null);
  const [choices, setChoices] = useState([]);
  const [feedback, setFeedback] = useState(null);
  const [over, setOver] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [reveal, setReveal] = useState(false);

  const start = useCallback(
    async (isDaily) => {
      finishedRef.current = false;
      let random;
      if (isDaily) {
        random = seeded(seedFrom(seedKey(settings)));
      } else {
        randomRef.current = Math.random;
        const rankedRandom = await ranked.begin();
        randomRef.current = rankedRandom ?? Math.random;
        random = randomRef.current;
      }
      setDaily(isDaily);
      setGrid(
        generateGrid(data, {
          difficulty: settings.difficulty,
          categories: settings.categories,
          random,
        }),
      );
      setBoard(emptyBoard());
      setLeft(GUESSES);
      setActiveCell(null);
      setChoices([]);
      setFeedback(null);
      setOver(false);
      setShowResult(false);
      setReveal(false);
      lastMoveRef.current = Date.now();
    },
    [data, settings, ranked.begin],
  );

  useEffect(() => {
    void start(true);
  }, [start]);

  const score = board.filter(Boolean).length;
  const rarity = useMemo(() => {
    if (!grid) return 0;
    return board.reduce(
      (sum, b, i) =>
        b ? sum + Math.round(100 / Math.max(1, grid.answers[i])) : sum,
      0,
    );
  }, [board, grid]);

  const finish = () => {
    setOver(true);
    setActiveCell(null);
    setChoices([]);
    setShowResult(true);
    if (!daily && !finishedRef.current) {
      finishedRef.current = true;
      void ranked.complete();
    }
  };

  const pickCell = (cell) => {
    lastMoveRef.current = Date.now();
    setActiveCell(cell);
    setFeedback(null);
    setChoices(
      settings.multipleChoice ? multipleChoice(data, grid, cell, board) : [],
    );
  };

  const answer = (player) => {
    const cell = activeCell;
    const status = checkAnswer(grid, cell, player, board);
    const remaining = left - 1;
    setLeft(remaining);
    setActiveCell(null);
    setChoices([]);

    let next = board;
    if (status === "ok") {
      next = [...board];
      next[cell] = { mark: "solo", playerId: player.id, name: player.name };
      if (!daily) {
        ranked.record({
          round: cell,
          playerId: player.id,
          ms: Math.max(0, Date.now() - lastMoveRef.current),
        });
      }
      setBoard(next);
      setFeedback(cue({ type: "ok", text: tr("{name} düzgündür!", { name: player.name }) }));
    } else {
      // A player already on the board only costs a try, it is not a wrong answer.
      if (!daily && status === "wrong") {
        ranked.record({ round: cell, playerId: player.id, ms: Math.max(0, Date.now() - lastMoveRef.current) });
      }
      setFeedback(cue({
        type: "wrong",
        text:
          status === "used"
            ? tr("{name} artıq istifadə olunub.", { name: player.name })
            : tr("{name} bu xanaya uyğun deyil.", { name: player.name }),
      }));
    }
    if (isFull(next) || remaining <= 0) finish();
  };

  const [rowCat, colCat] =
    activeCell !== null && grid ? cellCats(grid, activeCell) : [];

  const corner = (
    <span className="text-center">
      <span
        className={`block ${FONT} text-3xl font-bold leading-none text-white md:text-5xl`}
      >
        {left}
      </span>
      <span
        className={`mt-1 block ${FONT} text-[10px] font-bold uppercase tracking-wider text-white/90 md:text-xs`}
      >
        {tr("cəhd qalıb")}
      </span>
    </span>
  );

  if (grid === null) {
    return (
      <Notice
        title={tr("Cədvəl yaradılmadı")}
        text={tr("Bu parametrlərlə uyğun cədvəl tapılmadı. Çətinliyi və ya kateqoriyaları dəyiş.")}
      />
    );
  }
  if (!grid) return null;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(340px,400px)] lg:gap-6">
      <div className="flex flex-col gap-3 lg:col-start-2 lg:row-start-1">
        <div className="grid grid-cols-3 gap-2">
          <Stat
            Icon={daily ? CalendarDays : Shuffle}
            label={daily ? tr("Günün cədvəli") : tr("Təsadüfi")}
            value={daily ? todayLabel() : tr("Məşq")}
          />
          <Stat Icon={Target} label={tr("Xal")} value={`${score} / 9`} />
          <Stat Icon={Eye} label={tr("Nadirlik")} value={rarity} />
        </div>

        <PlayerSearch
          data={data}
          disabled={activeCell === null || settings.multipleChoice || over}
          focusKey={`${activeCell}-${left}`}
          placeholder={
            activeCell !== null
              ? `${catText(rowCat)} × ${catText(colCat)}`
              : over
                ? tr("Oyun bitdi")
                : tr("Əvvəlcə xana seç")
          }
          onSelect={answer}
          onCancel={() => setActiveCell(null)}
        />

        {settings.multipleChoice && activeCell !== null && !over && (
          <X0XChoices options={choices} onSelect={answer} />
        )}

        <div
          aria-live="polite"
          className={`min-h-11 border-l-2 px-4 py-2.5 ${FONT} text-sm md:text-base ${
            feedback?.type === "ok"
              ? "border-l-good bg-good-lo/10 text-good-hi"
              : feedback?.type === "wrong"
                ? "border-l-bad-lo bg-bad-lo/10 text-bad-hi"
                : "border-l-line/20 bg-line/5 text-muted"
          }`}
        >
          {feedback?.text ??
            tr("Hər cavab bir cəhd aparır. Az adamın tapdığı xanalar daha çox nadirlik xalı verir.")}
        </div>
        {!daily && <SoloRule difficulty={settings.difficulty} className="" />}
      </div>

      <div className="mx-auto w-full lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:max-w-[calc((100svh-25rem)*1.33)]">
        <X0XBoard
          data={data}
          grid={grid}
          board={board}
          activeCell={activeCell}
          locked={over}
          reveal={reveal && over}
          canPick={(cell) => !board[cell]}
          onPick={pickCell}
          corner={corner}
        />
      </div>

      <div className="flex flex-wrap gap-2 lg:col-start-2 lg:row-start-2 lg:content-start">
        {over && (
          <button
            type="button"
            onClick={() => setReveal((v) => !v)}
            className={BTN_GHOST}
          >
            <span aria-hidden="true" className={SWEEP_BLUE} />
            <Eye className="h-4 w-4" />
            {reveal ? tr("Gizlət") : tr("Cavablar")}
          </button>
        )}
        <button
          type="button"
          onClick={() => start(false)}
          className={over ? BTN_PRIMARY : BTN_GHOST}
        >
          <span
            aria-hidden="true"
            className={over ? SWEEP_WHITE : SWEEP_BLUE}
          />
          <Shuffle className="h-4 w-4" />
          {tr("Təsadüfi")}
        </button>
        {!daily && (
          <button
            type="button"
            onClick={() => start(true)}
            className={BTN_GHOST}
          >
            <span aria-hidden="true" className={SWEEP_BLUE} />
            <CalendarDays className="h-4 w-4" />
            {tr("Günün cədvəli")}
          </button>
        )}
        {!over && (
          <button type="button" onClick={finish} className={BTN_GHOST}>
            <span aria-hidden="true" className={SWEEP_BLUE} />
            <Flag className="h-4 w-4" />
            {tr("Təslim ol")}
          </button>
        )}
        <button type="button" onClick={onSettings} className={BTN_GHOST}>
          <span aria-hidden="true" className={SWEEP_BLUE} />
          <Settings2 className="h-4 w-4" />
          {tr("Parametrlər")}
        </button>
      </div>

      <ResultModal
        open={showResult}
        onClose={() => setShowResult(false)}
        eyebrow={daily ? tr("Günün cədvəli") : tr("Təsadüfi cədvəl")}
        title={score === 9 ? tr("Mükəmməl cədvəl!") : `${score} / 9 xana`}
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                setShowResult(false);
                setReveal(true);
              }}
              className={BTN_PRIMARY}
            >
              <span aria-hidden="true" className={SWEEP_WHITE} />
              {tr("Cavablara bax")}
            </button>
            <button
              type="button"
              onClick={() => start(false)}
              className={BTN_GHOST}
            >
              <span aria-hidden="true" className={SWEEP_BLUE} />
              {tr("Təsadüfi cədvəl")}
            </button>
          </>
        }
      >
        <p className={`${FONT} text-base text-muted`}>
          {tr("Nadirlik xalı:")}{" "} <span className="font-bold text-ink">{rarity}</span>
        </p>
        <p className={`mt-1 ${FONT} text-sm text-faint`}>
          {tr("Mümkün cavablar:")}{" "} {grid.answers.reduce((a, b) => a + b, 0)}
        </p>
      </ResultModal>
    </div>
  );
}

function Stat({ Icon, label, value }) {
  return (
    <div className="min-w-0 border border-line/10 bg-line/5 px-3 py-2">
      <span
        className={`flex items-center gap-1.5 ${FONT} text-[10px] uppercase tracking-[0.15em] text-faint md:text-xs`}
      >
        <Icon className="h-3.5 w-3.5 text-accent-hi" />
        {label}
      </span>
      <span
        className={`mt-0.5 block truncate ${FONT} text-lg font-bold text-ink md:text-xl`}
      >
        {value}
      </span>
    </div>
  );
}
