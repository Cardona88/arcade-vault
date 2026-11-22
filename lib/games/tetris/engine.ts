// Motor del Tetris de CAÍDA. Portado desde
// references/started-games/03-tetris/game.js.
//
// Todo el estado vive dentro de la instancia que devuelve createTetrisGame().
// El motor dibuja su propio panel en el canvas y además comunica su estado al
// reproductor React mediante callbacks. No dibuja overlay de GAME OVER ni de
// pausa: de eso se encarga el reproductor.

import type { EngineCallbacks, EngineInstance, EngineStats } from "../types";
import {
  BASE_DROP_INTERVAL,
  COLORS,
  DROP_INTERVAL_STEP,
  H,
  HARD_DROP_POINTS,
  LINE_SCORES,
  LINES_PER_LEVEL,
  MAX_DT,
  MAX_SCORE,
  MIN_DROP_INTERVAL,
  SOFT_DROP_POINTS,
  START_LEVEL,
  W,
} from "./constants";
import {
  type Board,
  type Piece,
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

function isFormTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && IGNORED_TARGETS.has(target.tagName);
}

const dropIntervalFor = (level: number): number =>
  Math.max(MIN_DROP_INTERVAL, BASE_DROP_INTERVAL - (level - 1) * DROP_INTERVAL_STEP);

export function createTetrisGame(
  canvas: HTMLCanvasElement,
  callbacks: EngineCallbacks,
): EngineInstance {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("createTetrisGame: el canvas no tiene contexto 2D");

  canvas.width = W;
  canvas.height = H;

  // ── Estado de la instancia ────────────────────────────────────────────────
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
      if ((e.code === "Enter" || e.code === "NumpadEnter") && !e.repeat) {
        initGame("playing");
        lastTime = null;
        emitStats();
      }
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

  window.addEventListener("keydown", onKeyDown);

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
  const draw = () => {
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, W, H);
  };

  // ── Loop ──────────────────────────────────────────────────────────────────
  const loop = (ts: number) => {
    if (destroyed) return;
    if (paused) {
      // Al reanudar el primer frame usa dt = 0.
      lastTime = null;
    } else {
      const dt = lastTime === null ? 0 : Math.min((ts - lastTime) / 1000, MAX_DT);
      lastTime = ts;
      update(dt);
      draw();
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
      lastTime = null;
    },

    end() {
      if (phase === "gameover") return;
      endGame();
    },

    reset() {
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
    },
  };
}
