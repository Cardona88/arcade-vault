# SPEC GJ-02 — CHISPA: circuitos, sprites y sonido en `/juegos/chispa/jugar`

> **Estado:** Borrador
> **Depende de:** SPEC 05, SPEC 06, SPEC 07, SPEC GJ-01
> **Fecha:** 2026-11-28
> **Tema:** Frogger: Cruza la carretera y el río sin convertirte en papilla.
> **Objetivo:** Sustituir el trazado único de CHISPA por 6 circuitos con patrones de carriles propios, y añadir sprites vectoriales, banner de circuito, sonido sintetizado y los textos definitivos del catálogo.

---

## Por qué existe esta spec

SPEC GJ-01 deja CHISPA jugable de principio a fin, pero con un solo trazado de carriles, rectángulos simples y sin sonido. Cada nivel solo cambia la velocidad.

Esta spec da identidad a la progresión: 6 circuitos con nombre, carriles y tiempo distintos que se encadenan al encender los 5 nodos, y vueltas completas que aceleran todo. Además sustituye los rectángulos por sprites vectoriales precocinados, añade un banner entre circuitos, una animación de salto cosmética y sonidos sintetizados con WebAudio.

Se mantienen el contrato común, la puntuación, el APAGÓN, las vidas, la cuadrícula y los controles de SPEC GJ-01. Las mecánicas extra llegan en SPEC GJ-03.

---

## Alcance

**Dentro:**

- `levels.ts` con 6 circuitos (`ARRABAL`, `AUTOPISTA`, `PUERTO`, `TORMENTA`, `HORA PUNTA`, `NÚCLEO`) y su tiempo por cruce. El nivel `n` usa el circuito `(n − 1) mod 6`.
- Cada vuelta completa de los 6 circuitos suma `+0,10` al multiplicador de velocidad, con tope 2,0. Sustituye al `+0,08` por nivel de SPEC GJ-01.
- El circuito 1 (`ARRABAL`) es idéntico al trazado de SPEC GJ-01.
- `sprites.ts`: sprites vectoriales dibujados una vez en canvas auxiliares al crear el motor (coche, furgón, camión, placas de 2, 3 y 4 celdas, chispa, nodo apagado y encendido) y fondo estático por circuito.
- Fondo animado: líneas de ola del canal que se desplazan y luces de los nodos que parpadean suavemente. Con el APAGÓN activo el movimiento del canal se detiene.
- Animación cosmética de salto de `HOP_ANIM_S` (la lógica sigue siendo instantánea).
- Banner de circuito en el canvas ("CIRCUITO 2 — AUTOPISTA") al empezar la partida y al subir de nivel. El mundo queda congelado `INTERLUDE_S` mientras se muestra.
- Sonido sintetizado con WebAudio (sin archivos): salto, nodo, ciclo completo, aplastado, disuelto, tiempo agotado, APAGÓN, inicio y fin de partida.
- Tecla `M` para silenciar y volver a activar el sonido.
- Dos extras nuevos en el HUD React: `Circuito` (nombre) y `Sonido` (`SÍ`/`NO`).
- `lib/data.ts`: textos `short` y `long` de `chispa` ajustados al juego completo.

**Fuera de alcance (para otras specs):**

- Baterías, placas inestables, racha de saltos, vida extra, estela, partículas, destellos y avisos de tiempo en canvas (SPEC GJ-03).
- Ajuste fino de constantes (SPEC GJ-03).
- Música de fondo en bucle.
- Imágenes PNG, atlas y archivos de audio. No hay material en `references/` que encaje con el tema.
- Controles táctiles y soporte jugable en móvil.
- Pausa automática al cambiar de pestaña y bloqueo del scroll con `preventDefault`.
- Supabase Auth, antitrampas y rate limiting.
- `best` y `plays` reales.
- Tests automatizados.

---

## Modelo de datos

Sin cambios en la base de datos. No hay migración.

### TypeScript

Cambia solo el texto de la entrada `chispa` en `lib/data.ts`:

```ts
short: "Cruza la autopista y el canal de plasma.",
long: "Eres una chispa de energía. Cruza seis circuitos de tráfico y placas flotantes, enciende los cinco nodos de cada uno antes de que se agote el tiempo y congela la ciudad con el APAGÓN.",
```

Contrato común (`lib/games/types.ts`): sin cambios.

```ts
// lib/games/chispa/levels.ts (NUEVO)
export interface LaneDef {
  row: number; // 1–4 canal, 6–10 carretera
  dir: 1 | -1;
  size: number; // celdas
  gap: number; // celdas
  speed: number; // px/s antes del multiplicador de vuelta
}

export interface CircuitDef {
  id: string; // "arrabal", "autopista", …
  name: string; // texto del HUD y del banner, en mayúsculas
  timeS: number; // tiempo por cruce
  lanes: readonly LaneDef[]; // 9 carriles: filas 1–4 y 6–10
}

export const CIRCUITS: readonly CircuitDef[];
export function circuitFor(level: number): {
  circuit: CircuitDef;
  index: number; // 0–5
  lap: number; // floor((level − 1) / 6)
  speedMult: number; // min(1 + 0,10 × lap, 2,0)
};
export function createLanes(circuit: CircuitDef): Lane[]; // Lane de SPEC GJ-01, con phase inicial row × 3 × CELL
```

```ts
// lib/games/chispa/sprites.ts (NUEVO)
export interface SpriteSheet {
  vehicle(size: 1 | 2 | 3, variant: 0 | 1): HTMLCanvasElement; // mira a la derecha; se vuelca si dir = −1
  platform(size: 2 | 3 | 4): HTMLCanvasElement;
  chispa: HTMLCanvasElement;
  nodeOff: HTMLCanvasElement;
  nodeOn: HTMLCanvasElement;
  background(circuitIndex: number): HTMLCanvasElement; // 800×600 con franjas, medianas y nodos vacíos
}
export function createSpriteSheet(): SpriteSheet; // sin estado de módulo: la instancia la guarda el motor
```

```ts
// lib/games/chispa/audio.ts (NUEVO)
export type SfxName =
  "start" | "hop" | "node" | "cycle" | "crash" | "drown" | "timeout" | "blackout" | "gameover";

export interface Sfx {
  unlock(): void; // crea o reanuda el AudioContext. Se llama dentro de un keydown
  suspend(): void; // al pausar
  resume(): void; // al reanudar
  play(name: SfxName): void; // no hace nada si está silenciado o sin desbloquear
  setMuted(muted: boolean): void;
  isMuted(): boolean;
  close(): void; // en destroy()
}
export function createSfx(): Sfx;
```

```ts
// lib/games/chispa/engine.ts (CAMBIA)
export type ChispaPhase = "ready" | "playing" | "gameover"; // sin cambios
// extras emitidos (en este orden):
//   time, nodes, blackout (de SPEC GJ-01)
//   { key: "circuit", label: "Circuito", value: "<NOMBRE>" }
//   { key: "sound",   label: "Sonido",   value: "SÍ" | "NO" }
```

Cambios de comportamiento en el motor:

- Al empezar la partida y tras encender los 5 nodos, el motor llama a `circuitFor(level)`, recrea los carriles con `createLanes` y fija `timeLeft = circuit.timeS`. Al reaparecer tras una muerte, `timeLeft = circuit.timeS`.
- La velocidad efectiva de cada carril es `lane.speed × speedMult`. `LEVEL_SPEED_STEP` de SPEC GJ-01 se elimina. `MAX_SPEED_MULT` sigue en 2,0.
- Banner: al empezar y al subir de nivel, `bannerTimer = INTERLUDE_S`. Mientras `bannerTimer > 0`: el mundo no se mueve, el tiempo no corre, las teclas de salto y el APAGÓN se ignoran y se dibuja el banner. `P`/`Escape` y `M` siguen funcionando.
- Salto animado: `hopAnim` guarda `fromX`, `fromRow` y un temporizador de `HOP_ANIM_S`. Solo afecta al dibujo (interpolación con un pequeño arco). La posición lógica y la colisión no cambian.
- `reset()` conserva el estado de silencio. `destroy()` llama a `sfx.close()`.

Qué suena y cuándo (`audio.ts`, ondas de `OscillatorNode` con envolvente de ganancia, ruido con `AudioBuffer`):

| `SfxName`  | Cuándo                   | Sonido                                                     |
| ---------- | ------------------------ | ---------------------------------------------------------- |
| `start`    | Empieza la partida       | Onda cuadrada 330 → 660 Hz en 0,25 s                       |
| `hop`      | Cada salto válido        | Onda cuadrada 520 Hz, 0,05 s                               |
| `node`     | Se enciende un nodo      | Arpegio triangular 523, 659, 784 Hz, 0,06 s cada uno       |
| `cycle`    | Se encienden los 5 nodos | Arpegio cuadrado ascendente de 5 notas, 0,08 s cada una    |
| `crash`    | Muerte `crash`           | Ráfaga de ruido de 0,25 s más diente de sierra 180 → 50 Hz |
| `drown`    | Muerte `drown`           | Seno 400 → 120 Hz en 0,35 s con vibrato                    |
| `timeout`  | Muerte `timeout`         | Dos pitidos cuadrados de 220 Hz                            |
| `blackout` | Se lanza el APAGÓN       | Barrido de diente de sierra 900 → 100 Hz en 0,4 s          |
| `gameover` | Fin de partida           | Cuadrada descendente 330, 262, 196, 131 Hz                 |

El `AudioContext` se crea en `unlock()`, que se llama dentro del `keydown` de `Espacio` que empieza la partida. Si el navegador lo bloquea, el juego sigue sin sonido y sin errores en consola. `setPaused(true)` llama a `sfx.suspend()` y `setPaused(false)` a `sfx.resume()`.

Constantes nuevas o que cambian (iniciales y ajustables en la revisión visual):

| Constante          | Valor                                                                                   |
| ------------------ | --------------------------------------------------------------------------------------- |
| `CIRCUIT_COUNT`    | 6                                                                                       |
| `LAP_SPEED_STEP`   | +0,10 por vuelta completa de los 6 circuitos                                            |
| `MAX_SPEED_MULT`   | 2,0 (sin cambios; se alcanza en la vuelta 11)                                           |
| `LEVEL_SPEED_STEP` | ELIMINADA (sustituida por `LAP_SPEED_STEP`)                                             |
| `CROSS_TIME_S`     | ELIMINADA (cada circuito define `timeS`)                                                |
| `INTERLUDE_S`      | 1,4 s                                                                                   |
| `HOP_ANIM_S`       | 0,09 s (arco de 8 px)                                                                   |
| `SFX_VOLUME`       | 0,15 (ganancia maestra)                                                                 |
| `WAVE_SPEED`       | 40 px/s de desplazamiento de las líneas de ola del canal                                |
| Resto              | Igual que en SPEC GJ-01 (`CELL`, `MAX_DT`, `MAX_SCORE`, puntos, energía, `BLACKOUT_S`…) |

Circuitos. Formato de cada celda: `dir size/gap speed` (`→` derecha, `←` izquierda, velocidad en px/s con multiplicador 1,0). Todas las celdas de canal tienen `gap ≤ 3` y todas las de carretera `gap ≥ 3`:

| Fila | Tipo      | 1 ARRABAL | 2 AUTOPISTA | 3 PUERTO  | 4 TORMENTA | 5 HORA PUNTA | 6 NÚCLEO  |
| ---- | --------- | --------- | ----------- | --------- | ---------- | ------------ | --------- |
| 1    | canal     | ← 3/3 90  | → 4/2 60    | ← 2/3 100 | → 3/3 110  | ← 3/2 100    | → 2/3 120 |
| 2    | canal     | → 4/2 50  | ← 3/3 70    | → 3/3 80  | ← 2/2 90   | → 3/3 90     | ← 3/3 100 |
| 3    | canal     | ← 2/2 80  | → 3/2 70    | ← 2/2 110 | → 4/3 70   | ← 3/2 70     | → 2/3 130 |
| 4    | canal     | → 3/2 60  | ← 4/2 50    | → 2/3 90  | ← 3/2 120  | → 2/2 110    | ← 3/2 90  |
| 6    | carretera | → 2/5 120 | ← 1/4 170   | → 2/5 80  | ← 2/4 150  | → 1/3 150    | ← 1/3 170 |
| 7    | carretera | ← 3/4 70  | → 2/4 130   | ← 3/5 60  | → 1/3 160  | ← 2/3 140    | → 3/4 110 |
| 8    | carretera | → 1/3 140 | ← 1/3 150   | → 2/4 90  | ← 3/5 100  | → 2/3 120    | ← 2/3 150 |
| 9    | carretera | ← 2/4 110 | → 2/5 120   | ← 1/4 100 | → 1/3 170  | ← 1/3 160    | → 1/3 180 |
| 10   | carretera | → 1/4 80  | ← 1/3 100   | → 3/5 70  | ← 2/4 130  | → 2/3 130    | ← 2/3 140 |
| —    | tiempo    | 30 s      | 30 s        | 28 s      | 28 s       | 26 s         | 25 s      |

La velocidad máxima posible es `180 × 2,0 = 360 px/s`, es decir 18 px por frame con `MAX_DT`. Es menos que la hitbox de 30 px, así que no hay túnel. Cada circuito se distingue por su carácter: ARRABAL es el aprendizaje, AUTOPISTA tiene tráfico rápido y canal tranquilo, PUERTO es un canal exigente con carretera ligera, TORMENTA acelera ambos, HORA PUNTA llena la carretera y NÚCLEO combina lo peor.

Sprites (dibujo vectorial en canvas auxiliares, en `sprites.ts`). Todos caben en la banda de su fila:

| Sprite            | Tamaño (px)      | Descripción                                                                                                                     |
| ----------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `vehicle(1, v)`   | 50 × 34          | Coche: carrocería redondeada, cabina cian oscura, dos faros amarillos delante                                                   |
| `vehicle(2, v)`   | 100 × 34         | Furgón: carrocería larga y cabina corta delante                                                                                 |
| `vehicle(3, v)`   | 150 × 34         | Camión: cabina delante y remolque de rayas diagonales                                                                           |
| `platform(2/3/4)` | 100/150/200 × 34 | Placa verde translúcida con remaches cada 25 px y borde brillante                                                               |
| `chispa`          | 40 × 40          | Estrella de 8 puntas amarilla con núcleo blanco y halo cian                                                                     |
| `nodeOff`         | 50 × 50          | Toma de corriente: cuadrado con borde `--ink-faint` y dos ranuras                                                               |
| `nodeOn`          | 50 × 50          | Igual, borde y ranuras `--green` con brillo                                                                                     |
| `background(i)`   | 800 × 600        | Franja de canal, mediana, carretera con líneas discontinuas, salida y marco de nodos; `i` cambia el tono de acento del circuito |

`variant` 0 y 1 usan los colores `--magenta` y `--ink`. Con `dir = −1` el sprite se dibuja volcado. Los sprites se renderizan con trazos y rellenos, sin imágenes externas. Acentos del fondo por circuito:

| Circuito     | Acento del fondo                    |
| ------------ | ----------------------------------- |
| 1 ARRABAL    | `#00f5ff` (`--cyan`)                |
| 2 AUTOPISTA  | `#f5ff00` (`--yellow`)              |
| 3 PUERTO     | `#00ff88` (`--green`)               |
| 4 TORMENTA   | `#ff006e` (`--magenta`)             |
| 5 HORA PUNTA | `#ff006e` (`--magenta`) y `#f5ff00` |
| 6 NÚCLEO     | `#e6e9ff` (`--ink`)                 |

El banner usa `--cyan` para "CIRCUITO N", `--yellow` para el nombre y un velo `rgba(0, 0, 0, 0.55)`.

### Estructura de archivos

```
lib/
  data.ts                     # CAMBIA: short y long de chispa
  games/
    types.ts                  # sin cambios
    registry.ts               # sin cambios
    chispa/
      constants.ts            # CAMBIA: constantes nuevas, elimina LEVEL_SPEED_STEP y CROSS_TIME_S
      entities.ts             # sin cambios
      levels.ts               # NUEVO: CIRCUITS, circuitFor, createLanes
      sprites.ts              # NUEVO: createSpriteSheet
      audio.ts                # NUEVO: createSfx
      engine.ts               # CAMBIA: circuitos, sprites, banner, salto animado, sonido, M, extras
components/
  games/engine-canvas.tsx     # sin cambios
  game-player.tsx             # sin cambios
app/
  globals.css                 # sin cambios
```

No hay `assets.md`: ningún asset de `references/` encaja y todo es vectorial o sintetizado.

Convenciones (las de SPEC GJ-01 más estas):

- `levels.ts`, `sprites.ts` y `audio.ts` no importan React ni declaran estado a nivel de módulo. `CIRCUITS` es una tabla de solo lectura.
- `createSpriteSheet()` se llama una vez dentro de `createChispaGame` y nunca por frame.
- `M` solo responde en fases `ready` y `playing` y con el juego sin pausar. Cambia `sfx.setMuted` y emite `onStats`.
- Durante el banner solo responden `P`/`Escape` y `M`.
- `unlock()` solo se llama desde un `keydown` del usuario.
- `destroy()` cancela el loop, quita los listeners y llama a `sfx.close()`. Si `AudioContext` no existe, no hace nada.
- Un nuevo nivel recrea los carriles con la fase inicial de `createLanes`. No se mantienen fases de circuitos anteriores.

### Estados de UI

Sin estados nuevos. El modal y el ranking usan los estados de SPEC 06.

---

## Plan de implementación

Antes del paso 1, leer en `node_modules/next/dist/docs/` la guía de Client Components y la de `ref` como prop en React 19 (ver `CLAUDE.md`). Aplicar `/frontend-design` en la revisión visual del canvas, de los sprites y del banner.

1. Crear `lib/games/chispa/levels.ts` con `CIRCUITS`, `circuitFor` y `createLanes`, y actualizar `constants.ts`. Verificación: `npx tsc --noEmit` y `npm run lint` pasan, y `circuitFor(1)` devuelve el trazado de SPEC GJ-01.
2. Conectar los circuitos en `engine.ts`: carriles y tiempo por circuito, multiplicador por vuelta y extra `Circuito`. Verificación: encender los 5 nodos cambia el circuito y el HUD muestra su nombre. Los 6 circuitos se pueden recorrer cambiando temporalmente el nivel inicial en la revisión.
3. Crear `lib/games/chispa/sprites.ts` y usar los sprites y el fondo en el dibujo. Añadir el desplazamiento de las líneas de ola. Verificación: se ven los sprites en los 6 circuitos y el APAGÓN detiene la ola.
4. Añadir banner de circuito y salto animado. Verificación: el banner congela el mundo y el tiempo, y la lógica de salto no cambia.
5. Crear `lib/games/chispa/audio.ts`, engancharlo a los eventos del motor, a `setPaused`, a `M` y a `destroy()`, y añadir el extra `Sonido`. Verificación: suena cada `SfxName` en su momento y `M` lo silencia.
6. Ajustar `short` y `long` de `chispa` en `lib/data.ts`. Verificación: la ficha `/juegos/chispa` y la tarjeta de la biblioteca muestran los textos nuevos.
7. Revisión final: `npm run lint`, `npx tsc --noEmit` y `npm run build` sin errores. Jugar al menos tres circuitos seguidos, guardar una puntuación y comprobar la fila en `public.scores` con `execute_sql` y en `/salon?juego=chispa`. Recorrer los criterios y abrir los otros cuatro motores y un juego simulado.

---

## Criterios de aceptación

- [ ] `npm run lint`, `npx tsc --noEmit` y `npm run build` terminan sin errores.
- [ ] Todo lo de la SPEC GJ-01 anterior sigue funcionando.
- [ ] El nivel 1 usa el circuito ARRABAL y es idéntico al trazado de SPEC GJ-01.
- [ ] Encender los 5 nodos pasa al circuito siguiente. Tras el circuito 6 el nivel 7 vuelve a ARRABAL con velocidad ×1,10.
- [ ] El HUD muestra `Circuito` con el nombre correcto y `Sonido` con `SÍ` o `NO`.
- [ ] Cada circuito usa su tabla de carriles y su tiempo (30, 30, 28, 28, 26 y 25 s).
- [ ] El multiplicador de velocidad no supera 2,0.
- [ ] Al empezar y al subir de nivel aparece el banner "CIRCUITO N — NOMBRE" durante 1,4 s. En ese tiempo el mundo y el tiempo están congelados y los saltos se ignoran.
- [ ] Coches, furgones, camiones, placas, chispa y nodos se dibujan con sprites y no como rectángulos lisos. Los vehículos miran en la dirección de su carril.
- [ ] El salto muestra una breve animación y la colisión sigue evaluándose en la celda destino.
- [ ] Las líneas de ola del canal se mueven y se detienen durante el APAGÓN.
- [ ] Suenan salto, nodo, ciclo, aplastado, disuelto, tiempo agotado, APAGÓN, inicio y fin con los timbres de la tabla.
- [ ] `M` silencia y reactiva el sonido en inicio y partida, y el extra `Sonido` lo refleja. No responde en pausa.
- [ ] El sonido se suspende al pausar y se reanuda al reanudar.
- [ ] Con el sonido bloqueado por el navegador no hay errores en consola.
- [ ] `/juegos/chispa` y la biblioteca muestran los textos `short` y `long` nuevos.
- [ ] El canvas no dibuja HUD, overlay de pausa ni `GAME OVER`. El banner de circuito es el único texto del canvas durante la partida.
- [ ] PAUSA, `P` y `Escape` congelan el juego y muestran "EN PAUSA". Repetir la acción lo reanuda sin saltos.
- [ ] Cada condición de fin abre el modal "FIN DEL JUEGO" una sola vez, y FIN lo abre con la puntuación actual.
- [ ] Escribir en el input del modal no afecta al juego ni dispara `M`.
- [ ] GUARDAR PUNTUACIÓN inserta una fila en `public.scores` con `game_id = 'chispa'` y aparece en `/salon?juego=chispa`.
- [ ] JUGAR DE NUEVO deja el HUD en 0 puntos, 3 vidas, nivel 01, circuito ARRABAL y vuelve a la pantalla de inicio. El estado de silencio se conserva.
- [ ] Salir con SALIR o VOLVER AL VAULT no deja listeners, `requestAnimationFrame` ni `AudioContext` abiertos (en dev con Strict Mode tampoco hay dos loops).
- [ ] `/juegos/rocas/jugar`, `/juegos/caida/jugar`, `/juegos/bloque-buster/jugar` y `/juegos/serpentina/jugar` siguen funcionando igual. Los juegos sin `engine` siguen con la arena simulada.
- [ ] `components/game-player.tsx` no contiene código específico de `chispa`.
- [ ] `public.games` contiene todos los `id` de `GAMES` en `lib/data.ts`.
- [ ] `lib/games/chispa/*` no importa React ni declara estado a nivel de módulo.
- [ ] La consola del navegador no muestra errores ni avisos de hidratación en `/juegos/chispa/jugar`.

---

## Decisiones tomadas y descartadas

- **Sí:** 6 circuitos que se encadenan por nivel, con el circuito 1 igual al trazado de SPEC GJ-01. Da variedad sin tocar la mecánica. Decisión del agente, revisar.
- **No:** niveles generados al azar. Cuesta equilibrarlos y no permiten comparar partidas.
- **Sí:** las vueltas aceleran todo `+0,10` con tope 2,0. Mantiene la progresión infinita y el tope evita que sea imposible.
- **Sí:** sprites vectoriales precocinados en canvas auxiliares. Encajan con el neón del vault y no requieren archivos.
- **No:** copiar o recortar assets de `references/`. Solo hay frutas de SERPENTINA y no encajan con el tema.
- **No:** `assets.md`. No hay inventario de assets que documentar.
- **Sí:** sonido sintetizado con WebAudio y volumen bajo. Cero archivos, cero licencias.
- **No:** música de fondo en bucle. Hace falta mezcla y control de volumen, y no aporta al leaderboard.
- **Sí:** tecla `M` y extra `Sonido` en el HUD React. El canvas no puede mostrar estado de HUD. Decisión del agente, revisar.
- **Sí:** `AudioContext` creado dentro del `keydown` de inicio. Los navegadores lo exigen.
- **Sí:** `reset()` conserva el silencio. Es una preferencia del jugador, no parte de la partida.
- **Sí:** banner de circuito con el mundo congelado 1,4 s. Marca el cambio de circuito y evita que la chispa muera sin haber visto el trazado nuevo.
- **Sí:** salto con animación cosmética y lógica instantánea. Da sensación de movimiento sin riesgo de colisiones a medias.
- **Sí:** el tiempo por cruce baja por circuito (de 30 a 25 s). Presiona sin cambiar la puntuación por tiempo.
- **Sí:** puntuación y APAGÓN sin cambios respecto a SPEC GJ-01. El ajuste fino va en SPEC GJ-03.
- **Sí:** los textos `short` y `long` pasan a describir el juego completo.

---

## Riesgos

| Riesgo                                                 | Mitigación                                                                                         |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Flechas y Espacio hacen scroll de la página            | Fuera de alcance. Si molesta, spec corta con `preventDefault` solo en esas teclas.                 |
| Espacio reactiva el botón PAUSA o FIN con foco         | Los botones hacen `blur()` tras el clic (ya existe).                                               |
| Strict Mode monta el efecto dos veces                  | `destroy()` cancela el loop, quita listeners y cierra el `AudioContext`. Está en los criterios.    |
| `onStats` en cada frame provoca 60 renders por segundo | Solo se emite cuando cambia algún valor. `Circuito` y `Sonido` solo cambian en eventos puntuales.  |
| `onGameOver` dos veces                                 | El motor marca la partida como terminada y emite una sola vez.                                     |
| Al reanudar el mundo o el sonido saltan                | `dt = 0` al reanudar y `sfx.resume()` solo cuando React reanuda.                                   |
| Algún circuito resulta imposible o trivial             | Huecos mínimos garantizados en la tabla y revisión visual. Los números se ajustan en SPEC GJ-03.   |
| El navegador bloquea el audio                          | `unlock()` en un `keydown` y `play` sin efecto si no hay contexto. Sin errores en consola.         |
| Crear sprites cada frame tira del rendimiento          | `createSpriteSheet()` una vez al crear el motor y fondos por circuito precocinados.                |
| Los 6 circuitos descompensan el APAGÓN                 | La energía por avance es igual en todos. Se revisa en SPEC GJ-03.                                  |
| `M` se activa al escribir en el modal                  | El motor ignora los eventos con `target` en `input`, `textarea` o `select`. Está en los criterios. |
| El banner tapa un peligro que ya mató a la chispa      | Con el banner el mundo está congelado y la chispa en la salida, que es zona segura.                |

---

## Qué **no** está en esta spec

- Baterías, placas inestables, racha, vida extra y efectos en canvas (SPEC GJ-03).
- Ajuste fino de constantes (SPEC GJ-03).
- Música de fondo.
- Imágenes y audios como archivos.
- Controles táctiles y móvil jugable.
- Auth, antitrampas, `best` y `plays` reales.
- Tests automatizados.

Cada uno, si se aborda, va en su propia spec.
