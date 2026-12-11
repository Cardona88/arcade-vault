# SPEC GJ-01 — CHISPA: núcleo jugable en `/juegos/chispa/jugar`

> **Estado:** Implementado
> **Depende de:** SPEC 05, SPEC 06, SPEC 07
> **Fecha:** 2026-11-28
> **Tema:** Frogger: Cruza la carretera y el río sin convertirte en papilla.
> **Objetivo:** Crear desde cero el juego CHISPA (cruzar una autopista y un canal de plasma saltando por una cuadrícula hasta 5 nodos) y montarlo en el reproductor, conectado al HUD, a la pausa, al modal de puntuación y al leaderboard de Supabase.

---

## Por qué existe esta spec

El catálogo no tiene un juego de cruce de carriles con motor real. CHISPA es un ARCADE nuevo con un protagonista y una ambientación propios: una chispa de energía que recarga los nodos de una ciudad neón. Su giro es el APAGÓN, una barra de energía que congela el tráfico y las placas del canal durante unos segundos.

El contrato común de motor ya existe (SPEC 07). Esta spec lo usa sin cambios. No hay paso 0.

Esta spec entrega un juego jugable de principio a fin con gráficos vectoriales simples, un solo trazado de carriles y dificultad por velocidad. Los circuitos distintos, sprites cuidados y sonido llegan en SPEC GJ-02. Las mecánicas extra y los efectos llegan en SPEC GJ-03.

---

## Alcance

**Dentro:**

- Motor en TypeScript en `lib/games/chispa/`: cuadrícula 16×12 de celdas de 50 px, salto por celda, carriles de carretera y de canal, nodos de meta, vidas, temporizador por cruce, APAGÓN y niveles por velocidad.
- Sin variables globales ni listeners de módulo. Todo el estado vive en la instancia que devuelve `createChispaGame()`.
- Carretera (filas 6–10): contacto con un vehículo mata a la chispa.
- Canal (filas 1–4): la chispa debe estar sobre una placa. La placa la arrastra. Caer entre placas o salir por un lado del canvas la mata.
- Meta (fila 0): 5 nodos. Saltar a un nodo apagado lo enciende y reinicia el cruce. Con los 5 encendidos sube el nivel.
- Temporizador de 30 s por cruce. Agotarlo cuesta una vida.
- APAGÓN: barra de 0 a 100 que se carga al avanzar. `Espacio` con la barra llena congela vehículos y placas durante 2,5 s.
- 3 vidas. Con 0 vidas la partida termina.
- Pantalla de inicio en el canvas: título `CHISPA`, controles y "PULSA ESPACIO PARA EMPEZAR". Los gráficos son vectoriales (no hay imágenes), así que no hay fase de carga.
- Teclas: `←` `↑` `→` `↓` y `W` `A` `S` `D` para saltar. `Espacio` empieza la partida y, durante la partida, lanza el APAGÓN. `P` y `Escape` alternan pausa.
- HUD React con puntuación, vidas, nivel y tres extras: `Tiempo`, `Nodos` y `Apagón`.
- Sin HUD en el canvas. Sin overlay `GAME OVER` en el canvas.
- Perder la última vida o pulsar FIN abre el modal "FIN DEL JUEGO" con la puntuación real. GUARDAR PUNTUACIÓN la guarda con `submitScore`.
- JUGAR DE NUEVO reinicia el motor y vuelve a la pantalla de inicio.
- Canvas con resolución interna fija 800×600, escalado por CSS a `.crt-screen`. Ya es 4:3.
- Paleta neón del vault en el canvas.
- `lib/data.ts`: `"chispa"` en `GameEngine` y entrada nueva `chispa` en `GAMES`.
- Migración `add_game_chispa` y clase `cover-chispa` en `app/globals.css`.

**Fuera de alcance (para otras specs):**

- Circuitos distintos por nivel (SPEC GJ-02). Aquí todos los niveles usan el mismo trazado y solo sube la velocidad.
- Sprites con detalle, animaciones de fondo y banner de nivel (SPEC GJ-02).
- Sonido y tecla de silencio (SPEC GJ-02).
- Baterías, placas inestables, racha de saltos, vida extra, estela, partículas y avisos en canvas (SPEC GJ-03).
- Ajuste fino de constantes (SPEC GJ-03).
- Controles táctiles y soporte jugable en móvil.
- Pausa automática al cambiar de pestaña y bloqueo del scroll con `preventDefault`.
- Supabase Auth, antitrampas y rate limiting.
- `best` y `plays` reales.
- Tests automatizados.

---

## Modelo de datos

### Base de datos

Migración nueva `add_game_chispa` (se aplica con la herramienta MCP `apply_migration` y se copia en `supabase/migrations/<version>_add_game_chispa.sql`, con la `<version>` de `list_migrations`):

```sql
insert into public.games (id, title) values ('chispa', 'CHISPA');
```

No cambian `public.scores` ni la vista `leaderboard`.

### TypeScript

```ts
// lib/data.ts (cambio)
export type GameEngine = "asteroids" | "tetris" | "arkanoid" | "snake" | "chispa";

// entrada nueva en GAMES (después de serpentina)
{
  id: "chispa",
  title: "CHISPA",
  short: "Cruza la autopista y el canal de plasma.",
  long: "Eres una chispa de energía. Salta entre coches y camiones, sube a las placas del canal y enciende los cinco nodos antes de que se agote el tiempo. Congela el tráfico con el APAGÓN.",
  cat: "ARCADE",
  cover: "cover-chispa",
  color: "yellow",
  best: 9800,   // dato de muestra
  plays: "0.4K", // dato de muestra
  engine: "chispa",
}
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
chispa: {
  create: createChispaGame,
  width: 800,
  height: 600,
  label: "Juego CHISPA",
  hasLives: true,
},
```

Motor de CHISPA:

```ts
// lib/games/chispa/entities.ts
export type LaneKind = "road" | "river";
export type DeathCause = "crash" | "drown" | "timeout";

export interface Lane {
  row: number; // 1–4 canal, 6–10 carretera
  kind: LaneKind;
  dir: 1 | -1; // 1 = hacia la derecha
  speed: number; // px/s en nivel 1
  size: number; // largo de cada objeto en celdas
  gap: number; // hueco entre objetos en celdas
  phase: number; // desplazamiento acumulado en px (estado de la instancia)
}

export interface Chispa {
  x: number; // centro en px (continuo en el canal, ajustado a celda fuera de él)
  row: number; // 0–11
  maxRow: number; // fila más alta (número menor) alcanzada en este cruce
}
```

```ts
// lib/games/chispa/engine.ts
export type ChispaPhase = "ready" | "playing" | "gameover";

export function createChispaGame(
  canvas: HTMLCanvasElement,
  callbacks: EngineCallbacks,
): EngineInstance;
// extras emitidos:
//   { key: "time",  label: "Tiempo", value: "<n> s" }
//   { key: "nodes", label: "Nodos",  value: "<n>/5" }
//   { key: "blackout", label: "Apagón", value: "<n>%" | "LISTO" | "ACTIVO <n> s" }
```

`entities.ts` contiene tipos y funciones puras:

- `laneSpacing(lane)`: `(size + gap) × CELL`.
- `lanePeriod(lane)`: `ceil((WIDTH + size × CELL) / spacing) × spacing`.
- `objectX(lane, i)`: borde izquierdo del objeto `i`, `mod(i × spacing + dir × phase, period) − size × CELL`.
- `objectCount(lane)`: `period / spacing`.
- `hitsVehicle(lane, cx)`: `true` si el rectángulo de la chispa (30 px de ancho centrado en `cx`) solapa algún vehículo de la carretera.
- `platformUnder(lane, cx)`: índice de la placa que sostiene el centro `cx`, o `-1`.
- `snapToCell(x)`: centro de la celda que contiene `x`.

Ciclo de juego. Cada frame llama a `update(dt)` con `dt` limitado a `MAX_DT`:

1. Si la fase no es `playing`, solo se dibuja.
2. Si hay una muerte en curso (`deathTimer > 0`), se descuenta. Al llegar a 0 se reaparece o se emite el fin de partida. El mundo sigue moviéndose y la entrada se ignora.
3. Si no, `timeLeft -= dt`. Si llega a 0, muerte `timeout`.
4. Si `freezeTimer > 0`, se descuenta y las fases de los carriles no avanzan. Si no, cada `lane.phase += dir × speed × speedMult × dt`.
5. Si la chispa está en una fila de canal y hay placa bajo ella, `x += dir × speed × speedMult × dt` de esa placa (0 con APAGÓN activo). Sin placa o con `x` fuera de `[0, WIDTH]`, muerte `drown`.
6. Si la chispa está en una fila de carretera y `hitsVehicle`, muerte `crash`.
7. Se emiten las estadísticas si algo cambió.

Salto (en `keydown`, sin repetir si `event.repeat`):

1. Se calcula la celda destino. Horizontal: `x ± CELL`, ignorado si sale de `[CELL/2, WIDTH − CELL/2]`. Vertical: fila `± 1`, ignorado fuera de las filas 1–11 salvo `up` hacia la fila 0.
2. Subir a la fila 0 solo se permite si la columna de `x` coincide con una columna de `NODE_COLS` y ese nodo está apagado. Si no, el salto se ignora.
3. Al aterrizar en una fila que no es de canal, `x` se ajusta con `snapToCell`.
4. Si `row < maxRow`: `maxRow = row`, `+ROW_POINTS` y `+ENERGY_PER_ROW` de energía.
5. Se comprueba al instante la colisión (carretera) o el soporte (canal) en la nueva celda.
6. Aterrizar en la fila 0 enciende el nodo: `+NODE_POINTS`, `+10 × segundos enteros restantes`, `+ENERGY_PER_NODE`. Si los 5 nodos están encendidos: `+CYCLE_BONUS × nivel`, nivel + 1 y nodos apagados. Después reaparece la chispa en la salida con el tiempo reiniciado.

Muerte: se resta una vida de inmediato (el HUD se actualiza al momento) y se fija `deathTimer = DEATH_PAUSE_S`. Al terminar, si quedan vidas, la chispa reaparece en `(START_COL, START_ROW)` con `timeLeft = CROSS_TIME_S`, `maxRow = START_ROW` y los nodos encendidos se conservan. Si no quedan, `gameover`. El APAGÓN y su energía se conservan al reaparecer.

APAGÓN: con `Espacio` en `playing`, sin muerte en curso, `energy >= ENERGY_MAX` y `freezeTimer === 0`: `energy = 0`, `freezeTimer = BLACKOUT_S`.

Constantes iniciales y ajustables en la revisión visual:

| Constante           | Valor                                                                     |
| ------------------- | ------------------------------------------------------------------------- |
| Canvas              | 800×600                                                                   |
| `CELL`              | 50 px                                                                     |
| `COLS` × `ROWS`     | 16 × 12                                                                   |
| Fila de nodos       | 0                                                                         |
| Filas de canal      | 1–4                                                                       |
| Fila de mediana     | 5 (segura)                                                                |
| Filas de carretera  | 6–10                                                                      |
| Fila de salida      | 11 (segura)                                                               |
| `NODE_COLS`         | `[1, 4, 7, 10, 13]`                                                       |
| `START_COL`         | 7 (`x = 375`)                                                             |
| `LIVES_START`       | 3                                                                         |
| `CROSS_TIME_S`      | 30 s por cruce                                                            |
| `DEATH_PAUSE_S`     | 0,7 s                                                                     |
| Hitbox de la chispa | 30 px de ancho y de alto, centrada en la celda                            |
| `PLATFORM_MARGIN`   | 6 px: la placa sostiene si el centro está dentro de `[x + 6, x + w − 6]`  |
| `VEHICLE_INSET_Y`   | 8 px: el vehículo mide 34 px de alto dentro de su fila                    |
| `ROW_POINTS`        | 10 por fila nueva alcanzada en el cruce                                   |
| `NODE_POINTS`       | 100                                                                       |
| `TIME_BONUS_PER_S`  | 10 por segundo entero restante al llegar al nodo                          |
| `CYCLE_BONUS`       | 500 × nivel al encender los 5 nodos                                       |
| `ENERGY_MAX`        | 100                                                                       |
| `ENERGY_PER_ROW`    | 5 por fila nueva alcanzada                                                |
| `ENERGY_PER_NODE`   | 15                                                                        |
| `BLACKOUT_S`        | 2,5 s                                                                     |
| `LEVEL_SPEED_STEP`  | +0,08 de multiplicador por nivel                                          |
| `MAX_SPEED_MULT`    | 2,0 (`speedMult = min(1 + 0,08 × (nivel − 1), 2,0)`, tope en el nivel 14) |
| `MAX_DT`            | 0.05 s                                                                    |
| `MAX_SCORE`         | 10.000.000 (la puntuación se limita con `Math.min`)                       |

Trazado de carriles (único en esta spec, velocidades en nivel 1):

| Fila | Tipo      | Dir | `size` | `gap` | `speed` px/s |
| ---- | --------- | --- | ------ | ----- | ------------ |
| 1    | canal     | ←   | 3      | 3     | 90           |
| 2    | canal     | →   | 4      | 2     | 50           |
| 3    | canal     | ←   | 2      | 2     | 80           |
| 4    | canal     | →   | 3      | 2     | 60           |
| 6    | carretera | →   | 2      | 5     | 120          |
| 7    | carretera | ←   | 3      | 4     | 70           |
| 8    | carretera | →   | 1      | 3     | 140          |
| 9    | carretera | ←   | 2      | 4     | 110          |
| 10   | carretera | →   | 1      | 4     | 80           |

Cada carril reparte sus objetos de forma uniforme y con desfase inicial `phase = 0` más `row × 3 × CELL` px para que las filas no queden alineadas. El hueco mínimo de la carretera es 3 celdas (150 px) y el hueco máximo del canal es 3 celdas, así que siempre hay forma de pasar.

Puntuación máxima: no está acotada por la mecánica, pero sí por el tiempo. Un cruce rápido da como máximo 11 × 10 + 100 + 10 × 29 = 500 puntos, un ciclo de 5 nodos 2.500 + 500 × nivel, y un ciclo ocupa al menos unos 20 s. En 10 minutos eso son decenas de miles de puntos, muy por debajo de `MAX_SCORE`. Se limita con `Math.min` por seguridad.

Colores del canvas (en `constants.ts`):

| Elemento                                 | Color                                                     |
| ---------------------------------------- | --------------------------------------------------------- |
| Fondo                                    | `#000000`                                                 |
| Franja de canal                          | `rgba(0, 245, 255, 0.10)` sobre el fondo (`--cyan`)       |
| Líneas de ola del canal                  | `#00f5ff` (`--cyan`) a baja opacidad                      |
| Franja de carretera                      | `#0f0f18` (`--bg-2`)                                      |
| Línea discontinua entre carriles         | `#4a4f70` (`--ink-faint`)                                 |
| Mediana y salida                         | `rgba(0, 255, 136, 0.12)` con borde `#00ff88` (`--green`) |
| Placas del canal                         | `#00ff88` (`--green`) con relleno translúcido             |
| Vehículos (alternan por fila)            | `#ff006e` (`--magenta`) y `#e6e9ff` (`--ink`)             |
| Chispa                                   | `#f5ff00` (`--yellow`) con halo `#00f5ff`                 |
| Nodo apagado                             | borde `#4a4f70` (`--ink-faint`)                           |
| Nodo encendido                           | `#00ff88` (`--green`)                                     |
| Título de la pantalla inicio             | `#00f5ff` (`--cyan`)                                      |
| "PULSA ESPACIO PARA EMPEZAR"             | `#f5ff00` (`--yellow`)                                    |
| Texto de controles                       | `#8a8fb5` (`--ink-dim`)                                   |
| Velo de la pantalla inicio               | `rgba(0, 0, 0, 0.6)`                                      |
| Efecto de APAGÓN activo (velo del mundo) | `rgba(0, 245, 255, 0.08)`                                 |
| Chispa en muerte                         | `#ff006e` (`--magenta`)                                   |

La pantalla de inicio se dibuja sobre el trazado completo con los carriles quietos y la chispa en la salida. Durante el APAGÓN el mundo se dibuja con el velo cian.

### Estructura de archivos

```
lib/
  data.ts                     # CAMBIA: GameEngine con "chispa" y entrada nueva en GAMES
  games/
    types.ts                  # sin cambios
    registry.ts               # CAMBIA: entrada chispa
    chispa/
      constants.ts            # NUEVO: cuadrícula, filas, tiempos, puntos, colores
      entities.ts             # NUEVO: tipos y funciones puras de carriles y colisión
      engine.ts               # NUEVO: createChispaGame
app/
  globals.css                 # CAMBIA: clase .cover-chispa
components/
  games/engine-canvas.tsx     # sin cambios
  game-player.tsx             # sin cambios
supabase/
  migrations/
    <version>_add_game_chispa.sql  # NUEVO
```

Portada `.cover-chispa` (fragmento orientativo): fondo `linear-gradient(180deg, #001f2a 0 35%, #0f0f18 35%)`, `::after` con bandas cian arriba, tramos magenta abajo y un punto `--yellow` con `filter: drop-shadow(0 0 8px rgba(245,255,0,0.7))`.

Convenciones:

- `lib/games/chispa/*` no importa React ni declara estado a nivel de módulo.
- `keydown` se registra en `window` dentro de `createChispaGame` y se retira en `destroy()`.
- El motor ignora eventos de teclado con `target` en `input`, `textarea` o `select`.
- En fase `ready` solo responden `Espacio` y `P`/`Escape`.
- Con el motor en pausa o en `gameover` solo responde `P`/`Escape`.
- Las teclas de salto y el APAGÓN solo funcionan en fase `playing` y sin muerte en curso.
- Las teclas se comparan por `event.key` sin distinguir mayúsculas. Los saltos ignoran `event.repeat`.
- Un solo `keydown` hace una sola acción: la `Espacio` que empieza la partida no lanza el APAGÓN.
- La pausa la controla React. Al reanudar, `dt = 0` en el siguiente frame. `dt` máximo 0.05 s.
- `onStats` solo se emite si cambia `score`, `lives`, `level` o el valor de algún extra. El tiempo se muestra en segundos enteros, así que cambia una vez por segundo.
- `onGameOver` una vez por partida, también si `end()` y la muerte coinciden en el mismo frame.
- Al empezar la partida y en `reset()` se reinician puntuación, vidas, nivel, nodos, energía, tiempo y fases de los carriles.
- Puntuación final entera entre 0 y 10.000.000.

### Estados de UI

Sin estados nuevos. El modal "FIN DEL JUEGO" y el ranking usan los estados de SPEC 06.

---

## Plan de implementación

Antes del paso 1, leer en `node_modules/next/dist/docs/` la guía de Client Components y la de `ref` como prop en React 19 (ver `CLAUDE.md`). Aplicar `/frontend-design` en la revisión visual del canvas, de la portada y del HUD.

1. Crear `lib/games/chispa/constants.ts` y `entities.ts` con las tablas de esta spec y las funciones puras. Verificación: `npx tsc --noEmit` y `npm run lint` pasan.
2. Crear `lib/games/chispa/engine.ts` con `createChispaGame`: loop, fases, input, saltos, carriles, colisiones, soporte en el canal, nodos, vidas, tiempo, APAGÓN, niveles y callbacks. Verificación: `npx tsc --noEmit` pasa.
3. Añadir el dibujo en `engine.ts`: franjas, carriles, vehículos, placas, nodos, chispa y pantalla de inicio. Verificación: `npx tsc --noEmit` y `npm run lint` pasan.
4. Aplicar la migración `add_game_chispa` con `apply_migration`, copiarla a `supabase/migrations/` y regenerar `lib/supabase/database.types.ts` si cambia. Verificación: `execute_sql` con `select id from public.games where id = 'chispa'` devuelve una fila.
5. Añadir `"chispa"` a `GameEngine`, la entrada `chispa` en `GAMES`, la entrada en `lib/games/registry.ts` y la clase `.cover-chispa` en `app/globals.css`. Verificación: `npm run build` pasa, `/juegos/chispa` muestra la ficha con su portada y `/juegos/chispa/jugar` muestra la pantalla de inicio.
6. Probar en `/juegos/chispa/jugar`: pantalla de inicio, saltos, carretera, canal, nodos, APAGÓN, vidas, tiempo, niveles, HUD, pausa, FIN, modal y guardado. Revisión visual con `/frontend-design`. Verificación: la fila aparece en `public.scores` con `execute_sql` y en `/salon?juego=chispa`.
7. Revisión final: `npm run lint`, `npx tsc --noEmit` y `npm run build` sin errores. Jugar una partida completa y recorrer los criterios. Abrir `/juegos/rocas/jugar`, `/juegos/caida/jugar`, `/juegos/bloque-buster/jugar`, `/juegos/serpentina/jugar` y un juego simulado para confirmar que no cambian.

---

## Criterios de aceptación

- [ ] `npm run lint`, `npx tsc --noEmit` y `npm run build` terminan sin errores.
- [ ] `/juegos/chispa/jugar` muestra un `<canvas width="800" height="600">` dentro de `.crt-screen`, escalado sin deformarse.
- [ ] Al cargar, el canvas muestra la pantalla de inicio con los controles y "PULSA ESPACIO PARA EMPEZAR". Los carriles no se mueven antes de pulsar `Espacio`.
- [ ] Pulsar flechas o `WASD` en la pantalla de inicio no mueve a la chispa.
- [ ] Pulsar `Espacio` empieza la partida con 3 vidas, nivel 01, 30 s, 0/5 nodos y la chispa en la fila de salida.
- [ ] Cada pulsación de flecha o `WASD` salta una celda. Mantener la tecla pulsada no encadena saltos.
- [ ] La chispa no sale del canvas por los lados en la mediana, la salida ni la carretera.
- [ ] Tocar un vehículo en la carretera quita una vida y devuelve a la chispa a la salida tras una breve pausa.
- [ ] En el canal, saltar a una placa sostiene a la chispa y la arrastra con ella.
- [ ] Saltar a un hueco del canal quita una vida. Ser arrastrado fuera del canvas también.
- [ ] Alcanzar una fila más alta por primera vez en el cruce suma 10 puntos. Volver atrás y subir de nuevo no suma.
- [ ] Saltar a un nodo apagado lo enciende, suma `100 + 10 × segundos restantes` y reinicia el cruce. Saltar a la fila 0 fuera de un nodo, o a un nodo encendido, se ignora.
- [ ] Encender los 5 nodos suma `500 × nivel`, sube el nivel y apaga los nodos. Los vehículos y las placas van más rápido, con tope en `speedMult = 2,0`.
- [ ] Agotar los 30 s quita una vida.
- [ ] La barra de APAGÓN sube 5 por fila nueva y 15 por nodo. Con `Espacio` y la barra llena, vehículos y placas se detienen 2,5 s y la barra vuelve a 0. Con la barra incompleta, `Espacio` no hace nada.
- [ ] Durante el APAGÓN la chispa sobre una placa no se mueve y un vehículo parado sigue matándola al contacto.
- [ ] Con 0 vidas se abre el modal "FIN DEL JUEGO" una sola vez con la puntuación real.
- [ ] El HUD React muestra puntuación, vidas, nivel y los extras `Tiempo`, `Nodos` y `Apagón` reales.
- [ ] El canvas no dibuja HUD, overlay de pausa ni `GAME OVER`.
- [ ] PAUSA, `P` y `Escape` congelan el juego y muestran "EN PAUSA". Repetir la acción lo reanuda sin saltos de posición ni de tiempo.
- [ ] Con el juego en pausa, las flechas, `WASD` y `Espacio` no hacen nada.
- [ ] FIN abre el mismo modal con la puntuación actual y detiene el juego.
- [ ] Escribir en el input del modal no afecta al juego, incluidos `Espacio`, flechas y `WASD`.
- [ ] GUARDAR PUNTUACIÓN inserta una fila en `public.scores` con `game_id = 'chispa'`, el nombre y la puntuación correctos.
- [ ] La puntuación guardada aparece en `/salon?juego=chispa` y en `/juegos/chispa` al recargar.
- [ ] JUGAR DE NUEVO deja el HUD en 0 puntos, 3 vidas, nivel 01, 0/5 nodos y APAGÓN 0 %, y vuelve a la pantalla de inicio.
- [ ] Salir con SALIR o VOLVER AL VAULT no deja listeners ni `requestAnimationFrame` activos (en dev con Strict Mode tampoco hay dos loops).
- [ ] `/juegos/rocas/jugar`, `/juegos/caida/jugar`, `/juegos/bloque-buster/jugar` y `/juegos/serpentina/jugar` siguen funcionando igual. Los juegos sin `engine` siguen con la arena simulada.
- [ ] `components/game-player.tsx` no contiene código específico de `chispa`.
- [ ] `public.games` contiene todos los `id` de `GAMES` en `lib/data.ts`, incluido `chispa`.
- [ ] La portada `cover-chispa` se ve en la biblioteca, la home y la ficha.
- [ ] `lib/games/chispa/*` no importa React ni declara estado a nivel de módulo.
- [ ] La consola del navegador no muestra errores ni avisos de hidratación en `/juegos/chispa/jugar`.

---

## Decisiones tomadas y descartadas

- **Sí:** entrada nueva `chispa` con migración. Protagonista no animal y nombre propio. Decisión del agente, revisar (alternativa: reusar `ranaria`, que obligaría a renombrar el título y su fila en `public.games`).
- **No:** reusar `ranaria`. Su nombre evoca la rana y el juego debe ser original.
- **Sí:** categoría `ARCADE` y color `yellow` para la portada. Ya existen en `CATS` y en el tema.
- **Sí:** motor en TypeScript sin globals que cumple el contrato común sin cambios. El reproductor no conoce el juego.
- **No:** ramas por juego en `game-player.tsx`.
- **Sí:** `hasLives: true` con 3 vidas. Es un juego de intentos cortos con muerte por contacto.
- **Sí:** cuadrícula 16×12 con celdas de 50 px. Llena el canvas 800×600 sin letterbox y deja 12 filas bien legibles.
- **Sí:** salto lógico instantáneo, sin animación en esta spec. Reduce errores de colisión durante saltos. La animación, si se quiere, es cosmética (SPEC GJ-02).
- **Sí:** el movimiento horizontal es continuo en el canal (la placa arrastra) y se ajusta a celda fuera de él. Decisión del agente, revisar.
- **Sí:** nodo apagado obligatorio y salto ignorado en el resto de la fila 0. Evita muertes frustrantes por un píxel de error. Decisión del agente, revisar.
- **Sí:** temporizador de 30 s por cruce. Impide quedarse parado en zona segura y da el bonus de tiempo.
- **Sí:** giro propio APAGÓN con `Espacio`, carga por avance. Aporta una decisión táctica sin añadir IA ni físicas. Decisión del agente, revisar (alternativa: otra tecla).
- **Sí:** `Espacio` empieza la partida y lanza el APAGÓN. Un `keydown` hace una sola acción.
- **Sí:** nivel por velocidad con un solo trazado en esta spec. La 01 ya es jugable y rejugable. Los circuitos llegan en SPEC GJ-02.
- **Sí:** puntuación por avance, nodo, tiempo y ciclo, limitada con `Math.min` a 10.000.000. No hay máximo teórico cerrado, pero el tiempo lo acota muy por debajo.
- **Sí:** gráficos vectoriales con la paleta del vault, sin assets. En `references/` no hay material que encaje con el tema.
- **No:** HUD en el canvas. El HUD React ya muestra todo.
- **Sí:** extras `Tiempo`, `Nodos` y `Apagón` en el HUD React. Son los datos propios del juego.
- **Sí:** puntuación en Supabase con `submitScore`, sin cambios en el leaderboard.

---

## Riesgos

| Riesgo                                                  | Mitigación                                                                                              |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Flechas y Espacio hacen scroll de la página             | Fuera de alcance. Si molesta, spec corta con `preventDefault` solo en esas teclas.                      |
| Espacio reactiva el botón PAUSA o FIN con foco          | Los botones hacen `blur()` tras el clic (ya existe).                                                    |
| Strict Mode monta el efecto dos veces                   | `destroy()` cancela el loop y quita listeners. Está en los criterios.                                   |
| `onStats` en cada frame provoca 60 renders por segundo  | Solo se emite cuando cambia algún valor. El tiempo va en segundos enteros.                              |
| `onGameOver` dos veces (FIN y última muerte a la vez)   | El motor marca la partida como terminada y emite una sola vez.                                          |
| Al reanudar la chispa salta o el tiempo cae de golpe    | `dt = 0` al reanudar y `dt` máximo 0.05 s.                                                              |
| La chispa atraviesa un vehículo rápido entre dos frames | Velocidad máxima 140 × 2 = 280 px/s y `dt` 0.05 s dan 14 px por frame, menos que la hitbox de 30 px.    |
| Placas demasiado estrictas hacen el canal injusto       | `PLATFORM_MARGIN` de solo 6 px y huecos de canal de 3 celdas como máximo. Se ajusta en revisión visual. |
| La energía llena el APAGÓN demasiado a menudo           | Constantes ajustables. SPEC GJ-03 hace el ajuste fino.                                                  |
| Un solo `Espacio` empieza la partida y lanza el APAGÓN  | Un `keydown` hace una sola acción y la energía inicial es 0. Está en los criterios.                     |
| La migración no se aplica y `submitScore` falla por FK  | El paso 4 verifica la fila con `execute_sql` antes de integrar el juego.                                |
| `lib/data.ts` y `public.games` se desincronizan         | Criterio que compara ids. La migración se aplica antes de añadir el juego al catálogo.                  |

---

## Qué **no** está en esta spec

- Circuitos distintos, sprites cuidados, banner de nivel y sonido (SPEC GJ-02).
- Baterías, placas inestables, racha, vida extra y efectos en canvas (SPEC GJ-03).
- Ajuste fino de constantes (SPEC GJ-03).
- Controles táctiles y móvil jugable.
- Auth, antitrampas, `best` y `plays` reales.
- Tests automatizados.

Cada uno, si se aborda, va en su propia spec.
