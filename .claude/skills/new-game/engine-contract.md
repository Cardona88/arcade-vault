# Contrato común de motor

Todos los juegos reales de Arcade Vault cumplen este contrato. El reproductor (`components/game-player.tsx`) solo conoce el contrato, nunca un motor concreto.

## Tipos

```ts
// lib/games/types.ts
export interface EngineStatExtra {
  key: string; // estable, para la key de React. Ej.: "triple", "lines"
  label: string; // etiqueta del HUD. Ej.: "Disparo", "Líneas"
  value: string; // ya formateado. Ej.: "3x 4.2s", "12"
}

export interface EngineStats {
  score: number; // entero >= 0
  lives: number; // 0 si el juego no tiene vidas
  level: number; // empieza en 1
  extras?: EngineStatExtra[]; // stats propias del juego; ausente o vacío = nada extra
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
}

export interface EngineDefinition {
  create: (canvas: HTMLCanvasElement, callbacks: EngineCallbacks) => EngineInstance;
  width: number; // resolución interna del canvas
  height: number;
  label: string; // aria-label del canvas
  hasLives: boolean; // false = el HUD muestra "—" en Vidas
}
```

```ts
// lib/games/registry.ts
import type { GameEngine } from "@/lib/data";
import type { EngineDefinition } from "./types";

export const ENGINES: Record<GameEngine, EngineDefinition> = {
  asteroids: { create: createAsteroidsGame, width: 800, height: 600, label: "...", hasLives: true },
  // <engine>: { ... }
};
```

`Record<GameEngine, …>` hace que TypeScript falle si un valor de `GameEngine` no tiene motor registrado.

## Componente cliente genérico

```ts
// components/games/engine-canvas.tsx  ("use client")
export interface EngineCanvasHandle {
  end: () => void;
  reset: () => void;
}

export function EngineCanvas(props: {
  engine: EngineDefinition;
  paused: boolean;
  onStats: (stats: EngineStats) => void;
  onGameOver: (finalScore: number) => void;
  onPauseRequest: () => void;
  ref?: React.Ref<EngineCanvasHandle>;
}): React.JSX.Element;
```

Mismo funcionamiento que `components/games/asteroids-canvas.tsx` hoy:

- `callbacksRef` con los callbacks más recientes. El motor se crea una sola vez por `engine`.
- `useEffect` crea el motor y llama a `destroy()` en el cleanup (seguro en Strict Mode).
- `useEffect` sobre `paused` llama a `setPaused`.
- `useImperativeHandle` expone `end` y `reset`.
- `<canvas className="game-canvas" width={engine.width} height={engine.height} aria-label={engine.label} />`.

## Paso 0 — Refactor de ROCAS al contrato (solo la primera vez)

Aplica solo si `lib/games/types.ts` no existe. Va como paso 0 del plan de la spec, antes de tocar el juego nuevo.

1. Crear `lib/games/types.ts` con los tipos de arriba.
2. Adaptar `lib/games/asteroids/engine.ts`: `createAsteroidsGame` devuelve `EngineInstance` y emite `EngineStats`. `tripleShot` pasa a `extras` como `{ key: "triple", label: "Disparo", value: "3x 4.2s" }` solo mientras está activo. Se mantienen el redondeo a 1 decimal y la emisión solo al cambiar. Se eliminan `AsteroidsStats`, `AsteroidsCallbacks` y `AsteroidsGame` o pasan a ser alias de los tipos comunes.
3. Crear `lib/games/registry.ts` con `asteroids`.
4. Crear `components/games/engine-canvas.tsx` y borrar `components/games/asteroids-canvas.tsx`.
5. `components/game-player.tsx`:
   - `const engine = game.engine ? ENGINES[game.engine] : null;`
   - `hasEngine = engine !== null`.
   - `onStats` guarda `score`, `lives`, `level` y `extras`.
   - El HUD pinta un `hud-stat` por cada `extra` (sustituye al bloque `triple` actual; conservar la clase `triple` para `key === "triple"` o generalizar el estilo).
   - Vidas: si `engine.hasLives` es `false`, se muestra `—`.
   - Render `<EngineCanvas engine={engine} ... />` en lugar de `<AsteroidsCanvas />`.
   - `restart()` resetea `extras` a vacío.
6. Verificación: `npx tsc --noEmit`, `npm run lint` y `npm run build` pasan. `/juegos/rocas/jugar` se comporta igual que en SPEC 05, incluido el indicador `3x` y el guardado de puntuación en Supabase.

## Checklist de integración de un juego

- [ ] `lib/games/<engine>/constants.ts`: dimensiones, física, puntos, colores del vault.
- [ ] `lib/games/<engine>/entities.ts` (si hay entidades), cada una con `update(dt)` y `draw(ctx)`.
- [ ] `lib/games/<engine>/engine.ts`: `create<Nombre>Game(canvas, callbacks): EngineInstance`.
- [ ] Assets en `public/games/<engine>/` (si hay).
- [ ] `lib/data.ts`: valor nuevo en `GameEngine` y `engine: "<engine>"` en la entrada del catálogo. `short` y `long` describen el juego real.
- [ ] `lib/games/registry.ts`: entrada `<engine>`.
- [ ] Entrada nueva en `GAMES`: migración `add_game_<slug>` aplicada con MCP y copiada en `supabase/migrations/`. Clase `cover-<slug>` en `app/globals.css`.
- [ ] `components/game-player.tsx` sin cambios específicos del juego.
- [ ] `npm run lint`, `npx tsc --noEmit` y `npm run build` pasan.
