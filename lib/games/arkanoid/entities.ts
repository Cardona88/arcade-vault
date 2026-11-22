// Tipos y funciones puras del motor de Arkanoid. La paleta y la pelota no
// tienen clases con update(dt): el motor las actualiza en su update, como game.js.

import { BLOCK_H, BLOCK_W, BLOCKS_ORIGIN_X, BLOCKS_ORIGIN_Y } from "./constants";
import type { Level } from "./levels";

export type BlockColor = "gray" | "red" | "yellow" | "cyan" | "magenta" | "hotpink" | "green";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Ball extends Rect {
  vx: number; // px/s
  vy: number; // px/s
}

export interface Block extends Rect {
  color: BlockColor;
  alive: boolean;
}

export interface Explosion extends Rect {
  color: BlockColor;
  elapsed: number; // ms
}

/** Solape AABB estricto entre la pelota y un rectángulo. */
export function collideAABB(ball: Rect, rect: Rect): boolean {
  return (
    ball.x < rect.x + rect.w &&
    ball.x + ball.w > rect.x &&
    ball.y < rect.y + rect.h &&
    ball.y + ball.h > rect.y
  );
}

/** Construye los bloques vivos de un nivel a partir de su patrón. */
export function buildBlocks(level: Level): Block[] {
  return level.blocks.map((b) => ({
    x: BLOCKS_ORIGIN_X + b.col * BLOCK_W,
    y: BLOCKS_ORIGIN_Y + b.row * BLOCK_H,
    w: BLOCK_W,
    h: BLOCK_H,
    color: b.color,
    alive: true,
  }));
}
