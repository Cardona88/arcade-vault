// Constantes del motor de asteroides, portadas sin cambios desde
// references/started-games/02-asteroids/game.js.

// ── Canvas ──────────────────────────────────────────────────────────────────
export const W = 800;
export const H = 600;

/** Paso de tiempo máximo por frame, en segundos. */
export const MAX_DT = 0.05;

// ── Asteroides (índice = tamaño 1, 2, 3) ────────────────────────────────────
export const RADII = [0, 16, 30, 50] as const;
export const SPEEDS = [0, 85, 55, 32] as const;
export const POINTS = [0, 100, 50, 20] as const;

export type AsteroidSize = 1 | 2 | 3;

/** Variación aleatoria de velocidad de un asteroide, en px/s. */
export const ASTEROID_SPEED_JITTER = 15;
export const ASTEROID_ROT_SPEED = 1.2;
export const ASTEROID_MIN_VERTS = 8;
export const ASTEROID_MAX_VERTS = 13;
/** Factor del radio del asteroide usado en la colisión con la nave. */
export const ASTEROID_HIT_FACTOR = 0.82;
/** Distancia mínima al centro al generar asteroides de un nivel. */
export const SPAWN_SAFE_DIST = 130;

// ── Niveles y vidas ─────────────────────────────────────────────────────────
export const START_LIVES = 3;
export const START_LEVEL = 1;
export const FIRST_LEVEL_ASTEROIDS = 4;
/** Nivel N genera LEVEL_BASE_ASTEROIDS + N asteroides grandes. */
export const LEVEL_BASE_ASTEROIDS = 3;
/** Segundos entre la explosión de la nave y su reaparición. */
export const RESPAWN_DELAY = 2;

// ── Nave ────────────────────────────────────────────────────────────────────
export const SHIP_ROT = 3.5; // rad/s
export const SHIP_THRUST = 260; // px/s²
export const SHIP_DRAG = 0.987;
export const SHIP_RADIUS = 12;
export const SHIP_INVINCIBLE = 3; // s
export const SHIP_NOSE = 21; // px desde el centro hasta el cañón
export const SHIP_SHOOT_COOLDOWN = 0.2; // s

// ── Balas ───────────────────────────────────────────────────────────────────
export const BULLET_SPEED = 520; // px/s
export const BULLET_TTL = 1.1; // s
export const BULLET_RADIUS = 2;

// ── Power-up de triple disparo ──────────────────────────────────────────────
export const POWERUP_DROP_CHANCE = 0.15;
export const POWERUP_GUARANTEED_KILLS = 5;
export const POWERUP_DURATION = 5; // s
export const POWERUP_TTL = 12; // s
export const POWERUP_RADIUS = 12;
export const POWERUP_MIN_SPEED = 20;
export const POWERUP_MAX_SPEED = 40;
export const TRIPLE_SPREAD = 0.18; // rad

// ── Partículas ──────────────────────────────────────────────────────────────
export const PARTICLE_MIN_SPEED = 30;
export const PARTICLE_MAX_SPEED = 130;
export const PARTICLE_MIN_LIFE = 0.4;
export const PARTICLE_MAX_LIFE = 1.1;
export const SHIP_EXPLOSION_PARTICLES = 14;
/** Partículas por explosión de asteroide = tamaño × este factor. */
export const ASTEROID_PARTICLES_PER_SIZE = 5;

// ── Colores (mismos hex que los tokens de app/globals.css) ──────────────────
export const COLORS = {
  background: "#000000",
  ship: "#00f5ff", // --cyan
  asteroid: "#ff006e", // --magenta
  bullet: "#f5ff00", // --yellow
  powerUp: "#00ff88", // --green
  particle: "#e6e9ff", // --ink
  flame: "rgba(255, 130, 0, 0.85)",
} as const;

/** Desenfoque del brillo neón; solo en nave, balas y power-up. */
export const GLOW_BLUR = 10;
