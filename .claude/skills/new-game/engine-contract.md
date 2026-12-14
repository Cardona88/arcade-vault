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

/** Entrada táctil (SPEC 13): acciones abstractas, no teclas. */
export type InputAction = "left" | "right" | "up" | "down" | "primary" | "secondary";
export type InputMode = "keyboard" | "touch"; // "touch" = (pointer: coarse)

export interface TouchControls {
  dpad: ("left" | "right" | "up" | "down")[]; // direcciones visibles en la cruceta
  buttons: { action: "primary" | "secondary"; label: string }[]; // 1 o 2; el primero es "primary"
  repeat?: InputAction[]; // autorrepetición al mantener (la hace el mando)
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
}

export interface EngineOptions {
  skin: SkinId; // skin inicial con la que se crea el motor
  inputMode: InputMode; // modo de entrada inicial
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
  supportsSkins: boolean; // true = el reproductor muestra el selector de skin
  touchControls?: TouchControls; // ausente = sin mando virtual
}
```

```ts
// lib/games/registry.ts
import type { GameEngine } from "@/lib/data";
import type { EngineDefinition } from "./types";

export const ENGINES: Record<GameEngine, EngineDefinition> = {
  asteroids: {
    create: createAsteroidsGame,
    width: 800,
    height: 600,
    label: "...",
    hasLives: true,
    supportsSkins: true,
    touchControls: TOUCH_CONTROLS, // exportado desde ./asteroids/constants
  },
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
  input: (action: InputAction, pressed: boolean) => void; // lo usa el mando virtual
}

export function EngineCanvas(props: {
  engine: EngineDefinition;
  paused: boolean;
  skin: SkinId;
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
- El motor se crea con `{ skin: skinRef.current }` y un `useEffect` sobre `skin` llama a `setSkin?.(skin)` sin recrearlo.
- `useInputMode()` (`components/games/use-input-mode.ts`) da el modo de entrada; el motor se crea con él y un `useEffect` llama a `setInputMode?.(mode)` si cambia.
- `useImperativeHandle` expone `end`, `reset` e `input`.
- `<canvas className="game-canvas" width={engine.width} height={engine.height} aria-label={engine.label} />`.

## Skins (SPEC 10)

Todo juego nuevo con motor sale con las tres skins de `lib/games/skins.ts`: `clasico` (por defecto), `neon` y `retro`.

- `constants.ts` define `interface <Juego>Palette` y `export const PALETTES: Record<SkinId, <Juego>Palette>`. Es el **único** lugar del motor con hex o `rgba(`. `entities.ts` y `engine.ts` no escriben colores a mano.
- La paleta activa es una variable de la instancia: `let palette = PALETTES[options.skin]`. Las entidades no la guardan; la reciben en `draw(ctx, palette)`.
- `setSkin(skin)` valida con `isSkinId` (desconocido = `DEFAULT_SKIN`), cambia `palette`, reconstruye recursos visuales si hace falta (p. ej. una capa CRT prerrenderizada) y llama a `draw()` para repintar aunque esté en pausa. No toca fase, puntuación, entidades ni el loop.
- Glow: `shadowBlur` solo si `palette.glow > 0`. Hitboxes, velocidades y puntos nunca dependen de la skin.
- `registry.ts`: `supportsSkins: true`. `destroy()` libera los recursos de la skin. Desde la SPEC 15 los cinco motores (ROCAS, CAÍDA, BLOQUE BUSTER, SERPENTINA y CHISPA) tienen skins: ninguno queda con paleta fija.
- Scanlines y viñeta: usa la capa compartida `createCrtLayer(W, H, palette)` de `lib/games/crt-layer.ts` (prerrenderizada; un `drawImage` al final de `draw()`). No la copies en el motor.
- Convención de colores:
  - `clasico`: tinta clara sobre negro, sin glow, como el género original. Un único acento si el juego lo necesita.
  - `neon`: tokens del vault (`--cyan`, `--magenta`, `--yellow`, `--green`, `--ink`) con glow.
  - `retro`: paleta limitada de época (fósforo, CGA, Game Boy…), sin glow; scanlines o viñeta opcionales.
- Checklist de modo oscuro por skin (contraste WCAG sobre el fondo del canvas):
  - [ ] Fondo con luminancia ≤ 0.05.
  - [ ] Texto ≥ 4.5:1.
  - [ ] Elementos de juego ≥ 3:1.
  - [ ] Elementos distintos que solo se diferencian por color ≥ 1.3:1 entre sí (si no, que difieran en forma).
  - [ ] Sin rellenos grandes con luminancia > 0.7.
- Juegos vectoriales con muchos tipos que solo se distinguen por color (piezas, bloques): en `retro`, donde el matiz desaparece, usa **patrón por tipo** además del tono. Referencia, CAÍDA (SPEC 15): la paleta lleva `pieces` y `patterns` (`"solid" | "stripes" | "dots" | "outline"`) por índice de pieza (4 patrones × 2 tonos = 8 tipos). Los tiles de cada tipo se prerrenderizan una vez por skin en canvas fuera de pantalla y cada bloque se pinta con un `drawImage` (la pieza fantasma, el mismo tile con `globalAlpha`); se reconstruyen en `setSkin` y se descartan en `destroy()`. Las skins sin patrones siguen con `fillRect`.
- Juegos con sprites PNG: hace falta una estrategia por skin. Decídela en la spec. Ejemplo de referencia, BLOQUE BUSTER (SPEC 11):
  - La paleta tiene `render: "sprites" | "vector"`. `neon` conserva el spritesheet; `clasico` y `retro` dibujan con `fillRect` desde un `render.ts` de funciones puras (`drawVectorBlock`, `drawVectorBall`…). Las tres paletas tienen las mismas claves (las que no se leen llevan valores de relleno), sin `Partial` ni uniones.
  - Glow solo en los elementos móviles (paleta y pelota): `shadowBlur` en decenas de sprites por frame es caro.
  - Con pocos colores (`retro`), los tipos se distinguen por tono **y** patrón (sólido, rayas, puntos, contorno).
  - Solo la skin con sprites espera a que cargue la imagen; las vectoriales se juegan sin ella. `setSkin` hacia la skin con sprites, con la imagen sin cargar, muestra "CARGANDO…".
  - Alternativa sin vectorizar, SERPENTINA (SPEC 12): **silueta tintada**. Un atlas fuera de pantalla del tamaño del PNG, con la imagen pintada y `globalCompositeOperation = "source-in"` rellenado con el color de la skin. Se construye una vez al activar la skin (o en `onload` si la imagen aún no estaba), se dibuja con el mismo `drawImage` por rect y se descarta al cambiar de skin y en `destroy()`. Conserva las formas con una paleta limitada (`retro`). No uses `ctx.filter` por frame ni tinte multiplicativo (los sprites oscuros caen bajo 3:1).
  - Mide el contraste real de cada sprite en el navegador (media de luminancia de los píxeles opacos). Si alguno queda < 3:1, aplica un `ctx.filter` por tipo desde la paleta (`spriteFilters`), nunca un color escrito en el motor.

## Entrada táctil (SPEC 13)

Todo juego nuevo con motor se puede jugar en un móvil. El reproductor monta el mando (`components/games/touch-pad.tsx`) si la definición declara `touchControls`; solo se ve con `(pointer: coarse)`.

- `constants.ts` exporta `TOUCH_CONTROLS: TouchControls` y `TAP_MAX_PX = 10`; `registry.ts` lo asigna a `touchControls`.
- Elige la cruceta y 1–2 botones según el juego. Etiquetas cortas en mayúsculas (`DISPARO`, `ROTAR`, `SOLTAR`). `primary` siempre empieza la partida desde la pantalla de inicio.
- `input(action, pressed)` equivale a la tecla que ya existe:
  - Acciones mantenidas (girar, mover la pala): se guardan en el mismo estado que las teclas (p. ej. `keys.add("ArrowLeft")`) y se sueltan con `pressed = false`. `setPaused(true)`, `reset()` y `destroy()` las limpian.
  - Acciones por pulsación (rotar, soltar, girar la serpiente): actúan con cada `pressed = true`. Si deben repetirse al mantener, decláralas en `repeat`: el mando repite (170 ms y luego cada 50 ms), no el motor.
  - En pausa, cargando o en gameover, `input` no hace nada (igual que las teclas).
- Tocar el canvas en la pantalla de inicio empieza: `pointerdown`/`pointerup` en el canvas con `pointerType !== "mouse"` y movimiento ≤ `TAP_MAX_PX`. El ratón de escritorio no cambia.
- Gestos nativos opcionales donde encajen: arrastrar (BLOQUE BUSTER, con `pointermove`, que sirve también para el ratón) o deslizar (SERPENTINA, `SWIPE_MIN_PX = 24`, eje dominante). Quita todos los listeners en `destroy()`.
- `setInputMode(mode)`: en `"touch"` la pantalla de inicio dice «TOCA LA PANTALLA PARA EMPEZAR» (≥ 24 px internos) y dibuja los botones del mando (`◄ ► ▲ ▼`, `DISPARO`…) en lugar de teclas; la fila «P ESC — PAUSA» desaparece (la pausa es el botón PAUSA del HUD). Usa `◄ ►`, no `◀ ▶`: con la fuente pixel miden distinto que `▲ ▼`. Llama a `draw()` para repintar aunque esté en pausa.
- `.game-canvas` ya tiene `touch-action: none`: no hace falta `preventDefault` en los gestos.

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

- [ ] `lib/games/<engine>/constants.ts`: dimensiones, física, puntos y `PALETTES` con `clasico`, `neon` y `retro`.
- [ ] `lib/games/<engine>/entities.ts` (si hay entidades), cada una con `update(dt)` y `draw(ctx, palette)`.
- [ ] `lib/games/<engine>/engine.ts`: `create<Nombre>Game(canvas, callbacks, options): EngineInstance` con `setSkin`, `input` y `setInputMode`.
- [ ] Assets en `public/games/<engine>/` (si hay).
- [ ] `lib/data.ts`: valor nuevo en `GameEngine` y `engine: "<engine>"` en la entrada del catálogo. `short` y `long` describen el juego real.
- [ ] `lib/games/registry.ts`: entrada `<engine>` con `supportsSkins: true` y `touchControls`.
- [ ] Partida completa con emulación táctil (390×844 y 844×390): mando, tocar para empezar y textos táctiles.
- [ ] Checklist de modo oscuro verificada para las tres skins.
- [ ] Entrada nueva en `GAMES`: migración `add_game_<slug>` aplicada con MCP y copiada en `supabase/migrations/`. Clase `cover-<slug>` en `app/globals.css`.
- [ ] `components/game-player.tsx` sin cambios específicos del juego.
- [ ] `npm run lint`, `npx tsc --noEmit` y `npm run build` pasan.
