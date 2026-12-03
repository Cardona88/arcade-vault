// Contrato común de los motores de juego reales.
//
// Cada motor expone una función `create` que monta el juego sobre un canvas y
// devuelve una instancia controlable. El reproductor (components/game-player.tsx)
// solo conoce este contrato, nunca un juego concreto.

import type { SkinId } from "./skins";

export interface EngineStatExtra {
  key: string; // estable, para la key de React. Ej.: "triple", "lines"
  label: string; // etiqueta del HUD. Ej.: "Disparo", "Líneas"
  value: string; // ya formateado. Ej.: "3x 4.2s", "12"
}

export interface EngineStats {
  score: number; // entero >= 0
  lives: number; // 0 si el juego no tiene vidas
  level: number; // empieza en 1
  extras?: EngineStatExtra[]; // ausente o vacío = nada extra
}

export interface EngineCallbacks {
  onStats: (stats: EngineStats) => void; // solo cuando algún valor cambia
  onGameOver: (finalScore: number) => void; // una vez por partida
  onPauseRequest: () => void; // al pulsar P o Escape
}

export interface EngineInstance {
  setPaused: (paused: boolean) => void;
  end: () => void; // fuerza gameover y llama onGameOver
  reset: () => void; // vuelve a la pantalla de inicio con el estado inicial
  destroy: () => void; // cancela requestAnimationFrame, quita listeners y libera assets
  /** Cambia la paleta en caliente, sin reiniciar la partida y repintando aunque esté en pausa.
   *  Obligatorio si la definición declara supportsSkins: true. */
  setSkin?: (skin: SkinId) => void;
}

export interface EngineOptions {
  skin: SkinId;
}

export interface EngineDefinition {
  create: (
    canvas: HTMLCanvasElement,
    callbacks: EngineCallbacks,
    options: EngineOptions,
  ) => EngineInstance;
  width: number; // resolución interna del canvas
  height: number;
  label: string; // aria-label del canvas
  hasLives: boolean; // false = el HUD muestra "—" en Vidas
  /** true = el reproductor muestra el selector de skin. */
  supportsSkins: boolean;
}
