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
  EXPLOSION_FRAME_COUNT,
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
import { EXPLOSION_FRAMES, SPRITES } from "./sprites";
import type { SpriteRect } from "./sprites";
import type { EngineCallbacks, EngineInstance } from "../types";

export type ArkanoidPhase = "loading" | "ready" | "playing" | "gameover";

const FALLBACK_PIXEL_FONT = "monospace";

// Disposición del HUD y de la pantalla de inicio en el canvas.
const HUD_MARGIN = 14;
const HUD_Y = 12;
const LIFE_ICON = 16;
const LIFE_GAP = 6;
const TITLE_GLOW = 20;
const CTA_GLOW = 10;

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

  // Fuente pixel del vault (Press Start 2P vía next/font).
  const pixelFont =
    getComputedStyle(canvas).getPropertyValue("--pixel").trim() || FALLBACK_PIXEL_FONT;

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
  // El spritesheet se dibuja directamente desde el HTMLImageElement.
  const drawSprite = (sp: SpriteRect, x: number, y: number, w: number, h: number) => {
    if (!sheetLoaded) return;
    ctx.drawImage(sheet, sp.sx, sp.sy, sp.sw, sp.sh, x, y, w, h);
  };

  const drawScene = () => {
    for (const block of blocks) {
      if (block.alive) drawSprite(SPRITES.blocks[block.color], block.x, block.y, block.w, block.h);
    }
    for (const exp of explosions) {
      const frame = Math.min(
        Math.floor((exp.elapsed / EXPLOSION_DURATION) * EXPLOSION_FRAME_COUNT),
        EXPLOSION_FRAME_COUNT - 1,
      );
      drawSprite(EXPLOSION_FRAMES[exp.color][frame], exp.x, exp.y, exp.w, exp.h);
    }
    drawSprite(SPRITES.paddle, paddle.x, paddle.y, paddle.w, paddle.h);
    drawSprite(SPRITES.ball, ball.x, ball.y, ball.w, ball.h);
  };

  // HUD del canvas (portado de game.js). Convive con el HUD React.
  const drawHUD = () => {
    ctx.save();
    ctx.font = `12px ${pixelFont}`;
    ctx.textBaseline = "top";
    ctx.fillStyle = COLORS.hudText;

    ctx.textAlign = "left";
    ctx.fillText(`PUNTOS ${score}`, HUD_MARGIN, HUD_Y + 2);

    ctx.textAlign = "center";
    ctx.fillText(`NIVEL ${String(level).padStart(2, "0")}`, W / 2, HUD_Y + 2);

    for (let i = 0; i < lives; i++) {
      const x = W - HUD_MARGIN - (lives - i) * (LIFE_ICON + LIFE_GAP) + LIFE_GAP;
      drawSprite(SPRITES.ball, x, HUD_Y, LIFE_ICON, LIFE_ICON);
    }
    ctx.restore();
  };

  const keyWidth = (label: string): number => {
    ctx.font = `10px ${pixelFont}`;
    return Math.max(30, ctx.measureText(label).width + 18);
  };

  const drawKey = (label: string, x: number, y: number): number => {
    const w = keyWidth(label);
    ctx.strokeStyle = COLORS.title;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y - 13, w, 26);
    ctx.fillStyle = COLORS.title;
    ctx.textAlign = "center";
    ctx.fillText(label, x + w / 2, y + 1);
    return w;
  };

  const drawControl = (labels: string[], action: string, y: number) => {
    // Teclas alineadas a la derecha del eje central, acción a la izquierda.
    const gap = 8;
    const total = labels.reduce((s, l) => s + keyWidth(l), 0) + (labels.length - 1) * gap;
    let x = W / 2 - 16 - total;
    for (const l of labels) x += drawKey(l, x, y) + gap;

    ctx.fillStyle = COLORS.controls;
    ctx.textAlign = "left";
    ctx.font = `10px ${pixelFont}`;
    ctx.fillText(action, W / 2 + 16, y + 1);
  };

  const drawStartScreen = () => {
    ctx.fillStyle = COLORS.veil;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";

    ctx.font = `44px ${pixelFont}`;
    ctx.fillStyle = COLORS.title;
    ctx.shadowColor = COLORS.title;
    ctx.shadowBlur = TITLE_GLOW;
    ctx.fillText("BLOQUE BUSTER", W / 2, 170);
    ctx.shadowBlur = 0;

    ctx.font = `10px ${pixelFont}`;
    ctx.fillStyle = COLORS.controls;
    ctx.fillText("ROMPE LOS 5 MUROS SIN PERDER LA PELOTA", W / 2, 218);

    drawControl(["RATÓN"], "MOVER PALETA", 285);
    drawControl(["←", "→"], "MOVER PALETA", 327);
    drawControl(["P", "ESC"], "PAUSA", 369);

    // Llamada a la acción: único elemento con parpadeo.
    if (Math.floor(performance.now() / 500) % 2 === 0) {
      ctx.font = `14px ${pixelFont}`;
      ctx.textAlign = "center";
      ctx.fillStyle = COLORS.cta;
      ctx.shadowColor = COLORS.cta;
      ctx.shadowBlur = CTA_GLOW;
      ctx.fillText("PULSA ESPACIO PARA EMPEZAR", W / 2, 460);
    }
    ctx.restore();
  };

  const drawLoadingScreen = () => {
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (sheetError) {
      ctx.font = `14px ${pixelFont}`;
      ctx.fillStyle = COLORS.cta;
      ctx.fillText("ERROR AL CARGAR SPRITES", W / 2, H / 2 - 14);
      ctx.font = `10px ${pixelFont}`;
      ctx.fillStyle = COLORS.controls;
      ctx.fillText("RECARGA LA PÁGINA PARA REINTENTAR", W / 2, H / 2 + 18);
    } else {
      ctx.font = `14px ${pixelFont}`;
      ctx.fillStyle = COLORS.controls;
      ctx.fillText("CARGANDO…", W / 2, H / 2);
    }
    ctx.restore();
  };

  const draw = () => {
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, W, H);

    if (phase === "loading") {
      drawLoadingScreen();
      return;
    }

    drawScene();

    if (phase === "ready") {
      drawStartScreen();
      return;
    }

    drawHUD();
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
