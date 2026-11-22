// Motor del juego de Snake (SERPENTINA). Juego desde cero (ver specs/09).
//
// Todo el estado vive dentro de la instancia que devuelve createSnakeGame().
// La pausa la controla React. El motor no dibuja HUD, overlay de pausa ni
// GAME OVER: el reproductor se encarga de esos avisos.

import {
  ASSETS,
  COLORS,
  FRUITS_PER_LEVEL,
  H,
  MAX_DT,
  MAX_SCORE,
  MAX_TURN_QUEUE,
  POINTS_PER_FRUIT,
  START_DIRECTION,
  START_LEVEL,
  START_SNAKE,
  W,
  tickMs,
} from "./constants";
import { hitsBody, isOutside, isValidTurn, nextHead, randomFreeCell, sameCell } from "./entities";
import type { Cell, Direction, Fruit } from "./entities";
import { FRUIT_NAMES } from "./sprites";
import type { EngineCallbacks, EngineInstance } from "../types";

export type SnakePhase = "loading" | "ready" | "playing" | "gameover";

const PAUSE_KEYS = new Set(["p", "escape"]);
const TURN_KEYS: Record<string, Direction> = {
  arrowup: "up",
  arrowdown: "down",
  arrowleft: "left",
  arrowright: "right",
  w: "up",
  s: "down",
  a: "left",
  d: "right",
};
const IGNORED_TARGETS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

function isFormTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && IGNORED_TARGETS.has(target.tagName);
}

export function createSnakeGame(
  canvas: HTMLCanvasElement,
  callbacks: EngineCallbacks,
): EngineInstance {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("createSnakeGame: el canvas no tiene contexto 2D");

  canvas.width = W;
  canvas.height = H;

  // ── Assets (por instancia) ────────────────────────────────────────────────
  const fruitsImg = new Image();
  let imgLoaded = false;
  let imgError = false;

  // ── Estado de la instancia ────────────────────────────────────────────────
  let phase: SnakePhase = "loading";
  let snake: Cell[] = [];
  let direction: Direction = START_DIRECTION;
  let turnQueue: Direction[] = [];
  let fruit: Fruit | null = null;
  let fruitsEaten = 0;
  let score = 0;
  let level = START_LEVEL;
  let tickAcc = 0; // ms acumulados hacia el siguiente tick
  let gameOverEmitted = false;

  let paused = false;
  let destroyed = false;
  let rafId: number | null = null;
  let lastTime: number | null = null;
  let lastStats: { score: number; level: number; length: number } | null = null;

  // ── Stats y fin de partida ────────────────────────────────────────────────
  const emitStats = () => {
    const length = snake.length;
    if (
      lastStats &&
      lastStats.score === score &&
      lastStats.level === level &&
      lastStats.length === length
    ) {
      return;
    }
    lastStats = { score, level, length };
    callbacks.onStats({
      score,
      lives: 0,
      level,
      extras: [{ key: "length", label: "Longitud", value: String(length) }],
    });
  };

  const finish = () => {
    phase = "gameover";
    turnQueue = [];
    if (gameOverEmitted) return;
    gameOverEmitted = true;
    callbacks.onGameOver(score);
  };

  // ── Partida ───────────────────────────────────────────────────────────────
  const placeFruit = (): boolean => {
    const cell = randomFreeCell(snake, Math.random);
    if (!cell) {
      fruit = null;
      return false;
    }
    const sprite = FRUIT_NAMES[Math.floor(Math.random() * FRUIT_NAMES.length)];
    fruit = { ...cell, sprite };
    return true;
  };

  const initGame = () => {
    snake = START_SNAKE.map((c) => ({ ...c }));
    direction = START_DIRECTION;
    turnQueue = [];
    fruit = null;
    fruitsEaten = 0;
    score = 0;
    level = START_LEVEL;
    tickAcc = 0;
    gameOverEmitted = false;
    phase = imgLoaded ? "ready" : "loading";
  };

  const startGame = () => {
    phase = "playing";
    tickAcc = 0;
    turnQueue = [];
    placeFruit();
  };

  /** Avanza la serpiente una celda. */
  const step = () => {
    const turn = turnQueue.shift();
    if (turn) direction = turn;

    const head = nextHead(snake[0], direction);
    const eating = fruit !== null && sameCell(head, fruit);

    if (isOutside(head) || hitsBody(head, snake, eating)) {
      finish();
      return;
    }

    snake.unshift(head);
    if (!eating) {
      snake.pop();
      return;
    }

    score = Math.min(MAX_SCORE, score + POINTS_PER_FRUIT * level);
    fruitsEaten++;
    level = START_LEVEL + Math.floor(fruitsEaten / FRUITS_PER_LEVEL);
    if (!placeFruit()) finish(); // grilla llena
  };

  // ── Input ─────────────────────────────────────────────────────────────────
  const onKeyDown = (e: KeyboardEvent) => {
    if (isFormTarget(e.target)) return;
    const key = e.key.toLowerCase();

    if (PAUSE_KEYS.has(key)) {
      if (!e.repeat) callbacks.onPauseRequest();
      return;
    }

    // En pausa, cargando o en gameover solo responden P y Escape.
    if (paused || phase === "loading" || phase === "gameover") return;

    if (phase === "ready") {
      if (key === " " && !e.repeat) startGame();
      return;
    }

    const turn = TURN_KEYS[key];
    if (!turn || turnQueue.length >= MAX_TURN_QUEUE) return;
    const last = turnQueue.length > 0 ? turnQueue[turnQueue.length - 1] : direction;
    if (isValidTurn(last, turn)) turnQueue.push(turn);
  };

  window.addEventListener("keydown", onKeyDown);

  // ── Update ────────────────────────────────────────────────────────────────
  const update = (dt: number) => {
    if (phase !== "playing") return;
    tickAcc += dt * 1000;
    while (phase === "playing" && tickAcc >= tickMs(level)) {
      tickAcc -= tickMs(level);
      step();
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
      // Al reanudar, el primer frame usa dt = 0.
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
  fruitsImg.onload = () => {
    imgLoaded = true;
    if (phase === "loading") phase = "ready";
  };
  fruitsImg.onerror = () => {
    imgError = true;
  };
  fruitsImg.src = ASSETS.fruits;

  initGame();
  draw();
  emitStats();
  rafId = requestAnimationFrame(loop);

  return {
    setPaused(next: boolean) {
      if (paused === next) return;
      paused = next;
      lastTime = null;
    },

    end() {
      if (phase === "gameover") return;
      finish();
    },

    reset() {
      initGame();
      lastTime = null;
      draw();
      emitStats();
    },

    destroy() {
      destroyed = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = null;
      window.removeEventListener("keydown", onKeyDown);
      // Una carga tardía no debe tocar una instancia destruida.
      fruitsImg.onload = null;
      fruitsImg.onerror = null;
      fruitsImg.removeAttribute("src");
    },
  };
}
