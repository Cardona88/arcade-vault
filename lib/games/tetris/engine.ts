// Motor del Tetris de CAÍDA. Portado desde
// references/started-games/03-tetris/game.js.
//
// Todo el estado vive dentro de la instancia que devuelve createTetrisGame().
// El motor dibuja su propio panel en el canvas y además comunica su estado al
// reproductor React mediante callbacks. No dibuja overlay de GAME OVER ni de
// pausa: de eso se encarga el reproductor.

import { createFrameMeter } from "../frame-meter";
import type {
  EngineCallbacks,
  EngineInstance,
  EngineOptions,
  EngineStats,
  InputAction,
  InputMode,
} from "../types";
import { createCrtLayer } from "../crt-layer";
import { DEFAULT_SKIN, isSkinId, type SkinId } from "../skins";
import {
  BASE_DROP_INTERVAL,
  BLOCK,
  BLOCK_HIGHLIGHT_H,
  BOARD_X,
  COLS,
  GHOST_ALPHA,
  GRID_LINE_WIDTH,
  DROP_INTERVAL_STEP,
  H,
  HARD_DROP_POINTS,
  LINE_SCORES,
  LINES_PER_LEVEL,
  MAX_DT,
  MAX_SCORE,
  MIN_DROP_INTERVAL,
  NEXT_GRID,
  PANEL_W,
  PANEL_X,
  PALETTES,
  PIECE_COUNT,
  ROWS,
  SOFT_DROP_POINTS,
  START_LEVEL,
  W,
  TAP_MAX_PX,
  type TetrisPalette,
} from "./constants";
import {
  type Board,
  type Cell,
  type Piece,
  type Shape,
  clearLines,
  collide,
  createBoard,
  ghostY,
  merge,
  randomPiece,
  tryRotate,
} from "./entities";

export type TetrisPhase = "ready" | "playing" | "gameover";

const PAUSE_KEYS = new Set(["KeyP", "Escape"]);
const IGNORED_TARGETS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

const FALLBACK_PIXEL_FONT = "monospace";

function isFormTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && IGNORED_TARGETS.has(target.tagName);
}

// Geometría de los patrones de `retro` dentro del bloque de BLOCK − 2 px.
const STRIPE_START = 2;
const STRIPE_PERIOD = 4;
const STRIPE_H = 2;
const DOT_START = 4;
const DOT_PERIOD = 6;
const DOT_SIZE = 2;
const OUTLINE_W = 4;

/**
 * Prerrenderiza un tile de BLOCK×BLOCK por tipo de pieza cuando la skin usa
 * patrones. Devuelve null si todas las piezas son lisas (se pintan con fillRect).
 */
function createBlockTiles(palette: TetrisPalette): (HTMLCanvasElement | null)[] | null {
  if (palette.patterns.every((p) => p === "solid")) return null;
  const inner = BLOCK - 2;
  const tiles: (HTMLCanvasElement | null)[] = [null];
  for (let type = 1; type <= PIECE_COUNT; type++) {
    const tile = document.createElement("canvas");
    tile.width = BLOCK;
    tile.height = BLOCK;
    const tctx = tile.getContext("2d");
    if (!tctx) return null;
    tctx.fillStyle = palette.pieces[type];
    tctx.fillRect(1, 1, inner, inner);
    tctx.fillStyle = palette.background;
    switch (palette.patterns[type]) {
      case "stripes":
        for (let y = STRIPE_START; y + STRIPE_H <= inner - STRIPE_START; y += STRIPE_PERIOD) {
          tctx.fillRect(1, 1 + y, inner, STRIPE_H);
        }
        break;
      case "dots":
        for (let y = DOT_START; y + DOT_SIZE <= inner - DOT_START; y += DOT_PERIOD) {
          for (let x = DOT_START; x + DOT_SIZE <= inner - DOT_START; x += DOT_PERIOD) {
            tctx.fillRect(1 + x, 1 + y, DOT_SIZE, DOT_SIZE);
          }
        }
        break;
      case "outline":
        tctx.fillRect(1 + OUTLINE_W, 1 + OUTLINE_W, inner - 2 * OUTLINE_W, inner - 2 * OUTLINE_W);
        break;
      default:
        break;
    }
    tiles.push(tile);
  }
  return tiles;
}

const dropIntervalFor = (level: number): number =>
  Math.max(MIN_DROP_INTERVAL, BASE_DROP_INTERVAL - (level - 1) * DROP_INTERVAL_STEP);

export function createTetrisGame(
  canvas: HTMLCanvasElement,
  callbacks: EngineCallbacks,
  options: EngineOptions,
): EngineInstance {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("createTetrisGame: el canvas no tiene contexto 2D");

  canvas.width = W;
  canvas.height = H;

  // Fuente pixel del vault (Press Start 2P vía next/font).
  const pixelFont =
    getComputedStyle(canvas).getPropertyValue("--pixel").trim() || FALLBACK_PIXEL_FONT;

  // Skin activa: solo cambia el dibujo, nunca la partida.
  let palette = PALETTES[isSkinId(options.skin) ? options.skin : DEFAULT_SKIN];
  // Capa CRT y tiles de bloque prerrenderizados; null si la skin no los usa.
  let crtLayer = createCrtLayer(W, H, palette);
  let blockTiles = createBlockTiles(palette);

  // ── Estado de la instancia ────────────────────────────────────────────────
  // Modo de entrada: solo cambia los textos de la pantalla de inicio.
  let inputMode: InputMode = options.inputMode;
  // Medidor de frames (SPEC 17): solo existe con `?perf=1`.
  const meter = options.perf ? createFrameMeter() : null;
  let phase: TetrisPhase = "ready";
  let board: Board = createBoard();
  let current: Piece = randomPiece();
  let next: Piece = randomPiece();
  let score = 0;
  let lines = 0;
  let level = START_LEVEL;
  let dropInterval = dropIntervalFor(START_LEVEL);
  let dropAccum = 0; // ms
  let gameOverEmitted = false;

  let paused = false;
  let destroyed = false;
  let rafId: number | null = null;
  let lastTime: number | null = null;
  let lastStats: { score: number; level: number; lines: number } | null = null;

  // ── Stats ─────────────────────────────────────────────────────────────────
  const emitStats = () => {
    if (
      lastStats &&
      lastStats.score === score &&
      lastStats.level === level &&
      lastStats.lines === lines
    ) {
      return;
    }
    lastStats = { score, level, lines };
    const stats: EngineStats = {
      score,
      lives: 0,
      level,
      extras: [{ key: "lines", label: "Líneas", value: String(lines) }],
    };
    callbacks.onStats(stats);
  };

  const emitGameOver = () => {
    if (gameOverEmitted) return;
    gameOverEmitted = true;
    callbacks.onGameOver(score);
  };

  const addScore = (points: number) => {
    score = Math.min(MAX_SCORE, score + points);
  };

  // ── Partida ───────────────────────────────────────────────────────────────
  const initGame = (nextPhase: TetrisPhase) => {
    board = createBoard();
    current = randomPiece();
    next = randomPiece();
    score = 0;
    lines = 0;
    level = START_LEVEL;
    dropInterval = dropIntervalFor(START_LEVEL);
    dropAccum = 0;
    gameOverEmitted = false;
    phase = nextPhase;
  };

  const endGame = () => {
    phase = "gameover";
    emitGameOver();
  };

  const spawn = () => {
    current = next;
    next = randomPiece();
    if (collide(board, current.shape, current.x, current.y)) endGame();
  };

  const lockPiece = () => {
    merge(board, current);
    const cleared = clearLines(board);
    if (cleared) {
      lines += cleared;
      addScore((LINE_SCORES[cleared] ?? 0) * level);
      level = Math.floor(lines / LINES_PER_LEVEL) + 1;
      dropInterval = dropIntervalFor(level);
    }
    spawn();
  };

  const move = (dx: number) => {
    if (!collide(board, current.shape, current.x + dx, current.y)) current.x += dx;
  };

  const rotate = () => {
    const rotated = tryRotate(board, current);
    if (rotated) current = rotated;
  };

  const softDrop = () => {
    if (!collide(board, current.shape, current.x, current.y + 1)) {
      current.y++;
      addScore(SOFT_DROP_POINTS);
    } else {
      lockPiece();
    }
  };

  const hardDrop = () => {
    const gy = ghostY(board, current);
    addScore((gy - current.y) * HARD_DROP_POINTS);
    current.y = gy;
    lockPiece();
  };

  // ── Input ─────────────────────────────────────────────────────────────────
  // Repetición de teclado del sistema, como el original: cada keydown actúa.
  const onKeyDown = (e: KeyboardEvent) => {
    if (isFormTarget(e.target)) return;

    if (PAUSE_KEYS.has(e.code)) {
      if (!e.repeat) callbacks.onPauseRequest();
      return;
    }

    // En pausa o en gameover solo responden P y Escape.
    if (paused || phase === "gameover") return;

    if (phase === "ready") {
      if ((e.code === "Enter" || e.code === "NumpadEnter") && !e.repeat) start();
      return;
    }

    switch (e.code) {
      case "ArrowLeft":
        move(-1);
        break;
      case "ArrowRight":
        move(1);
        break;
      case "ArrowDown":
        softDrop();
        break;
      case "ArrowUp":
      case "KeyX":
        rotate();
        break;
      case "Space":
        hardDrop();
        break;
      default:
        return;
    }
    emitStats();
  };

  /** Pantalla de inicio → partida (Enter, ROTAR o tocar el canvas). */
  const start = () => {
    if (paused || phase !== "ready") return;
    initGame("playing");
    lastTime = null;
    emitStats();
  };

  // Tocar el canvas en la pantalla de inicio empieza (el ratón no cambia).
  let tap: { id: number; x: number; y: number; moved: boolean } | null = null;

  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === "mouse" || tap) return;
    tap = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!tap || tap.id !== e.pointerId) return;
    if (Math.max(Math.abs(e.clientX - tap.x), Math.abs(e.clientY - tap.y)) > TAP_MAX_PX) {
      tap.moved = true;
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    if (!tap || tap.id !== e.pointerId) return;
    const tapped = !tap.moved;
    tap = null;
    if (tapped) start();
  };

  const onPointerCancel = (e: PointerEvent) => {
    if (tap?.id === e.pointerId) tap = null;
  };

  window.addEventListener("keydown", onKeyDown);
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerCancel);

  // ── Update ────────────────────────────────────────────────────────────────
  const update = (dt: number) => {
    if (phase !== "playing") return;

    // Acumulador en ms para conservar los valores de game.js. Al superar el
    // intervalo vuelve a 0, sin restar el sobrante.
    dropAccum += dt * 1000;
    if (dropAccum >= dropInterval) {
      dropAccum = 0;
      if (!collide(board, current.shape, current.x, current.y + 1)) {
        current.y++;
      } else {
        lockPiece();
      }
    }
  };

  // ── Draw ──────────────────────────────────────────────────────────────────
  // Bloque de game.js: relleno BLOCK - 2, borde de 1 px y franja de brillo
  // opcional. Con patrones (`retro`), un drawImage del tile prerrenderizado.
  const drawBlock = (px: number, py: number, cell: Cell, alpha = 1) => {
    if (!cell) return;
    ctx.globalAlpha = alpha;
    const tile = blockTiles?.[cell];
    if (tile) {
      ctx.drawImage(tile, px, py);
    } else {
      ctx.fillStyle = palette.pieces[cell];
      ctx.fillRect(px + 1, py + 1, BLOCK - 2, BLOCK - 2);
      if (palette.highlight !== "") {
        ctx.fillStyle = palette.highlight;
        ctx.fillRect(px + 1, py + 1, BLOCK - 2, BLOCK_HIGHLIGHT_H);
      }
    }
    ctx.globalAlpha = 1;
  };

  const drawCells = (shape: Shape, ox: number, oy: number, alpha = 1) => {
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        drawBlock(ox + c * BLOCK, oy + r * BLOCK, shape[r][c], alpha);
      }
    }
  };

  const drawGrid = () => {
    ctx.strokeStyle = palette.grid;
    ctx.lineWidth = GRID_LINE_WIDTH;
    ctx.beginPath();
    for (let c = 1; c < COLS; c++) {
      ctx.moveTo(BOARD_X + c * BLOCK, 0);
      ctx.lineTo(BOARD_X + c * BLOCK, ROWS * BLOCK);
    }
    for (let r = 1; r < ROWS; r++) {
      ctx.moveTo(BOARD_X, r * BLOCK);
      ctx.lineTo(BOARD_X + COLS * BLOCK, r * BLOCK);
    }
    ctx.stroke();

    // Borde del pozo.
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1;
    ctx.strokeRect(BOARD_X - 0.5, -1, COLS * BLOCK + 1, ROWS * BLOCK + 2);
  };

  const drawBoard = () => {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        drawBlock(BOARD_X + c * BLOCK, r * BLOCK, board[r][c]);
      }
    }
  };

  const drawCurrent = () => {
    const gy = ghostY(board, current);
    drawCells(current.shape, BOARD_X + current.x * BLOCK, gy * BLOCK, GHOST_ALPHA);
    drawCells(current.shape, BOARD_X + current.x * BLOCK, current.y * BLOCK);
  };

  // ── Panel lateral ─────────────────────────────────────────────────────────
  const drawLabel = (text: string, x: number, y: number) => {
    ctx.font = `10px ${pixelFont}`;
    ctx.fillStyle = palette.title;
    ctx.textAlign = "left";
    ctx.fillText(text, x, y);
  };

  const drawValue = (text: string, x: number, y: number, size: number) => {
    ctx.font = `${size}px ${pixelFont}`;
    ctx.fillStyle = palette.text;
    ctx.textAlign = "left";
    ctx.fillText(text, x, y);
  };

  const drawNext = (x: number, y: number) => {
    const size = NEXT_GRID * BLOCK;
    ctx.strokeStyle = palette.grid;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, size, size);
    // Vista de game.js: celdas de 30 px centradas en un área de 4×4 celdas.
    const shape = next.shape;
    const offX = Math.floor((NEXT_GRID - shape[0].length) / 2);
    const offY = Math.floor((NEXT_GRID - shape.length) / 2);
    drawCells(shape, x + offX * BLOCK, y + offY * BLOCK);
  };

  const PANEL_CONTROLS: [string, string][] = [
    ["← →", "MOVER"],
    ["↑ X", "ROTAR"],
    ["↓", "BAJAR"],
    ["ESPACIO", "SOLTAR"],
    ["P ESC", "PAUSA"],
  ];
  // En táctil, los botones del mando (la pausa es el botón PAUSA del HUD).
  const PANEL_CONTROLS_TOUCH: [string, string][] = [
    ["◄ ►", "MOVER"],
    ["ROTAR", "ROTAR"],
    ["▼", "BAJAR"],
    ["SOLTAR", "SOLTAR"],
  ];

  const drawPanel = () => {
    ctx.save();
    ctx.textBaseline = "alphabetic";
    const x = PANEL_X;
    const col2 = PANEL_X + PANEL_W / 2;

    drawLabel("PUNTOS", x, 36);
    drawValue(String(score), x, 68, 22);

    drawLabel("LÍNEAS", x, 112);
    drawValue(String(lines), x, 138, 16);
    drawLabel("NIVEL", col2, 112);
    drawValue(String(level).padStart(2, "0"), col2, 138, 16);

    drawLabel("SIGUIENTE", x, 184);
    drawNext(x, 198);

    drawLabel("CONTROLES", x, 372);
    ctx.font = `9px ${pixelFont}`;
    (inputMode === "touch" ? PANEL_CONTROLS_TOUCH : PANEL_CONTROLS).forEach(
      ([keysLabel, action], i) => {
        const y = 400 + i * 24;
        ctx.fillStyle = palette.text;
        ctx.fillText(keysLabel, x, y);
        ctx.fillStyle = palette.dim;
        ctx.fillText(action, x + 110, y);
      },
    );
    ctx.restore();
  };

  // ── Pantalla de inicio ────────────────────────────────────────────────────
  const keyWidth = (label: string): number => {
    ctx.font = `10px ${pixelFont}`;
    return Math.max(30, ctx.measureText(label).width + 18);
  };

  const drawKey = (label: string, x: number, y: number): number => {
    const w = keyWidth(label);
    ctx.strokeStyle = palette.title;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y - 13, w, 26);
    ctx.fillStyle = palette.title;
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

    ctx.fillStyle = palette.text;
    ctx.textAlign = "left";
    ctx.font = `10px ${pixelFont}`;
    ctx.fillText(action, W / 2 + 16, y + 1);
  };

  const drawStartScreen = () => {
    // Velo sobre el pozo vacío de fondo.
    ctx.fillStyle = palette.veil;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";

    // Título
    ctx.font = `56px ${pixelFont}`;
    ctx.fillStyle = palette.title;
    if (palette.titleGlow > 0) {
      ctx.shadowColor = palette.title;
      ctx.shadowBlur = palette.titleGlow;
    }
    ctx.fillText("CAÍDA", W / 2, 140);
    ctx.shadowBlur = 0;

    ctx.font = `11px ${pixelFont}`;
    ctx.fillStyle = palette.dim;
    ctx.fillText("ENCAJA LAS PIEZAS Y LIMPIA LÍNEAS", W / 2, 195);

    // Controles
    const touch = inputMode === "touch";
    if (touch) {
      drawControl(["◄", "►"], "MOVER", 252);
      drawControl(["ROTAR"], "ROTAR", 294);
      drawControl(["▼"], "BAJAR", 336);
      drawControl(["SOLTAR"], "SOLTAR", 378);
    } else {
      drawControl(["←", "→"], "MOVER", 252);
      drawControl(["↑", "X"], "ROTAR", 294);
      drawControl(["↓"], "BAJAR", 336);
      drawControl(["ESPACIO"], "SOLTAR", 378);
      drawControl(["P", "ESC"], "PAUSA", 420);
    }

    // Llamada a la acción: único elemento con parpadeo.
    if (Math.floor(performance.now() / 500) % 2 === 0) {
      ctx.textAlign = "center";
      ctx.font = `${touch ? 24 : 14}px ${pixelFont}`;
      ctx.fillStyle = palette.accent;
      if (palette.ctaGlow > 0) {
        ctx.shadowColor = palette.accent;
        ctx.shadowBlur = palette.ctaGlow;
      }
      ctx.fillText(
        touch ? "TOCA LA PANTALLA PARA EMPEZAR" : "PULSA ENTER PARA EMPEZAR",
        W / 2,
        500,
      );
    }

    ctx.restore();
  };

  const draw = () => {
    ctx.fillStyle = palette.background;
    ctx.fillRect(0, 0, W, H);
    drawGrid();

    if (phase === "ready") {
      drawStartScreen();
    } else {
      drawBoard();
      // En gameover la pieza que no cabe no se dibuja encima del tablero.
      if (phase === "playing") drawCurrent();
      drawPanel();
    }

    // Capa CRT de la skin (scanlines y viñeta) por encima de todo.
    if (crtLayer) ctx.drawImage(crtLayer, 0, 0);
  };

  // ── Loop ──────────────────────────────────────────────────────────────────
  const loop = (ts: number) => {
    if (destroyed) return;
    meter?.frame(ts);
    if (paused) {
      // Al reanudar el primer frame usa dt = 0.
      lastTime = null;
    } else {
      const dt = lastTime === null ? 0 : Math.min((ts - lastTime) / 1000, MAX_DT);
      lastTime = ts;
      meter?.begin();
      update(dt);
      draw();
      meter?.end();
      emitStats();
    }
    rafId = requestAnimationFrame(loop);
  };

  // ── Arranque ──────────────────────────────────────────────────────────────
  initGame("ready");
  draw();
  emitStats();
  rafId = requestAnimationFrame(loop);

  return {
    setPaused(nextPaused: boolean) {
      if (paused === nextPaused) return;
      paused = nextPaused;
      meter?.reset();
      lastTime = null;
    },

    end() {
      if (phase === "gameover") return;
      endGame();
    },

    input(action: InputAction, pressed: boolean) {
      // Cada pulsación (y cada repetición del mando) actúa una vez, como keydown.
      if (!pressed || paused || phase === "gameover") return;
      if (phase === "ready") {
        if (action === "primary") start();
        return;
      }
      if (action === "left") move(-1);
      else if (action === "right") move(1);
      else if (action === "down") softDrop();
      else if (action === "primary") rotate();
      else if (action === "secondary") hardDrop();
      else return;
      emitStats();
    },

    setInputMode(mode: InputMode) {
      inputMode = mode;
      draw(); // repinta los textos aunque el motor esté en pausa
    },

    setSkin(skin: SkinId) {
      // Solo cambia la paleta: no toca fase, tablero, piezas, puntos ni el loop.
      palette = PALETTES[isSkinId(skin) ? skin : DEFAULT_SKIN];
      crtLayer = createCrtLayer(W, H, palette);
      blockTiles = createBlockTiles(palette); // null fuera de `retro`
      draw(); // repinta aunque el motor esté en pausa
    },

    getPerf() {
      return meter ? meter.snapshot() : null;
    },

    reset() {
      meter?.reset();
      tap = null;
      initGame("ready");
      lastTime = null;
      draw();
      emitStats();
    },

    destroy() {
      destroyed = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = null;
      window.removeEventListener("keydown", onKeyDown);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerCancel);
      // Libera los recursos de la skin.
      crtLayer = null;
      blockTiles = null;
    },
  };
}
