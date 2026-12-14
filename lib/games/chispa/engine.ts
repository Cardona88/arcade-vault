// Motor del juego CHISPA. Juego desde cero (ver specs/14-juego-chispa-nucleo.md).
//
// Todo el estado vive dentro de la instancia que devuelve createChispaGame().
// La pausa la controla React. El motor no dibuja HUD, overlay de pausa ni
// GAME OVER: el reproductor se encarga de esos avisos.

import { createFrameMeter } from "../frame-meter";
import {
  BLACKOUT_S,
  CELL,
  CHISPA_HITBOX,
  CROSS_TIME_S,
  CYCLE_BONUS,
  DEATH_PAUSE_S,
  ENERGY_MAX,
  ENERGY_PER_NODE,
  ENERGY_PER_ROW,
  H,
  LANE_LAYOUT,
  LIVES_START,
  MAX_DT,
  MAX_SCORE,
  MEDIAN_ROW,
  NODE_COLS,
  NODE_COUNT,
  NODE_POINTS,
  NODE_ROW,
  PALETTES,
  RIVER_ROWS,
  ROAD_ROWS,
  ROW_POINTS,
  START_COL,
  START_LEVEL,
  START_ROW,
  SWIPE_MIN_PX,
  TAP_MAX_PX,
  TIME_BONUS_PER_S,
  VEHICLE_INSET_Y,
  W,
  laneStartPhase,
  speedMult,
} from "./constants";
import { colOf, hitsVehicle, objectCount, objectX, platformUnder, snapToCell } from "./entities";
import type { Chispa, DeathCause, Lane } from "./entities";
import { createCrtLayer } from "../crt-layer";
import { DEFAULT_SKIN, isSkinId, type SkinId } from "../skins";
import type {
  EngineCallbacks,
  EngineInstance,
  EngineOptions,
  InputAction,
  InputMode,
} from "../types";

export type ChispaPhase = "ready" | "playing" | "gameover";

type JumpDir = "left" | "right" | "up" | "down";

const FALLBACK_PIXEL_FONT = "monospace";

const PAUSE_KEYS = new Set(["p", "escape"]);
const JUMP_KEYS: Record<string, JumpDir> = {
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

const createLanes = (): Lane[] =>
  LANE_LAYOUT.map((cfg) => ({ ...cfg, phase: laneStartPhase(cfg.row) }));

const startChispa = (): Chispa => ({
  x: START_COL * CELL + CELL / 2,
  row: START_ROW,
  maxRow: START_ROW,
});

export function createChispaGame(
  canvas: HTMLCanvasElement,
  callbacks: EngineCallbacks,
  options: EngineOptions,
): EngineInstance {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("createChispaGame: el canvas no tiene contexto 2D");

  canvas.width = W;
  canvas.height = H;

  // Fuente pixel del vault (Press Start 2P vía next/font).
  const pixelFont =
    getComputedStyle(canvas).getPropertyValue("--pixel").trim() || FALLBACK_PIXEL_FONT;

  // Skin activa: solo cambia el dibujo, nunca la partida.
  let palette = PALETTES[isSkinId(options.skin) ? options.skin : DEFAULT_SKIN];
  // Capa CRT (scanlines y viñeta) prerrenderizada; null si la skin no la usa.
  let crtLayer = createCrtLayer(W, H, palette);
  // Modo de entrada: solo cambia los textos de la pantalla de inicio.
  let inputMode: InputMode = options.inputMode;
  // Medidor de frames (SPEC 17): solo existe con `?perf=1`.
  const meter = options.perf ? createFrameMeter() : null;

  // ── Estado de la instancia ────────────────────────────────────────────────
  let phase: ChispaPhase = "ready";
  let lanes: Lane[] = createLanes();
  const laneByRow = new Map<number, Lane>();
  let chispa: Chispa = startChispa();
  let nodesLit: boolean[] = new Array<boolean>(NODE_COUNT).fill(false);
  let score = 0;
  let lives = LIVES_START;
  let level = START_LEVEL;
  let timeLeft = CROSS_TIME_S;
  let energy = 0;
  let freezeTimer = 0;
  let deathTimer = 0;
  let deathCause: DeathCause | null = null;
  let gameOverEmitted = false;

  let paused = false;
  let destroyed = false;
  let rafId: number | null = null;
  let lastTime: number | null = null;
  let lastStatsKey: string | null = null;

  const indexLanes = () => {
    laneByRow.clear();
    for (const lane of lanes) laneByRow.set(lane.row, lane);
  };
  indexLanes();

  // ── Stats y fin de partida ────────────────────────────────────────────────
  const blackoutLabel = (): string => {
    if (freezeTimer > 0) return `ACTIVO ${Math.ceil(freezeTimer)} s`;
    if (energy >= ENERGY_MAX) return "LISTO";
    return `${Math.floor(energy)}%`;
  };

  const emitStats = () => {
    const lit = nodesLit.filter(Boolean).length;
    const extras = [
      { key: "time", label: "Tiempo", value: `${Math.ceil(timeLeft)} s` },
      { key: "nodes", label: "Nodos", value: `${lit}/${NODE_COUNT}` },
      { key: "blackout", label: "Apagón", value: blackoutLabel() },
    ];
    const key = [score, lives, level, ...extras.map((e) => e.value)].join("|");
    if (key === lastStatsKey) return;
    lastStatsKey = key;
    callbacks.onStats({ score, lives, level, extras });
  };

  const finish = () => {
    phase = "gameover";
    if (gameOverEmitted) return;
    gameOverEmitted = true;
    callbacks.onGameOver(score);
  };

  // ── Partida ───────────────────────────────────────────────────────────────
  const addScore = (points: number) => {
    score = Math.min(MAX_SCORE, score + points);
  };

  const addEnergy = (amount: number) => {
    energy = Math.min(ENERGY_MAX, energy + amount);
  };

  const respawn = () => {
    chispa = startChispa();
    timeLeft = CROSS_TIME_S;
    deathCause = null;
  };

  const initGame = () => {
    lanes = createLanes();
    indexLanes();
    chispa = startChispa();
    nodesLit = new Array<boolean>(NODE_COUNT).fill(false);
    score = 0;
    lives = LIVES_START;
    level = START_LEVEL;
    timeLeft = CROSS_TIME_S;
    energy = 0;
    freezeTimer = 0;
    deathTimer = 0;
    deathCause = null;
    gameOverEmitted = false;
    phase = "ready";
  };

  const startGame = () => {
    initGame();
    phase = "playing";
  };

  /** Resta una vida al momento y abre la pausa de muerte. */
  const die = (cause: DeathCause) => {
    if (deathTimer > 0 || phase !== "playing") return;
    lives = Math.max(0, lives - 1);
    deathCause = cause;
    deathTimer = DEATH_PAUSE_S;
  };

  const reachNode = (index: number) => {
    nodesLit[index] = true;
    addScore(NODE_POINTS + TIME_BONUS_PER_S * Math.floor(timeLeft));
    addEnergy(ENERGY_PER_NODE);
    if (nodesLit.every(Boolean)) {
      addScore(CYCLE_BONUS * level);
      level++;
      nodesLit = new Array<boolean>(NODE_COUNT).fill(false);
    }
    respawn();
  };

  /** Comprueba al instante la colisión (carretera) o el soporte (canal) en la celda actual. */
  const checkCell = () => {
    const lane = laneByRow.get(chispa.row);
    if (!lane) return;
    if (lane.kind === "road" && hitsVehicle(lane, chispa.x)) die("crash");
    else if (lane.kind === "river" && platformUnder(lane, chispa.x) < 0) die("drown");
  };

  const jump = (dir: JumpDir) => {
    let { x, row } = chispa;
    let nodeIndex = -1;

    if (dir === "left" || dir === "right") {
      x += dir === "left" ? -CELL : CELL;
      if (x < CELL / 2 || x > W - CELL / 2) return;
    } else {
      row += dir === "up" ? -1 : 1;
      if (row > START_ROW) return;
      if (row < 1) {
        // Fila 0: solo sobre un nodo apagado.
        nodeIndex = NODE_COLS.findIndex((c, i) => c === colOf(x) && !nodesLit[i]);
        if (nodeIndex < 0) return;
      }
    }

    const lane = laneByRow.get(row);
    if (!lane || lane.kind !== "river") x = snapToCell(x);
    chispa = { ...chispa, x, row };

    if (row < chispa.maxRow) {
      chispa.maxRow = row;
      addScore(ROW_POINTS);
      addEnergy(ENERGY_PER_ROW);
    }

    if (nodeIndex >= 0) reachNode(nodeIndex);
    else checkCell();
  };

  const triggerBlackout = () => {
    if (energy < ENERGY_MAX || freezeTimer > 0) return;
    energy = 0;
    freezeTimer = BLACKOUT_S;
  };

  // ── Input ─────────────────────────────────────────────────────────────────
  const onKeyDown = (e: KeyboardEvent) => {
    if (isFormTarget(e.target)) return;
    const key = e.key.toLowerCase();

    if (PAUSE_KEYS.has(key)) {
      if (!e.repeat) callbacks.onPauseRequest();
      return;
    }

    // En pausa o en gameover solo responden P y Escape.
    if (paused || phase === "gameover") return;

    // Un solo keydown hace una sola acción: la Espacio que empieza no lanza el APAGÓN.
    if (phase === "ready") {
      if (key === " " && !e.repeat) startGame();
      return;
    }

    // Saltos y APAGÓN solo sin muerte en curso.
    if (deathTimer > 0 || e.repeat) return;
    if (key === " ") {
      triggerBlackout();
      return;
    }
    const dir = JUMP_KEYS[key];
    if (dir) jump(dir);
  };

  // Gestos sobre el canvas (dedo o lápiz; el ratón no cambia): tocar en la
  // pantalla de inicio empieza y deslizar salta una celda en la dirección
  // dominante. Un gesto hace como mucho un salto: para otro hay que levantar el dedo.
  let gesture: { id: number; x: number; y: number; moved: boolean; used: boolean } | null = null;

  const onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === "mouse" || gesture) return;
    gesture = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, used: false };
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Puntero ya liberado: el gesto sigue sin captura.
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!gesture || gesture.id !== e.pointerId || gesture.used) return;
    const dx = e.clientX - gesture.x;
    const dy = e.clientY - gesture.y;
    const dist = Math.max(Math.abs(dx), Math.abs(dy));
    if (dist > TAP_MAX_PX) gesture.moved = true;
    if (paused || phase !== "playing" || deathTimer > 0) return;
    if (dist < SWIPE_MIN_PX) return;
    gesture.used = true;
    // Eje dominante; en empate, el vertical (avanzar).
    jump(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up");
  };

  const onPointerUp = (e: PointerEvent) => {
    if (!gesture || gesture.id !== e.pointerId) return;
    const tapped = !gesture.moved;
    gesture = null;
    // Tocar en partida no hace nada (evita saltos o APAGONES accidentales).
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
  /** Avanza los carriles salvo durante el APAGÓN. Devuelve true si el mundo se movió. */
  const advanceWorld = (dt: number): boolean => {
    if (freezeTimer > 0) {
      freezeTimer = Math.max(0, freezeTimer - dt);
      return false;
    }
    const mult = speedMult(level);
    // phase acumula distancia sin signo: objectX ya aplica dir (si no, todo iría a la derecha).
    for (const lane of lanes) lane.phase += lane.speed * mult * dt;
    return true;
  };

  const update = (dt: number) => {
    if (phase !== "playing") return;

    // Muerte en curso: el mundo sigue y la entrada se ignora.
    if (deathTimer > 0) {
      advanceWorld(dt);
      deathTimer -= dt;
      if (deathTimer <= 0) {
        deathTimer = 0;
        if (lives > 0) respawn();
        else finish();
      }
      return;
    }

    timeLeft = Math.max(0, timeLeft - dt);
    if (timeLeft <= 0) {
      die("timeout");
      advanceWorld(dt);
      return;
    }

    const moved = advanceWorld(dt);
    const lane = laneByRow.get(chispa.row);
    if (!lane) return;

    if (lane.kind === "river") {
      const mult = speedMult(level);
      if (moved) chispa.x += lane.dir * lane.speed * mult * dt;
      if (chispa.x < 0 || chispa.x > W || platformUnder(lane, chispa.x) < 0) die("drown");
    } else if (hitsVehicle(lane, chispa.x)) {
      die("crash");
    }
  };

  // ── Draw ──────────────────────────────────────────────────────────────────
  const rowY = (row: number): number => row * CELL;

  const drawBands = () => {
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
  };

  const drawNodes = () => {
    const cy = rowY(NODE_ROW) + CELL / 2;
    ctx.save();
    NODE_COLS.forEach((col, i) => {
      const cx = col * CELL + CELL / 2;
      const r = 16;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = Math.PI / 6 + (k * Math.PI) / 3;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      if (nodesLit[i]) {
        ctx.fillStyle = palette.nodeOn;
        if (palette.nodeGlow > 0) {
          ctx.shadowColor = palette.nodeOn;
          ctx.shadowBlur = palette.nodeGlow;
        }
        ctx.fill();
        ctx.shadowBlur = 0;
      } else {
        ctx.strokeStyle = palette.nodeOff;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = palette.nodeOff;
        ctx.fillRect(cx - 2, cy - 2, 4, 4);
      }
    });
    ctx.restore();
  };

  /** Recorre los objetos visibles de un carril. */
  const forEachVisible = (lane: Lane, fn: (x: number, w: number) => void) => {
    const w = lane.size * CELL;
    const n = objectCount(lane);
    for (let i = 0; i < n; i++) {
      const x = objectX(lane, i);
      if (x + w > 0 && x < W) fn(x, w);
    }
  };

  const drawPlatforms = () => {
    ctx.save();
    ctx.lineWidth = 2;
    for (const lane of lanes) {
      if (lane.kind !== "river") continue;
      const y = rowY(lane.row) + 6;
      const h = CELL - 12;
      forEachVisible(lane, (x, w) => {
        ctx.fillStyle = palette.platformFill;
        ctx.fillRect(x + 2, y, w - 4, h);
        ctx.strokeStyle = palette.platform;
        ctx.strokeRect(x + 3, y + 1, w - 6, h - 2);
        // Juntas entre módulos de la placa.
        ctx.beginPath();
        for (let k = 1; k < lane.size; k++) {
          ctx.moveTo(x + k * CELL + 0.5, y + 6);
          ctx.lineTo(x + k * CELL + 0.5, y + h - 6);
        }
        ctx.stroke();
      });
    }
    ctx.restore();
  };

  const drawVehicles = () => {
    ctx.save();
    lanes
      .filter((lane) => lane.kind === "road")
      .forEach((lane, idx) => {
        const color = idx % 2 === 0 ? palette.vehicleA : palette.vehicleB;
        const y = rowY(lane.row) + VEHICLE_INSET_Y;
        const h = CELL - VEHICLE_INSET_Y * 2;
        forEachVisible(lane, (x, w) => {
          const bx = x + 4;
          const bw = w - 8;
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
          const cabX = lane.dir === 1 ? bx + bw - cabW - 6 : bx + 6;
          ctx.fillRect(cabX, y + 6, cabW, h - 12);
          ctx.fillStyle = palette.headlight;
          const fx = lane.dir === 1 ? bx + bw - 3 : bx;
          ctx.fillRect(fx, y + 4, 3, 5);
          ctx.fillRect(fx, y + h - 9, 3, 5);
        });
      });
    ctx.restore();
  };

  const drawChispa = () => {
    const cx = chispa.x;
    const cy = rowY(chispa.row) + CELL / 2;
    const dead = deathTimer > 0;
    ctx.save();

    if (dead && deathCause === "drown") {
      // Onda que se expande en el canal.
      const t = 1 - deathTimer / DEATH_PAUSE_S;
      ctx.strokeStyle = palette.chispaDead;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 1 - t;
      ctx.beginPath();
      ctx.arc(cx, cy, 6 + t * 20, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const color = dead ? palette.chispaDead : palette.chispa;
    const r = CHISPA_HITBOX / 2;
    // Rombo de energía con halo.
    if (palette.chispaGlow > 0) {
      ctx.shadowColor = dead ? palette.chispaDead : palette.chispaHalo;
      ctx.shadowBlur = palette.chispaGlow;
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r * 0.7, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r * 0.7, cy);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    // Núcleo.
    ctx.fillStyle = dead ? palette.background : palette.chispaCore;
    ctx.fillRect(cx - 3, cy - 3, 6, 6);

    if (dead && deathCause === "crash") {
      // Destello en aspa.
      ctx.strokeStyle = palette.chispaDead;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + (k * Math.PI) / 2;
        ctx.moveTo(cx + Math.cos(a) * (r + 2), cy + Math.sin(a) * (r + 2));
        ctx.lineTo(cx + Math.cos(a) * (r + 10), cy + Math.sin(a) * (r + 10));
      }
      ctx.stroke();
    }
    ctx.restore();
  };

  /** Medidas de las teclas dibujadas: en táctil, texto de 20 px y cajas de 44 px de alto. */
  const keyMetrics = () =>
    inputMode === "touch" ? { font: 20, height: 44, minW: 44 } : { font: 10, height: 26, minW: 30 };

  const keyWidth = (label: string): number => {
    const m = keyMetrics();
    ctx.font = `${m.font}px ${pixelFont}`;
    return Math.max(m.minW, ctx.measureText(label).width + 18);
  };

  const drawKey = (label: string, x: number, y: number): number => {
    const m = keyMetrics();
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
    const total = labels.reduce((s, l) => s + keyWidth(l), 0) + (labels.length - 1) * gap;
    let x = W / 2 - 16 - total;
    for (const l of labels) x += drawKey(l, x, y) + gap;

    ctx.fillStyle = palette.controls;
    ctx.textAlign = "left";
    ctx.font = `${keyMetrics().font}px ${pixelFont}`;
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

  const drawStartScreen = () => {
    const touch = inputMode === "touch";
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

    // Llamada a la acción: único elemento con parpadeo.
    if (Math.floor(performance.now() / 500) % 2 === 0) {
      ctx.font = `${touch ? 24 : 14}px ${pixelFont}`;
      ctx.textAlign = "center";
      ctx.fillStyle = palette.cta;
      if (palette.ctaGlow > 0) {
        ctx.shadowColor = palette.cta;
        ctx.shadowBlur = palette.ctaGlow;
      }
      ctx.fillText(
        touch ? "TOCA LA PANTALLA PARA EMPEZAR" : "PULSA ESPACIO PARA EMPEZAR",
        W / 2,
        520,
      );
    }
    ctx.restore();
  };

  const draw = () => {
    ctx.fillStyle = palette.background;
    ctx.fillRect(0, 0, W, H);

    drawBands();
    drawNodes();
    drawPlatforms();
    drawVehicles();
    if (freezeTimer > 0) {
      // APAGÓN: velo de la skin sobre el mundo.
      ctx.fillStyle = palette.blackoutVeil;
      ctx.fillRect(0, 0, W, H);
    }
    drawChispa();

    if (phase === "ready") drawStartScreen();

    // Capa CRT de la skin (scanlines y viñeta) por encima de todo.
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
  initGame();
  draw();
  emitStats();
  rafId = requestAnimationFrame(loop);

  return {
    setPaused(next: boolean) {
      if (paused === next) return;
      paused = next;
      meter?.reset();
      if (next) gesture = null; // al pausar se descarta el gesto en curso
      lastTime = null;
    },

    end() {
      if (phase === "gameover") return;
      finish();
    },

    setSkin(skin: SkinId) {
      // Solo cambia la paleta: no toca fase, carriles, chispa, temporizadores ni el loop.
      palette = PALETTES[isSkinId(skin) ? skin : DEFAULT_SKIN];
      crtLayer = createCrtLayer(W, H, palette);
      draw(); // repinta aunque el motor esté en pausa
    },

    input(action: InputAction, pressed: boolean) {
      // Mismas reglas que el teclado: en pausa o en gameover no hace nada.
      if (!pressed || paused || phase === "gameover") return;
      // Un solo toque hace una sola acción: el primary que empieza no lanza el APAGÓN.
      if (phase === "ready") {
        if (action === "primary") startGame();
        return;
      }
      if (deathTimer > 0) return;
      if (action === "primary") triggerBlackout();
      else if (action !== "secondary") jump(action);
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
      gesture = null;
      crtLayer = null; // libera la capa de la skin
    },
  };
}
