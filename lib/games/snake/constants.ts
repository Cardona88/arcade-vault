// Constantes del motor de Snake (SERPENTINA). Juego desde cero: valores
// iniciales y ajustables en la revisión visual (ver specs/09).

import type { SkinId } from "../skins";
import type { TouchControls } from "../types";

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

// ── Controles táctiles (SPEC 13) ────────────────────────────────────────────
export const TOUCH_CONTROLS: TouchControls = {
  dpad: ["up", "down", "left", "right"],
  buttons: [{ action: "primary", label: "EMPEZAR" }],
};
/** Movimiento máximo (px CSS) para que un toque cuente como «tocar». */
export const TAP_MAX_PX = 10;
/** Desplazamiento mínimo (px CSS) para que un gesto cuente como «deslizar». */
export const SWIPE_MIN_PX = 24;

// ── Assets ──────────────────────────────────────────────────────────────────
export const ASSETS = {
  fruits: "/games/snake/fruits.png",
} as const;

// ── Skins ───────────────────────────────────────────────────────────────────
// Único lugar del motor con colores. Las tres paletas tienen las mismas claves.
// La capa CRT de `retro` es la compartida de lib/games/crt-layer.ts.

/** Cómo se dibuja la fruta: cuadrado vectorial, sprite PNG o silueta tintada del PNG. */
export type FruitStyle = "square" | "sprite" | "silhouette";

/** Lado del cuadrado de la fruta con `fruitStyle: "square"`, centrado en la celda. */
export const FRUIT_SQUARE = 13;

export interface SnakePalette {
  background: string; // fondo del canvas
  grid: string; // color de la cuadrícula
  gridAlpha: number; // 0 = sin cuadrícula
  body: string; // segmentos del cuerpo
  head: string; // cabeza
  eye: string; // ojos (hueco sobre la cabeza)
  fruitStyle: FruitStyle; // cómo se dibuja la fruta
  fruitColor: string; // color de "square" y "silhouette"; en "sprite" solo se usa para el glow
  title: string; // título SERPENTINA
  cta: string; // llamada a la acción y mensajes de error
  controls: string; // subtítulo y acciones de controles
  text: string; // "CARGANDO…"
  keyCap: string; // borde y letra de las teclas
  veil: string; // velo de la pantalla de inicio
  segmentInset: number; // hueco entre segmentos, en px
  glow: number; // shadowBlur de cuerpo (cabeza ×1.6) y fruta; 0 = sin glow
  titleGlow: number; // shadowBlur del título; 0 = sin glow
  ctaGlow: number; // shadowBlur del CTA; 0 = sin glow
  scanlines: boolean;
  vignette: boolean;
}

/** Multiplicador del glow de la cabeza respecto al cuerpo. */
export const HEAD_GLOW_FACTOR = 1.6;

export const PALETTES: Record<SkinId, SnakePalette> = {
  clasico: {
    background: "#000000",
    grid: "#ffffff",
    gridAlpha: 0.06,
    body: "#a0a0a0",
    head: "#ffffff",
    eye: "#000000",
    fruitStyle: "square",
    fruitColor: "#33ff66",
    title: "#ffffff",
    cta: "#ffffff",
    controls: "#c8c8c8",
    text: "#ffffff",
    keyCap: "#ffffff",
    veil: "rgba(0, 0, 0, 0.6)",
    segmentInset: 2,
    glow: 0,
    titleGlow: 0,
    ctaGlow: 0,
    scanlines: false,
    vignette: false,
  },
  neon: {
    background: "#000000",
    grid: "#4a4f70", // --ink-faint
    gridAlpha: 0.18,
    body: "#00ff88", // --green
    head: "#00f5ff", // --cyan
    eye: "#000000",
    fruitStyle: "sprite",
    fruitColor: "#e6e9ff", // --ink (solo glow del sprite)
    title: "#00f5ff", // --cyan
    cta: "#f5ff00", // --yellow
    controls: "#8a8fb5", // --ink-dim
    text: "#e6e9ff", // --ink
    keyCap: "#00f5ff", // --cyan
    veil: "rgba(0, 0, 0, 0.6)",
    segmentInset: 2,
    glow: 8,
    titleGlow: 20,
    ctaGlow: 10,
    scanlines: false,
    vignette: false,
  },
  retro: {
    background: "#030803",
    grid: "#46d65a",
    gridAlpha: 0.1,
    body: "#46d65a",
    head: "#b6ffb0",
    eye: "#030803",
    fruitStyle: "silhouette",
    fruitColor: "#b6ffb0",
    title: "#b6ffb0",
    cta: "#b6ffb0",
    controls: "#46d65a",
    text: "#b6ffb0",
    keyCap: "#46d65a",
    veil: "rgba(3, 8, 3, 0.6)",
    segmentInset: 1,
    glow: 0,
    titleGlow: 0,
    ctaGlow: 0,
    scanlines: true,
    vignette: true,
  },
};
