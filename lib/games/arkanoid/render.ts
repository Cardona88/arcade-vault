// Dibujo vectorial de BLOQUE BUSTER para las skins con render "vector"
// (`clasico` y `retro`). Funciones puras: reciben el contexto y los colores de
// la paleta activa; no guardan estado. Las formas son solo visuales: las
// hitboxes del motor no cambian.

import type { BlockPattern, BlockStyle } from "./constants";

const STRIPE_PERIOD = 2; // una fila de 1 px sí, una no
const DOT_SIZE = 2;
const DOT_PERIOD = 4;
const OUTLINE_WIDTH = 2;

const EXPLOSION_COLS = 4;
const EXPLOSION_ROWS = 2;
const EXPLOSION_SHRINK = 1.5; // px por lado y por frame
const EXPLOSION_FADE = 0.25; // opacidad que se pierde por frame

/** Rellena el rectángulo con el patrón indicado usando el fillStyle actual. */
function fillPattern(
  ctx: CanvasRenderingContext2D,
  pattern: BlockPattern,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  if (w <= 0 || h <= 0) return;
  switch (pattern) {
    case "solid":
      ctx.fillRect(x, y, w, h);
      return;
    case "stripes":
      for (let dy = 0; dy < h; dy += STRIPE_PERIOD) ctx.fillRect(x, y + dy, w, 1);
      return;
    case "dots":
      for (let dy = 0; dy < h; dy += DOT_PERIOD) {
        for (let dx = 0; dx < w; dx += DOT_PERIOD) {
          ctx.fillRect(x + dx, y + dy, Math.min(DOT_SIZE, w - dx), Math.min(DOT_SIZE, h - dy));
        }
      }
      return;
    case "outline": {
      const t = Math.min(OUTLINE_WIDTH, w / 2, h / 2);
      ctx.fillRect(x, y, w, t);
      ctx.fillRect(x, y + h - t, w, t);
      ctx.fillRect(x, y + t, t, h - 2 * t);
      ctx.fillRect(x + w - t, y + t, t, h - 2 * t);
      return;
    }
  }
}

/** Bloque recortado `gap` px (la mitad por lado) y relleno según su patrón. */
export function drawVectorBlock(
  ctx: CanvasRenderingContext2D,
  style: BlockStyle,
  x: number,
  y: number,
  w: number,
  h: number,
  gap: number,
): void {
  ctx.fillStyle = style.fill;
  fillPattern(ctx, style.pattern, x + gap / 2, y + gap / 2, w - gap, h - gap);
}

/**
 * Explosión de 4 frames: el bloque se parte en una rejilla de 4×2 celdas que
 * encogen `frame * 1.5` px por lado mientras la opacidad baja un 25 % por frame.
 */
export function drawVectorExplosion(
  ctx: CanvasRenderingContext2D,
  style: BlockStyle,
  x: number,
  y: number,
  w: number,
  h: number,
  frame: number,
  gap: number,
): void {
  const bx = x + gap / 2;
  const by = y + gap / 2;
  const cw = (w - gap) / EXPLOSION_COLS;
  const ch = (h - gap) / EXPLOSION_ROWS;
  const shrink = frame * EXPLOSION_SHRINK;

  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - frame * EXPLOSION_FADE);
  ctx.fillStyle = style.fill;
  for (let r = 0; r < EXPLOSION_ROWS; r++) {
    for (let c = 0; c < EXPLOSION_COLS; c++) {
      fillPattern(
        ctx,
        style.pattern,
        bx + c * cw + shrink,
        by + r * ch + shrink,
        cw - 2 * shrink,
        ch - 2 * shrink,
      );
    }
  }
  ctx.restore(); // devuelve globalAlpha a 1
}

/** Paleta: rectángulo plano. */
export function drawVectorPaddle(
  ctx: CanvasRenderingContext2D,
  color: string,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

/** Pelota (y vidas del HUD): cuadrado del tamaño de su hitbox. */
export function drawVectorBall(
  ctx: CanvasRenderingContext2D,
  color: string,
  x: number,
  y: number,
  size: number,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, size, size);
}
