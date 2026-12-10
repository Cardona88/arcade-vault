// Constantes del motor de Arkanoid, portadas sin cambios desde
// references/started-games/04-arkanoid/game.js, más las nuevas del port.

import type { SkinId } from "../skins";
import type { BlockColor } from "./entities";
import type { TouchControls } from "../types";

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

// ── Controles táctiles (SPEC 13) ────────────────────────────────────────────
export const TOUCH_CONTROLS: TouchControls = {
  dpad: ["left", "right"],
  buttons: [{ action: "primary", label: "LANZAR" }],
};
/** Movimiento máximo (px CSS) para que un toque cuente como «tocar». */
export const TAP_MAX_PX = 10;

// ── Assets ──────────────────────────────────────────────────────────────────
export const ASSETS = {
  spritesheet: "/games/arkanoid/spritesheet-breakout.png",
  bounceSound: "/games/arkanoid/sounds/ball-bounce.mp3",
  breakSound: "/games/arkanoid/sounds/break-sound.mp3",
} as const;

// ── Skins ───────────────────────────────────────────────────────────────────
// Toda la información de color del motor vive aquí. Las tres paletas tienen las
// mismas claves; `neon` dibuja con el spritesheet y no lee las claves vectoriales.

export type BlockPattern = "solid" | "stripes" | "dots" | "outline";

export interface BlockStyle {
  fill: string; // color del bloque
  pattern: BlockPattern; // en `clasico` siempre "solid"
}

export interface ArkanoidPalette {
  render: "sprites" | "vector"; // sprites = spritesheet PNG; vector = dibujo con fillRect
  background: string;
  hudText: string; // puntos y nivel del HUD del canvas
  title: string; // solo "BLOQUE BUSTER"; también color del glow de paleta y pelota
  subtitle: string; // línea "ROMPE LOS 5 MUROS…"
  cta: string;
  controls: string; // texto de controles y "CARGANDO…"
  keyCap: string; // borde y letra de las teclas
  veil: string;
  // Solo se leen con render === "vector":
  blocks: Record<BlockColor, BlockStyle>;
  paddle: string;
  ball: string; // pelota (cuadrada) y vidas del HUD
  blockGap: number; // px de separación visual entre bloques; la hitbox no cambia
  // Solo se lee con render === "sprites": ctx.filter por tipo de bloque para
  // subir a ≥ 3:1 los sprites que no llegan (medido en el paso 8 de la SPEC 11).
  spriteFilters: Partial<Record<BlockColor, string>>;
  // Efectos:
  glow: number; // shadowBlur de paleta y pelota con render "sprites"; 0 = sin glow
  titleGlow: number;
  ctaGlow: number;
  scanlines: boolean;
  vignette: boolean;
}

const CLASSIC_BLOCKS: Record<BlockColor, BlockStyle> = {
  red: { fill: "#e03c31", pattern: "solid" },
  hotpink: { fill: "#ffa030", pattern: "solid" }, // naranja; conserva la clave histórica
  yellow: { fill: "#f0d020", pattern: "solid" },
  green: { fill: "#12801f", pattern: "solid" },
  cyan: { fill: "#2f6df0", pattern: "solid" }, // azul
  magenta: { fill: "#d060e0", pattern: "solid" }, // violeta
  gray: { fill: "#b8b8b8", pattern: "solid" },
};

const PHOSPHOR_BRIGHT = "#b6ffb0";
const PHOSPHOR_MID = "#46d65a";

export const PALETTES: Record<SkinId, ArkanoidPalette> = {
  clasico: {
    render: "vector",
    background: "#000000",
    hudText: "#ffffff",
    title: "#ffffff",
    subtitle: "#c8c8c8",
    cta: "#ffffff",
    controls: "#c8c8c8",
    keyCap: "#ffffff",
    veil: "rgba(0, 0, 0, 0.6)",
    blocks: CLASSIC_BLOCKS,
    paddle: "#d8d8d8",
    ball: "#ffffff",
    blockGap: 2,
    spriteFilters: {},
    glow: 0,
    titleGlow: 0,
    ctaGlow: 0,
    scanlines: false,
    vignette: false,
  },
  neon: {
    render: "sprites",
    background: "#000000",
    hudText: "#e6e9ff", // --ink
    title: "#00f5ff", // --cyan
    subtitle: "#8a8fb5", // --ink-dim
    cta: "#f5ff00", // --yellow
    controls: "#8a8fb5", // --ink-dim
    keyCap: "#00f5ff", // --cyan
    veil: "rgba(0, 0, 0, 0.6)",
    // No se leen con render "sprites": mismos valores que `clasico`.
    blocks: CLASSIC_BLOCKS,
    paddle: "#d8d8d8",
    ball: "#ffffff",
    blockGap: 2,
    spriteFilters: { gray: "brightness(1.2)" }, // 2.90:1 → 3.80:1
    glow: 10,
    titleGlow: 20,
    ctaGlow: 10,
    scanlines: false,
    vignette: false,
  },
  retro: {
    render: "vector",
    background: "#030803",
    hudText: PHOSPHOR_BRIGHT,
    title: PHOSPHOR_BRIGHT,
    subtitle: PHOSPHOR_MID,
    cta: PHOSPHOR_BRIGHT,
    controls: PHOSPHOR_MID,
    keyCap: PHOSPHOR_MID,
    veil: "rgba(3, 8, 3, 0.6)",
    blocks: {
      red: { fill: PHOSPHOR_BRIGHT, pattern: "solid" },
      yellow: { fill: PHOSPHOR_MID, pattern: "solid" },
      cyan: { fill: PHOSPHOR_BRIGHT, pattern: "stripes" },
      magenta: { fill: PHOSPHOR_MID, pattern: "stripes" },
      hotpink: { fill: PHOSPHOR_BRIGHT, pattern: "dots" },
      green: { fill: PHOSPHOR_MID, pattern: "dots" },
      gray: { fill: PHOSPHOR_MID, pattern: "outline" },
    },
    paddle: PHOSPHOR_BRIGHT,
    ball: PHOSPHOR_BRIGHT,
    blockGap: 2,
    spriteFilters: {},
    glow: 0,
    titleGlow: 0,
    ctaGlow: 0,
    scanlines: true,
    vignette: true,
  },
};
