// Motor del juego de Arkanoid (BLOQUE BUSTER). Portado desde
// references/started-games/04-arkanoid/game.js.
//
// Todo el estado vive dentro de la instancia que devuelve createArkanoidGame().
// La pausa la controla React. El motor no dibuja overlays de pausa, GAME OVER
// ni victoria: el reproductor se encarga de esos avisos.

import { createFrameMeter } from "../frame-meter";
import {
  ASSETS,
  BALL_H,
  BALL_W,
  BASE_BALL_VX,
  BASE_BALL_VY,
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
  PALETTES,
  POINTS_PER_BLOCK,
  START_LEVEL,
  START_LIVES,
  W,
  TAP_MAX_PX,
} from "./constants";
import { buildBlocks, collideAABB } from "./entities";
import type { Ball, Block, Explosion, Rect } from "./entities";
import { LEVELS } from "./levels";
import { EXPLOSION_FRAMES, SPRITES } from "./sprites";
import type { SpriteRect } from "./sprites";
import { drawVectorBall, drawVectorBlock, drawVectorExplosion, drawVectorPaddle } from "./render";
import { createCrtLayer } from "../crt-layer";
import { DEFAULT_SKIN, isSkinId, type SkinId } from "../skins";
import type {
  EngineCallbacks,
  EngineInstance,
  EngineOptions,
  InputAction,
  InputMode,
} from "../types";

export type ArkanoidPhase = "loading" | "ready" | "playing" | "gameover";

const FALLBACK_PIXEL_FONT = "monospace";

// Disposición del HUD y de la pantalla de inicio en el canvas.
const HUD_MARGIN = 14;
const HUD_Y = 12;
const LIFE_ICON = 16;
const LIFE_GAP = 6;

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
  options: EngineOptions,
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
  // Paleta activa: único origen de los colores del dibujo.
  let palette = PALETTES[isSkinId(options.skin) ? options.skin : DEFAULT_SKIN];
  // Capa CRT prerrenderizada; null si la paleta no la usa.
  let crtLayer = createCrtLayer(W, H, palette);
  // Modo de entrada: solo cambia los textos de la pantalla de inicio.
  let inputMode: InputMode = options.inputMode;
  // Medidor de frames (SPEC 17): solo existe con `?perf=1`.
  const meter = options.perf ? createFrameMeter() : null;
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

  /** Solo la skin con sprites necesita el spritesheet; las vectoriales no esperan. */
  const waitingForSheet = (): boolean => palette.render === "sprites" && !sheetLoaded;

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
    phase = waitingForSheet() ? "loading" : "ready";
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
      if (e.code === "Space" && !e.repeat) start();
      return;
    }

    if (MOVE_KEYS.has(e.code)) keys.add(e.code);
  };

  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.code);
  };

  // Ratón, dedo o lápiz: la paleta sigue al puntero (arrastrar en táctil).
  const onPointerMove = (e: PointerEvent) => {
    if (tap && tap.id === e.pointerId) {
      const moved = Math.max(Math.abs(e.clientX - tap.x), Math.abs(e.clientY - tap.y));
      if (moved > TAP_MAX_PX) tap.moved = true;
    }
    if (paused || phase !== "playing" || waitingForSheet()) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0) return;
    const pointerX = (e.clientX - rect.left) * (W / rect.width);
    paddle.x = clamp(pointerX - paddle.w / 2, 0, W - paddle.w);
  };

  // Tocar el canvas en la pantalla de inicio empieza (el ratón no cambia).
  let tap: { id: number; x: number; y: number; moved: boolean } | null = null;

  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === "mouse" || tap) return;
    tap = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Puntero ya liberado: el gesto sigue sin captura.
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

  /** Pantalla de inicio → partida (Espacio, LANZAR o tocar el canvas). */
  const start = () => {
    if (paused || phase !== "ready") return;
    phase = "playing";
    keys.clear();
  };

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerCancel);

  // ── Update (misma secuencia que game.js) ──────────────────────────────────
  const update = (dt: number) => {
    // Si se cambia a `neon` jugando y el PNG aún no ha cargado, la partida espera.
    if (phase !== "playing" || waitingForSheet()) return;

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

  const explosionFrame = (exp: Explosion): number =>
    Math.min(
      Math.floor((exp.elapsed / EXPLOSION_DURATION) * EXPLOSION_FRAME_COUNT),
      EXPLOSION_FRAME_COUNT - 1,
    );

  const drawSpriteScene = () => {
    for (const block of blocks) {
      if (!block.alive) continue;
      const filter = palette.spriteFilters[block.color];
      if (filter) ctx.filter = filter;
      drawSprite(SPRITES.blocks[block.color], block.x, block.y, block.w, block.h);
      if (filter) ctx.filter = "none";
    }
    for (const exp of explosions) {
      drawSprite(EXPLOSION_FRAMES[exp.color][explosionFrame(exp)], exp.x, exp.y, exp.w, exp.h);
    }
    // Glow solo en los dos elementos móviles: dos sombras por frame.
    ctx.save();
    if (palette.glow > 0) {
      ctx.shadowColor = palette.title;
      ctx.shadowBlur = palette.glow;
    }
    drawSprite(SPRITES.paddle, paddle.x, paddle.y, paddle.w, paddle.h);
    drawSprite(SPRITES.ball, ball.x, ball.y, ball.w, ball.h);
    ctx.restore();
  };

  const drawVectorScene = () => {
    const gap = palette.blockGap;
    for (const block of blocks) {
      if (!block.alive) continue;
      const style = palette.blocks[block.color];
      drawVectorBlock(ctx, style, block.x, block.y, block.w, block.h, gap);
    }
    for (const exp of explosions) {
      const style = palette.blocks[exp.color];
      drawVectorExplosion(ctx, style, exp.x, exp.y, exp.w, exp.h, explosionFrame(exp), gap);
    }
    drawVectorPaddle(ctx, palette.paddle, paddle.x, paddle.y, paddle.w, paddle.h);
    drawVectorBall(ctx, palette.ball, ball.x, ball.y, ball.w);
  };

  const drawScene = () => {
    if (palette.render === "sprites") drawSpriteScene();
    else drawVectorScene();
  };

  // HUD del canvas (portado de game.js). Convive con el HUD React.
  const drawHUD = () => {
    ctx.save();
    ctx.font = `12px ${pixelFont}`;
    ctx.textBaseline = "top";
    ctx.fillStyle = palette.hudText;

    ctx.textAlign = "left";
    ctx.fillText(`PUNTOS ${score}`, HUD_MARGIN, HUD_Y + 2);

    ctx.textAlign = "center";
    ctx.fillText(`NIVEL ${String(level).padStart(2, "0")}`, W / 2, HUD_Y + 2);

    for (let i = 0; i < lives; i++) {
      const x = W - HUD_MARGIN - (lives - i) * (LIFE_ICON + LIFE_GAP) + LIFE_GAP;
      if (palette.render === "sprites") drawSprite(SPRITES.ball, x, HUD_Y, LIFE_ICON, LIFE_ICON);
      else drawVectorBall(ctx, palette.ball, x, HUD_Y, LIFE_ICON);
    }
    ctx.restore();
  };

  const keyWidth = (label: string): number => {
    ctx.font = `10px ${pixelFont}`;
    return Math.max(30, ctx.measureText(label).width + 18);
  };

  const drawKey = (label: string, x: number, y: number): number => {
    const w = keyWidth(label);
    ctx.strokeStyle = palette.keyCap;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y - 13, w, 26);
    ctx.fillStyle = palette.keyCap;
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

    ctx.fillStyle = palette.controls;
    ctx.textAlign = "left";
    ctx.font = `10px ${pixelFont}`;
    ctx.fillText(action, W / 2 + 16, y + 1);
  };

  const drawStartScreen = () => {
    ctx.fillStyle = palette.veil;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";

    ctx.font = `44px ${pixelFont}`;
    ctx.fillStyle = palette.title;
    ctx.shadowColor = palette.title;
    ctx.shadowBlur = palette.titleGlow;
    ctx.fillText("BLOQUE BUSTER", W / 2, 290);
    ctx.shadowBlur = 0;

    ctx.font = `10px ${pixelFont}`;
    ctx.fillStyle = palette.subtitle;
    ctx.fillText("ROMPE LOS 5 MUROS SIN PERDER LA PELOTA", W / 2, 334);

    const touch = inputMode === "touch";
    if (touch) {
      drawControl(["ARRASTRA"], "MOVER PALETA", 388);
      drawControl(["◄", "►"], "MOVER PALETA", 428);
    } else {
      drawControl(["RATÓN"], "MOVER PALETA", 388);
      drawControl(["←", "→"], "MOVER PALETA", 428);
      drawControl(["P", "ESC"], "PAUSA", 468);
    }

    // Llamada a la acción: único elemento con parpadeo.
    if (Math.floor(performance.now() / 500) % 2 === 0) {
      ctx.font = `${touch ? 24 : 14}px ${pixelFont}`;
      ctx.textAlign = "center";
      ctx.fillStyle = palette.cta;
      ctx.shadowColor = palette.cta;
      ctx.shadowBlur = palette.ctaGlow;
      ctx.fillText(
        touch ? "TOCA LA PANTALLA PARA EMPEZAR" : "PULSA ESPACIO PARA EMPEZAR",
        W / 2,
        524,
      );
    }
    ctx.restore();
  };

  const drawLoadingScreen = () => {
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (sheetError) {
      ctx.font = `14px ${pixelFont}`;
      ctx.fillStyle = palette.cta;
      ctx.fillText("ERROR AL CARGAR SPRITES", W / 2, H / 2 - 14);
      ctx.font = `10px ${pixelFont}`;
      ctx.fillStyle = palette.controls;
      ctx.fillText("RECARGA LA PÁGINA PARA REINTENTAR", W / 2, H / 2 + 18);
    } else {
      ctx.font = `14px ${pixelFont}`;
      ctx.fillStyle = palette.controls;
      ctx.fillText("CARGANDO…", W / 2, H / 2);
    }
    ctx.restore();
  };

  const draw = () => {
    ctx.fillStyle = palette.background;
    ctx.fillRect(0, 0, W, H);

    if (phase === "loading" || waitingForSheet()) {
      drawLoadingScreen();
    } else {
      drawScene();
      if (phase === "ready") drawStartScreen();
      else drawHUD();
    }

    // Capa CRT encima de todo, incluido el HUD: un único drawImage por frame.
    if (crtLayer) ctx.drawImage(crtLayer, 0, 0);
  };

  // ── Loop ──────────────────────────────────────────────────────────────────
  const loop = (ts: number) => {
    if (destroyed) return;
    meter?.frame(ts);
    if (paused) {
      // Al reanudar, el primer frame usa dt = 0.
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
      meter?.reset();
      lastTime = null;
      keys.clear();
    },

    end() {
      if (phase === "gameover") return;
      finish();
    },

    setSkin(skin: SkinId) {
      // Solo cambia la paleta: no toca puntos, vidas, nivel, bloques ni entidades.
      palette = PALETTES[isSkinId(skin) ? skin : DEFAULT_SKIN];
      crtLayer = createCrtLayer(W, H, palette);
      // La pantalla de carga solo existe para la skin con sprites.
      if (phase === "loading" && !waitingForSheet()) phase = "ready";
      else if (phase === "ready" && waitingForSheet()) phase = "loading";
      draw(); // repinta aunque el motor esté en pausa
    },

    input(action: InputAction, pressed: boolean) {
      // Mismo estado que las flechas del teclado: se combinan y se limpian juntas.
      const code = action === "left" ? "ArrowLeft" : action === "right" ? "ArrowRight" : null;
      if (code && !pressed) {
        keys.delete(code);
        return;
      }
      if (!pressed || paused || phase === "loading" || phase === "gameover") return;
      if (phase === "ready") {
        if (action === "primary") start();
        return;
      }
      if (code) keys.add(code);
    },

    setInputMode(mode: InputMode) {
      inputMode = mode;
      draw(); // repinta los textos aunque el motor esté en pausa
    },

    getPerf() {
      return meter ? meter.snapshot() : null;
    },

    reset() {
      meter?.reset();
      tap = null;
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
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerCancel);
      keys.clear();
      // Una carga tardía no debe tocar una instancia destruida.
      crtLayer = null; // libera la capa CRT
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
