// Motor del juego CHISPA. Juego desde cero (ver specs/14-juego-chispa-nucleo.md).
//
// Todo el estado vive dentro de la instancia que devuelve createChispaGame().
// La pausa la controla React. El motor no dibuja HUD, overlay de pausa ni
// GAME OVER: el reproductor se encarga de esos avisos.

import {
  BLACKOUT_S,
  CELL,
  COLORS,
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
  NODE_COLS,
  NODE_COUNT,
  NODE_POINTS,
  ROW_POINTS,
  START_COL,
  START_LEVEL,
  START_ROW,
  TIME_BONUS_PER_S,
  W,
  laneStartPhase,
  speedMult,
} from "./constants";
import { colOf, hitsVehicle, platformUnder, snapToCell } from "./entities";
import type { Chispa, DeathCause, Lane } from "./entities";
import type { EngineCallbacks, EngineInstance } from "../types";

export type ChispaPhase = "ready" | "playing" | "gameover";

type JumpDir = "left" | "right" | "up" | "down";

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
): EngineInstance {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("createChispaGame: el canvas no tiene contexto 2D");

  canvas.width = W;
  canvas.height = H;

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

  window.addEventListener("keydown", onKeyDown);

  // ── Update ────────────────────────────────────────────────────────────────
  /** Avanza los carriles salvo durante el APAGÓN. Devuelve true si el mundo se movió. */
  const advanceWorld = (dt: number): boolean => {
    if (freezeTimer > 0) {
      freezeTimer = Math.max(0, freezeTimer - dt);
      return false;
    }
    const mult = speedMult(level);
    for (const lane of lanes) lane.phase += lane.dir * lane.speed * mult * dt;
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
    },
  };
}
