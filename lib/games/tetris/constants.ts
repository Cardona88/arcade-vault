// Constantes del motor de Tetris (CAÍDA). Las de juego se portan sin cambios
// desde references/started-games/03-tetris/game.js; las de canvas, layout y
// colores son nuevas del port.

import type { TouchControls } from "../types";

// ── Controles táctiles (SPEC 13) ────────────────────────────────────────────
// La autorrepetición de ◄ ► ▼ la hace el mando, como la repetición del teclado.
export const TOUCH_CONTROLS: TouchControls = {
  dpad: ["left", "right", "down"],
  buttons: [
    { action: "primary", label: "ROTAR" },
    { action: "secondary", label: "SOLTAR" },
  ],
  repeat: ["left", "right", "down"],
};
/** Movimiento máximo (px CSS) para que un toque cuente como «tocar». */
export const TAP_MAX_PX = 10;

// ── Canvas y layout ─────────────────────────────────────────────────────────
export const W = 800;
export const H = 600;

/** Paso de tiempo máximo por frame, en segundos. */
export const MAX_DT = 0.05;

/** Puntuación máxima admitida por public.scores y submitScore. */
export const MAX_SCORE = 10_000_000;

// ── Tablero ─────────────────────────────────────────────────────────────────
export const COLS = 10;
export const ROWS = 20;
/** Lado de una celda en px (tablero de 300×600). */
export const BLOCK = 30;

/** Origen x del tablero en el canvas (de x=160 a x=460). */
export const BOARD_X = 160;
/** Origen x del panel lateral (de x=500 a x=760). */
export const PANEL_X = 500;
export const PANEL_W = 260;

// ── Piezas ──────────────────────────────────────────────────────────────────
/** Matrices de game.js. Índice = tipo de pieza (1..8); 0 sin uso. */
export const PIECES: readonly (readonly (readonly number[])[])[] = [
  [],
  [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ], // I
  [
    [2, 2],
    [2, 2],
  ], // O
  [
    [0, 3, 0],
    [3, 3, 3],
    [0, 0, 0],
  ], // T
  [
    [0, 4, 4],
    [4, 4, 0],
    [0, 0, 0],
  ], // S
  [
    [5, 5, 0],
    [0, 5, 5],
    [0, 0, 0],
  ], // Z
  [
    [6, 0, 0],
    [6, 6, 6],
    [0, 0, 0],
  ], // J
  [
    [0, 0, 7],
    [7, 7, 7],
    [0, 0, 0],
  ], // L
  [
    [8, 8, 8],
    [8, 0, 8],
    [8, 8, 8],
  ], // N (tuerca)
];

export const PIECE_COUNT = 8;

/** Desplazamientos en columna probados al rotar. */
export const WALL_KICKS = [0, -1, 1, -2, 2] as const;

// ── Puntuación, niveles y velocidad ─────────────────────────────────────────
/** Puntos por líneas limpiadas a la vez (× nivel). */
export const LINE_SCORES = [0, 100, 300, 500, 800] as const;
export const SOFT_DROP_POINTS = 1;
export const HARD_DROP_POINTS = 2;
export const LINES_PER_LEVEL = 10;

export const START_LEVEL = 1;
export const BASE_DROP_INTERVAL = 1000; // ms
export const DROP_INTERVAL_STEP = 90; // ms menos por nivel
export const MIN_DROP_INTERVAL = 100; // ms

// ── Dibujo ──────────────────────────────────────────────────────────────────
export const GHOST_ALPHA = 0.2;
export const BLOCK_HIGHLIGHT = "rgba(255,255,255,0.12)";
export const BLOCK_HIGHLIGHT_H = 4;
export const GRID_LINE_WIDTH = 0.5;
/** Desenfoque del brillo neón del título y el CTA. */
export const GLOW_BLUR = 10;
/** Lado de la vista de la siguiente pieza, en celdas. */
export const NEXT_GRID = 4;

// ── Colores (paleta neón del vault) ─────────────────────────────────────────
export const COLORS = {
  background: "#000000",
  grid: "#4a4f70", // --ink-faint
  text: "#e6e9ff", // --ink
  title: "#00f5ff", // --cyan
  dim: "#8a8fb5", // --ink-dim
  accent: "#f5ff00", // --yellow
} as const;

/** Color por tipo de pieza. Índice 0 sin uso. */
export const PIECE_COLORS = [
  "",
  "#00f5ff", // I  --cyan
  "#f5ff00", // O  --yellow
  "#ff006e", // T  --magenta
  "#00ff88", // S  --green
  "#ff3b3b", // Z
  "#3d7bff", // J
  "#ff8a00", // L
  "#8a8fb5", // N  --ink-dim (tuerca)
] as const;
