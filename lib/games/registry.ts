// Registro de motores reales. `Record<GameEngine, …>` obliga a que cada valor
// de GameEngine tenga un motor registrado.

import type { GameEngine } from "@/lib/data";
import { createAsteroidsGame } from "./asteroids/engine";
import { createTetrisGame } from "./tetris/engine";
import type { EngineDefinition } from "./types";

export const ENGINES: Record<GameEngine, EngineDefinition> = {
  asteroids: {
    create: createAsteroidsGame,
    width: 800,
    height: 600,
    label: "Juego ROCAS",
    hasLives: true,
  },
  tetris: {
    create: createTetrisGame,
    width: 800,
    height: 600,
    label: "Juego CAÍDA",
    hasLives: false,
  },
};
