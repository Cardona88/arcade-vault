// Motor del juego de Snake (SERPENTINA). Juego desde cero (ver specs/09).
//
// Todo el estado vive dentro de la instancia que devuelve createSnakeGame().
// La pausa la controla React. El motor no dibuja HUD, overlay de pausa ni
// GAME OVER: el reproductor se encarga de esos avisos.

import { createFrameMeter } from "../frame-meter";
import {
  ASSETS,
  CELL,
  FRUIT_SQUARE,
  FRUITS_PER_LEVEL,
  H,
  HEAD_GLOW_FACTOR,
  MAX_DT,
  MAX_SCORE,
  MAX_TURN_QUEUE,
  PALETTES,
  type SnakePalette,
  POINTS_PER_FRUIT,
  START_DIRECTION,
  START_LEVEL,
  START_SNAKE,
  SWIPE_MIN_PX,
  TAP_MAX_PX,
  W,
  tickMs,
} from "./constants";
import { hitsBody, isOutside, isValidTurn, nextHead, randomFreeCell, sameCell } from "./entities";
import type { Cell, Direction, Fruit } from "./entities";
import { FRUIT_NAMES, FRUIT_SPRITES } from "./sprites";
import { createCrtLayer } from "../crt-layer";
import { DEFAULT_SKIN, isSkinId, type SkinId } from "../skins";
import type {
  EngineCallbacks,
  EngineInstance,
  EngineOptions,
  InputAction,
  InputMode,
} from "../types";

export type SnakePhase = "loading" | "ready" | "playing" | "gameover";

const FALLBACK_PIXEL_FONT = "monospace";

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

/**
 * Atlas de siluetas: el PNG de frutas pintado con un único color (`source-in`
 * conserva la forma y sustituye el color). Se construye una vez por skin.
 */
function buildSilhouetteAtlas(img: HTMLImageElement, color: string): HTMLCanvasElement | null {
  const atlas = document.createElement("canvas");
  atlas.width = img.naturalWidth;
  atlas.height = img.naturalHeight;
  const actx = atlas.getContext("2d");
  if (!actx) return null;
  actx.drawImage(img, 0, 0);
  actx.globalCompositeOperation = "source-in";
  actx.fillStyle = color;
  actx.fillRect(0, 0, atlas.width, atlas.height);
  return atlas;
}

function isFormTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && IGNORED_TARGETS.has(target.tagName);
}

export function createSnakeGame(
  canvas: HTMLCanvasElement,
  callbacks: EngineCallbacks,
  options: EngineOptions,
): EngineInstance {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("createSnakeGame: el canvas no tiene contexto 2D");

  canvas.width = W;
  canvas.height = H;

  // Fuente pixel del vault (Press Start 2P vía next/font).
  const pixelFont =
    getComputedStyle(canvas).getPropertyValue("--pixel").trim() || FALLBACK_PIXEL_FONT;

  // ── Assets (por instancia) ────────────────────────────────────────────────
  const fruitsImg = new Image();
  let imgLoaded = false;
  let imgError = false;

  // ── Estado de la instancia ────────────────────────────────────────────────
  // Paleta activa: único origen de los colores del dibujo.
  let palette = PALETTES[isSkinId(options.skin) ? options.skin : DEFAULT_SKIN];
  // Atlas de siluetas de `retro`; null en las demás skins o con el PNG sin cargar.
  let silhouetteAtlas: HTMLCanvasElement | null = null;
  // Capa CRT prerrenderizada; null si la paleta no la usa.
  let crtLayer = createCrtLayer(W, H, palette);
  // Modo de entrada: solo cambia los textos de la pantalla de inicio.
  let inputMode: InputMode = options.inputMode;
  // Medidor de frames (SPEC 17): solo existe con `?perf=1`.
  const meter = options.perf ? createFrameMeter() : null;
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

  /** Crea o descarta el atlas de siluetas según la paleta activa. */
  const syncSilhouetteAtlas = (p: SnakePalette) => {
    silhouetteAtlas =
      p.fruitStyle === "silhouette" && imgLoaded
        ? buildSilhouetteAtlas(fruitsImg, p.fruitColor)
        : null;
  };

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
    if (turn) queueTurn(turn);
  };

  /** Encola un giro válido (teclado, cruceta o deslizar). */
  const queueTurn = (turn: Direction) => {
    if (turnQueue.length >= MAX_TURN_QUEUE) return;
    const last = turnQueue.length > 0 ? turnQueue[turnQueue.length - 1] : direction;
    if (isValidTurn(last, turn)) turnQueue.push(turn);
  };

  // Gestos sobre el canvas (dedo o lápiz; el ratón no cambia): tocar en la
  // pantalla de inicio empieza y deslizar gira en la dirección dominante.
  let gesture: { id: number; x: number; y: number; moved: boolean } | null = null;

  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === "mouse" || gesture) return;
    gesture = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Puntero ya liberado: el gesto sigue sin captura.
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!gesture || gesture.id !== e.pointerId) return;
    const dx = e.clientX - gesture.x;
    const dy = e.clientY - gesture.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > TAP_MAX_PX) gesture.moved = true;
    if (paused || phase !== "playing") return;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN_PX) return;
    queueTurn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
    // El origen se mueve al punto actual: se puede encadenar otro giro sin levantar el dedo.
    gesture.x = e.clientX;
    gesture.y = e.clientY;
  };

  const onPointerUp = (e: PointerEvent) => {
    if (!gesture || gesture.id !== e.pointerId) return;
    const tapped = !gesture.moved;
    gesture = null;
    if (tapped && !paused && phase === "ready") startGame();
  };

  const onPointerCancel = (e: PointerEvent) => {
    if (gesture?.id === e.pointerId) gesture = null;
  };

  window.addEventListener("keydown", onKeyDown);
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerCancel);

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
  const drawGrid = () => {
    if (palette.gridAlpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = palette.gridAlpha;
    ctx.strokeStyle = palette.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = CELL; x < W; x += CELL) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, H);
    }
    for (let y = CELL; y < H; y += CELL) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(W, y + 0.5);
    }
    ctx.stroke();
    ctx.restore();
  };

  const drawFruit = () => {
    if (!fruit) return;
    ctx.save();
    if (palette.glow > 0) {
      ctx.shadowColor = palette.fruitColor;
      ctx.shadowBlur = palette.glow;
    }

    if (palette.fruitStyle === "square") {
      // Cuadrado plano centrado en la celda: no necesita el PNG.
      const offset = (CELL - FRUIT_SQUARE) / 2;
      ctx.fillStyle = palette.fruitColor;
      ctx.fillRect(
        fruit.col * CELL + offset,
        fruit.row * CELL + offset,
        FRUIT_SQUARE,
        FRUIT_SQUARE,
      );
      ctx.restore();
      return;
    }

    // "sprite" usa el PNG; "silhouette" el atlas tintado (mismas coordenadas).
    const source =
      palette.fruitStyle === "silhouette" ? silhouetteAtlas : imgLoaded ? fruitsImg : null;
    if (!source) {
      ctx.restore();
      return;
    }
    const sp = FRUIT_SPRITES[fruit.sprite];
    // Ajustado a la celda sin deformar, centrado.
    const scale = Math.min(CELL / sp.sw, CELL / sp.sh);
    const dw = sp.sw * scale;
    const dh = sp.sh * scale;
    const dx = fruit.col * CELL + (CELL - dw) / 2;
    const dy = fruit.row * CELL + (CELL - dh) / 2;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(source, sp.sx, sp.sy, sp.sw, sp.sh, dx, dy, dw, dh);
    ctx.restore();
  };

  const drawSnake = () => {
    ctx.save();
    // Del final a la cabeza, para que la cabeza quede encima.
    for (let i = snake.length - 1; i >= 0; i--) {
      const c = snake[i];
      const isHead = i === 0;
      const color = isHead ? palette.head : palette.body;
      ctx.fillStyle = color;
      if (palette.glow > 0) {
        ctx.shadowColor = color;
        ctx.shadowBlur = isHead ? palette.glow * HEAD_GLOW_FACTOR : palette.glow;
      }
      const inset = palette.segmentInset;
      ctx.fillRect(c.col * CELL + inset, c.row * CELL + inset, CELL - inset * 2, CELL - inset * 2);
    }
    ctx.shadowBlur = 0;

    // Ojos de la cabeza, orientados según la dirección.
    const head = snake[0];
    if (head) {
      const cx = head.col * CELL + CELL / 2;
      const cy = head.row * CELL + CELL / 2;
      const fwd = 4;
      const side = 5;
      const [fx, fy] =
        direction === "up"
          ? [0, -1]
          : direction === "down"
            ? [0, 1]
            : direction === "left"
              ? [-1, 0]
              : [1, 0];
      ctx.fillStyle = palette.eye;
      for (const s of [-1, 1]) {
        const ex = cx + fx * fwd + -fy * side * s;
        const ey = cy + fy * fwd + fx * side * s;
        ctx.fillRect(Math.round(ex - 2), Math.round(ey - 2), 4, 4);
      }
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
    ctx.fillText("SERPENTINA", W / 2, 170);
    ctx.shadowBlur = 0;

    ctx.font = `10px ${pixelFont}`;
    ctx.fillStyle = palette.controls;
    ctx.fillText("COME FRUTAS, CRECE Y NO TE MUERDAS", W / 2, 214);

    const touch = inputMode === "touch";
    if (touch) {
      drawControl(["DESLIZA"], "GIRAR", 388);
      drawControl(["◄", "▲", "►", "▼"], "GIRAR", 428);
    } else {
      drawControl(["←", "↑", "→", "↓"], "GIRAR", 388);
      drawControl(["W", "A", "S", "D"], "GIRAR", 428);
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
    if (imgError) {
      ctx.font = `14px ${pixelFont}`;
      ctx.fillStyle = palette.cta;
      ctx.fillText("ERROR AL CARGAR SPRITES", W / 2, H / 2 - 14);
      ctx.font = `10px ${pixelFont}`;
      ctx.fillStyle = palette.controls;
      ctx.fillText("RECARGA LA PÁGINA PARA REINTENTAR", W / 2, H / 2 + 18);
    } else {
      ctx.font = `14px ${pixelFont}`;
      ctx.fillStyle = palette.text;
      ctx.fillText("CARGANDO…", W / 2, H / 2);
    }
    ctx.restore();
  };

  const draw = () => {
    ctx.fillStyle = palette.background;
    ctx.fillRect(0, 0, W, H);

    if (phase === "loading") {
      drawLoadingScreen();
    } else {
      drawGrid();
      drawFruit();
      drawSnake();
      if (phase === "ready") drawStartScreen();
    }

    // Capa CRT encima de todo: un único drawImage por frame.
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
  fruitsImg.onload = () => {
    imgLoaded = true;
    // Si `setSkin` pidió `retro` antes de cargar, el atlas se construye ahora.
    syncSilhouetteAtlas(palette);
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
      meter?.reset();
      lastTime = null;
    },

    end() {
      if (phase === "gameover") return;
      finish();
    },

    setSkin(skin: SkinId) {
      // Solo cambia la paleta: no toca fase, serpiente, fruta, puntos ni el loop.
      palette = PALETTES[isSkinId(skin) ? skin : DEFAULT_SKIN];
      syncSilhouetteAtlas(palette); // la fruta conserva celda y tipo; solo cambia su dibujo
      crtLayer = createCrtLayer(W, H, palette);
      draw(); // repinta aunque el motor esté en pausa
    },

    input(action: InputAction, pressed: boolean) {
      // Igual que las teclas: en pausa, cargando o en gameover no hace nada.
      if (!pressed || paused || phase === "loading" || phase === "gameover") return;
      if (phase === "ready") {
        if (action === "primary") startGame();
        return;
      }
      if (action !== "primary" && action !== "secondary") queueTurn(action);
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
      gesture = null;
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
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerCancel);
      // Libera los recursos de la skin.
      silhouetteAtlas = null;
      crtLayer = null;
      // Una carga tardía no debe tocar una instancia destruida.
      fruitsImg.onload = null;
      fruitsImg.onerror = null;
      fruitsImg.removeAttribute("src");
    },
  };
}
