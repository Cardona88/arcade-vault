// Contrato común de los motores de juego reales.
//
// Cada motor expone una función `create` que monta el juego sobre un canvas y
// devuelve una instancia controlable. El reproductor (components/game-player.tsx)
// solo conoce este contrato, nunca un juego concreto.

import type { FrameSample } from "./frame-meter";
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

/** Acción abstracta de entrada (SPEC 13). Cada motor decide qué hace con ella. */
export type InputAction = "left" | "right" | "up" | "down" | "primary" | "secondary";

/** "touch" si el puntero principal es grueso: (pointer: coarse). */
export type InputMode = "keyboard" | "touch";

export type DpadDirection = "left" | "right" | "up" | "down";

export interface TouchActionButton {
  action: "primary" | "secondary";
  label: string; // texto del botón. Ej.: "DISPARO"
}

export interface TouchControls {
  dpad: DpadDirection[]; // direcciones visibles en la cruceta
  buttons: TouchActionButton[]; // 1 o 2; el primero es siempre "primary"
  repeat?: InputAction[]; // acciones con autorrepetición al mantener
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
  /** pressed = true al pulsar (y en cada repetición), false al soltar.
   *  Obligatorio si la definición declara touchControls. */
  input?: (action: InputAction, pressed: boolean) => void;
  /** Cambia los textos de inicio en caliente y repinta. Obligatorio si declara touchControls. */
  setInputMode?: (mode: InputMode) => void;
  /** Resumen del medidor de frames (SPEC 17). null si el motor se creó sin `perf`. */
  getPerf?: () => FrameSample | null;
}

export interface EngineOptions {
  skin: SkinId;
  inputMode: InputMode;
  /** true = el motor crea un FrameMeter (`?perf=1`); ausente/false = coste cero. */
  perf?: boolean;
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
  /** Mando virtual del juego. Ausente = el reproductor no muestra mando. */
  touchControls?: TouchControls;
}
