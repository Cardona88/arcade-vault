// Motor del juego de Arkanoid (BLOQUE BUSTER). Portado desde
// references/started-games/04-arkanoid/game.js.
//
// Todo el estado vive dentro de la instancia que devuelve createArkanoidGame().
// La pausa la controla React. El motor no dibuja overlays de pausa, GAME OVER
// ni victoria: el reproductor se encarga de esos avisos.

import {
  ASSETS,
  BALL_H,
  BALL_W,
  BASE_BALL_VX,
  BASE_BALL_VY,
  COLORS,
  EXPLOSION_DURATION,
  H,
  MAX_DT,
  MAX_SCORE,
  PADDLE_H,
  PADDLE_HIT_TOLERANCE,
  PADDLE_SPEED,
  PADDLE_W,
  PADDLE_Y,
  POINTS_PER_BLOCK,
  START_LEVEL,
  START_LIVES,
  W,
} from "./constants";
import { buildBlocks, collideAABB } from "./entities";
import type { Ball, Block, Explosion, Rect } from "./entities";
import { LEVELS } from "./levels";
import type { EngineCallbacks, EngineInstance } from "../types";

export type ArkanoidPhase = "loading" | "ready" | "playing" | "gameover";

const PAUSE_KEYS = new Set(["KeyP", "Escape"]);
const MOVE_KEYS = new Set(["ArrowLeft", "ArrowRight"]);
const IGNORED_TARGETS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

function isFormTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && IGNORED_TARGETS.has(target.tagName);
}

const clamp = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v));

export function createArkanoidGame(
  canvas: HTMLCanvasElement,
  callbacks: EngineCallbacks,
): EngineInstance {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("createArkanoidGame: el canvas no tiene contexto 2D");

  canvas.width = W;
  canvas.height = H;

  // ── Assets (por instancia) ────────────────────────────────────────────────
  const sheet = new Image();
  let sheetLoaded = false;
  let sheetError = false;

  const bounceSound = new Audio(ASSETS.bounceSound);
  const breakSound = new Audio(ASSETS.breakSound);
  bounceSound.preload = "auto";
  breakSound.preload = "auto";

  const playSound = (base: HTMLAudioElement) => {
    // Un clon por sonido para que dos seguidos no se corten entre sí.
    const s = base.cloneNode() as HTMLAudioElement;
    s.play().catch(() => {
      // El navegador puede bloquear el audio antes de una interacción.
    });
  };

  // ── Estado de la instancia ────────────────────────────────────────────────
  let phase: ArkanoidPhase = "loading";
  const paddle: Rect = { x: (W - PADDLE_W) / 2, y: PADDLE_Y, w: PADDLE_W, h: PADDLE_H };
  const ball: Ball = { x: 0, y: 0, w: BALL_W, h: BALL_H, vx: 0, vy: 0 };
  let blocks: Block[] = [];
  let explosions: Explosion[] = [];
  let score = 0;
  let lives = START_LIVES;
  let level = START_LEVEL;
  let gameOverEmitted = false;

  let paused = false;
  let destroyed = false;
  let rafId: number | null = null;
  let lastTime: number | null = null;
  let lastStats: { score: number; lives: number; level: number } | null = null;

  const keys = new Set<string>();

  // ── Stats y fin de partida ────────────────────────────────────────────────
  const emitStats = () => {
    if (
      lastStats &&
      lastStats.score === score &&
      lastStats.lives === lives &&
      lastStats.level === level
    ) {
      return;
    }
    lastStats = { score, lives, level };
    callbacks.onStats({ score, lives, level });
  };

  const finish = () => {
    phase = "gameover";
    keys.clear();
    if (gameOverEmitted) return;
    gameOverEmitted = true;
    callbacks.onGameOver(score);
  };

  // ── Partida ───────────────────────────────────────────────────────────────
  /** Saque automático: pelota centrada sobre la paleta con la velocidad del nivel. */
  const serve = () => {
    const speed = LEVELS[level - 1].speed;
    ball.x = paddle.x + (paddle.w - ball.w) / 2;
    ball.y = paddle.y - ball.h;
    ball.vx = BASE_BALL_VX * speed;
    ball.vy = BASE_BALL_VY * speed;
  };

  const loadLevel = (n: number) => {
    level = n;
    blocks = buildBlocks(LEVELS[n - 1]);
    explosions = [];
    serve();
  };

  const initGame = () => {
    paddle.x = (W - paddle.w) / 2;
    score = 0;
    lives = START_LIVES;
    gameOverEmitted = false;
    keys.clear();
    loadLevel(START_LEVEL);
    phase = sheetLoaded ? "ready" : "loading";
  };

  // ── Input ─────────────────────────────────────────────────────────────────
  const onKeyDown = (e: KeyboardEvent) => {
    if (isFormTarget(e.target)) return;

    if (PAUSE_KEYS.has(e.code)) {
      if (!e.repeat) callbacks.onPauseRequest();
      return;
    }

    // En pausa, cargando o en gameover solo responden P y Escape.
    if (paused || phase === "loading" || phase === "gameover") return;

    if (phase === "ready") {
      if (e.code === "Space" && !e.repeat) {
        phase = "playing";
        keys.clear();
      }
      return;
    }

    if (MOVE_KEYS.has(e.code)) keys.add(e.code);
  };

  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.code);
  };

  const onMouseMove = (e: MouseEvent) => {
    if (paused || phase !== "playing") return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0) return;
    const mouseX = (e.clientX - rect.left) * (W / rect.width);
    paddle.x = clamp(mouseX - paddle.w / 2, 0, W - paddle.w);
  };

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  canvas.addEventListener("mousemove", onMouseMove);

  // ── Update (misma secuencia que game.js) ──────────────────────────────────
  const update = (dt: number) => {
    if (phase !== "playing") return;

    // Paleta
    if (keys.has("ArrowLeft")) paddle.x = Math.max(0, paddle.x - PADDLE_SPEED * dt);
    if (keys.has("ArrowRight")) paddle.x = Math.min(W - paddle.w, paddle.x + PADDLE_SPEED * dt);

    // Pelota
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;

    // Rebotes en paredes izquierda, derecha y superior
    if (ball.x <= 0) {
      ball.x = 0;
      ball.vx = Math.abs(ball.vx);
      playSound(bounceSound);
    }
    if (ball.x + ball.w >= W) {
      ball.x = W - ball.w;
      ball.vx = -Math.abs(ball.vx);
      playSound(bounceSound);
    }
    if (ball.y <= 0) {
      ball.y = 0;
      ball.vy = Math.abs(ball.vy);
      playSound(bounceSound);
    }

    // Rebote en la paleta
    if (
      ball.vy > 0 &&
      ball.x + ball.w > paddle.x &&
      ball.x < paddle.x + paddle.w &&
      ball.y + ball.h >= paddle.y &&
      ball.y + ball.h <= paddle.y + paddle.h + PADDLE_HIT_TOLERANCE
    ) {
      ball.y = paddle.y - ball.h;
      ball.vy = -Math.abs(ball.vy);
      playSound(bounceSound);
    }

    // Bloques: solo uno por frame
    for (const block of blocks) {
      if (!block.alive || !collideAABB(ball, block)) continue;
      block.alive = false;
      explosions.push({
        x: block.x,
        y: block.y,
        w: block.w,
        h: block.h,
        color: block.color,
        elapsed: 0,
      });
      score = Math.min(MAX_SCORE, score + POINTS_PER_BLOCK);
      ball.vy = -ball.vy;
      playSound(breakSound);
      if (blocks.every((b) => !b.alive)) {
        if (level < LEVELS.length) loadLevel(level + 1);
        else {
          finish();
          return;
        }
      }
      break;
    }

    // Explosiones
    for (const exp of explosions) exp.elapsed += dt * 1000;
    explosions = explosions.filter((exp) => exp.elapsed < EXPLOSION_DURATION);

    // Pelota perdida
    if (ball.y > H) {
      lives--;
      if (lives <= 0) {
        lives = 0;
        finish();
      } else {
        serve();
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
  sheet.onload = () => {
    sheetLoaded = true;
    if (phase === "loading") phase = "ready";
  };
  sheet.onerror = () => {
    sheetError = true;
  };
  sheet.src = ASSETS.spritesheet;

  initGame();
  draw();
  emitStats();
  rafId = requestAnimationFrame(loop);

  return {
    setPaused(next: boolean) {
      if (paused === next) return;
      paused = next;
      lastTime = null;
      keys.clear();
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
      window.removeEventListener("keyup", onKeyUp);
      canvas.removeEventListener("mousemove", onMouseMove);
      keys.clear();
      // Una carga tardía no debe tocar una instancia destruida.
      sheet.onload = null;
      sheet.onerror = null;
      sheet.removeAttribute("src");
      bounceSound.removeAttribute("src");
      breakSound.removeAttribute("src");
      bounceSound.load();
      breakSound.load();
    },
  };
}
