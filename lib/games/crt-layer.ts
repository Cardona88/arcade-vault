// Capa CRT compartida por las skins con scanlines o viñeta (p. ej. `retro`).
// Se prerrenderiza una vez en un canvas fuera de pantalla y cada motor la aplica
// con un único drawImage al final de su draw().

/** Una fila oscura de 1 px cada SCANLINE_PERIOD px. */
export const SCANLINE_PERIOD = 3;
export const SCANLINE_ALPHA = 0.22;
/** Fracción del radio hasta la que la viñeta es transparente. */
export const VIGNETTE_INNER = 0.55;
export const VIGNETTE_ALPHA = 0.45;
/** Colores derivados de la capa CRT (negro con las opacidades de arriba). */
export const SCANLINE_COLOR = `rgba(0, 0, 0, ${SCANLINE_ALPHA})`;
export const VIGNETTE_CLEAR = "rgba(0, 0, 0, 0)";
export const VIGNETTE_EDGE = `rgba(0, 0, 0, ${VIGNETTE_ALPHA})`;

export interface CrtOptions {
  scanlines: boolean;
  vignette: boolean;
}

/**
 * Prerrenderiza la capa CRT (scanlines y viñeta) en un canvas fuera de pantalla.
 * Devuelve null si no se pide ninguna de las dos o no hay contexto 2D.
 */
export function createCrtLayer(
  width: number,
  height: number,
  { scanlines, vignette }: CrtOptions,
): HTMLCanvasElement | null {
  if (!scanlines && !vignette) return null;
  const layer = document.createElement("canvas");
  layer.width = width;
  layer.height = height;
  const lctx = layer.getContext("2d");
  if (!lctx) return null;

  if (scanlines) {
    lctx.fillStyle = SCANLINE_COLOR;
    for (let y = 0; y < height; y += SCANLINE_PERIOD) lctx.fillRect(0, y, width, 1);
  }

  if (vignette) {
    const cx = width / 2;
    const cy = height / 2;
    const outer = Math.hypot(cx, cy);
    const g = lctx.createRadialGradient(cx, cy, outer * VIGNETTE_INNER, cx, cy, outer);
    g.addColorStop(0, VIGNETTE_CLEAR);
    g.addColorStop(1, VIGNETTE_EDGE);
    lctx.fillStyle = g;
    lctx.fillRect(0, 0, width, height);
  }

  return layer;
}
