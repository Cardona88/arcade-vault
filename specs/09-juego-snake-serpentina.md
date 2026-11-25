# SPEC 09 — Juego real de Snake en `/juegos/serpentina/jugar`

> **Estado:** Implementado.
> **Depende de:** SPEC 05, SPEC 06, SPEC 07
> **Fecha:** 2026-11-22
> **Objetivo:** Crear desde cero el juego Snake en TypeScript y montarlo en el reproductor de SERPENTINA, conectado al HUD, a la pausa, al modal de puntuación y al leaderboard de Supabase.

---

## Por qué existe esta spec

SERPENTINA es el hueco ARCADE del catálogo con portada `cover-snake`. Hoy usa la arena simulada. Su ficha ya describe un Snake: una serpiente que crece al comer y muere al morderse.

No hay juego de referencia en `references/started-games/`. La única referencia es `references/source-assets/snake-assets/`. Contiene `fruits.png` (3790×442, 586 KB, tres filas de frutas) y `sprites.js` (atlas global `window.SPRITE_ATLAS` con 22 frutas de la fila pixel-art central). El juego se escribe desde cero. El atlas se porta a un módulo TypeScript sin globals.

El contrato común de motor ya existe (SPEC 07). Esta spec lo usa sin cambios. No hay paso 0.

---

## Alcance

**Dentro:**

- Motor Snake en TypeScript en `lib/games/snake/`: grilla 32×24, movimiento por ticks, cola de giros, crecimiento al comer, muerte por pared o por el propio cuerpo, niveles con velocidad creciente y puntuación.
- Sin variables globales ni listeners de módulo. Todo el estado vive en la instancia que devuelve `createSnakeGame()`.
- Frutas dibujadas con sprites de la fila pixel-art de `fruits.png`. En cada aparición se elige una de las 22 frutas al azar.
- Asset recortado: `public/games/snake/fruits.png` solo con la fila central (`y = 136–295`, 3790×160). Las coordenadas del atlas se ajustan a `y = 0`.
- Pantalla de inicio en el canvas: título `SERPENTINA`, controles y "PULSA ESPACIO PARA EMPEZAR". Se muestra cuando la imagen ha cargado. Antes muestra "CARGANDO…".
- Teclas: `←` `↑` `→` `↓` y `W` `A` `S` `D` para girar. `Espacio` empieza la partida. `P` y `Escape` alternan pausa.
- HUD React con puntuación, nivel y un extra `Longitud`. Vidas muestra `—` (`hasLives: false`).
- Sin HUD en el canvas. Sin overlay `GAME OVER` en el canvas.
- Chocar con una pared, morder el propio cuerpo, llenar la grilla o pulsar FIN abren el modal "FIN DEL JUEGO" con la puntuación real. GUARDAR PUNTUACIÓN la guarda en Supabase con `submitScore`.
- JUGAR DE NUEVO reinicia el motor y vuelve a la pantalla de inicio.
- Canvas con resolución interna fija 800×600, escalado por CSS a `.crt-screen`. Ya es 4:3.
- Paleta neón del vault en el canvas: serpiente en `--green`, cabeza en `--cyan`, grilla en `--ink-faint`, textos en `--ink`, `--cyan` y `--yellow`.
- `lib/data.ts`: `"snake"` en `GameEngine`, `engine: "snake"` en `serpentina` y textos `short`/`long` corregidos (frutas en lugar de "núcleos magenta").

**Fuera de alcance (para otras specs):**

- Paredes que se atraviesan (wrap-around).
- Vidas.
- Obstáculos internos por nivel.
- Frutas especiales, frutas con distinto valor y frutas que caducan.
- Sonido.
- Las filas superior (iconos suaves) e inferior (realistas) de `fruits.png`.
- Controles táctiles y soporte jugable en móvil.
- Pausa automática al cambiar de pestaña y bloqueo del scroll con `preventDefault`.
- Supabase Auth, antitrampas y rate limiting.
- `best` y `plays` reales.
- Tests automatizados.

---

## Modelo de datos

Sin cambios en la base de datos. `serpentina` ya existe en `public.games` (SPEC 06).

### TypeScript

```ts
// lib/data.ts (cambio)
export type GameEngine = "asteroids" | "tetris" | "arkanoid" | "snake";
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
snake: {
  create: createSnakeGame,
  width: 800,
  height: 600,
  label: "Juego SERPENTINA",
  hasLives: false,
},
```

Motor de Snake:

```ts
// lib/games/snake/entities.ts
export interface Cell {
  col: number; // 0–31
  row: number; // 0–23
}

export type Direction = "up" | "down" | "left" | "right";

export interface Fruit extends Cell {
  sprite: FruitName; // clave de FRUIT_SPRITES
}
```

```ts
// lib/games/snake/sprites.ts
export interface SpriteRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export type FruitName = "banana" | "orange" | /* … 22 claves de sprites.js */ "melon";
export const FRUIT_SPRITES: Readonly<Record<FruitName, SpriteRect>>;
export const FRUIT_NAMES: readonly FruitName[];
```

```ts
// lib/games/snake/engine.ts
export type SnakePhase = "loading" | "ready" | "playing" | "gameover";

export function createSnakeGame(
  canvas: HTMLCanvasElement,
  callbacks: EngineCallbacks,
): EngineInstance;
// extras emitidos: [{ key: "length", label: "Longitud", value: "<n>" }]
```

`entities.ts` contiene los tipos y funciones puras: avance de la cabeza según la dirección, comprobación de colisión con pared y cuerpo, y elección de una celda libre para la fruta. `sprites.ts` es una tabla de datos sin estado mutable.

La serpiente es un array `Cell[]` con la cabeza en el índice 0. En cada tick:

1. Se toma el siguiente giro de la cola de giros, si hay.
2. Se calcula la nueva cabeza.
3. Si la nueva cabeza sale de la grilla o pisa el cuerpo, la partida termina. La celda de la cola cuenta como libre si en ese tick no se come.
4. Se añade la nueva cabeza. Si coincide con la fruta, se suma la puntuación y se coloca otra fruta. Si no, se quita la cola.

Constantes iniciales y ajustables en la revisión visual:

| Constante            | Valor                                                                         |
| -------------------- | ----------------------------------------------------------------------------- |
| Canvas               | 800×600                                                                       |
| `CELL`               | 25 px                                                                         |
| `COLS` × `ROWS`      | 32 × 24 (768 celdas)                                                          |
| Serpiente inicial    | 3 celdas: cabeza en `(16, 12)`, cuerpo en `(15, 12)` y `(14, 12)`             |
| Dirección inicial    | `right`                                                                       |
| Primera fruta        | celda libre al azar al empezar la partida                                     |
| `BASE_TICK_MS`       | 150 ms por celda en nivel 1                                                   |
| `TICK_STEP_MS`       | −10 ms por nivel                                                              |
| `MIN_TICK_MS`        | 60 ms (desde el nivel 10)                                                     |
| Tick del nivel `n`   | `max(150 − 10 × (n − 1), 60)` ms                                              |
| `FRUITS_PER_LEVEL`   | 5. Nivel = `1 + floor(frutas comidas / 5)`                                    |
| Puntos por fruta     | `10 × nivel`, con el nivel antes de comer                                     |
| `MAX_TURN_QUEUE`     | 2 giros en cola                                                               |
| Giro inválido        | se ignora el giro opuesto a la última dirección de la cola y el giro repetido |
| Fin por grilla llena | si no queda celda libre para la fruta, la partida termina                     |
| `MAX_DT`             | 0.05 s (acumulador de ticks)                                                  |
| `MAX_SCORE`          | 10.000.000 (la puntuación se limita con `Math.min`)                           |
| Sprite de fruta      | se dibuja centrado en su celda, ajustado a 25×25 sin deformar                 |
| Asset                | `/games/snake/fruits.png`                                                     |

El tick usa un acumulador: `acc += dt × 1000`. Mientras `acc ≥ tick`, se avanza una celda y se resta `tick`. Con `dt` máximo 0.05 s, como mucho hay un tick por frame en el nivel 1 y uno en el nivel máximo (50 ms < 60 ms).

Sprites portados desde `sprites.js` con `y` ajustada al recorte (`sy = 0`, `sh = 160` en todas):

| Fruta        | `sx, sw`  | Fruta       | `sx, sw`  |
| ------------ | --------- | ----------- | --------- |
| `banana`     | 34, 110   | `pepper`    | 1906, 150 |
| `orange`     | 186, 150  | `kiwi`      | 2068, 170 |
| `grape`      | 378, 110  | `lemon`     | 2250, 140 |
| `garlic`     | 540, 130  | `peach`     | 2432, 130 |
| `eggplant`   | 712, 130  | `peanut`    | 2604, 130 |
| `strawberry` | 894, 110  | `apple`     | 2786, 110 |
| `cherry`     | 1066, 110 | `tomato`    | 2948, 130 |
| `carrot`     | 1228, 130 | `berries`   | 3110, 150 |
| `mushroom`   | 1400, 130 | `grapes2`   | 3302, 110 |
| `broccoli`   | 1582, 110 | `pineapple` | 3454, 150 |
| `watermelon` | 1734, 150 | `melon`     | 3637, 130 |

Colores del canvas (en `constants.ts`):

| Elemento                     | Color                                     |
| ---------------------------- | ----------------------------------------- |
| Fondo                        | `#000000`                                 |
| Líneas de la grilla          | `#4a4f70` (`--ink-faint`) a baja opacidad |
| Cuerpo de la serpiente       | `#00ff88` (`--green`)                     |
| Cabeza de la serpiente       | `#00f5ff` (`--cyan`)                      |
| Título de la pantalla inicio | `#00f5ff` (`--cyan`)                      |
| "PULSA ESPACIO PARA EMPEZAR" | `#f5ff00` (`--yellow`)                    |
| Texto de controles           | `#8a8fb5` (`--ink-dim`)                   |
| Texto de carga y error       | `#e6e9ff` (`--ink`)                       |
| Velo de la pantalla inicio   | `rgba(0, 0, 0, 0.6)`                      |

La pantalla de inicio se dibuja sobre la serpiente inicial y la grilla, sin fruta.

### Estructura de archivos

```
lib/
  data.ts                     # CAMBIA: GameEngine con "snake", engine y textos de serpentina
  games/
    types.ts                  # sin cambios
    registry.ts               # CAMBIA: entrada snake
    snake/
      constants.ts            # NUEVO: grilla, ticks, puntos, colores, ruta del asset
      entities.ts             # NUEVO: tipos y funciones puras de movimiento y colisión
      sprites.ts              # NUEVO: FRUIT_SPRITES y FRUIT_NAMES
      engine.ts               # NUEVO: createSnakeGame
components/
  games/engine-canvas.tsx     # sin cambios
  game-player.tsx             # sin cambios
public/
  games/snake/
    fruits.png                # NUEVO: fila pixel-art recortada de la referencia
```

No hay migraciones ni portada nueva.

Convenciones:

- `lib/games/snake/*` no importa React ni declara estado a nivel de módulo.
- `keydown` se registra en `window` dentro de `createSnakeGame` y se retira en `destroy()`.
- El motor ignora eventos de teclado con `target` en `input`, `textarea` o `select`.
- En fase `loading` solo responden `P`/`Escape`. En fase `ready` solo responden `Espacio` y `P`/`Escape`.
- Con el motor en pausa o en `gameover` solo responde `P`/`Escape`.
- Las teclas de dirección solo se encolan en fase `playing`.
- Las teclas se comparan por `event.key` sin distinguir mayúsculas (`w` y `W`).
- La pausa la controla React. Al reanudar, `dt = 0` y el acumulador de ticks se conserva. `dt` máximo 0.05 s.
- `onStats` solo se emite si cambia `score`, `level` o la longitud. `lives` siempre vale 0. `onGameOver` una vez por partida.
- `destroy()` quita `onload` y `onerror` de la imagen para que una carga tardía no toque una instancia destruida.
- Puntuación final entera entre 0 y 10.000.000.

### Estados de UI

Sin estados nuevos. El modal "FIN DEL JUEGO" y el ranking usan los estados de SPEC 06.

---

## Plan de implementación

Antes del paso 1, leer en `node_modules/next/dist/docs/` la guía de Client Components y la de `ref` como prop en React 19 (ver `CLAUDE.md`). Aplicar `/frontend-design` en la revisión visual del canvas y del HUD.

1. Recortar la fila central de `references/source-assets/snake-assets/fruits.png` (`y = 136`, alto 160, ancho completo) y guardarla en `public/games/snake/fruits.png`. Se puede usar `sips` de macOS o cualquier editor de imágenes. Verificación: el archivo mide 3790×160 y `npm run dev` lo sirve en `/games/snake/fruits.png` con estado 200.
2. Crear `lib/games/snake/constants.ts`, `sprites.ts` y `entities.ts` con las tablas de esta spec. Verificación: `npx tsc --noEmit` y `npm run lint` pasan.
3. Crear `lib/games/snake/engine.ts` con `createSnakeGame`: carga de la imagen, loop, fases, input, cola de giros, ticks, colisiones, frutas, niveles y callbacks. Verificación: `npx tsc --noEmit` pasa.
4. Añadir el dibujo en `engine.ts`: grilla, serpiente, fruta, pantalla de carga y pantalla de inicio. Verificación: `npx tsc --noEmit` y `npm run lint` pasan.
5. Añadir `"snake"` a `GameEngine`, `engine: "snake"` y los textos nuevos en `serpentina` (`lib/data.ts`), y la entrada `snake` en `lib/games/registry.ts`. Verificación: `npm run build` pasa y `/juegos/serpentina/jugar` muestra la pantalla de inicio.
6. Probar en `/juegos/serpentina/jugar`: pantalla de inicio, controles, frutas, niveles, HUD, pausa, FIN, modal y guardado. Revisión visual con `/frontend-design`. Verificación: la fila aparece en `public.scores` con `execute_sql` y en `/salon?juego=serpentina`.
7. Revisión final: `npm run lint`, `npx tsc --noEmit` y `npm run build` sin errores. Jugar una partida completa y recorrer los criterios. Abrir `/juegos/rocas/jugar`, `/juegos/caida/jugar`, `/juegos/bloque-buster/jugar` y un juego simulado para confirmar que no cambian.

---

## Criterios de aceptación

- [ ] `npm run lint`, `npx tsc --noEmit` y `npm run build` terminan sin errores.
- [ ] `public/games/snake/fruits.png` mide 3790×160 y solo contiene la fila pixel-art.
- [ ] `/juegos/serpentina/jugar` muestra un `<canvas width="800" height="600">` dentro de `.crt-screen`, escalado sin deformarse.
- [ ] Al cargar, el canvas muestra la pantalla de inicio con los controles y "PULSA ESPACIO PARA EMPEZAR". La serpiente no se mueve antes de pulsar `Espacio`.
- [ ] Pulsar flechas o `WASD` en la pantalla de inicio no cambia la dirección inicial.
- [ ] La partida empieza con una serpiente de 3 celdas en el centro, moviéndose a la derecha, y una fruta en una celda libre.
- [ ] Las flechas y `W` `A` `S` `D` giran la serpiente. El giro opuesto a la dirección actual se ignora.
- [ ] Dos giros rápidos en el mismo tick (por ejemplo `↑` y `←` yendo a la derecha) se aplican en ticks seguidos sin que la serpiente se muerda.
- [ ] Comer una fruta alarga la serpiente una celda y coloca otra fruta en una celda libre, nunca sobre la serpiente.
- [ ] Cada fruta se dibuja con un sprite de la fila pixel-art, centrado en su celda y sin deformar.
- [ ] Comer una fruta en el nivel `n` suma `10 × n` puntos y el HUD React lo refleja en el momento.
- [ ] Cada 5 frutas sube el nivel y la serpiente avanza más rápido. En el nivel 10 y siguientes avanza una celda cada 60 ms.
- [ ] Chocar con cualquier pared abre el modal "FIN DEL JUEGO" una sola vez con la puntuación real.
- [ ] Morder el propio cuerpo abre el modal "FIN DEL JUEGO" una sola vez con la puntuación real.
- [ ] Moverse a la celda que deja libre la cola en ese tick no termina la partida.
- [ ] El HUD React muestra puntuación, nivel y `Longitud` reales. Vidas muestra `—`.
- [ ] El canvas no dibuja HUD, overlay de pausa ni `GAME OVER`.
- [ ] PAUSA, `P` y `Escape` congelan el juego y muestran "EN PAUSA". Repetir la acción lo reanuda y la serpiente no salta celdas.
- [ ] Con el juego en pausa, las teclas de dirección no cambian la dirección.
- [ ] FIN abre el mismo modal con la puntuación actual y detiene el juego.
- [ ] Escribir en el input del modal no afecta al juego, incluidos `Espacio`, flechas y `WASD`.
- [ ] GUARDAR PUNTUACIÓN inserta una fila en `public.scores` con `game_id = 'serpentina'`, el nombre y la puntuación correctos.
- [ ] La puntuación guardada aparece en `/salon?juego=serpentina` y en `/juegos/serpentina` al recargar.
- [ ] JUGAR DE NUEVO deja el HUD en 0 puntos, nivel 01 y longitud 3, y vuelve a la pantalla de inicio.
- [ ] Salir con SALIR o VOLVER AL VAULT no deja listeners ni `requestAnimationFrame` activos (en dev con Strict Mode tampoco hay dos loops).
- [ ] `/juegos/rocas/jugar`, `/juegos/caida/jugar` y `/juegos/bloque-buster/jugar` siguen funcionando igual. Los juegos sin `engine` siguen con la arena simulada.
- [ ] `components/game-player.tsx` no contiene código específico de `snake`.
- [ ] `public.games` contiene todos los `id` de `GAMES` en `lib/data.ts`.
- [ ] `lib/games/snake/*` no importa React ni declara estado a nivel de módulo.
- [ ] La consola del navegador no muestra errores ni avisos de hidratación en `/juegos/serpentina/jugar`.

---

## Decisiones tomadas y descartadas

- **Sí:** reusar `serpentina`. Ya es ARCADE, usa `cover-snake` y su texto describe un Snake. Sin migración. Decisión del usuario.
- **No:** entrada nueva en `GAMES`. Duplicaría el juego en el catálogo.
- **Sí:** corregir `short` y `long` de `serpentina`. El texto actual habla de "núcleos magenta" y el juego usa frutas.
- **Sí:** motor en TypeScript sin globals que cumple el contrato común sin cambios. El reproductor no conoce el juego.
- **No:** ramas por juego en `game-player.tsx`.
- **Sí:** paredes que matan y sin vidas. Snake clásico. Decisión del usuario.
- **No:** wrap-around ni 3 vidas. Descartados por el usuario.
- **Sí:** `hasLives: false`. El HUD muestra `—` en Vidas, como CAÍDA.
- **Sí:** nivel cada 5 frutas, tick 10 ms más corto por nivel hasta 60 ms y `10 × nivel` puntos por fruta. Decisión del usuario. Premia sobrevivir a velocidad alta.
- **No:** obstáculos internos por nivel. Más diseño de niveles sin pedirlo.
- **Sí:** extra `Longitud` en el HUD React. Es el dato propio del juego.
- **No:** HUD en el canvas. El HUD React ya muestra todo y la grilla ocupa el canvas entero.
- **Sí:** recortar la fila pixel-art de `fruits.png`. Decisión del usuario. Baja el peso y la fila pixel-art encaja con la estética del vault.
- **No:** copiar el PNG entero. Dos de las tres filas no se usan.
- **No:** frutas vectoriales. Se pierde el asset de referencia.
- **Sí:** serpiente vectorial con colores neón del vault. El asset no trae sprites de serpiente.
- **Sí:** fruta al azar entre las 22 en cada aparición. Solo cambia el aspecto, no el valor.
- **Sí:** grilla 32×24 con celdas de 25 px. Llena el canvas 800×600 sin letterbox.
- **Sí:** cola de giros de 2. Evita perder giros rápidos sin permitir que la serpiente se muerda por girar dos veces en un tick.
- **Sí:** `Espacio` empieza la partida. No es un control del juego.
- **Sí:** grilla llena termina la partida. Sin celda libre no se puede colocar fruta. Es casi imposible en la práctica.
- **Sí:** limitar la puntuación a 10.000.000 con `Math.min`. El máximo real es 589.050 puntos con la grilla llena (765 frutas).
- **Sí:** puntuación en Supabase con `submitScore`, sin cambios en el leaderboard.

---

## Riesgos

| Riesgo                                                    | Mitigación                                                                                       |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Flechas y Espacio hacen scroll de la página               | Fuera de alcance. Si molesta, spec corta con `preventDefault` solo en esas teclas.               |
| Espacio reactiva el botón PAUSA o FIN con foco            | Los botones hacen `blur()` tras el clic (ya existe).                                             |
| Strict Mode monta el efecto dos veces                     | `destroy()` cancela el loop, quita listeners y los handlers de la imagen. Está en los criterios. |
| `onStats` en cada frame provoca 60 renders por segundo    | Solo se emite cuando cambia `score`, `level` o la longitud.                                      |
| `onGameOver` dos veces (FIN y choque en el mismo frame)   | El motor marca la partida como terminada y emite una sola vez.                                   |
| Giros rápidos hacen que la serpiente se muerda en un tick | Cola de giros de 2 y validación contra la última dirección de la cola.                           |
| Al reanudar la serpiente salta varias celdas              | `dt = 0` al reanudar y `dt` máximo 0.05 s.                                                       |
| La imagen no carga (ruta mal copiada)                     | La pantalla de carga muestra "ERROR AL CARGAR SPRITES" y `Espacio` no empieza la partida.        |
| El recorte no coincide con la fila pixel-art              | Criterio que comprueba 3790×160 y revisión visual de las 22 frutas.                              |
| Sprites de 110–170 px escalados a 25 px se ven borrosos   | `imageSmoothingEnabled = false` al dibujar las frutas.                                           |
| `lib/data.ts` y `public.games` se desincronizan           | Se reusa `serpentina`, que ya existe. Criterio que compara ids.                                  |

---

## Qué **no** está en esta spec

- Wrap-around, vidas y obstáculos internos.
- Frutas especiales o con distinto valor.
- Sonido.
- Filas suave y realista de `fruits.png`.
- Controles táctiles y móvil jugable.
- Auth, antitrampas, `best` y `plays` reales.
- Tests automatizados.

Cada uno, si se aborda, va en su propia spec.
