import { Link } from "react-router-dom";
import player from "../assets/hero/player.webp";
import ballBlue from "../assets/hero/ball-blue.webp";
import ballGold from "../assets/hero/ball-gold.webp";
import { tr } from "../i18n";

/**
 * The picture beside the home page title: four game cards over a football pitch. Every card is a
 * link to its game. It is drawn on a fixed board and scaled as a whole: `u(n)` is n board units,
 * and one unit is the stage width divided by the board width.
 */
const FONT = "font-display";
const BODY = "font-sans";
const u = (n) => `calc(var(--u) * ${n})`;

const CARD = {
  background: "linear-gradient(150deg, #20242f 0%, #191d29 45%, #151926 100%)",
  border: `${u(1.9)} solid rgba(255, 255, 255, 0.11)`,
  boxShadow: `0 ${u(24)} ${u(50)} ${u(-18)} rgba(0, 0, 0, 0.75)`,
};
const CELL = {
  background: "linear-gradient(145deg, #2d3240, #232836)",
  border: `${u(1.4)} solid rgba(255, 255, 255, 0.09)`,
};

/** A block placed by its centre. */
const at = (x, y, w, h) => ({ left: u(x - w / 2), top: u(y - h / 2), width: u(w), height: u(h) });

/** Text placed by its left edge and vertical centre. */
function Label({ x, y, size, className = "", children }) {
  return (
    <span
      className={`absolute -translate-y-1/2 whitespace-nowrap leading-none ${className}`}
      style={{ left: u(x), top: u(y), fontSize: u(size) }}
    >
      {children}
    </span>
  );
}

function GameCard({ to, label, box, rotate, children }) {
  const [x, y, w, h] = box;
  return (
    <Link
      to={to}
      aria-label={label}
      className="absolute z-10 block transition-[translate,scale,filter] duration-300 ease-out hover:z-30 hover:scale-[1.04] hover:brightness-110 focus-visible:z-30 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent motion-reduce:transition-none"
      style={{ ...at(x, y, w, h), ...CARD, borderRadius: u(22), rotate: `${rotate}deg` }}
    >
      <span aria-hidden="true">{children}</span>
    </Link>
  );
}

const Title = ({ y = 35, x = 23, children }) => (
  <Label x={x} y={y} size={23.5} className={`${FONT} font-bold uppercase text-white`}>
    {children}
  </Label>
);
const Sub = ({ y = 64, x = 23, children }) => (
  <Label x={x} y={y} size={18.5} className={`${BODY} text-[#a3a9b8]`}>
    {children}
  </Label>
);

function Cross({ box }) {
  return (
    <svg viewBox="0 0 32 32" className="absolute overflow-visible" style={{ ...at(...box), filter: `drop-shadow(0 0 ${u(6)} rgba(45, 95, 255, 0.75))` }}>
      <path d="M1 3 31 29M29 1 3 31" fill="none" stroke="#3f74f5" strokeWidth="4.6" />
    </svg>
  );
}

function Ring({ box }) {
  return (
    <svg viewBox="0 0 38 38" className="absolute overflow-visible" style={{ ...at(...box), filter: `drop-shadow(0 0 ${u(6)} rgba(240, 185, 40, 0.5))` }}>
      <circle cx="19" cy="19" r="16.6" fill="none" stroke="#f1c232" strokeWidth="4.2" />
    </svg>
  );
}

/** Juventus has a black mark: shown white on the dark card. */
const Logo = ({ name, box }) => (
  <img
    src={`/images/hero-logos/${name}.webp`}
    alt=""
    decoding="async"
    className={`absolute object-contain ${name === "juventus" ? "brightness-0 invert" : ""}`}
    style={at(...box)}
  />
);

// ---- the four cards -----------------------------------------------------------------------------
const X0X_CELLS = ["real-madrid", "fc-barcelona", "manchester-city", "ac-milan", "bayern-munich", "O", "X", "O", "juventus"];

function X0XCard({ box }) {
  return (
    <GameCard to="/oyunlar/futbol-x0x" label={tr("Futbol X0X")} box={box} rotate={-7.4}>
      <Title>{tr("Futbol X0X")}</Title>
      <Sub>{tr("Sən vs Bot")}</Sub>
      <Cross box={[198, 49, 31, 31]} />
      {X0X_CELLS.map((mark, i) => {
        const x = 56 + (i % 3) * 70.8;
        const y = 126.5 + Math.floor(i / 3) * 72.4;
        return (
          <span key={i}>
            <span className="absolute" style={{ ...at(x, y, 63, 63), ...CELL, borderRadius: u(9) }} />
            {mark === "X" ? (
              <Cross box={[x, y, 31, 31]} />
            ) : mark === "O" ? (
              <Ring box={[x, y, 38, 38]} />
            ) : (
              <Logo name={mark} box={[x, y, 43, 43]} />
            )}
          </span>
        );
      })}
    </GameCard>
  );
}

const PATH = [
  ["ajax", "Ajax", 41],
  ["liverpool", "Liverpool", 115.5],
  ["fc-barcelona", "Barcelona", 190],
  ["atletico-madrid", "Atletico", 263.5],
];

function CareerCard({ box }) {
  return (
    <GameCard to="/oyunlar/karyera-yolu" label={tr("Karyera yolu")} box={box} rotate={-3.2}>
      <Title x={21.5}>{tr("Karyera yolu")}</Title>
      <Sub x={21.5}>{tr("Kimi axtarırıq?")}</Sub>
      {PATH.map(([logo, name, x], i) => (
        <span key={logo}>
          <Logo name={logo} box={[x, 116.5, 41, 43]} />
          <span
            className={`absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap leading-none ${BODY} text-[#a3a9b8]`}
            style={{ left: u(x), top: u(155), fontSize: u(14.5) }}
          >
            {name}
          </span>
          {i < PATH.length - 1 ? <Arrow box={[x + 37, 117, 17, 13]} /> : null}
        </span>
      ))}
    </GameCard>
  );
}

function Arrow({ box, color = "#8a90a0", width = 1.7 }) {
  return (
    <svg viewBox="0 0 17 13" className="absolute" style={at(...box)}>
      <path d="M1 6.5h14M10 1.3l5.4 5.2L10 11.7" fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const TILE = { miss: "#343a48", near: "#c8a22c", hit: "#4c9a53" };
const ROWS = [
  [["M", "miss"], ["A", "miss"], ["R", "near"], ["D", "hit"], ["T", "hit"]],
  [["D", "near"], ["O", "hit"], ["S", "miss"], ["L", "near"], ["L", "miss"]],
  [[], [], [], [], []],
];

function WordleCard({ box }) {
  return (
    <GameCard to="/oyunlar/futbol-wordle" label={tr("Futbol Wordle")} box={box} rotate={7}>
      <Title y={37}>{tr("Futbol Wordle")}</Title>
      <Sub y={64.5}>{tr("Günün 5 hərfli sözü")}</Sub>
      {ROWS.flatMap((row, r) =>
        row.map(([letter, mark], i) => (
          <span
            key={`${r}${i}`}
            lang="en"
            className={`absolute grid place-items-center leading-none ${BODY} font-bold text-white`}
            style={{
              ...at(39.5 + i * 36.6, 110 + r * 37, 32.5, 32.5),
              fontSize: u(18),
              borderRadius: u(5.5),
              background: mark ? TILE[mark] : "transparent",
              border: mark ? undefined : `${u(1.6)} solid rgba(255, 255, 255, 0.13)`,
            }}
          >
            {letter}
          </span>
        )),
      )}
    </GameCard>
  );
}

function DailyCard({ box, day }) {
  const [x, y, w, h] = box;
  return (
    <Link
      to="/oyunlar/futbol-wordle"
      aria-label={`${tr("Günün oyunçusu")}: ${tr("Bu gün kim gizlənib?")}`}
      className="group/daily absolute z-20 block transition-[translate,box-shadow] duration-300 ease-out hover:-translate-y-1.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent motion-reduce:transition-none"
      style={{
        ...at(x, y, w, h),
        borderRadius: u(25),
        border: `${u(3.4)} solid transparent`,
        background:
          "radial-gradient(62% 34% at 52% 40%, rgba(120, 92, 22, 0.42), transparent) padding-box, linear-gradient(165deg, #151a27 0%, #141823 45%, #131826 100%) padding-box, linear-gradient(128deg, #3a6cf0 0%, #3157bd 22%, #4a4e59 46%, #5b553f 58%, #c7a236 82%, #f0c443 100%) border-box",
        boxShadow: `0 ${u(30)} ${u(70)} ${u(-22)} rgba(0, 0, 0, 0.85)`,
      }}
    >
      <span aria-hidden="true">
        <Label x={28} y={42} size={22.5} className={`${FONT} font-semibold uppercase text-[#f3bf45]`}>
          {tr("Günün oyunçusu")}
        </Label>
        <span
          className={`absolute -translate-y-1/2 leading-none ${FONT} font-bold text-[#4a7bf0]`}
          style={{ right: u(28), top: u(43), fontSize: u(28.5) }}
        >
          #{day}
        </span>
        <img
          src={player}
          alt=""
          fetchPriority="high"
          decoding="async"
          className="absolute max-w-none"
          style={{ left: u(33.2), top: u(67.2), width: u(288), height: u(291) }}
        />
        <Label x={28} y={329} size={30.5} className={`${FONT} font-bold text-white`}>
          {tr("Bu gün kim gizlənib?")}
        </Label>
        {Array.from({ length: 6 }, (_, i) => (
          <span
            key={i}
            className={`absolute grid place-items-center leading-none ${BODY} font-bold text-white`}
            style={{
              ...at(49.2 + i * 50.6, 391, 43.5, 43.5),
              fontSize: u(22),
              borderRadius: u(8),
              background: "linear-gradient(160deg, #303645, #262b39)",
              border: `${u(1.5)} solid rgba(255, 255, 255, 0.14)`,
            }}
          >
            ?
          </span>
        ))}
        <span
          className={`absolute flex -translate-y-1/2 items-center whitespace-nowrap leading-none ${FONT} font-semibold text-[#4d80f2]`}
          style={{ left: u(28), top: u(448), fontSize: u(23.5), gap: u(14) }}
        >
          {tr("Tapmacanı həll et")}
          <svg viewBox="0 0 17 13" className="transition-transform duration-300 group-hover/daily:translate-x-1" style={{ width: u(18), height: u(14) }}>
            <path d="M1 6.5h14M10 1.3l5.4 5.2L10 11.7" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </span>
    </Link>
  );
}

// ---- background ---------------------------------------------------------------------------------
function Pitch({ box }) {
  return (
    <svg viewBox="128 30 800 722" className="absolute text-line/16" style={box} preserveAspectRatio="none">
      <g fill="none" stroke="currentColor" strokeWidth="2.3" vectorEffect="non-scaling-stroke">
        <path d="M255 48H809L924 733H131Z" />
        <path d="M491 48V34H571V48M446 48 448 84H616L614 48" />
        <path d="M359 48 345 153H714L703 48" />
        <path d="M300 733 313 606H745L755 733" />
        <path d="M417 733 419 687H636L638 733M478 733V748H578V733" />
        <path d="M198 364H862" />
        <ellipse cx="529" cy="364" rx="105" ry="80" />
        <path d="M252 66Q274 66 280 48M783 48Q790 66 812 66M136 709Q160 711 162 733M894 733Q895 712 920 710" />
      </g>
      <g fill="currentColor">
        <ellipse cx="531" cy="115" rx="5" ry="3.6" />
        <ellipse cx="528" cy="653" rx="5" ry="3.6" />
      </g>
    </svg>
  );
}

const Dot = ({ x, y, r, color, glow }) => (
  <span className="absolute rounded-full" style={{ ...at(x, y, r * 2, r * 2), background: color, boxShadow: `0 0 ${u(r * 3)} ${u(r * 0.7)} ${glow}` }} />
);

const Ball = ({ src, x, y, size, glow }) => (
  <img src={src} alt="" decoding="async" className="absolute" style={{ ...at(x, y, size, size), filter: `drop-shadow(0 0 ${u(size / 4)} ${glow}) drop-shadow(0 0 ${u(size / 3)} ${glow})` }} />
);

const BLUE = "#2b5be8";
const BLUE_GLOW = "rgba(35, 80, 235, 0.5)";
const GOLD_GLOW = "rgba(225, 165, 25, 0.45)";

function Stage({ width, height, className, children }) {
  return (
    <div className={`@container relative ${className}`} style={{ aspectRatio: `${width} / ${height}` }}>
      <div className="absolute inset-0" style={{ "--u": `calc(100cqw / ${width})` }}>
        {children}
      </div>
    </div>
  );
}

const glow = (x, y, rx, ry, color) => `radial-gradient(${u(rx)} ${u(ry)} at ${u(x)} ${u(y)}, ${color}, transparent)`;

export default function HeroArt({ day, className = "" }) {
  return (
    <div className={className}>
      {/* Wide board: tablets and computers. */}
      <Stage width={980} height={740} className="hidden sm:block">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute light:opacity-45"
          style={{
            inset: u(-60),
            background: [
              glow(330, 350, 330, 330, "rgba(18, 58, 175, 0.34)"),
              glow(730, 350, 290, 330, "rgba(150, 108, 8, 0.40)"),
              glow(420, 660, 330, 190, "rgba(15, 45, 140, 0.24)"),
            ].join(", "),
          }}
        />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <Pitch box={{ left: u(73), top: u(10), width: u(800), height: u(722) }} />
          <Ball src={ballBlue} x={229.5} y={146.5} size={51} glow={BLUE_GLOW} />
          <Ball src={ballGold} x={230.5} y={608} size={41} glow={GOLD_GLOW} />
          <Ball src={ballBlue} x={863.5} y={402} size={18} glow={BLUE_GLOW} />
          <Dot x={736.5} y={112} r={4.5} color={BLUE} glow={BLUE_GLOW} />
          <Dot x={698} y={157} r={6.5} color="#f5bd2e" glow={GOLD_GLOW} />
          <Dot x={184} y={580} r={4.5} color={BLUE} glow={BLUE_GLOW} />
        </div>
        <X0XCard box={[160, 382, 252, 325]} />
        <CareerCard box={[803, 283, 311, 188]} />
        <WordleCard box={[783, 534.5, 225, 223]} />
        <DailyCard box={[472, 363.5, 358, 495]} day={day} />
      </Stage>

      {/* Phones: the same cards, the big one on top, so that everything stays readable. */}
      <Stage width={600} height={940} className="sm:hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-x-4 inset-y-0 light:opacity-45"
          style={{
            background: [
              glow(150, 330, 330, 380, "rgba(18, 58, 175, 0.34)"),
              glow(500, 420, 290, 380, "rgba(150, 108, 8, 0.38)"),
            ].join(", "),
          }}
        />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <Pitch box={{ left: u(10), top: u(6), width: u(580), height: u(926) }} />
          <Ball src={ballBlue} x={62} y={215} size={51} glow={BLUE_GLOW} />
          <Ball src={ballGold} x={545} y={330} size={41} glow={GOLD_GLOW} />
          <Dot x={540} y={110} r={5} color={BLUE} glow={BLUE_GLOW} />
          <Dot x={70} y={395} r={6.5} color="#f5bd2e" glow={GOLD_GLOW} />
        </div>
        <X0XCard box={[142, 700, 252, 325]} />
        <CareerCard box={[438, 596, 311, 188]} />
        <WordleCard box={[452, 812, 225, 223]} />
        <DailyCard box={[300, 258, 358, 495]} day={day} />
      </Stage>
    </div>
  );
}
