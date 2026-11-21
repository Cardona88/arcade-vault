// Motor del juego de asteroides. Portado desde
// references/started-games/02-asteroids/game.js.
//
// Todo el estado vive dentro de la instancia que devuelve createAsteroidsGame().
// El motor dibuja su propio HUD en el canvas y además comunica su estado al
// reproductor React mediante callbacks. No dibuja overlay de GAME OVER.

import {
  ASTEROID_PARTICLES_PER_SIZE,
  COLORS,
  FIRST_LEVEL_ASTEROIDS,
  GLOW_BLUR,
  H,
  LEVEL_BASE_ASTEROIDS,
  MAX_DT,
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
} from "./constants";
import { Asteroid, Bullet, Particle, PowerUp, Ship, dist, rand } from "./entities";

export type AsteroidsPhase = "ready" | "playing" | "dead" | "gameover";

export interface AsteroidsStats {
  score: number;
  lives: number; // 0..3
  level: number; // empieza en 1
  tripleShot: number; // segundos restantes con 1 decimal; 0 = inactivo
}

export interface AsteroidsCallbacks {
  onStats: (stats: AsteroidsStats) => void; // solo cuando algún valor cambia
  onGameOver: (finalScore: number) => void; // una vez por partida
  onPauseRequest: () => void; // al pulsar P o Escape
}

export interface AsteroidsGame {
  setPaused: (paused: boolean) => void;
  end: () => void; // fuerza gameover y llama onGameOver
  reset: () => void; // vuelve a "ready" con score 0, 3 vidas, nivel 1
  destroy: () => void; // cancela requestAnimationFrame y quita listeners
}

const PAUSE_KEYS = new Set(["KeyP", "Escape"]);
const IGNORED_TARGETS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

const FALLBACK_PIXEL_FONT = "monospace";

function isFormTarget(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && IGNORED_TARGETS.has(target.tagName);
}

export function createAsteroidsGame(
  canvas: HTMLCanvasElement,
  callbacks: AsteroidsCallbacks,
): AsteroidsGame {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("createAsteroidsGame: el canvas no tiene contexto 2D");

  canvas.width = W;
  canvas.height = H;

  // Fuente pixel del vault (Press Start 2P vía next/font) para la pantalla de inicio.
  const pixelFont =
    getComputedStyle(canvas).getPropertyValue("--pixel").trim() || FALLBACK_PIXEL_FONT;

  // ── Estado de la instancia ────────────────────────────────────────────────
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
  let lastStats: AsteroidsStats | null = null;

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

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);

  // ── Stats ─────────────────────────────────────────────────────────────────
  const emitStats = () => {
    const stats: AsteroidsStats = {
      score,
      lives,
      level,
      tripleShot: Math.round(ship.tripleShot * 10) / 10,
    };
    if (
      lastStats &&
      lastStats.score === stats.score &&
      lastStats.lives === stats.lives &&
      lastStats.level === stats.level &&
      lastStats.tripleShot === stats.tripleShot
    ) {
      return;
    }
    lastStats = stats;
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
    ctx.strokeStyle = COLORS.ship;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x, y - 13, w, 26);
    ctx.fillStyle = COLORS.ship;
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

    ctx.fillStyle = COLORS.particle;
    ctx.textAlign = "left";
    ctx.font = `10px ${pixelFont}`;
    ctx.fillText(action, W / 2 + 16, y + 1);
  };

  const drawStartScreen = () => {
    // Velo sobre los asteroides de fondo
    ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";

    // Título
    ctx.font = `56px ${pixelFont}`;
    ctx.fillStyle = COLORS.ship;
    ctx.shadowColor = COLORS.ship;
    ctx.shadowBlur = GLOW_BLUR * 2;
    ctx.fillText("ROCAS", W / 2, 150);
    ctx.shadowBlur = 0;

    ctx.font = `11px ${pixelFont}`;
    ctx.fillStyle = COLORS.asteroid;
    ctx.fillText("PULVERIZA ASTEROIDES EN GRAVEDAD CERO", W / 2, 205);

    // Controles
    drawControl(["←", "→"], "ROTAR", 270);
    drawControl(["↑"], "PROPULSAR", 312);
    drawControl(["ESPACIO"], "DISPARAR", 354);
    drawControl(["P", "ESC"], "PAUSA", 396);

    // Llamada a la acción: único elemento con parpadeo
    if (Math.floor(performance.now() / 500) % 2 === 0) {
      ctx.textAlign = "center";
      ctx.font = `14px ${pixelFont}`;
      ctx.fillStyle = COLORS.bullet;
      ctx.shadowColor = COLORS.bullet;
      ctx.shadowBlur = GLOW_BLUR;
      ctx.fillText("PULSA ESPACIO PARA EMPEZAR", W / 2, 480);
    }

    ctx.restore();
  };

  // ── HUD del canvas (portado de game.js) ─────────────────────────────────
  // Convive con el HUD React: el motor lo dibuja y además notifica onStats.
  const drawLifeIcon = (x: number, y: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-Math.PI / 2);
    ctx.strokeStyle = COLORS.ship;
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
    ctx.fillStyle = COLORS.particle;

    ctx.textAlign = "left";
    ctx.fillText(`SCORE  ${score}`, 14, 26);

    ctx.textAlign = "center";
    ctx.fillText(`NIVEL ${level}`, W / 2, 26);

    for (let i = 0; i < lives; i++) drawLifeIcon(W - 16 - i * 22, 18);

    if (ship.tripleShot > 0) {
      ctx.textAlign = "left";
      ctx.fillStyle = COLORS.powerUp;
      ctx.fillText(`3x  ${ship.tripleShot.toFixed(1)}s`, 14, 46);
    }
    ctx.restore();
  };

  const draw = () => {
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, W, H);

    particles.forEach((p) => p.draw(ctx));
    asteroids.forEach((a) => a.draw(ctx));

    if (phase === "ready") {
      drawStartScreen();
      return;
    }

    powerUps.forEach((p) => p.draw(ctx));
    bullets.forEach((b) => b.draw(ctx));
    ship.draw(ctx);

    drawHUD();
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
    setPaused(next: boolean) {
      if (paused === next) return;
      paused = next;
      lastTime = null;
      clearInput();
    },

    end() {
      if (phase === "gameover") return;
      phase = "gameover";
      emitGameOver();
    },

    reset() {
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
      clearInput();
    },
  };
}
