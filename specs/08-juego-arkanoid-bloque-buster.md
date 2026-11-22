# SPEC 08 — Juego real de Arkanoid en `/juegos/bloque-buster/jugar`

> **Estado:** Implementado
> **Depende de:** SPEC 05, SPEC 06, SPEC 07
> **Fecha:** 2026-11-22
> **Objetivo:** Portar a TypeScript el juego de `references/started-games/04-arkanoid/` y montarlo en el reproductor de BLOQUE BUSTER, conectado al HUD, a la pausa, al modal de puntuación y al leaderboard de Supabase.

---

## Por qué existe esta spec

BLOQUE BUSTER es el hueco ARCADE del catálogo con portada `cover-bricks`. Hoy usa la arena simulada. Su ficha ya describe un Arkanoid: paleta, pelota y muros de bloques que cambian de patrón en cada nivel.

La referencia es un Arkanoid en `game.js`, `levels.js` y `assets/spritesheet.js`. Usa variables globales, listeners en `document` y en el canvas a nivel de módulo, `new Audio()` al cargar el script y un spritesheet con estado global (`ssImg`, `ssLoaded`). También dibuja overlays de pausa, `GAME OVER` y victoria en el canvas. Todo eso se limpia en el port.

El contrato común de motor ya existe (SPEC 07). Esta spec lo usa sin cambios. No hay paso 0.

---

## Alcance

**Dentro:**

- Port de `game.js`, `levels.js` y `assets/spritesheet.js` a TypeScript en `lib/games/arkanoid/`: paleta, pelota, rebotes en paredes y paleta, colisión con bloques, 3 vidas, 5 niveles con velocidad creciente, puntuación y explosiones de 4 frames.
- Sin variables globales ni listeners de módulo. Todo el estado vive en la instancia que devuelve `createArkanoidGame()`.
- Assets copiados sin cambios a `public/games/arkanoid/`: spritesheet y dos sonidos. Se cargan dentro de `createArkanoidGame`.
- Pantalla de inicio en el canvas: título `BLOQUE BUSTER`, controles y "PULSA ESPACIO PARA EMPEZAR". Se muestra cuando el spritesheet ha cargado. Antes muestra "CARGANDO…".
- Controles: ratón sobre el canvas o `←` `→` para mover la paleta. `Espacio` empieza la partida. `P` y `Escape` alternan pausa.
- Saque automático, como el original: la pelota sale sola desde la paleta al cargar un nivel y al perder una vida.
- Sonido `ball-bounce.mp3` al rebotar en paredes y paleta. Sonido `break-sound.mp3` al romper un bloque.
- HUD React con puntuación, vidas y nivel reales. Sin extras.
- HUD en el canvas del original (puntos a la izquierda, nivel en el centro, vidas como pelotas a la derecha), traducido y con la paleta del vault. Conviven el HUD del canvas y el HUD React, como en ROCAS.
- Sin overlay `GAME OVER`, sin overlay de victoria y sin overlay de pausa en el canvas.
- Perder la última vida, completar el nivel 5 o pulsar FIN abren el modal "FIN DEL JUEGO" con la puntuación real. GUARDAR PUNTUACIÓN la guarda en Supabase con `submitScore`.
- JUGAR DE NUEVO reinicia el motor y vuelve a la pantalla de inicio.
- Canvas con resolución interna fija 800×600, escalado por CSS a `.crt-screen`. Es el tamaño del original y ya es 4:3.
- `lib/data.ts`: `"arkanoid"` en `GameEngine` y `engine: "arkanoid"` en `bloque-buster`.

**Fuera de alcance (para otras specs):**

- Selector de nivel en el overlay de pausa del original. La pausa la controla React y el overlay "EN PAUSA" del reproductor no tiene botones de nivel.
- Ciclo infinito de niveles. Completar el nivel 5 termina la partida.
- Saque manual con la pelota pegada a la paleta.
- Ángulo de rebote según el punto de impacto en la paleta. No existe en `game.js`.
- Power-ups, bloques de varios golpes y bloques indestructibles. No existen en el original.
- Control de volumen o silencio.
- Controles táctiles y soporte jugable en móvil.
- Pausa automática al cambiar de pestaña y bloqueo del scroll con `preventDefault`.
- Supabase Auth, antitrampas y rate limiting.
- `best` y `plays` reales.
- Tests automatizados.

---

## Modelo de datos

Sin cambios en la base de datos. `bloque-buster` ya existe en `public.games` (SPEC 06).

### TypeScript

```ts
// lib/data.ts (cambio)
export type GameEngine = "asteroids" | "tetris" | "arkanoid";
```

Contrato común (ya existe en `lib/games/types.ts`, sin cambios):

```ts
export interface EngineStatExtra {
  key: string;
  label: string;
  value: string;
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
  width: number;
  height: number;
  label: string;
  hasLives: boolean;
}
```

```ts
// lib/games/registry.ts (entrada nueva)
arkanoid: {
  create: createArkanoidGame,
  width: 800,
  height: 600,
  label: "Juego BLOQUE BUSTER",
  hasLives: true,
},
```

Motor de Arkanoid:

```ts
// lib/games/arkanoid/entities.ts
export type BlockColor = "gray" | "red" | "yellow" | "cyan" | "magenta" | "hotpink" | "green";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Ball extends Rect {
  vx: number; // px/s
  vy: number; // px/s
}

export interface Block extends Rect {
  color: BlockColor;
  alive: boolean;
}

export interface Explosion extends Rect {
  color: BlockColor;
  elapsed: number; // ms
}
```

```ts
// lib/games/arkanoid/levels.ts
export interface LevelBlock {
  col: number; // 0–9
  row: number; // 0–5
  color: BlockColor;
}

export interface Level {
  speed: number; // multiplicador sobre BASE_BALL_VX/VY
  blocks: LevelBlock[];
}

export const LEVELS: readonly Level[]; // 5 niveles, generados igual que levels.js
```

```ts
// lib/games/arkanoid/sprites.ts
export interface SpriteRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}
// SPRITES.paddle, SPRITES.ball, SPRITES.blocks[color]
// EXPLOSION_FRAMES[color]: 4 SpriteRect
```

```ts
// lib/games/arkanoid/engine.ts
export type ArkanoidPhase = "loading" | "ready" | "playing" | "gameover";

export function createArkanoidGame(
  canvas: HTMLCanvasElement,
  callbacks: EngineCallbacks,
): EngineInstance;
// extras emitidos: ninguno
```

`entities.ts` contiene los tipos y funciones puras: `collideAABB(ball, rect)` y la construcción de bloques de un nivel. La paleta y la pelota no tienen clases con `update(dt)`. El motor las actualiza en su `update`, como `game.js`.

`levels.ts` y `sprites.ts` son datos puros sin estado mutable.

Constantes portadas sin cambios desde la referencia:

| Constante             | Valor                                                                                             |
| --------------------- | ------------------------------------------------------------------------------------------------- |
| Canvas                | 800×600                                                                                           |
| `PADDLE_SPEED`        | 400 px/s (teclado)                                                                                |
| Paleta                | `y = 560`, `w = 81`, `h = 14`. Empieza centrada: `x = (800 - 81) / 2`                             |
| Pelota                | `w = 16`, `h = 16`                                                                                |
| `BASE_BALL_VX`        | 200 px/s                                                                                          |
| `BASE_BALL_VY`        | -300 px/s                                                                                         |
| Saque                 | pelota centrada sobre la paleta (`y = 560 - 16`), `vx = 200 × speed`, `vy = -300 × speed`         |
| `BLOCK_COLS` × `ROWS` | 10 × 6                                                                                            |
| `BLOCK_W` × `BLOCK_H` | 64 × 24 px                                                                                        |
| `BLOCKS_ORIGIN_X`     | `(800 - 10 × 64) / 2` = 80                                                                        |
| `BLOCKS_ORIGIN_Y`     | 80                                                                                                |
| Vidas iniciales       | 3                                                                                                 |
| Puntos por bloque     | 10                                                                                                |
| Velocidad por nivel   | 1.00, 1.10, 1.21, 1.33, 1.46                                                                      |
| `EXPLOSION_DURATION`  | 150 ms, 4 frames. Frame = `min(floor(elapsed / 150 × 4), 3)`                                      |
| Rebote en paleta      | si `vy > 0`, hay solape horizontal y el borde inferior de la pelota está entre `y` y `y + h + 8`  |
| Rebote en bloque      | invierte `vy`. Solo un bloque por frame                                                           |
| Pelota perdida        | `ball.y > 600`: resta una vida. Si quedan vidas, nuevo saque. Si no, fin                          |
| Ratón                 | `paddle.x = clamp(mouseX - w / 2, 0, 800 - w)`, con `mouseX` escalado por `getBoundingClientRect` |

Niveles portados sin cambios desde `levels.js`:

| Nivel | Patrón                                                                                  | Colores por fila o zona                              | Bloques |
| ----- | --------------------------------------------------------------------------------------- | ---------------------------------------------------- | ------- |
| 1     | Parrilla completa 10×6                                                                  | red, yellow, cyan, magenta, hotpink, green           | 60      |
| 2     | Pirámide: columnas `[4–5, 3–6, 2–7, 1–8, 0–9, 0–9]`                                     | gray, cyan, hotpink, yellow, magenta, green          | 40      |
| 3     | Ajedrez: `(col + row) % 2 === 0`                                                        | yellow en filas 0–2, magenta en filas 3–5            | 30      |
| 4     | Huecos por fila: `[2,5,8]`, `[0,4,7,9]`, `[1,3,6]`, `[2,5,8,9]`, `[0,4,7]`, `[1,3,6,9]` | cyan, magenta, green, yellow, hotpink, red           | 39      |
| 5     | Marco (`col 0/9`, `row 0/5`) más cruz (`col 4`, `row 2`)                                | cyan en el marco, hotpink en la cruz fuera del marco | 39      |

Total: 208 bloques. Puntuación máxima posible: 2.080 puntos.

Sprites portados sin cambios desde `assets/spritesheet.js` (coordenadas en `spritesheet-breakout.png`, 559×337):

| Sprite            | `sx, sy, sw, sh`                                                                 |
| ----------------- | -------------------------------------------------------------------------------- |
| `paddle`          | 32, 112, 162, 14 (se dibuja a 81×14)                                             |
| `ball`            | 32, 32, 16, 16                                                                   |
| `block_gray`      | 32, 288, 32, 16                                                                  |
| `block_red`       | 32, 176, 32, 16                                                                  |
| `block_cyan`      | 32, 192, 32, 16                                                                  |
| `block_green`     | 32, 208, 32, 16                                                                  |
| `block_magenta`   | 32, 224, 32, 16                                                                  |
| `block_yellow`    | 32, 240, 32, 16                                                                  |
| `block_hotpink`   | 32, 256, 32, 16                                                                  |
| Explosión `color` | 4 frames de 32×16 en `sx = 256, 288, 320, 352`, con la `sy` del bloque del color |
| Explosión `gray`  | usa los frames de `red` (`sy = 176`), igual que el original                      |

Constantes nuevas del port (iniciales y ajustables en la revisión visual):

| Constante   | Valor                                                                                                                          |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `MAX_DT`    | 0.05 s                                                                                                                         |
| `MAX_SCORE` | 10.000.000 (la puntuación se limita con `Math.min`)                                                                            |
| Assets      | `/games/arkanoid/spritesheet-breakout.png`, `/games/arkanoid/sounds/ball-bounce.mp3`, `/games/arkanoid/sounds/break-sound.mp3` |

Colores del canvas (en `constants.ts`). Bloques, paleta y pelota usan los sprites.

| Elemento                     | Color                   |
| ---------------------------- | ----------------------- |
| Fondo                        | `#000000`               |
| Texto del HUD del canvas     | `#e6e9ff` (`--ink`)     |
| Título de la pantalla inicio | `#00f5ff` (`--cyan`)    |
| "PULSA ESPACIO PARA EMPEZAR" | `#f5ff00` (`--yellow`)  |
| Texto de controles           | `#8a8fb5` (`--ink-dim`) |
| Velo de la pantalla inicio   | `rgba(0, 0, 0, 0.6)`    |

### Estructura de archivos

```
lib/
  data.ts                     # CAMBIA: GameEngine con "arkanoid", engine en bloque-buster
  games/
    types.ts                  # sin cambios
    registry.ts               # CAMBIA: entrada arkanoid
    arkanoid/
      constants.ts            # NUEVO: dimensiones, física, puntos, colores, rutas de assets
      entities.ts             # NUEVO: tipos, collideAABB, construcción de bloques
      levels.ts               # NUEVO: LEVELS
      sprites.ts              # NUEVO: SPRITES y EXPLOSION_FRAMES
      engine.ts               # NUEVO: createArkanoidGame
components/
  games/engine-canvas.tsx     # sin cambios
  game-player.tsx             # sin cambios
public/
  games/arkanoid/
    spritesheet-breakout.png  # NUEVO: copia de la referencia
    sounds/
      ball-bounce.mp3         # NUEVO: copia de la referencia
      break-sound.mp3         # NUEVO: copia de la referencia
```

No hay migraciones ni portada nueva.

Convenciones:

- `lib/games/arkanoid/*` no importa React ni declara estado a nivel de módulo.
- `keydown` y `keyup` se registran en `window`. `mousemove` se registra en el canvas. Todos dentro de `createArkanoidGame` y retirados en `destroy()`.
- El motor ignora eventos de teclado con `target` en `input`, `textarea` o `select`.
- En fase `loading` solo responden `P`/`Escape`. En fase `ready` solo responden `Espacio` y `P`/`Escape`.
- Con el motor en pausa o en `gameover` solo responde `P`/`Escape`. El ratón no mueve la paleta.
- El ratón y las flechas solo mueven la paleta en fase `playing`.
- La pausa la controla React. Al reanudar, `dt = 0`. `dt` máximo 0.05 s.
- `onStats` solo se emite si cambia `score`, `lives` o `level`. `onGameOver` una vez por partida.
- Los sonidos se reproducen con `cloneNode()` sobre dos `HTMLAudioElement` creados en `createArkanoidGame`. El `play()` captura su promesa rechazada sin error en consola.
- Romper un bloque reproduce solo `break-sound.mp3`, no `ball-bounce.mp3`.
- El spritesheet se dibuja directamente desde el `HTMLImageElement`, sin canvas intermedio.
- `destroy()` quita `onload` y `onerror` de la imagen para que una carga tardía no toque una instancia destruida.
- Puntuación final entera entre 0 y 10.000.000.

### Estados de UI

Sin estados nuevos. El modal "FIN DEL JUEGO" y el ranking usan los estados de SPEC 06.

---

## Plan de implementación

Antes del paso 1, leer en `node_modules/next/dist/docs/` la guía de Client Components y la de `ref` como prop en React 19 (ver `CLAUDE.md`). Aplicar `/frontend-design` en la revisión visual del canvas y del HUD.

1. Copiar `spritesheet-breakout.png`, `sounds/ball-bounce.mp3` y `sounds/break-sound.mp3` de `references/started-games/04-arkanoid/assets/` a `public/games/arkanoid/`. Verificación: `npm run dev` sirve `/games/arkanoid/spritesheet-breakout.png` con estado 200.
2. Crear `lib/games/arkanoid/constants.ts`, `entities.ts`, `levels.ts` y `sprites.ts` con las tablas de esta spec. Verificación: `npx tsc --noEmit` y `npm run lint` pasan.
3. Crear `lib/games/arkanoid/engine.ts` con `createArkanoidGame`: carga de assets, loop, fases, input de teclado y ratón, física, colisiones, vidas, niveles, sonidos y callbacks. Verificación: `npx tsc --noEmit` pasa.
4. Añadir el dibujo en `engine.ts`: bloques, explosiones, paleta, pelota, HUD del canvas, pantalla de carga y pantalla de inicio. Verificación: `npx tsc --noEmit` y `npm run lint` pasan.
5. Añadir `"arkanoid"` a `GameEngine`, `engine: "arkanoid"` en `bloque-buster` (`lib/data.ts`) y la entrada `arkanoid` en `lib/games/registry.ts`. Verificación: `npm run build` pasa y `/juegos/bloque-buster/jugar` muestra la pantalla de inicio.
6. Probar en `/juegos/bloque-buster/jugar`: pantalla de inicio, ratón, flechas, sonidos, niveles, HUD, pausa, FIN, modal y guardado. Revisión visual con `/frontend-design`. Verificación: la fila aparece en `public.scores` con `execute_sql` y en `/salon?juego=bloque-buster`.
7. Revisión final: `npm run lint`, `npx tsc --noEmit` y `npm run build` sin errores. Jugar una partida completa y recorrer los criterios. Abrir `/juegos/rocas/jugar`, `/juegos/caida/jugar` y un juego simulado para confirmar que no cambian.

---

## Criterios de aceptación

- [ ] `npm run lint`, `npx tsc --noEmit` y `npm run build` terminan sin errores.
- [ ] `/juegos/bloque-buster/jugar` muestra un `<canvas width="800" height="600">` dentro de `.crt-screen`, escalado sin deformarse.
- [ ] Al cargar, el canvas muestra la pantalla de inicio con los controles y "PULSA ESPACIO PARA EMPEZAR". La pelota no se mueve antes de pulsar `Espacio`.
- [ ] Mover el ratón o pulsar las flechas en la pantalla de inicio no mueve la paleta.
- [ ] Con el ratón sobre el canvas, la paleta sigue al cursor centrada en él, también con el canvas escalado.
- [ ] `←` y `→` mueven la paleta a 400 px/s. La paleta no sale del canvas.
- [ ] La pelota rebota en las paredes izquierda, derecha y superior, y en la paleta. Cada rebote suena `ball-bounce.mp3`.
- [ ] Romper un bloque suma 10 puntos, suena `break-sound.mp3` (sin `ball-bounce.mp3`) y muestra la explosión de 4 frames de su color.
- [ ] Dos sonidos seguidos se oyen los dos sin cortarse.
- [ ] El HUD React refleja cada bloque roto en el momento.
- [ ] El nivel 1 muestra la parrilla completa 10×6 con 60 bloques.
- [ ] Romper todos los bloques del nivel 1 carga el nivel 2 (pirámide) sin pausa y la pelota sale de nuevo desde la paleta.
- [ ] Los niveles 3, 4 y 5 muestran ajedrez, filas con huecos y marco con cruz, con los bloques de la tabla.
- [ ] La pelota del nivel 5 va un 46 % más rápida que la del nivel 1.
- [ ] La puntuación se acumula entre niveles.
- [ ] Perder la pelota por abajo resta una vida y la pelota sale de nuevo desde la paleta.
- [ ] El HUD React muestra puntuación, vidas (empieza en 3) y nivel reales. No muestra extras.
- [ ] El HUD del canvas muestra los mismos puntos, nivel y vidas que el HUD React.
- [ ] PAUSA, `P` y `Escape` congelan el juego y muestran "EN PAUSA". Repetir la acción lo reanuda y la pelota no salta.
- [ ] Con el juego en pausa, el ratón y las flechas no mueven la paleta.
- [ ] El canvas no dibuja overlay de pausa, `GAME OVER` ni "¡Completaste el juego!".
- [ ] Perder la tercera vida abre el modal "FIN DEL JUEGO" una sola vez con la puntuación real.
- [ ] Romper el último bloque del nivel 5 abre el modal "FIN DEL JUEGO" una sola vez con la puntuación real.
- [ ] FIN abre el mismo modal con la puntuación actual y detiene el juego.
- [ ] Escribir en el input del modal no afecta al juego, incluidos `Espacio` y las flechas.
- [ ] GUARDAR PUNTUACIÓN inserta una fila en `public.scores` con `game_id = 'bloque-buster'`, el nombre y la puntuación correctos.
- [ ] La puntuación guardada aparece en `/salon?juego=bloque-buster` y en `/juegos/bloque-buster` al recargar.
- [ ] JUGAR DE NUEVO deja el HUD en 0 puntos, 3 vidas y nivel 01, con el nivel 1 completo y la pantalla de inicio.
- [ ] Salir con SALIR o VOLVER AL VAULT no deja listeners ni `requestAnimationFrame` activos (en dev con Strict Mode tampoco hay dos loops).
- [ ] `/juegos/rocas/jugar` y `/juegos/caida/jugar` siguen funcionando igual. Los juegos sin `engine` siguen con la arena simulada.
- [ ] `components/game-player.tsx` no contiene código específico de `arkanoid`.
- [ ] `public.games` contiene todos los `id` de `GAMES` en `lib/data.ts`.
- [ ] `lib/games/arkanoid/*` no importa React ni declara estado a nivel de módulo.
- [ ] La consola del navegador no muestra errores ni avisos de hidratación en `/juegos/bloque-buster/jugar`.

---

## Decisiones tomadas y descartadas

- **Sí:** reusar `bloque-buster`. Ya es ARCADE, usa `cover-bricks` y su texto describe un Arkanoid. Sin migración. Decisión del usuario.
- **No:** entrada nueva en `GAMES`. Duplicaría el juego en el catálogo.
- **Sí:** mantener `short` y `long` de `bloque-buster`. Ya describen paleta, pelota y patrones por nivel.
- **Sí:** motor en TypeScript sin globals que cumple el contrato común sin cambios. El reproductor no conoce el juego.
- **No:** iframe con los archivos originales. Sin comunicación con el HUD ni con el modal.
- **No:** ramas por juego en `game-player.tsx`.
- **Sí:** spritesheet y sonidos del original en `public/games/arkanoid/`. Decisión del usuario: port fiel.
- **No:** redibujar bloques, paleta y pelota con vectores neón. Perdería el aspecto del original y la explosión por frames.
- **Sí:** completar el nivel 5 termina la partida y abre el modal. Decisión del usuario. Es el estado `win` del original.
- **No:** ciclo infinito de niveles. Cambiaría el diseño del original.
- **Sí:** saque automático. Decisión del usuario. Es lo que hace `game.js`.
- **Sí:** `Espacio` empieza la partida. No es un control del juego.
- **No:** selector de nivel en la pausa. La pausa la controla React y permitiría saltar niveles para inflar la puntuación.
- **No:** overlays de pausa, `GAME OVER` y victoria en el canvas. El modal y el overlay "EN PAUSA" del reproductor son los únicos avisos.
- **Sí:** HUD del canvas y HUD React a la vez. Mismo patrón que ROCAS (SPEC 05).
- **Sí:** `hasLives: true` y sin extras en el HUD React. Vidas y nivel cubren todo lo que muestra el original.
- **Sí:** paleta del vault solo en textos y fondo. Bloques, paleta y pelota mantienen los colores del spritesheet, que ya son neón.
- **Sí:** limitar la puntuación a 10.000.000 con `Math.min`. Es el máximo de `public.scores` y de `submitScore`. El máximo real es 2.080.
- **Sí:** `levels.ts` y `sprites.ts` separados de `constants.ts`. Son tablas de datos largas y así siguen la estructura de la referencia.
- **Sí:** dibujar desde el `HTMLImageElement` sin el canvas intermedio de `spritesheet.js`. El canvas intermedio no aporta nada en este uso.
- **Sí:** la explosión de los bloques `gray` usa los frames de `red`. Es lo que hace el original. Solo afecta a la fila 0 del nivel 2.
- **Sí:** física y colisiones tal cual (`vy` invertida en bloques, sin ángulo por impacto en la paleta). Port fiel.

---

## Riesgos

| Riesgo                                                                | Mitigación                                                                                       |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Flechas y Espacio hacen scroll de la página                           | Fuera de alcance. Si molesta, spec corta con `preventDefault` solo en esas teclas.               |
| Espacio reactiva el botón PAUSA o FIN con foco                        | Los botones hacen `blur()` tras el clic (ya existe).                                             |
| Strict Mode monta el efecto dos veces                                 | `destroy()` cancela el loop, quita listeners y los handlers de la imagen. Está en los criterios. |
| `onStats` en cada frame provoca 60 renders por segundo                | Solo se emite cuando cambia `score`, `lives` o `level`.                                          |
| `onGameOver` dos veces (FIN, última vida y último bloque en un frame) | El motor marca la partida como terminada y emite una sola vez.                                   |
| El navegador bloquea el audio antes de una interacción                | El primer sonido llega tras pulsar `Espacio`. La promesa rechazada de `play()` se captura.       |
| El spritesheet no carga (ruta mal copiada)                            | La pantalla de carga muestra "ERROR AL CARGAR SPRITES" y `Espacio` no empieza la partida.        |
| La pelota atraviesa bloques con `dt` alto                             | `dt` máximo 0.05 s: a la velocidad del nivel 5 avanza unos 22 px por frame, menos que `BLOCK_H`. |
| La pelota queda dentro de un bloque y rebota dos veces                | Comportamiento del original. Se porta igual. Si molesta, spec aparte de colisiones.              |
| El ratón fuera del canvas no mueve la paleta                          | Igual que el original. Las flechas siguen funcionando.                                           |
| `lib/data.ts` y `public.games` se desincronizan                       | Se reusa `bloque-buster`, que ya existe. Criterio que compara ids.                               |

---

## Qué **no** está en esta spec

- Selector de nivel en la pausa.
- Ciclo infinito de niveles y saque manual.
- Ángulo de rebote por impacto, power-ups y bloques especiales.
- Control de volumen.
- Controles táctiles y móvil jugable.
- Auth, antitrampas, `best` y `plays` reales.
- Tests automatizados.

Cada uno, si se aborda, va en su propia spec.
