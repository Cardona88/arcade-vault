// Registro de motores reales. `Record<GameEngine, …>` obliga a que cada valor
// de GameEngine tenga un motor registrado.

import type { GameEngine } from "@/lib/data";
import { createArkanoidGame } from "./arkanoid/engine";
import { TOUCH_CONTROLS as ARKANOID_TOUCH } from "./arkanoid/constants";
import { createAsteroidsGame } from "./asteroids/engine";
import { createChispaGame } from "./chispa/engine";
import { TOUCH_CONTROLS as CHISPA_TOUCH } from "./chispa/constants";
import { TOUCH_CONTROLS as ASTEROIDS_TOUCH } from "./asteroids/constants";
import { createSnakeGame } from "./snake/engine";
import { TOUCH_CONTROLS as SNAKE_TOUCH } from "./snake/constants";
import { createTetrisGame } from "./tetris/engine";
import { TOUCH_CONTROLS as TETRIS_TOUCH } from "./tetris/constants";
import type { EngineDefinition } from "./types";

export const ENGINES: Record<GameEngine, EngineDefinition> = {
  asteroids: {
    create: createAsteroidsGame,
    width: 800,
    height: 600,
    label: "Juego ROCAS",
    hasLives: true,
    supportsSkins: true,
    touchControls: ASTEROIDS_TOUCH,
  },
  tetris: {
    create: createTetrisGame,
    width: 800,
    height: 600,
    label: "Juego CAÍDA",
    hasLives: false,
    supportsSkins: true,
    touchControls: TETRIS_TOUCH,
  },
  arkanoid: {
    create: createArkanoidGame,
    width: 800,
    height: 600,
    label: "Juego BLOQUE BUSTER",
    hasLives: true,
    supportsSkins: true,
    touchControls: ARKANOID_TOUCH,
  },
  snake: {
    create: createSnakeGame,
    width: 800,
    height: 600,
    label: "Juego SERPENTINA",
    hasLives: false,
    supportsSkins: true,
    touchControls: SNAKE_TOUCH,
  },
  chispa: {
    create: createChispaGame,
    width: 800,
    height: 600,
    label: "Juego CHISPA",
    hasLives: true,
    supportsSkins: true,
    touchControls: CHISPA_TOUCH,
  },
};
