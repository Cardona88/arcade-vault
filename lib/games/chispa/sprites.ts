// Cachés prerrenderizadas de CHISPA (SPEC 17).
//
// Todo lo que no cambia de un frame a otro se dibuja una vez en canvas fuera de
// pantalla (como createCrtLayer) a partir de la paleta activa, y el motor lo
// copia con drawImage. El motor las regenera enteras en setSkin y setInputMode.

import { CELL, H, MEDIAN_ROW, RIVER_ROWS, ROAD_ROWS, START_ROW, W } from "./constants";
import type { ChispaPalette } from "./constants";
import type { InputMode } from "../types";

export interface ChispaSprites {
  background: HTMLCanvasElement; // 800×600: fondo + drawBands completo (canal, olas, carretera, discontinuas, zonas seguras)
}

const rowY = (row: number): number => row * CELL;

function createLayer(
  width: number,
  height: number,
): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(width));
  canvas.height = Math.max(1, Math.ceil(height));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("createChispaSprites: el canvas no tiene contexto 2D");
  return { canvas, ctx };
}

/** Fondo del canvas y bandas fijas: canal con olas, carretera con discontinuas y zonas seguras. */
function drawBackground(ctx: CanvasRenderingContext2D, palette: ChispaPalette) {
  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, W, H);

  // Canal (filas 1–4) con líneas de ola.
  ctx.fillStyle = palette.river;
  ctx.fillRect(0, rowY(RIVER_ROWS[0]), W, RIVER_ROWS.length * CELL);
  ctx.save();
  ctx.globalAlpha = palette.waveAlpha;
  ctx.strokeStyle = palette.wave;
  ctx.lineWidth = 1.5;
  for (const row of RIVER_ROWS) {
    const y = rowY(row) + CELL / 2;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 10) {
      const wy = y + Math.sin((x + row * 37) / 22) * 4;
      if (x === 0) ctx.moveTo(x, wy);
      else ctx.lineTo(x, wy);
    }
    ctx.stroke();
  }
  ctx.restore();

  // Carretera (filas 6–10) con líneas discontinuas entre carriles.
  ctx.fillStyle = palette.road;
  ctx.fillRect(0, rowY(ROAD_ROWS[0]), W, ROAD_ROWS.length * CELL);
  ctx.save();
  ctx.strokeStyle = palette.laneLine;
  ctx.lineWidth = 2;
  ctx.setLineDash([18, 14]);
  ctx.beginPath();
  for (let i = 1; i < ROAD_ROWS.length; i++) {
    const y = rowY(ROAD_ROWS[i]) + 0.5;
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
  }
  ctx.stroke();
  ctx.restore();

  // Mediana y salida (zonas seguras).
  for (const row of [MEDIAN_ROW, START_ROW]) {
    const y = rowY(row);
    ctx.fillStyle = palette.safe;
    ctx.fillRect(0, y, W, CELL);
    ctx.fillStyle = palette.safeBorder;
    ctx.fillRect(0, y, W, 2);
    ctx.fillRect(0, y + CELL - 2, W, 2);
  }
}

export function createChispaSprites(
  palette: ChispaPalette,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- se usan al prerrenderizar los textos de inicio
  pixelFont: string,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- la pantalla de inicio depende del modo
  inputMode: InputMode,
): ChispaSprites {
  const background = createLayer(W, H);
  drawBackground(background.ctx, palette);
  return { background: background.canvas };
}
