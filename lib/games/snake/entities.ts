// Tipos y funciones puras del motor de Snake. Sin estado de módulo.

import { COLS, ROWS } from "./constants";
import type { FruitName } from "./sprites";

export interface Cell {
  col: number; // 0–31
  row: number; // 0–23
}

export type Direction = "up" | "down" | "left" | "right";

export interface Fruit extends Cell {
  sprite: FruitName;
}

const DELTAS: Record<Direction, Cell> = {
  up: { col: 0, row: -1 },
  down: { col: 0, row: 1 },
  left: { col: -1, row: 0 },
  right: { col: 1, row: 0 },
};

const OPPOSITE: Record<Direction, Direction> = {
  up: "down",
  down: "up",
  left: "right",
  right: "left",
};

/** true si `next` es un giro válido después de `last` (ni opuesto ni repetido). */
export function isValidTurn(last: Direction, next: Direction): boolean {
  return next !== last && next !== OPPOSITE[last];
}

export function nextHead(head: Cell, dir: Direction): Cell {
  const d = DELTAS[dir];
  return { col: head.col + d.col, row: head.row + d.row };
}

export function sameCell(a: Cell, b: Cell): boolean {
  return a.col === b.col && a.row === b.row;
}

export function isOutside(cell: Cell): boolean {
  return cell.col < 0 || cell.col >= COLS || cell.row < 0 || cell.row >= ROWS;
}

/**
 * true si `head` pisa el cuerpo. Si `growing` es false, la cola se mueve en
 * este tick y su celda cuenta como libre.
 */
export function hitsBody(head: Cell, snake: readonly Cell[], growing: boolean): boolean {
  const end = growing ? snake.length : snake.length - 1;
  for (let i = 0; i < end; i++) {
    if (sameCell(head, snake[i])) return true;
  }
  return false;
}

/** Celda libre al azar, o null si la grilla está llena. */
export function randomFreeCell(snake: readonly Cell[], rand: () => number): Cell | null {
  const occupied = new Set(snake.map((c) => c.row * COLS + c.col));
  const free: Cell[] = [];
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      if (!occupied.has(row * COLS + col)) free.push({ col, row });
    }
  }
  if (free.length === 0) return null;
  return free[Math.floor(rand() * free.length)];
}
