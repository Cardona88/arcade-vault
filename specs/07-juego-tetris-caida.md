# SPEC 07 — Juego real de Tetris en `/juegos/caida/jugar`

> **Estado:** Implementado
> **Depende de:** SPEC 05, SPEC 06
> **Fecha:** 2026-11-22
> **Objetivo:** Portar a TypeScript el juego de `references/started-games/03-tetris/` y montarlo en el reproductor de CAÍDA, conectado al HUD, a la pausa, al modal de puntuación y al leaderboard de Supabase.

---

## Por qué existe esta spec

CAÍDA es el hueco PUZZLE del catálogo y hoy usa la arena simulada. Su ficha ya describe un Tetris: piezas que caen, rotación, líneas y velocidad que sube cada 10 líneas.

La referencia es un Tetris en un solo `game.js` con variables globales, listeners en `document`, overlay de DOM, panel HUD en HTML y un selector de tema con `localStorage`. Todo eso se limpia en el port.

El original tiene 8 piezas. La octava es la "tuerca" (`N`): un anillo 3×3 con el centro vacío. Se porta tal cual.

ROCAS es hoy el único motor real y el reproductor lo conoce por nombre (`AsteroidsCanvas`, `AsteroidsStats`, `game.engine === "asteroids"`). Añadir un segundo motor obligaría a meter ramas por juego en `components/game-player.tsx`. Por eso esta spec introduce primero el contrato común de motor (paso 0) y adapta ROCAS a él.

---

## Alcance

**Dentro:**

- Paso 0: contrato común de motor (`lib/games/types.ts`, `lib/games/registry.ts`, `components/games/engine-canvas.tsx`) y ROCAS adaptado a él, sin cambios de comportamiento.
- Port de `game.js` a TypeScript en `lib/games/tetris/`: tablero 10×20, 8 piezas (I, O, T, S, Z, J, L y tuerca), rotación horaria con wall kicks `[0, -1, 1, -2, 2]`, soft drop, hard drop, pieza fantasma, vista de la siguiente pieza, limpieza de líneas, puntuación, niveles y velocidad de caída.
- Sin variables globales ni listeners de módulo. Todo el estado vive en la instancia que devuelve `createTetrisGame()`.
- Pantalla de inicio en el canvas: título `CAÍDA`, controles y "PULSA ENTER PARA EMPEZAR".
- Teclas: `←` `→` mover, `↑` o `X` rotar, `↓` soft drop, `Espacio` hard drop, `Enter` empezar. `P` y `Escape` alternan pausa.
- HUD React con puntuación, nivel y el extra `Líneas`. Vidas muestra `—` (el juego no tiene vidas).
- Panel lateral dibujado en el canvas con `PUNTOS`, `LÍNEAS`, `NIVEL`, `SIGUIENTE` (vista previa) y la lista de controles. Conviven el panel del canvas y el HUD React, como en ROCAS. Sin overlay `GAME OVER` en el canvas.
- Que una pieza nueva colisione al aparecer (tablero lleno) o pulsar FIN abren el modal "FIN DEL JUEGO" con la puntuación real. GUARDAR PUNTUACIÓN la guarda en Supabase con `submitScore`.
- JUGAR DE NUEVO reinicia el motor y vuelve a la pantalla de inicio.
- Canvas con resolución interna fija 800×600, escalado por CSS a `.crt-screen`. El tablero 300×600 ocupa la altura completa y el panel lateral usa el ancho sobrante.
- Paleta neón del vault en el canvas (ver tabla de colores).
- `lib/data.ts`: `"tetris"` en `GameEngine` y `engine: "tetris"` en `caida`.

**Fuera de alcance (para otras specs):**

- Controles táctiles y soporte jugable en móvil.
- Selector de tema claro/oscuro del original y su clave `tetris-theme` en `localStorage`.
- Hold de pieza, bolsa de 7 (7-bag), SRS completo, lock delay, T-spins, combos y back-to-back. No existen en `game.js`.
- Auto-repeat propio (DAS/ARR). Se usa la repetición de teclado del sistema, como el original.
- Sonido y animación de líneas limpiadas.
- Pausa automática al cambiar de pestaña y bloqueo del scroll con `preventDefault`.
- Supabase Auth, antitrampas y rate limiting.
- `best` y `plays` reales.
- Tests automatizados.

---

## Modelo de datos

Sin cambios en la base de datos. `caida` ya existe en `public.games` (SPEC 06).

### TypeScript

```ts
// lib/data.ts (cambio)
export type GameEngine = "asteroids" | "tetris";
```

Contrato común (nuevo en el paso 0):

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
```

`Record<GameEngine, …>` hace que TypeScript falle si un valor de `GameEngine` no tiene motor registrado.

```ts
// components/games/engine-canvas.tsx ("use client")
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

Motor de Tetris:

```ts
// lib/games/tetris/entities.ts
export type PieceType = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8; // I O T S Z J L N(tuerca)
export type Cell = 0 | PieceType; // 0 = vacía
export type Board = Cell[][]; // ROWS × COLS, origen arriba a la izquierda
export type Shape = Cell[][]; // matriz cuadrada

export interface Piece {
  type: PieceType;
  shape: Shape;
  x: number; // columna de la esquina superior izquierda de shape
  y: number; // fila de la esquina superior izquierda de shape
}
```

```ts
// lib/games/tetris/engine.ts
export type TetrisPhase = "ready" | "playing" | "gameover";

export function createTetrisGame(
  canvas: HTMLCanvasElement,
  callbacks: EngineCallbacks,
): EngineInstance;
// extras emitidos: [{ key: "lines", label: "Líneas", value: String(lines) }]
// lives emitido: siempre 0
```

`entities.ts` contiene funciones puras sobre tablero y piezas: `createBoard`, `randomPiece`, `collide`, `rotateCW`, `merge`, `clearLines` y `ghostY`. No contiene clases con `update(dt)`, porque el Tetris no tiene entidades con física propia.

Constantes portadas sin cambios desde `game.js`:

| Constante           | Valor                                                                                     |
| ------------------- | ----------------------------------------------------------------------------------------- |
| `COLS` × `ROWS`     | 10 × 20                                                                                   |
| `BLOCK`             | 30 px (tablero de 300×600)                                                                |
| `PIECES`            | Matrices de `game.js` para I, O, T, S, Z, J, L y tuerca (`[[8,8,8],[8,0,8],[8,8,8]]`)     |
| Pieza aleatoria     | `Math.floor(Math.random() * 8) + 1`, uniforme entre las 8                                 |
| Aparición           | `x = floor(COLS / 2) - floor(anchoShape / 2)`, `y = 0`                                    |
| Wall kicks          | desplazamientos en columna `[0, -1, 1, -2, 2]`                                            |
| `LINE_SCORES`       | `[0, 100, 300, 500, 800]` × nivel                                                         |
| Soft drop           | +1 punto por fila bajada. Si no puede bajar, fija la pieza sin puntos                     |
| Hard drop           | +2 puntos por fila recorrida y fija la pieza                                              |
| Nivel               | `floor(lines / 10) + 1`                                                                   |
| `dropInterval`      | `max(100, 1000 - (level - 1) * 90)` ms. Nivel 1 = 1000 ms                                 |
| Acumulador de caída | al superar `dropInterval` vuelve a 0 (no resta el sobrante)                               |
| Pieza fantasma      | misma forma en `ghostY()`, opacidad 0.2                                                   |
| Vista siguiente     | celdas de 30 px centradas en un área de 4×4 celdas                                        |
| Bloque              | relleno `BLOCK - 2` con borde de 1 px y franja de brillo de 4 px `rgba(255,255,255,0.12)` |
| Rejilla             | líneas de 0.5 px                                                                          |

Constantes nuevas del port (iniciales y ajustables en la revisión visual):

| Constante   | Valor                                               |
| ----------- | --------------------------------------------------- |
| Canvas      | 800×600                                             |
| `BOARD_X`   | 160 (tablero de x=160 a x=460, y de 0 a 600)        |
| `PANEL_X`   | 500 (panel lateral de x=500 a x=760)                |
| `MAX_DT`    | 0.05 s                                              |
| `MAX_SCORE` | 10.000.000 (la puntuación se limita con `Math.min`) |

Colores (en `constants.ts`, sustituyen la paleta pastel del original):

| Elemento        | Color                                     |
| --------------- | ----------------------------------------- |
| Fondo           | `#000000`                                 |
| I               | `#00f5ff` (`--cyan`)                      |
| O               | `#f5ff00` (`--yellow`)                    |
| T               | `#ff006e` (`--magenta`)                   |
| S               | `#00ff88` (`--green`)                     |
| Z               | `#ff3b3b`                                 |
| J               | `#3d7bff`                                 |
| L               | `#ff8a00`                                 |
| Tuerca (N)      | `#8a8fb5` (`--ink-dim`)                   |
| Rejilla y borde | `#4a4f70` (`--ink-faint`)                 |
| Texto del panel | `#e6e9ff` (`--ink`), títulos en `#00f5ff` |

Z, J y L usan tres neones fuera de los tokens porque el vault solo tiene cuatro colores de acento y hacen falta 8 piezas distinguibles.

### Estructura de archivos

```
lib/
  data.ts                     # CAMBIA: GameEngine con "tetris", engine en caida
  games/
    types.ts                  # NUEVO (paso 0)
    registry.ts               # NUEVO (paso 0), CAMBIA en el paso 4: entrada tetris
    asteroids/
      engine.ts               # CAMBIA (paso 0): usa el contrato común
    tetris/
      constants.ts            # NUEVO
      entities.ts             # NUEVO: tablero, piezas y funciones puras
      engine.ts               # NUEVO: createTetrisGame
components/
  games/
    asteroids-canvas.tsx      # SE BORRA (paso 0)
    engine-canvas.tsx         # NUEVO (paso 0)
  game-player.tsx             # CAMBIA solo en el paso 0
```

No hay assets, migraciones ni portada nueva.

Convenciones:

- `lib/games/tetris/*` no importa React ni declara estado a nivel de módulo.
- Listeners de `keydown` registrados en `window` dentro de `createTetrisGame` y retirados en `destroy()`.
- El motor ignora eventos con `target` en `input`, `textarea` o `select`.
- En fase `ready` solo responden `Enter` y `P`/`Escape`.
- Con el motor en pausa o en `gameover` solo responde `P`/`Escape`.
- La pausa la controla React. Al reanudar, `dt = 0`. `dt` máximo 0.05 s.
- `onStats` solo se emite si cambia `score`, `level` o `lines`. `onGameOver` una vez por partida.
- La caída automática acumula `dt * 1000` en milisegundos para conservar los valores de `game.js`.
- Puntuación final entera entre 0 y 10.000.000.

### Estados de UI

Sin estados nuevos. El modal "FIN DEL JUEGO" y el ranking usan los estados de SPEC 06.

---

## Plan de implementación

Antes del paso 0, leer en `node_modules/next/dist/docs/` la guía de Client Components y la de `ref` como prop en React 19 (ver `CLAUDE.md`). Aplicar `/frontend-design` en la revisión visual del canvas y del HUD.

0. Contrato común de motor y refactor de ROCAS. Verificación: `npx tsc --noEmit`, `npm run lint` y `npm run build` pasan. `/juegos/rocas/jugar` funciona igual que en SPEC 05, incluido el indicador `3x` y el guardado en Supabase.
   1. Crear `lib/games/types.ts` con los tipos del contrato.
   2. Adaptar `lib/games/asteroids/engine.ts`: `createAsteroidsGame` devuelve `EngineInstance` y emite `EngineStats`. `tripleShot` pasa a `extras` como `{ key: "triple", label: "Disparo", value: "3x 4.2s" }` solo mientras está activo. Se mantienen el redondeo a 1 decimal y la emisión solo al cambiar. `AsteroidsStats`, `AsteroidsCallbacks` y `AsteroidsGame` se eliminan.
   3. Crear `lib/games/registry.ts` con `asteroids`.
   4. Crear `components/games/engine-canvas.tsx` con el mismo funcionamiento que `asteroids-canvas.tsx` (`callbacksRef`, `useEffect` con `destroy()` en el cleanup, `useEffect` sobre `paused`, `useImperativeHandle` con `end` y `reset`). Borrar `components/games/asteroids-canvas.tsx`.
   5. `components/game-player.tsx`: `const engine = game.engine ? ENGINES[game.engine] : null`. `onStats` guarda `score`, `lives`, `level` y `extras`. El HUD pinta un `hud-stat` por cada extra (con la clase `triple` cuando `key === "triple"`). Vidas muestra `—` si `engine.hasLives` es `false`. `restart()` vacía `extras`. Render `<EngineCanvas engine={engine} … />`.
1. Crear `lib/games/tetris/constants.ts` y `entities.ts` con las constantes, colores, `PIECES` y las funciones puras. Verificación: `npx tsc --noEmit` y `npm run lint` pasan.
2. Crear `lib/games/tetris/engine.ts` con `createTetrisGame`: loop, fases, input, caída automática, soft y hard drop, rotación con wall kicks, líneas, nivel, velocidad y callbacks. Verificación: `npx tsc --noEmit` pasa.
3. Añadir el dibujo en `engine.ts`: rejilla, tablero, fantasma, pieza actual, panel lateral y pantalla de inicio. Verificación: `npx tsc --noEmit` y `npm run lint` pasan.
4. Añadir `"tetris"` a `GameEngine`, `engine: "tetris"` en `caida` (`lib/data.ts`) y la entrada `tetris` en `lib/games/registry.ts`. Verificación: `npm run build` pasa y `/juegos/caida/jugar` muestra la pantalla de inicio.
5. Probar en `/juegos/caida/jugar`: pantalla de inicio, controles, HUD, pausa, FIN, modal y guardado. Revisión visual con `/frontend-design`. Verificación: la fila aparece en `public.scores` con `execute_sql` y en `/salon?juego=caida`.
6. Revisión final: `npm run lint`, `npx tsc --noEmit` y `npm run build` sin errores. Jugar una partida completa y recorrer los criterios. Abrir `/juegos/rocas/jugar` y un juego simulado para confirmar que no cambian.

---

## Criterios de aceptación

- [ ] `npm run lint`, `npx tsc --noEmit` y `npm run build` terminan sin errores.
- [ ] `/juegos/caida/jugar` muestra un `<canvas width="800" height="600">` dentro de `.crt-screen`, escalado sin deformarse.
- [ ] Al cargar, el canvas muestra la pantalla de inicio con los controles y "PULSA ENTER PARA EMPEZAR". Ninguna pieza cae antes de pulsar `Enter`.
- [ ] Pulsar `Espacio` o las flechas en la pantalla de inicio no empieza la partida ni mueve piezas.
- [ ] `←` y `→` mueven la pieza una columna y no la dejan salir del tablero ni solaparse con bloques fijados.
- [ ] `↑` y `X` rotan la pieza en sentido horario. Pegada a una pared, la rotación se aplica si cabe desplazándola hasta 2 columnas.
- [ ] `↓` baja la pieza una fila y suma 1 punto. Si la pieza no puede bajar, se fija sin sumar puntos.
- [ ] `Espacio` deja caer la pieza hasta la posición del fantasma, suma 2 puntos por fila recorrida y la fija.
- [ ] La pieza fantasma se dibuja con opacidad 0.2 en la fila donde aterrizaría la pieza actual.
- [ ] Pueden aparecer las 8 piezas, incluida la tuerca gris (anillo 3×3 con el centro vacío).
- [ ] Limpiar 1, 2, 3 o 4 líneas a la vez suma 100, 300, 500 u 800 puntos multiplicados por el nivel actual.
- [ ] Al llegar a 10 líneas el nivel pasa a 2 y la caída automática pasa de 1000 ms a 910 ms por fila.
- [ ] El panel del canvas muestra `PUNTOS`, `LÍNEAS`, `NIVEL` y `SIGUIENTE` con los mismos valores que el HUD React. La pieza de `SIGUIENTE` es la que aparece al fijar la actual.
- [ ] El HUD React muestra puntuación, `—` en Vidas, nivel y `Líneas` con valores reales.
- [ ] Las piezas I, O, T y S usan cian, amarillo, magenta y verde del vault.
- [ ] PAUSA, `P` y `Escape` congelan el juego y muestran "EN PAUSA". Repetir la acción lo reanuda y la pieza no salta filas.
- [ ] Con el juego en pausa, flechas, `X` y `Espacio` no mueven la pieza.
- [ ] Cuando una pieza nueva colisiona al aparecer, se abre el modal "FIN DEL JUEGO" una sola vez con la puntuación real.
- [ ] FIN abre el mismo modal con la puntuación actual y detiene el juego.
- [ ] Escribir en el input del modal no afecta al juego, incluidos `Espacio`, `X` y las flechas.
- [ ] GUARDAR PUNTUACIÓN inserta una fila en `public.scores` con `game_id = 'caida'`, el nombre y la puntuación correctos.
- [ ] La puntuación guardada aparece en `/salon?juego=caida` y en `/juegos/caida` al recargar.
- [ ] JUGAR DE NUEVO deja el HUD en 0 puntos, `—` en Vidas, nivel 01 y 0 líneas, con el tablero vacío y la pantalla de inicio.
- [ ] Salir con SALIR o VOLVER AL VAULT no deja listeners ni `requestAnimationFrame` activos (en dev con Strict Mode tampoco hay dos loops).
- [ ] `/juegos/rocas/jugar` sigue funcionando igual, incluido el indicador `3x` en el HUD React.
- [ ] Los juegos sin `engine` siguen con la arena simulada.
- [ ] `components/games/asteroids-canvas.tsx` no existe.
- [ ] `components/game-player.tsx` no contiene código específico de `asteroids` ni de `tetris`.
- [ ] `public.games` contiene todos los `id` de `GAMES` en `lib/data.ts`.
- [ ] `lib/games/tetris/*` no importa React ni declara estado a nivel de módulo.
- [ ] La consola del navegador no muestra errores ni avisos de hidratación en `/juegos/caida/jugar`.

---

## Decisiones tomadas y descartadas

- **Sí:** reusar `caida`. Ya es PUZZLE, usa `cover-tetro` y su texto describe un Tetris. Sin migración.
- **No:** entrada nueva en `GAMES`. Duplicaría el juego en el catálogo.
- **Sí:** mantener `short` y `long` de `caida`. Ya describen el juego real.
- **Sí:** contrato común de motor en esta spec (paso 0). Es el segundo motor real y evita ramas por juego en el reproductor.
- **Sí:** motor en TypeScript sin globals que cumple el contrato común. El reproductor no conoce el juego.
- **No:** iframe con los archivos originales. Sin comunicación con el HUD ni con el modal.
- **No:** ramas por juego en `game-player.tsx`.
- **No:** overlay `GAME OVER` ni overlay `PAUSA` en el canvas. El modal y el overlay "EN PAUSA" del reproductor son los únicos avisos.
- **Sí:** puntuación en Supabase con `submitScore`, sin cambios en el leaderboard.
- **Sí:** portar la tuerca como octava pieza. Decisión del usuario: port fiel a `game.js`.
- **No:** reducir a las 7 piezas estándar.
- **Sí:** `Enter` empieza la partida. Decisión del usuario: `Espacio` es hard drop y empezar con él podría soltar la primera pieza.
- **Sí:** canvas 800×600 con el tablero 300×600 en `BOARD_X` y panel lateral en el canvas. Decisión del usuario. Encaja en el 4:3 de `.crt-screen` sin letterbox y aprovecha el ancho.
- **No:** cambiar `BLOCK` o la resolución para ocupar todo el ancho. Deformaría el tablero o cambiaría las constantes del original.
- **Sí:** panel del canvas y HUD React a la vez. Mismo patrón que ROCAS (SPEC 05).
- **Sí:** extra `Líneas` en el HUD React y `—` en Vidas (`hasLives: false`). Decisión del usuario.
- **Sí:** paleta neón del vault en las piezas, con tres neones extra para Z, J y L. Hacen falta 8 colores distinguibles.
- **No:** selector de tema claro/oscuro del original. El vault solo tiene tema oscuro en el reproductor.
- **No:** leer `--grid-line` con `getComputedStyle`. Los colores viven en `constants.ts`.
- **Sí:** limitar la puntuación a 10.000.000 con `Math.min`. Es el máximo de `public.scores` y de `submitScore`. En la práctica no se alcanza.
- **Sí:** repetición de teclado del sistema para mover y bajar. Es lo que hace `game.js`.
- **No:** 7-bag, hold, lock delay o SRS. No existen en el original.
- **Sí:** `entities.ts` con funciones puras en lugar de clases con `update(dt)`. El Tetris no tiene entidades con física.

---

## Riesgos

| Riesgo                                                         | Mitigación                                                                         |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Flechas y Espacio hacen scroll de la página                    | Fuera de alcance. Si molesta, spec corta con `preventDefault` solo en esas teclas. |
| Espacio reactiva el botón PAUSA o FIN con foco                 | Los botones hacen `blur()` tras el clic (ya existe).                               |
| Strict Mode monta el efecto dos veces                          | `destroy()` cancela el loop y quita listeners. Está en los criterios.              |
| `onStats` en cada frame provoca 60 renders por segundo         | Solo se emite cuando cambia `score`, `level` o `lines`.                            |
| `onGameOver` dos veces (FIN y tablero lleno en el mismo frame) | El motor marca la partida como terminada y emite una sola vez.                     |
| El refactor del paso 0 rompe ROCAS                             | El paso 0 se verifica y commitea solo antes de tocar el Tetris.                    |
| Al reanudar tras una pausa larga la pieza cae varias filas     | `dt = 0` en el primer frame tras reanudar y `dt` máximo 0.05 s.                    |
| La tuerca no tiene centro y la rotación es simétrica           | Comportamiento del original. Rotarla no cambia su forma.                           |
| `lib/data.ts` y `public.games` se desincronizan                | Se reusa `caida`, que ya existe. Criterio que compara ids.                         |

---

## Qué **no** está en esta spec

- Controles táctiles y móvil jugable.
- Selector de tema del original.
- Hold, 7-bag, SRS, lock delay, T-spins y combos.
- Sonido y animación de líneas.
- Auth, antitrampas, `best` y `plays` reales.
- Tests automatizados.

Cada uno, si se aborda, va en su propia spec.
