// Motor del juego de asteroides. Portado desde
// references/started-games/02-asteroids/game.js.
//
// Todo el estado vive dentro de la instancia que devuelve createAsteroidsGame().
// El motor dibuja su propio HUD en el canvas y además comunica su estado al
// reproductor React mediante callbacks. No dibuja overlay de GAME OVER.

import { createFrameMeter } from "../frame-meter";
import {
  ASTEROID_PARTICLES_PER_SIZE,
  FIRST_LEVEL_ASTEROIDS,
  H,
  LEVEL_BASE_ASTEROIDS,
  MAX_DT,
  PALETTES,
  POINTS,
  POWERUP_DROP_CHANCE,
  POWERUP_DURATION,
  POWERUP_GUARANTEED_KILLS,
  RESPAWN_DELAY,
  SHIP_EXPLOSION_PARTICLES,
  SPAWN_SAFE_DIST,
  START_LEVEL,
  START_LIVES,
  W,
  TAP_MAX_PX,
} from "./constants";
import { Asteroid, Bullet, Particle, PowerUp, Ship, applyGlow, dist, rand } from "./entities";
import { createCrtLayer } from "../crt-layer";
import { DEFAULT_SKIN, isSkinId, type SkinId } from "../skins";
import type {
  EngineCallbacks,
  EngineInstance,
  EngineOptions,
  EngineStats,
  InputAction,
  InputMode,
} from "../types";

export type AsteroidsPhase = "ready" | "playing" | "dead" | "gameover";

const PAUSE_KEYS = new Set(["KeyP", "Escape"]);
const IGNORED_TARGETS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

const FALLBACK_PIXEL_FONT = "monospace";

function isFormTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && IGNORED_TARGETS.has(target.tagName);
}

export function createAsteroidsGame(
  canvas: HTMLCanvasElement,
  callbacks: EngineCallbacks,
  options: EngineOptions,
): EngineInstance {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("createAsteroidsGame: el canvas no tiene contexto 2D");

  canvas.width = W;
  canvas.height = H;

  // Fuente pixel del vault (Press Start 2P vía next/font) para la pantalla de inicio.
  const pixelFont =
    getComputedStyle(canvas).getPropertyValue("--pixel").trim() || FALLBACK_PIXEL_FONT;

  // ── Estado de la instancia ────────────────────────────────────────────────
  // Paleta activa: único origen de los colores del dibujo.
  let palette = PALETTES[isSkinId(options.skin) ? options.skin : DEFAULT_SKIN];
  // Capa CRT prerrenderizada; null si la paleta no la usa.
  let crtLayer = createCrtLayer(W, H, palette);
  // Modo de entrada: solo cambia los textos de la pantalla de inicio.
  let inputMode: InputMode = options.inputMode;
  // Medidor de frames (SPEC 17): solo existe con `?perf=1`.
  const meter = options.perf ? createFrameMeter() : null;
  let phase: AsteroidsPhase = "ready";
  let ship = new Ship();
  let bullets: Bullet[] = [];
  let asteroids: Asteroid[] = [];
  let particles: Particle[] = [];
  let powerUps: PowerUp[] = [];
  let score = 0;
  let lives = START_LIVES;
  let level = START_LEVEL;
  let deadTimer = 0;
  let powerUpSpawned = false;
  let killsSinceSpawn = 0;
  let gameOverEmitted = false;

  let paused = false;
  let destroyed = false;
  let rafId: number | null = null;
  let lastTime: number | null = null;
  // Última emisión, para avisar solo cuando algún valor cambia.
  let lastStats: { score: number; lives: number; level: number; tripleShot: number } | null = null;

  const keys = new Set<string>();
  const justPressed = new Set<string>();

  // ── Input ─────────────────────────────────────────────────────────────────
  const pressed = (code: string): boolean => justPressed.delete(code);

  const clearInput = () => {
    keys.clear();
    justPressed.clear();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (isFormTarget(e.target)) return;

    if (PAUSE_KEYS.has(e.code)) {
      if (!e.repeat) callbacks.onPauseRequest();
      return;
    }

    // En pausa o en gameover solo responden P y Escape.
    if (paused || phase === "gameover") return;

    if (!keys.has(e.code)) justPressed.add(e.code);
    keys.add(e.code);
  };

  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.code);
  };

  // Acción táctil → mismo estado que su tecla, para combinarse con el teclado.
  const INPUT_CODES: Partial<Record<InputAction, string>> = {
    left: "ArrowLeft",
    right: "ArrowRight",
    up: "ArrowUp",
    primary: "Space",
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
    if (tapped && !paused && phase === "ready") justPressed.add("Space"); // update() empieza
  };

  const onPointerCancel = (e: PointerEvent) => {
    if (tap?.id === e.pointerId) tap = null;
  };

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerCancel);

  // ── Stats ─────────────────────────────────────────────────────────────────
  const emitStats = () => {
    const tripleShot = Math.round(ship.tripleShot * 10) / 10;
    if (
      lastStats &&
      lastStats.score === score &&
      lastStats.lives === lives &&
      lastStats.level === level &&
      lastStats.tripleShot === tripleShot
    ) {
      return;
    }
    lastStats = { score, lives, level, tripleShot };
    const stats: EngineStats = {
      score,
      lives,
      level,
      extras:
        tripleShot > 0
          ? [{ key: "triple", label: "Disparo", value: `3x ${tripleShot.toFixed(1)}s` }]
          : [],
    };
    callbacks.onStats(stats);
  };

  const emitGameOver = () => {
    if (gameOverEmitted) return;
    gameOverEmitted = true;
    clearInput();
    callbacks.onGameOver(score);
  };

  // ── Partida ───────────────────────────────────────────────────────────────
  const spawnAsteroids = (count: number) => {
    for (let i = 0; i < count; i++) {
      let x: number;
      let y: number;
      do {
        x = rand(0, W);
        y = rand(0, H);
      } while (Math.hypot(x - W / 2, y - H / 2) < SPAWN_SAFE_DIST);
      asteroids.push(new Asteroid(x, y, 3));
    }
  };

  const initGame = (nextPhase: AsteroidsPhase) => {
    ship = new Ship();
    bullets = [];
    asteroids = [];
    particles = [];
    powerUps = [];
    powerUpSpawned = false;
    killsSinceSpawn = 0;
    score = 0;
    lives = START_LIVES;
    level = START_LEVEL;
    deadTimer = 0;
    gameOverEmitted = false;
    phase = nextPhase;
    spawnAsteroids(FIRST_LEVEL_ASTEROIDS);
  };

  const nextLevel = () => {
    level++;
    bullets = [];
    particles = [];
    powerUps = [];
    powerUpSpawned = false;
    killsSinceSpawn = 0;
    ship.reset();
    spawnAsteroids(LEVEL_BASE_ASTEROIDS + level);
  };

  const explode = (x: number, y: number, count: number) => {
    for (let i = 0; i < count; i++) particles.push(new Particle(x, y));
  };

  const killShip = () => {
    explode(ship.x, ship.y, SHIP_EXPLOSION_PARTICLES);
    ship.dead = true;
    lives--;
    if (lives <= 0) {
      phase = "gameover";
      emitGameOver();
    } else {
      phase = "dead";
      deadTimer = RESPAWN_DELAY;
    }
  };

  const updateParticles = (dt: number) => {
    particles.forEach((p) => p.update(dt));
    particles = particles.filter((p) => !p.dead);
  };

  // ── Update ────────────────────────────────────────────────────────────────
  const update = (dt: number) => {
    if (phase === "ready") {
      // Los asteroides flotan de fondo; no hay nave que puedan matar.
      asteroids.forEach((a) => a.update(dt));
      if (pressed("Space")) {
        initGame("playing");
        clearInput();
      }
      return;
    }

    if (phase === "gameover") {
      updateParticles(dt);
      return;
    }

    if (phase === "dead") {
      deadTimer -= dt;
      updateParticles(dt);
      asteroids.forEach((a) => a.update(dt));
      if (deadTimer <= 0) {
        phase = "playing";
        ship.reset();
      }
      return;
    }

    // Disparar
    if (pressed("Space")) {
      bullets.push(...ship.tryShoot());
    }

    ship.update(dt, {
      left: keys.has("ArrowLeft"),
      right: keys.has("ArrowRight"),
      thrust: keys.has("ArrowUp"),
    });
    bullets.forEach((b) => b.update(dt));
    asteroids.forEach((a) => a.update(dt));
    particles.forEach((p) => p.update(dt));
    powerUps.forEach((p) => p.update(dt));

    bullets = bullets.filter((b) => !b.dead);
    particles = particles.filter((p) => !p.dead);
    powerUps = powerUps.filter((p) => !p.dead);

    for (const p of powerUps) {
      if (!p.dead && dist(ship, p) < ship.radius + p.radius) {
        p.dead = true;
        ship.tripleShot = POWERUP_DURATION;
      }
    }

    // Bala vs asteroide
    const newAsteroids: Asteroid[] = [];
    for (const b of bullets) {
      for (const a of asteroids) {
        if (!a.dead && !b.dead && dist(b, a) < a.radius) {
          b.dead = true;
          a.dead = true;
          score += POINTS[a.size];
          explode(a.x, a.y, a.size * ASTEROID_PARTICLES_PER_SIZE);
          newAsteroids.push(...a.split());
          if (!powerUpSpawned) {
            killsSinceSpawn++;
            const guaranteed = killsSinceSpawn >= POWERUP_GUARANTEED_KILLS;
            if (guaranteed || Math.random() < POWERUP_DROP_CHANCE) {
              powerUps.push(new PowerUp(a.x, a.y));
              powerUpSpawned = true;
            }
          }
        }
      }
    }
    asteroids = asteroids.filter((a) => !a.dead).concat(newAsteroids);
    bullets = bullets.filter((b) => !b.dead);

    // Nave vs asteroide
    if (ship.invincible <= 0) {
      for (const a of asteroids) {
        if (dist(ship, a) < ship.radius + a.hitRadius) {
          killShip();
          break;
        }
      }
    }

    // Nivel completado
    if (phase === "playing" && asteroids.length === 0) nextLevel();
  };

  // ── Draw ──────────────────────────────────────────────────────────────────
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

    ctx.fillStyle = palette.textDim;
    ctx.textAlign = "left";
    ctx.font = `10px ${pixelFont}`;
    ctx.fillText(action, W / 2 + 16, y + 1);
  };

  const drawStartScreen = () => {
    // Velo sobre los asteroides de fondo
    ctx.fillStyle = palette.veil;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";

    // Título
    ctx.font = `56px ${pixelFont}`;
    ctx.fillStyle = palette.title;
    applyGlow(ctx, palette.title, palette.titleGlow);
    ctx.fillText("ROCAS", W / 2, 150);
    ctx.shadowBlur = 0;

    ctx.font = `11px ${pixelFont}`;
    ctx.fillStyle = palette.asteroid;
    ctx.fillText("PULVERIZA ASTEROIDES EN GRAVEDAD CERO", W / 2, 205);

    // Controles
    const touch = inputMode === "touch";
    if (touch) {
      drawControl(["◄", "►"], "ROTAR", 270);
      drawControl(["▲"], "PROPULSAR", 312);
      drawControl(["DISPARO"], "DISPARAR", 354);
    } else {
      drawControl(["←", "→"], "ROTAR", 270);
      drawControl(["↑"], "PROPULSAR", 312);
      drawControl(["ESPACIO"], "DISPARAR", 354);
      drawControl(["P", "ESC"], "PAUSA", 396);
    }

    // Llamada a la acción: único elemento con parpadeo
    if (Math.floor(performance.now() / 500) % 2 === 0) {
      ctx.textAlign = "center";
      ctx.font = `${touch ? 24 : 14}px ${pixelFont}`;
      ctx.fillStyle = palette.bullet;
      applyGlow(ctx, palette.bullet, palette.glow);
      ctx.fillText(
        touch ? "TOCA LA PANTALLA PARA EMPEZAR" : "PULSA ESPACIO PARA EMPEZAR",
        W / 2,
        480,
      );
    }

    ctx.restore();
  };

  // ── HUD del canvas (portado de game.js) ─────────────────────────────────
  // Convive con el HUD React: el motor lo dibuja y además notifica onStats.
  const drawLifeIcon = (x: number, y: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-Math.PI / 2);
    ctx.strokeStyle = palette.ship;
    ctx.lineWidth = 1.2;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-6, -5);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-6, 5);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  };

  const drawHUD = () => {
    ctx.save();
    ctx.font = `12px ${pixelFont}`;
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = palette.text;

    ctx.textAlign = "left";
    ctx.fillText(`SCORE  ${score}`, 14, 26);

    ctx.textAlign = "center";
    ctx.fillText(`NIVEL ${level}`, W / 2, 26);

    for (let i = 0; i < lives; i++) drawLifeIcon(W - 16 - i * 22, 18);

    if (ship.tripleShot > 0) {
      ctx.textAlign = "left";
      ctx.fillStyle = palette.powerUp;
      ctx.fillText(`3x  ${ship.tripleShot.toFixed(1)}s`, 14, 46);
    }
    ctx.restore();
  };

  const drawScene = () => {
    ctx.fillStyle = palette.background;
    ctx.fillRect(0, 0, W, H);

    particles.forEach((p) => p.draw(ctx, palette));
    asteroids.forEach((a) => a.draw(ctx, palette));

    if (phase === "ready") {
      drawStartScreen();
      return;
    }

    powerUps.forEach((p) => p.draw(ctx, palette));
    bullets.forEach((b) => b.draw(ctx, palette));
    ship.draw(ctx, palette);

    drawHUD();
  };

  const draw = () => {
    drawScene();
    // Capa CRT encima de todo, incluido el HUD: un único drawImage por frame.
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
    setPaused(next: boolean) {
      if (paused === next) return;
      paused = next;
      meter?.reset();
      lastTime = null;
      clearInput();
    },

    end() {
      if (phase === "gameover") return;
      phase = "gameover";
      emitGameOver();
    },

    setSkin(skin: SkinId) {
      // Solo cambia la paleta: no toca fase, puntuación, entidades ni el loop.
      palette = PALETTES[isSkinId(skin) ? skin : DEFAULT_SKIN];
      crtLayer = createCrtLayer(W, H, palette);
      draw(); // repinta aunque el motor esté en pausa
    },

    input(action: InputAction, pressed: boolean) {
      const code = INPUT_CODES[action];
      if (!code) return;
      if (!pressed) {
        keys.delete(code);
        return;
      }
      // Igual que las teclas: en pausa o en gameover no hace nada.
      if (paused || phase === "gameover") return;
      if (!keys.has(code)) justPressed.add(code);
      keys.add(code);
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
      initGame("ready");
      lastTime = null;
      clearInput();
      draw();
      emitStats();
    },

    destroy() {
      destroyed = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = null;
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerCancel);
      clearInput();
      crtLayer = null; // libera la capa CRT
    },
  };
}
