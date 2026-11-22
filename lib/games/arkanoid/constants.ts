// Constantes del motor de Arkanoid, portadas sin cambios desde
// references/started-games/04-arkanoid/game.js, más las nuevas del port.

// ── Canvas ──────────────────────────────────────────────────────────────────
export const W = 800;
export const H = 600;

/** Paso de tiempo máximo por frame, en segundos. */
export const MAX_DT = 0.05;

// ── Paleta ──────────────────────────────────────────────────────────────────
export const PADDLE_SPEED = 400; // px/s (teclado)
export const PADDLE_Y = 560;
export const PADDLE_W = 81;
export const PADDLE_H = 14;
/** Margen extra bajo la paleta en el que aún cuenta el rebote. */
export const PADDLE_HIT_TOLERANCE = 8;

// ── Pelota ──────────────────────────────────────────────────────────────────
export const BALL_W = 16;
export const BALL_H = 16;
export const BASE_BALL_VX = 200; // px/s
export const BASE_BALL_VY = -300; // px/s

// ── Bloques ─────────────────────────────────────────────────────────────────
export const BLOCK_COLS = 10;
export const BLOCK_ROWS = 6;
export const BLOCK_W = 64;
export const BLOCK_H = 24;
export const BLOCKS_ORIGIN_X = (W - BLOCK_COLS * BLOCK_W) / 2; // 80
export const BLOCKS_ORIGIN_Y = 80;

// ── Partida ─────────────────────────────────────────────────────────────────
export const START_LIVES = 3;
export const START_LEVEL = 1;
export const POINTS_PER_BLOCK = 10;
export const MAX_SCORE = 10_000_000;

// ── Explosiones ─────────────────────────────────────────────────────────────
export const EXPLOSION_DURATION = 150; // ms
export const EXPLOSION_FRAME_COUNT = 4;

// ── Assets ──────────────────────────────────────────────────────────────────
export const ASSETS = {
  spritesheet: "/games/arkanoid/spritesheet-breakout.png",
  bounceSound: "/games/arkanoid/sounds/ball-bounce.mp3",
  breakSound: "/games/arkanoid/sounds/break-sound.mp3",
} as const;

// ── Colores (mismos hex que los tokens de app/globals.css) ──────────────────
export const COLORS = {
  background: "#000000",
  hudText: "#e6e9ff", // --ink
  title: "#00f5ff", // --cyan
  cta: "#f5ff00", // --yellow
  controls: "#8a8fb5", // --ink-dim
  veil: "rgba(0, 0, 0, 0.6)",
} as const;
