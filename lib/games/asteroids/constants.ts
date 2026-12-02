// Constantes del motor de asteroides, portadas sin cambios desde
// references/started-games/02-asteroids/game.js.

import type { SkinId } from "../skins";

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

// ── Skins (SPEC 10) ─────────────────────────────────────────────────────────
// Único lugar del motor con colores escritos a mano. Las entidades y el motor
// leen la paleta activa; ningún valor de jugabilidad depende de la skin.

export interface AsteroidsPalette {
  background: string; // fondo del canvas
  ship: string; // nave e iconos de vida
  flame: string; // llama del propulsor
  asteroid: string; // asteroides y subtítulo
  bullet: string; // balas y CTA
  powerUp: string; // power-up 3x y su contador del HUD del canvas
  particle: string; // partículas
  text: string; // HUD del canvas
  textDim: string; // texto de controles
  title: string; // título ROCAS
  keyCap: string; // borde y letra de las teclas
  veil: string; // velo de la pantalla de inicio
  lineWidth: number; // grosor de nave y asteroides, en px
  glow: number; // shadowBlur de nave, balas, power-up y CTA; 0 = sin glow
  titleGlow: number; // shadowBlur del título; 0 = sin glow
  scanlines: boolean; // capa CRT de líneas
  vignette: boolean; // capa CRT de viñeta
}

export const PALETTES: Record<SkinId, AsteroidsPalette> = {
  // Vectorial blanco sobre negro, sin glow. Único acento: el power-up.
  clasico: {
    background: "#000000",
    ship: "#ffffff",
    flame: "rgba(255, 255, 255, 0.7)",
    asteroid: "#a0a0a0",
    bullet: "#ffffff",
    powerUp: "#33ff66",
    particle: "#ffffff",
    text: "#ffffff",
    textDim: "#c8c8c8",
    title: "#ffffff",
    keyCap: "#ffffff",
    veil: "rgba(0, 0, 0, 0.55)",
    lineWidth: 1.5,
    glow: 0,
    titleGlow: 0,
    scanlines: false,
    vignette: false,
  },
  // Paleta original del vault (mismos hex que los tokens de app/globals.css).
  neon: {
    background: "#000000",
    ship: "#00f5ff", // --cyan
    flame: "rgba(255, 130, 0, 0.85)",
    asteroid: "#ff006e", // --magenta
    bullet: "#f5ff00", // --yellow
    powerUp: "#00ff88", // --green
    particle: "#e6e9ff", // --ink
    text: "#e6e9ff",
    textDim: "#e6e9ff",
    title: "#00f5ff",
    keyCap: "#00f5ff",
    veil: "rgba(0, 0, 0, 0.55)",
    lineWidth: 1.5,
    glow: 10,
    titleGlow: 20,
    scanlines: false,
    vignette: false,
  },
  // Monitor de fósforo verde: tono medio y brillante, sin glow, con capa CRT.
  retro: {
    background: "#030803",
    ship: "#b6ffb0",
    flame: "rgba(182, 255, 176, 0.8)",
    asteroid: "#46d65a",
    bullet: "#b6ffb0",
    powerUp: "#b6ffb0",
    particle: "#46d65a",
    text: "#b6ffb0",
    textDim: "#46d65a",
    title: "#b6ffb0",
    keyCap: "#46d65a",
    veil: "rgba(3, 8, 3, 0.55)",
    lineWidth: 2,
    glow: 0,
    titleGlow: 0,
    scanlines: true,
    vignette: true,
  },
};

// ── Capa CRT (skins con scanlines o vignette) ───────────────────────────────
/** Una fila oscura de 1 px cada SCANLINE_PERIOD px. */
export const SCANLINE_PERIOD = 3;
export const SCANLINE_ALPHA = 0.22;
/** Fracción del radio hasta la que la viñeta es transparente. */
export const VIGNETTE_INNER = 0.55;
export const VIGNETTE_ALPHA = 0.45;
/** Colores derivados de la capa CRT (negro con las opacidades de arriba). */
export const SCANLINE_COLOR = `rgba(0, 0, 0, ${SCANLINE_ALPHA})`;
export const VIGNETTE_CLEAR = "rgba(0, 0, 0, 0)";
export const VIGNETTE_EDGE = `rgba(0, 0, 0, ${VIGNETTE_ALPHA})`;
