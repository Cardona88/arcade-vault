// Coordenadas del spritesheet (spritesheet-breakout.png, 559×337), portadas
// sin cambios desde references/started-games/04-arkanoid/assets/spritesheet.js.

import type { BlockColor } from "./entities";

export interface SpriteRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/** `sy` de cada color de bloque. Los bloques miden 32×16 en el spritesheet. */
const BLOCK_SY: Readonly<Record<BlockColor, number>> = {
  gray: 288,
  red: 176,
  cyan: 192,
  green: 208,
  magenta: 224,
  yellow: 240,
  hotpink: 256,
};

const block = (sx: number, sy: number): SpriteRect => ({ sx, sy, sw: 32, sh: 16 });

function byColor<T>(make: (color: BlockColor) => T): Readonly<Record<BlockColor, T>> {
  return {
    gray: make("gray"),
    red: make("red"),
    cyan: make("cyan"),
    green: make("green"),
    magenta: make("magenta"),
    yellow: make("yellow"),
    hotpink: make("hotpink"),
  };
}

export const SPRITES: {
  readonly paddle: SpriteRect;
  readonly ball: SpriteRect;
  readonly blocks: Readonly<Record<BlockColor, SpriteRect>>;
} = {
  paddle: { sx: 32, sy: 112, sw: 162, sh: 14 },
  ball: { sx: 32, sy: 32, sw: 16, sh: 16 },
  blocks: byColor((c) => block(32, BLOCK_SY[c])),
};

const EXPLOSION_SX = [256, 288, 320, 352] as const;

/** 4 frames por color. La explosión gris usa los frames de la roja, igual que el original. */
export const EXPLOSION_FRAMES: Readonly<Record<BlockColor, readonly SpriteRect[]>> = byColor(
  (c) => {
    const sy = c === "gray" ? BLOCK_SY.red : BLOCK_SY[c];
    return EXPLOSION_SX.map((sx) => block(sx, sy));
  },
);
