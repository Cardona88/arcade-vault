// Constantes del motor de Snake (SERPENTINA). Juego desde cero: valores
// iniciales y ajustables en la revisión visual (ver specs/09).

// ── Canvas y grilla ─────────────────────────────────────────────────────────
export const W = 800;
export const H = 600;
export const CELL = 25; // px
export const COLS = W / CELL; // 32
export const ROWS = H / CELL; // 24

/** Paso de tiempo máximo por frame, en segundos. */
export const MAX_DT = 0.05;

// ── Serpiente ───────────────────────────────────────────────────────────────
/** Cabeza en el índice 0. */
export const START_SNAKE = [
  { col: 16, row: 12 },
  { col: 15, row: 12 },
  { col: 14, row: 12 },
] as const;
export const START_DIRECTION = "right" as const;
export const MAX_TURN_QUEUE = 2;

// ── Velocidad y niveles ─────────────────────────────────────────────────────
export const BASE_TICK_MS = 150;
export const TICK_STEP_MS = 10;
export const MIN_TICK_MS = 60;
export const FRUITS_PER_LEVEL = 5;
export const START_LEVEL = 1;

/** Milisegundos por celda en el nivel `level`. */
export const tickMs = (level: number): number =>
  Math.max(BASE_TICK_MS - TICK_STEP_MS * (level - 1), MIN_TICK_MS);

// ── Puntuación ──────────────────────────────────────────────────────────────
export const POINTS_PER_FRUIT = 10; // × nivel
export const MAX_SCORE = 10_000_000;

// ── Assets ──────────────────────────────────────────────────────────────────
export const ASSETS = {
  fruits: "/games/snake/fruits.png",
} as const;

// ── Colores (mismos hex que los tokens de app/globals.css) ──────────────────
export const COLORS = {
  background: "#000000",
  grid: "#4a4f70", // --ink-faint
  gridAlpha: 0.18,
  body: "#00ff88", // --green
  head: "#00f5ff", // --cyan
  title: "#00f5ff", // --cyan
  cta: "#f5ff00", // --yellow
  controls: "#8a8fb5", // --ink-dim
  text: "#e6e9ff", // --ink
  veil: "rgba(0, 0, 0, 0.6)",
} as const;
