// Cachés prerrenderizadas de CHISPA (SPEC 17).
//
// Todo lo que no cambia de un frame a otro se dibuja una vez en canvas fuera de
// pantalla (como createCrtLayer) a partir de la paleta activa, y el motor lo
// copia con drawImage. El motor las regenera enteras en setSkin y setInputMode.

import {
  CELL,
  CHISPA_HITBOX,
  H,
  LANE_LAYOUT,
  MEDIAN_ROW,
  RIVER_ROWS,
  ROAD_ROWS,
  START_ROW,
  VEHICLE_INSET_Y,
  W,
} from "./constants";
import type { ChispaPalette } from "./constants";
import type { InputMode } from "../types";

export interface ChispaSprites {
  background: HTMLCanvasElement; // 800×600: fondo + drawBands completo (canal, olas, carretera, discontinuas, zonas seguras)
  vehicles: Map<string, HTMLCanvasElement>; // clave `${size}|${dir}|${color}`, con glow y margen
  nodeOn: HTMLCanvasElement; // hexágono encendido con glow
  nodeOff: HTMLCanvasElement; // hexágono apagado
  chispa: HTMLCanvasElement; // rombo vivo con halo y núcleo
  startScreen: HTMLCanvasElement; // 800×600: velo, título, textos, panel y controles (sin CTA)
  cta: HTMLCanvasElement; // texto de la CTA con su glow, centrado en vertical en la capa
}

export const SPRITE_GLOW_PAD = 2; // margen = glow × SPRITE_GLOW_PAD por lado, para no recortar el halo

/** Radio del hexágono de los nodos, en px. */
export const NODE_RADIUS = 16;
/** Alto de los vehículos y margen horizontal de su caja dentro de la celda. */
export const VEHICLE_H = CELL - VEHICLE_INSET_Y * 2;
export const VEHICLE_INSET_X = 4;

/** Margen de un sprite con halo: nunca menor que `min` (trazos que salen del borde). */
export const glowPad = (glow: number, min = 0): number => Math.max(min, glow * SPRITE_GLOW_PAD);

/** Centro vertical de la llamada a la acción de la pantalla de inicio. */
export const CTA_Y = 520;

export const vehicleKey = (size: number, dir: number, color: string): string =>
  `${size}|${dir}|${color}`;

/** Color de los vehículos del carril de carretera n.º `roadIndex` (alternos). */
export const vehicleColor = (palette: ChispaPalette, roadIndex: number): string =>
  roadIndex % 2 === 0 ? palette.vehicleA : palette.vehicleB;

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

/**
 * Chrome aplica al texto del canvas visible el letter-spacing heredado del CSS,
 * pero no al de un canvas fuera del DOM. Las capas con texto reciben ese mismo
 * espaciado (medido por el motor) para que se vean igual que el dibujo directo.
 */
function applyTextSpacing(ctx: CanvasRenderingContext2D, spacing: number) {
  if (Math.abs(spacing) > 0.001 && "letterSpacing" in ctx) ctx.letterSpacing = `${spacing}px`;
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

// ── Pantalla de inicio ─────────────────────────────────────────────────────
// Se usan para prerrenderizar las capas y, mientras carga la fuente, para dibujar
// la pantalla directamente en el canvas del juego (mismo resultado).

/** Medidas de las teclas dibujadas: en táctil, texto de 20 px y cajas de 44 px de alto. */
const keyMetrics = (inputMode: InputMode) =>
  inputMode === "touch" ? { font: 20, height: 44, minW: 44 } : { font: 10, height: 26, minW: 30 };

const ctaFontSize = (inputMode: InputMode): number => (inputMode === "touch" ? 24 : 14);

/** Velo, título, textos, panel y controles de la pantalla de inicio (todo salvo la CTA). */
export function drawStartStatic(
  ctx: CanvasRenderingContext2D,
  palette: ChispaPalette,
  pixelFont: string,
  inputMode: InputMode,
) {
  const touch = inputMode === "touch";
  const m = keyMetrics(inputMode);

  const keyWidth = (label: string): number => {
    ctx.font = `${m.font}px ${pixelFont}`;
    return Math.max(m.minW, ctx.measureText(label).width + 18);
  };

  const drawKey = (label: string, x: number, y: number): number => {
    const w = keyWidth(label);
    ctx.strokeStyle = palette.controls;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y - m.height / 2, w, m.height);
    ctx.fillStyle = palette.controls;
    ctx.textAlign = "center";
    ctx.fillText(label, x + w / 2, y + 1);
    return w;
  };

  const drawControl = (labels: string[], action: string, y: number) => {
    // Teclas alineadas a la derecha del eje central, acción a la izquierda.
    const gap = 8;
    const total = labels.reduce((sum, l) => sum + keyWidth(l), 0) + (labels.length - 1) * gap;
    let x = W / 2 - 16 - total;
    for (const l of labels) x += drawKey(l, x, y) + gap;

    ctx.fillStyle = palette.controls;
    ctx.textAlign = "left";
    ctx.font = `${m.font}px ${pixelFont}`;
    ctx.fillText(action, W / 2 + 16, y + 1);
  };

  /** Panel opaco tras los controles: el tráfico quieto no compite con las teclas. */
  const drawPanel = (x: number, y: number, h: number) => {
    ctx.fillStyle = palette.panel;
    ctx.fillRect(x, y, W - 2 * x, h);
    ctx.strokeStyle = palette.laneLine;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, W - 2 * x - 1, h - 1);
  };

  ctx.fillStyle = palette.veil;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";

  ctx.font = `48px ${pixelFont}`;
  ctx.fillStyle = palette.title;
  if (palette.titleGlow > 0) {
    ctx.shadowColor = palette.title;
    ctx.shadowBlur = palette.titleGlow;
  }
  ctx.fillText("CHISPA", W / 2, touch ? 120 : 160);
  ctx.shadowBlur = 0;

  ctx.fillStyle = palette.controls;
  if (touch) {
    // Textos de ≥ 24 px internos: legibles a 360 px de ancho CSS (SPEC 13).
    ctx.font = `24px ${pixelFont}`;
    ctx.fillText("CRUZA LA AUTOPISTA", W / 2, 180);
    ctx.fillText("Y EL CANAL Y ENCIENDE", W / 2, 216);
    ctx.fillText("LOS 5 NODOS", W / 2, 252);

    drawPanel(80, 300, 170); // más ancho: las flechas de 20 px ocupan ~60 px cada una
    drawControl(["◄", "▲", "►", "▼"], "SALTAR", 337);
    drawControl(["DESLIZA"], "SALTAR", 385);
    drawControl(["APAGÓN"], "APAGÓN", 433);
  } else {
    ctx.font = `10px ${pixelFont}`;
    ctx.fillText("CRUZA LA AUTOPISTA Y EL CANAL", W / 2, 206);
    ctx.fillText("Y ENCIENDE LOS 5 NODOS", W / 2, 226);

    drawPanel(170, 298, 184);
    drawControl(["←", "↑", "→", "↓"], "SALTAR", 330);
    drawControl(["W", "A", "S", "D"], "SALTAR", 370);
    drawControl(["ESPACIO"], "APAGÓN", 410);
    drawControl(["P", "ESC"], "PAUSA", 450);
  }

  // En táctil la CTA cae sobre la carretera: franja opaca fija para que el tráfico no compita.
  if (touch) drawPanel(40, 498, 44);
  ctx.restore();
}

/** Texto de la llamada a la acción con su glow, centrado en (W / 2, y). */
export function drawCta(
  ctx: CanvasRenderingContext2D,
  palette: ChispaPalette,
  pixelFont: string,
  inputMode: InputMode,
  y: number,
) {
  const touch = inputMode === "touch";
  ctx.save();
  ctx.textBaseline = "middle";
  ctx.font = `${ctaFontSize(inputMode)}px ${pixelFont}`;
  ctx.textAlign = "center";
  ctx.fillStyle = palette.cta;
  if (palette.ctaGlow > 0) {
    ctx.shadowColor = palette.cta;
    ctx.shadowBlur = palette.ctaGlow;
  }
  ctx.fillText(touch ? "TOCA LA PANTALLA PARA EMPEZAR" : "PULSA ESPACIO PARA EMPEZAR", W / 2, y);
  ctx.restore();
}

/** Vehículo con su halo; la caja empieza en (pad, pad). */
function createVehicle(palette: ChispaPalette, size: number, dir: number, color: string) {
  const pad = glowPad(palette.glow);
  const bw = size * CELL - VEHICLE_INSET_X * 2;
  const h = VEHICLE_H;
  const { canvas, ctx } = createLayer(bw + pad * 2, h + pad * 2);
  const bx = pad;
  const y = pad;
  ctx.fillStyle = color;
  if (palette.glow > 0) {
    ctx.shadowColor = color;
    ctx.shadowBlur = palette.glow;
  }
  ctx.fillRect(bx, y, bw, h);
  ctx.shadowBlur = 0;
  // Cabina oscura y faros en el lado de avance.
  ctx.fillStyle = palette.background;
  const cabW = Math.min(14, bw / 3);
  const cabX = dir === 1 ? bx + bw - cabW - 6 : bx + 6;
  ctx.fillRect(cabX, y + 6, cabW, h - 12);
  ctx.fillStyle = palette.headlight;
  const fx = dir === 1 ? bx + bw - 3 : bx;
  ctx.fillRect(fx, y + 4, 3, 5);
  ctx.fillRect(fx, y + h - 9, 3, 5);
  return canvas;
}

/** Hexágono de nodo centrado en (c, c), con c = NODE_RADIUS + pad. */
function createNode(palette: ChispaPalette, lit: boolean) {
  const pad = lit ? glowPad(palette.nodeGlow, 2) : 2;
  const c = NODE_RADIUS + pad;
  const { canvas, ctx } = createLayer(c * 2, c * 2);
  ctx.beginPath();
  for (let k = 0; k < 6; k++) {
    const a = Math.PI / 6 + (k * Math.PI) / 3;
    const px = c + Math.cos(a) * NODE_RADIUS;
    const py = c + Math.sin(a) * NODE_RADIUS;
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  if (lit) {
    ctx.fillStyle = palette.nodeOn;
    if (palette.nodeGlow > 0) {
      ctx.shadowColor = palette.nodeOn;
      ctx.shadowBlur = palette.nodeGlow;
    }
    ctx.fill();
  } else {
    ctx.strokeStyle = palette.nodeOff;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = palette.nodeOff;
    ctx.fillRect(c - 2, c - 2, 4, 4);
  }
  return canvas;
}

/** Rombo vivo con halo y núcleo, centrado en (c, c), con c = CHISPA_HITBOX / 2 + pad. */
function createChispa(palette: ChispaPalette) {
  const r = CHISPA_HITBOX / 2;
  const pad = glowPad(palette.chispaGlow, 1);
  const c = r + pad;
  const { canvas, ctx } = createLayer(c * 2, c * 2);
  if (palette.chispaGlow > 0) {
    ctx.shadowColor = palette.chispaHalo;
    ctx.shadowBlur = palette.chispaGlow;
  }
  ctx.fillStyle = palette.chispa;
  ctx.beginPath();
  ctx.moveTo(c, c - r);
  ctx.lineTo(c + r * 0.7, c);
  ctx.lineTo(c, c + r);
  ctx.lineTo(c - r * 0.7, c);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  // Núcleo.
  ctx.fillStyle = palette.chispaCore;
  ctx.fillRect(c - 3, c - 3, 6, 6);
  return canvas;
}

export function createChispaSprites(
  palette: ChispaPalette,
  pixelFont: string,
  inputMode: InputMode,
  textSpacing = 0,
): ChispaSprites {
  const background = createLayer(W, H);
  drawBackground(background.ctx, palette);

  // Como máximo 10 claves: carriles de carretera × 2 colores alternos.
  const vehicles = new Map<string, HTMLCanvasElement>();
  LANE_LAYOUT.filter((cfg) => cfg.kind === "road").forEach((cfg, idx) => {
    const color = vehicleColor(palette, idx);
    const key = vehicleKey(cfg.size, cfg.dir, color);
    if (!vehicles.has(key)) vehicles.set(key, createVehicle(palette, cfg.size, cfg.dir, color));
  });

  const startScreen = createLayer(W, H);
  applyTextSpacing(startScreen.ctx, textSpacing);
  drawStartStatic(startScreen.ctx, palette, pixelFont, inputMode);

  // Alto par: la capa se coloca centrada en CTA_Y en una posición entera.
  const ctaFont = ctaFontSize(inputMode);
  const ctaHalf = Math.ceil(ctaFont / 2) + glowPad(palette.ctaGlow, 4);
  const cta = createLayer(W, ctaHalf * 2);
  applyTextSpacing(cta.ctx, textSpacing);
  drawCta(cta.ctx, palette, pixelFont, inputMode, ctaHalf);

  return {
    background: background.canvas,
    vehicles,
    nodeOn: createNode(palette, true),
    nodeOff: createNode(palette, false),
    chispa: createChispa(palette),
    startScreen: startScreen.canvas,
    cta: cta.canvas,
  };
}
