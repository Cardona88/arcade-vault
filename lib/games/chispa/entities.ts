// Tipos y funciones puras de CHISPA: carriles, objetos y colisiones.
// Sin estado de módulo: el estado de los carriles vive en la instancia del motor.

import { CELL, CHISPA_HITBOX, PLATFORM_MARGIN, W } from "./constants";

export type LaneKind = "road" | "river";
export type DeathCause = "crash" | "drown" | "timeout";

export interface Lane {
  row: number; // 1–4 canal, 6–10 carretera
  kind: LaneKind;
  dir: 1 | -1; // 1 = hacia la derecha
  speed: number; // px/s en nivel 1
  size: number; // largo de cada objeto en celdas
  gap: number; // hueco entre objetos en celdas
  phase: number; // distancia recorrida en px, sin signo: objectX aplica dir (estado de la instancia)
}

export interface Chispa {
  x: number; // centro en px (continuo en el canal, ajustado a celda fuera de él)
  row: number; // 0–11
  maxRow: number; // fila más alta (número menor) alcanzada en este cruce
}

/** Módulo siempre positivo. */
const mod = (a: number, n: number): number => ((a % n) + n) % n;

/** Distancia entre el inicio de dos objetos consecutivos, en px. */
export const laneSpacing = (lane: Lane): number => (lane.size + lane.gap) * CELL;

/** Longitud del ciclo del carril: múltiplo del espaciado que cubre el canvas más un objeto. */
export const lanePeriod = (lane: Lane): number => {
  const spacing = laneSpacing(lane);
  return Math.ceil((W + lane.size * CELL) / spacing) * spacing;
};

/** Número de objetos del carril. */
export const objectCount = (lane: Lane): number => lanePeriod(lane) / laneSpacing(lane);

/** Borde izquierdo del objeto `i`, en px (puede ser negativo). */
export const objectX = (lane: Lane, i: number): number =>
  mod(i * laneSpacing(lane) + lane.dir * lane.phase, lanePeriod(lane)) - lane.size * CELL;

/** true si la hitbox de la chispa (centrada en `cx`) solapa algún vehículo del carril. */
export const hitsVehicle = (lane: Lane, cx: number): boolean => {
  if (lane.kind !== "road") return false;
  const left = cx - CHISPA_HITBOX / 2;
  const right = cx + CHISPA_HITBOX / 2;
  const w = lane.size * CELL;
  const n = objectCount(lane);
  for (let i = 0; i < n; i++) {
    const x = objectX(lane, i);
    if (right > x && left < x + w) return true;
  }
  return false;
};

/** Índice de la placa que sostiene el centro `cx`, o -1. */
export const platformUnder = (lane: Lane, cx: number): number => {
  if (lane.kind !== "river") return -1;
  const w = lane.size * CELL;
  const n = objectCount(lane);
  for (let i = 0; i < n; i++) {
    const x = objectX(lane, i);
    if (cx >= x + PLATFORM_MARGIN && cx <= x + w - PLATFORM_MARGIN) return i;
  }
  return -1;
};

/** Centro de la celda que contiene `x`. */
export const snapToCell = (x: number): number => Math.floor(x / CELL) * CELL + CELL / 2;

/** Columna de la celda que contiene `x`. */
export const colOf = (x: number): number => Math.floor(x / CELL);
