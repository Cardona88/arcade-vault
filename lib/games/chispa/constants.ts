// Constantes del motor de CHISPA. Juego desde cero: valores iniciales y
// ajustables en la revisión visual (ver specs/14-juego-chispa-nucleo.md).

import type { LaneKind } from "./entities";

// ── Canvas y cuadrícula ─────────────────────────────────────────────────────
export const W = 800;
export const H = 600;
export const CELL = 50; // px
export const COLS = W / CELL; // 16
export const ROWS = H / CELL; // 12

/** Paso de tiempo máximo por frame, en segundos. */
export const MAX_DT = 0.05;

// ── Filas ───────────────────────────────────────────────────────────────────
export const NODE_ROW = 0;
export const RIVER_ROWS = [1, 2, 3, 4] as const;
export const MEDIAN_ROW = 5; // segura
export const ROAD_ROWS = [6, 7, 8, 9, 10] as const;
export const START_ROW = 11; // segura

/** Columnas de los 5 nodos de la fila 0. */
export const NODE_COLS = [1, 4, 7, 10, 13] as const;
export const NODE_COUNT = NODE_COLS.length;

/** Columna de salida: x = 7 × 50 + 25 = 375. */
export const START_COL = 7;

// ── Chispa y colisiones ─────────────────────────────────────────────────────
/** Hitbox de la chispa: cuadrado de 30 px centrado en la celda. */
export const CHISPA_HITBOX = 30;
/** La placa sostiene si el centro está dentro de [x + margen, x + w − margen]. */
export const PLATFORM_MARGIN = 6;
/** El vehículo mide CELL − 2 × 8 = 34 px de alto dentro de su fila. */
export const VEHICLE_INSET_Y = 8;

// ── Vidas y tiempos ─────────────────────────────────────────────────────────
export const LIVES_START = 3;
export const START_LEVEL = 1;
export const CROSS_TIME_S = 30;
export const DEATH_PAUSE_S = 0.7;

// ── Puntuación ──────────────────────────────────────────────────────────────
export const ROW_POINTS = 10; // por fila nueva alcanzada en el cruce
export const NODE_POINTS = 100;
export const TIME_BONUS_PER_S = 10; // por segundo entero restante al llegar al nodo
export const CYCLE_BONUS = 500; // × nivel al encender los 5 nodos
export const MAX_SCORE = 10_000_000;

// ── APAGÓN ──────────────────────────────────────────────────────────────────
export const ENERGY_MAX = 100;
export const ENERGY_PER_ROW = 5;
export const ENERGY_PER_NODE = 15;
export const BLACKOUT_S = 2.5;

// ── Niveles ─────────────────────────────────────────────────────────────────
export const LEVEL_SPEED_STEP = 0.08;
export const MAX_SPEED_MULT = 2.0;

/** Multiplicador de velocidad del nivel `level` (tope en el nivel 14). */
export const speedMult = (level: number): number =>
  Math.min(1 + LEVEL_SPEED_STEP * (level - 1), MAX_SPEED_MULT);

// ── Trazado de carriles (único en esta spec, velocidades en nivel 1) ─────────
export interface LaneConfig {
  row: number;
  kind: LaneKind;
  dir: 1 | -1; // 1 = hacia la derecha
  size: number; // celdas
  gap: number; // celdas
  speed: number; // px/s en nivel 1
}

export const LANE_LAYOUT: readonly LaneConfig[] = [
  { row: 1, kind: "river", dir: -1, size: 3, gap: 3, speed: 90 },
  { row: 2, kind: "river", dir: 1, size: 4, gap: 2, speed: 50 },
  { row: 3, kind: "river", dir: -1, size: 2, gap: 2, speed: 80 },
  { row: 4, kind: "river", dir: 1, size: 3, gap: 2, speed: 60 },
  { row: 6, kind: "road", dir: 1, size: 2, gap: 5, speed: 120 },
  { row: 7, kind: "road", dir: -1, size: 3, gap: 4, speed: 70 },
  { row: 8, kind: "road", dir: 1, size: 1, gap: 3, speed: 140 },
  { row: 9, kind: "road", dir: -1, size: 2, gap: 4, speed: 110 },
  { row: 10, kind: "road", dir: 1, size: 1, gap: 4, speed: 80 },
];

/** Desfase inicial de cada carril para que las filas no queden alineadas. */
export const laneStartPhase = (row: number): number => row * 3 * CELL;

// ── Colores del canvas (paleta neón del vault) ──────────────────────────────
export const COLORS = {
  background: "#000000",
  river: "rgba(0, 245, 255, 0.10)",
  wave: "#00f5ff",
  waveAlpha: 0.18,
  road: "#0f0f18",
  laneLine: "#4a4f70",
  safe: "rgba(0, 255, 136, 0.12)",
  safeBorder: "#00ff88",
  platform: "#00ff88",
  platformFill: "rgba(0, 255, 136, 0.18)",
  vehicleA: "#ff006e",
  vehicleB: "#e6e9ff",
  chispa: "#f5ff00",
  chispaHalo: "#00f5ff",
  chispaDead: "#ff006e",
  nodeOff: "#4a4f70",
  nodeOn: "#00ff88",
  title: "#00f5ff",
  cta: "#f5ff00",
  controls: "#8a8fb5",
  veil: "rgba(0, 0, 0, 0.6)",
  panel: "rgba(0, 0, 0, 0.88)", // fondo de los controles en la pantalla de inicio
  blackoutVeil: "rgba(0, 245, 255, 0.08)",
} as const;
