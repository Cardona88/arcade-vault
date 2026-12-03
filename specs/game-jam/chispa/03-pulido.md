# SPEC GJ-03 — CHISPA: mecánicas extra, efectos y ajuste fino en `/juegos/chispa/jugar`

> **Estado:** Borrador
> **Depende de:** SPEC 05, SPEC 06, SPEC 07, SPEC GJ-01, SPEC GJ-02
> **Fecha:** 2026-11-28
> **Tema:** Frogger: Cruza la carretera y el río sin convertirte en papilla.
> **Objetivo:** Añadir a CHISPA baterías, placas inestables, racha de saltos, vida extra y efectos en canvas, y ajustar las constantes para que la partida sea difícil, justa y competitiva.

---

## Por qué existe esta spec

SPEC GJ-01 deja el juego jugable y SPEC GJ-02 le da circuitos, sprites y sonido. Falta lo que separa una partida correcta de una partida que engancha: decisiones de riesgo y recompensa más allá del APAGÓN, un final de circuito más tenso y una respuesta visual clara a cada acierto o muerte.

Esta spec añade cuatro mecánicas: **baterías** en la mediana que obligan a desviarse, **placas inestables** en los circuitos avanzados, una **racha** que multiplica los puntos de quien salta sin parar y una **vida extra** cada 10.000 puntos. Añade también efectos en canvas (estela, partículas, destellos, textos flotantes y aviso de tiempo) y un ajuste fino de constantes.

No cambia el contrato común, la base de datos ni los controles.

---

## Alcance

**Dentro:**

- **Baterías.** Al empezar cada cruce, con probabilidad `BATTERY_CHANCE`, aparece una batería en una celda al azar de la mediana (fila 5). Si la chispa aterriza en esa celda la recoge: `+BATTERY_POINTS × racha` y `+ENERGY_PER_BATTERY` de energía. La batería desaparece al recogerla o al terminar el cruce.
- **Placas inestables.** Los carriles marcados `unstable` en `levels.ts` tienen placas que se hunden `SINK_AFTER_S` segundos después de que la chispa se suba a ellas, quedan sumergidas `SUNK_S` segundos y reaparecen. Parpadean durante los últimos `SINK_WARN_S` segundos antes de hundirse. Si la chispa sigue encima al hundirse, muere por `drown`.
- **Racha.** Cada fila nueva o nodo alcanzado en menos de `STREAK_WINDOW_S` desde el avance anterior suma a la racha. El multiplicador (`×1` a `×4`) se aplica a los puntos de fila, de nodo y de batería. No se aplica al bonus de tiempo ni al bonus de ciclo.
- **Vida extra.** Cada `LIFE_EVERY` puntos se gana una vida, con tope `MAX_LIVES`.
- **Efectos en el canvas:**
  - Estela de la chispa de los últimos `TRAIL_LEN` puntos.
  - Partículas al morir, con el color de la causa.
  - Destello circular al encender un nodo y al recoger una batería.
  - Textos flotantes de puntos (`+100`, `+50`, `1UP`).
  - Arco de cuenta atrás del APAGÓN alrededor de la chispa.
  - Marco magenta parpadeante cuando quedan `LOW_TIME_S` segundos o menos.
- Sonidos nuevos: `battery`, `oneup` y `sink`.
- Extra nuevo en el HUD React: `Racha` (`×1` a `×4`).
- Ajuste fino de constantes de SPEC GJ-01 y SPEC GJ-02 (tabla "Constantes que cambian").
- Plantilla de pruebas de ajuste: lista de comprobaciones de equilibrio en la revisión visual.

**Fuera de alcance (para otras specs):**

- Más circuitos, nuevos tipos de vehículo y enemigos con IA.
- Música de fondo.
- Tabla de logros, modos de juego o selector de circuito.
- Controles táctiles y soporte jugable en móvil.
- Pausa automática al cambiar de pestaña y bloqueo del scroll con `preventDefault`.
- Supabase Auth, antitrampas y rate limiting.
- `best` y `plays` reales.
- Tests automatizados.

---

## Modelo de datos

Sin cambios en la base de datos. No hay migración.

### TypeScript

Contrato común (`lib/games/types.ts`): sin cambios. `lib/data.ts` y `registry.ts`: sin cambios.

```ts
// lib/games/chispa/levels.ts (CAMBIA)
export interface LaneDef {
  row: number;
  dir: 1 | -1;
  size: number;
  gap: number;
  speed: number;
  unstable?: boolean; // NUEVO: solo en carriles de canal
}
```

Carriles inestables por circuito (los demás no cambian respecto a SPEC GJ-02):

| Circuito     | Filas con `unstable: true` |
| ------------ | -------------------------- |
| 1 ARRABAL    | ninguna                    |
| 2 AUTOPISTA  | ninguna                    |
| 3 PUERTO     | 3                          |
| 4 TORMENTA   | 2 y 4                      |
| 5 HORA PUNTA | 3                          |
| 6 NÚCLEO     | 1 y 3                      |

```ts
// lib/games/chispa/entities.ts (CAMBIA)
export interface Lane {
  /* … campos de SPEC GJ-01 … */
  unstable?: boolean; // NUEVO, copiado de LaneDef por createLanes
}

export interface Battery {
  col: number; // 1–14, en la fila 5
}

export interface PlatformState {
  stand: number; // segundos seguidos con la chispa encima
  sunk: number; // segundos restantes sumergida (0 = flotando)
}

// platformUnder gana un predicado opcional para ignorar placas hundidas:
export function platformUnder(lane: Lane, cx: number, isSolid?: (index: number) => boolean): number;
```

```ts
// lib/games/chispa/effects.ts (NUEVO) — tipos y funciones puras, sin estado de módulo
export interface TrailPoint {
  x: number;
  y: number;
  age: number;
}
export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}
export interface Flash {
  x: number;
  y: number;
  age: number;
  color: string;
}
export interface Popup {
  x: number;
  y: number;
  text: string;
  age: number;
  color: string;
}

export function stepTrail(trail: TrailPoint[], dt: number): void;
export function spawnParticles(cause: DeathCause, x: number, y: number): Particle[];
export function stepParticles(list: Particle[], dt: number): void;
export function stepFlashes(list: Flash[], dt: number): void;
export function stepPopups(list: Popup[], dt: number): void;
```

Cada lista es estado de la instancia del motor. Las funciones `step*` mutan la lista recibida y quitan los elementos que caducan.

```ts
// lib/games/chispa/sprites.ts (CAMBIA)
export interface SpriteSheet {
  /* … sprites de SPEC GJ-02 … */
  battery: HTMLCanvasElement; // 30×40: pila amarilla con rayo cian
}

// lib/games/chispa/audio.ts (CAMBIA)
export type SfxName =
  /* … nombres de SPEC GJ-02 … */
  "battery" | "oneup" | "sink";
```

Nuevos sonidos:

| `SfxName` | Cuándo                       | Sonido                                          |
| --------- | ---------------------------- | ----------------------------------------------- |
| `battery` | Se recoge una batería        | Seno 880 → 1320 Hz en 0,12 s                    |
| `oneup`   | Se gana una vida extra       | Arpegio cuadrado 523, 659, 784, 1047 Hz, 0,07 s |
| `sink`    | Una placa inestable se hunde | Seno 300 → 120 Hz en 0,25 s                     |

Motor:

```ts
// lib/games/chispa/engine.ts (CAMBIA)
export type ChispaPhase = "ready" | "playing" | "gameover"; // sin cambios
// extras emitidos (en este orden):
//   time, nodes, blackout, circuit, sound  (de SPEC GJ-01 y GJ-02)
//   { key: "streak", label: "Racha", value: "×1" | "×2" | "×3" | "×4" }
```

Cambios de comportamiento:

- **Racha.** El motor guarda `streakCount` y `lastAdvanceT`, con un reloj de partida que solo suma `dt` cuando el mundo corre (no en pausa, banner ni APAGÓN). En cada avance que da puntos (fila nueva o nodo): si `clock − lastAdvanceT ≤ STREAK_WINDOW_S`, `streakCount++`; si no, `streakCount = 1`. El multiplicador es `1 + min(3, floor(streakCount / 4))`. Se reinicia a 0 al morir. Encender un nodo no la reinicia.
- **Orden de cálculo de un avance.** Se calcula la racha, después `puntos × multiplicador` para fila, nodo o batería, y por último los bonus sin multiplicador (tiempo y ciclo).
- **Baterías.** `battery: Battery | null`. Se decide al empezar cada cruce (partida, reaparición tras un nodo o tras una muerte): con probabilidad `BATTERY_CHANCE` se elige una columna al azar entre 1 y 14. Si la chispa aterriza en la fila 5 y su celda es la de la batería, se recoge.
- **Placas inestables.** El motor guarda `Map<string, PlatformState>` con clave `"<fila>:<índice>"`. Cada frame de mundo en marcha: la placa con la chispa encima suma `stand`; las demás ponen `stand = 0`. Si `stand ≥ SINK_AFTER_S`, pasa a `sunk = SUNK_S`, suena `sink` y, si la chispa seguía encima, muere por `drown`. Una placa con `sunk > 0` no sostiene (se pasa como `isSolid` a `platformUnder`) y su `sunk` baja con `dt`. El APAGÓN congela estos temporizadores. Al empezar un circuito el mapa se vacía.
- **Vida extra.** `nextLifeAt = LIFE_EVERY`. Cuando `score ≥ nextLifeAt` y `lives < MAX_LIVES`: `lives++`, suena `oneup`, texto flotante `1UP`. `nextLifeAt += LIFE_EVERY` aunque ya estuviera al tope.
- **Efectos.** Se actualizan con el `dt` limitado de cada frame. Los efectos siguen animándose durante la pausa muerta de `DEATH_PAUSE_S`, pero no durante la pausa de React ni el banner. Al terminar la partida o en `reset()` se vacían todas las listas.
- **Aviso de tiempo.** Si `timeLeft ≤ LOW_TIME_S` y la fase es `playing`, se dibuja un marco magenta de 6 px de ancho con alfa `0,35 + 0,35 × sin(clock × 2π × 4)`.
- **Arco del APAGÓN.** Mientras `freezeTimer > 0`, se dibuja un arco cian de radio 30 px alrededor de la chispa con ángulo proporcional a `freezeTimer / BLACKOUT_S`.

Constantes nuevas:

| Constante            | Valor                                             |
| -------------------- | ------------------------------------------------- |
| `BATTERY_CHANCE`     | 0,6 por cruce                                     |
| `BATTERY_POINTS`     | 50 (× racha)                                      |
| `ENERGY_PER_BATTERY` | 30                                                |
| `SINK_AFTER_S`       | 1,2 s                                             |
| `SINK_WARN_S`        | 0,4 s de parpadeo antes de hundirse               |
| `SUNK_S`             | 2,0 s                                             |
| `STREAK_WINDOW_S`    | 0,9 s                                             |
| `STREAK_STEP`        | 4 avances por escalón de multiplicador            |
| `STREAK_MAX_MULT`    | 4                                                 |
| `LIFE_EVERY`         | 10.000 puntos                                     |
| `MAX_LIVES`          | 5                                                 |
| `LOW_TIME_S`         | 5 s                                               |
| `TRAIL_LEN`          | 6 puntos, vida 0,25 s                             |
| `PARTICLE_COUNT`     | 14 por muerte, vida 0,6 s, velocidad 120–260 px/s |
| `FLASH_S`            | 0,5 s (anillo de 10 a 40 px)                      |
| `POPUP_S`            | 0,9 s (sube 40 px)                                |

Constantes que cambian respecto a SPEC GJ-01 y SPEC GJ-02 (valores de partida del ajuste, a confirmar jugando):

| Constante        | Antes | Ahora | Motivo                                                                               |
| ---------------- | ----- | ----- | ------------------------------------------------------------------------------------ |
| `ENERGY_PER_ROW` | 5     | 4     | Las baterías aportan energía extra. Sin el cambio el APAGÓN sale demasiado a menudo. |
| `BLACKOUT_S`     | 2,5 s | 2,2 s | Con baterías y racha, 2,5 s regala un cruce entero.                                  |
| `DEATH_PAUSE_S`  | 0,7 s | 0,9 s | Deja ver las partículas de la muerte.                                                |
| `INTERLUDE_S`    | 1,4 s | 1,2 s | El banner se hace largo en partidas largas.                                          |

El resto de constantes de SPEC GJ-01 y SPEC GJ-02 no cambia (`CELL`, `MAX_DT`, `MAX_SCORE`, `ROW_POINTS`, `NODE_POINTS`, `TIME_BONUS_PER_S`, `CYCLE_BONUS`, `ENERGY_PER_NODE`, `LAP_SPEED_STEP`, `MAX_SPEED_MULT`, tiempos por circuito y tabla de carriles).

Puntuación máxima: sigue sin cerrarse por la mecánica. Con la racha al máximo, un cruce rápido da `11 × 10 × 4 + 100 × 4 + 50 × 4 + 290 ≈ 1.330`. Un ciclo de 5 nodos más `500 × nivel` queda en unos 7.000 a 8.000 puntos en circuitos bajos. Con 20 s por ciclo en una partida de 10 minutos, la cifra queda por debajo de 250.000, muy lejos de `MAX_SCORE` (10.000.000), que se sigue aplicando con `Math.min`.

Colores nuevos (en `constants.ts`):

| Elemento                 | Color                                               |
| ------------------------ | --------------------------------------------------- |
| Batería (cuerpo)         | `#f5ff00` (`--yellow`)                              |
| Batería (rayo)           | `#00f5ff` (`--cyan`)                                |
| Estela de la chispa      | `#f5ff00` (`--yellow`) con alfa decreciente         |
| Partículas `crash`       | `#ff006e` (`--magenta`)                             |
| Partículas `drown`       | `#00f5ff` (`--cyan`)                                |
| Partículas `timeout`     | `#f5ff00` (`--yellow`)                              |
| Destello de nodo         | `#00ff88` (`--green`)                               |
| Destello de batería      | `#f5ff00` (`--yellow`)                              |
| Texto flotante de puntos | `#e6e9ff` (`--ink`); `1UP` en `#00ff88` (`--green`) |
| Marco de poco tiempo     | `#ff006e` (`--magenta`)                             |
| Arco del APAGÓN          | `#00f5ff` (`--cyan`)                                |
| Placa inestable (borde)  | `#ff006e` (`--magenta`) discontinuo                 |
| Placa hundida            | la placa normal con alfa 0,2                        |

### Estructura de archivos

```
lib/
  data.ts                     # sin cambios
  games/
    types.ts                  # sin cambios
    registry.ts               # sin cambios
    chispa/
      constants.ts            # CAMBIA: constantes nuevas y ajustes
      entities.ts             # CAMBIA: Battery, PlatformState, Lane.unstable, platformUnder con isSolid
      levels.ts               # CAMBIA: unstable en LaneDef y en los circuitos 3–6
      effects.ts              # NUEVO: estela, partículas, destellos y textos flotantes
      sprites.ts              # CAMBIA: sprite battery
      audio.ts                # CAMBIA: battery, oneup y sink
      engine.ts               # CAMBIA: baterías, placas inestables, racha, vida extra, efectos, extra Racha
components/
  games/engine-canvas.tsx     # sin cambios
  game-player.tsx             # sin cambios
app/
  globals.css                 # sin cambios
```

Convenciones (las de SPEC GJ-01 y SPEC GJ-02 más estas):

- `effects.ts` no importa React ni declara estado a nivel de módulo. Las listas viven en la instancia del motor.
- Las listas de efectos tienen tope (`PARTICLE_COUNT` por muerte, 12 destellos y textos como máximo). Si se supera, se descarta el más antiguo.
- Los efectos no cambian la lógica: ninguna colisión depende de ellos.
- Los efectos usan `Math.random` solo para direcciones de partículas y la aparición de baterías.
- `onStats` solo se emite si cambia un valor. `Racha` cambia en eventos puntuales de avance.
- `onGameOver` una vez por partida. Los efectos pendientes se descartan al terminar.
- Puntuación final entera entre 0 y 10.000.000.

### Estados de UI

Sin estados nuevos. El modal "FIN DEL JUEGO" y el ranking usan los estados de SPEC 06.

---

## Plan de implementación

Antes del paso 1, leer en `node_modules/next/dist/docs/` la guía de Client Components y la de `ref` como prop en React 19 (ver `CLAUDE.md`). Aplicar `/frontend-design` en la revisión visual de los efectos y del marco de aviso.

1. Añadir las constantes nuevas y los ajustes en `constants.ts`, y los tipos nuevos en `entities.ts`. Verificación: `npx tsc --noEmit` y `npm run lint` pasan y el juego se comporta como en SPEC GJ-02 salvo los valores ajustados.
2. Implementar la racha y la vida extra en `engine.ts`, con el extra `Racha` y el sonido `oneup`. Verificación: saltar sin parar sube `×2`, `×3` y `×4`, parar la reinicia, y a los 10.000 puntos se gana una vida con tope 5.
3. Implementar baterías: sprite `battery`, aparición, recogida, puntos, energía y sonido. Verificación: la batería aparece en la mediana en torno al 60 % de los cruces y suma `50 × racha` y 30 de energía.
4. Implementar placas inestables: `unstable` en los circuitos 3–6, `PlatformState`, parpadeo, hundimiento y `isSolid`. Verificación: en PUERTO la fila 3 hunde las placas 1,2 s después de subirse, mata si la chispa sigue encima y las placas vuelven a los 2,0 s.
5. Crear `effects.ts` y dibujar estela, partículas, destellos, textos flotantes, arco del APAGÓN y marco de poco tiempo. Verificación: cada efecto se ve en su momento y se vacía al terminar la partida o en JUGAR DE NUEVO.
6. Ajuste fino: jugar al menos tres partidas completas y comprobar la lista de equilibrio (más abajo). Ajustar constantes solo dentro de lo permitido. Verificación: se documentan en la spec los valores finales si difieren de la tabla.
7. Revisión final: `npm run lint`, `npx tsc --noEmit` y `npm run build` sin errores. Guardar una puntuación y comprobar la fila en `public.scores` con `execute_sql` y en `/salon?juego=chispa`. Recorrer los criterios y abrir los otros cuatro motores y un juego simulado.

Lista de equilibrio para el paso 6:

- Un jugador atento supera ARRABAL en su primer intento y los dos primeros circuitos en las primeras partidas.
- El APAGÓN se carga aproximadamente cada 1,5 cruces.
- Ninguna fila de canal deja a la chispa sin placas alcanzables.
- Con racha `×4` es posible mantenerla en un cruce completo, pero sin errores de tiempo.
- La pausa tras una muerte permite ver el efecto sin hacerse larga.
- Una partida típica dura entre 3 y 8 minutos.

---

## Criterios de aceptación

- [ ] `npm run lint`, `npx tsc --noEmit` y `npm run build` terminan sin errores.
- [ ] Todo lo de la SPEC GJ-02 anterior sigue funcionando.
- [ ] Una batería aparece en la mediana en una parte de los cruces. Aterrizar en su celda la recoge, suma `50 × racha` puntos y 30 de energía, suena `battery` y se ve un destello.
- [ ] La batería desaparece al terminar el cruce. Nunca hay más de una.
- [ ] En PUERTO, TORMENTA, HORA PUNTA y NÚCLEO los carriles marcados `unstable` tienen placas con borde magenta discontinuo. En ARRABAL y AUTOPISTA no hay ninguna.
- [ ] Una placa inestable parpadea los 0,4 s previos, se hunde 1,2 s después de subirse y reaparece 2,0 s después.
- [ ] Si la chispa sigue encima cuando la placa se hunde, muere por `drown`. Una placa hundida no sostiene.
- [ ] El APAGÓN congela también los temporizadores de las placas inestables.
- [ ] La racha pasa a `×2` tras 4 avances rápidos, a `×3` tras 8 y a `×4` tras 12. Un avance con más de 0,9 s de espera la reinicia a 1 avance. Morir la reinicia. Encender un nodo no.
- [ ] La racha multiplica los puntos de fila, nodo y batería. No multiplica el bonus de tiempo ni el de ciclo.
- [ ] El HUD React muestra el extra `Racha` con `×1` a `×4`.
- [ ] Al llegar a 10.000, 20.000… puntos se gana una vida con texto `1UP` y sonido `oneup`. Con 5 vidas no se suma otra.
- [ ] La chispa deja una estela corta mientras salta.
- [ ] Al morir aparecen 14 partículas del color de la causa y la pausa de muerte dura 0,9 s.
- [ ] Los nodos y las baterías generan un destello. Los puntos generan un texto flotante.
- [ ] Con el APAGÓN activo se ve un arco cian alrededor de la chispa que se vacía hasta terminar.
- [ ] Con 5 s o menos de tiempo aparece un marco magenta parpadeante. Desaparece al reaparecer o al encender un nodo.
- [ ] Ningún efecto cambia colisiones ni puntuación. Pausa, banner y FIN no dejan efectos colgados y JUGAR DE NUEVO los vacía.
- [ ] Valores ajustados: `ENERGY_PER_ROW` 4, `BLACKOUT_S` 2,2 s, `DEATH_PAUSE_S` 0,9 s e `INTERLUDE_S` 1,2 s, salvo que la revisión visual los modifique y se documente.
- [ ] El canvas no dibuja HUD, overlay de pausa ni `GAME OVER`. Los textos flotantes y el banner son los únicos textos del canvas durante la partida.
- [ ] PAUSA, `P` y `Escape` congelan el juego y los efectos, y muestran "EN PAUSA". Repetir la acción lo reanuda sin saltos.
- [ ] Cada condición de fin abre el modal "FIN DEL JUEGO" una sola vez, y FIN lo abre con la puntuación actual.
- [ ] Escribir en el input del modal no afecta al juego, incluidos `Espacio`, flechas, `WASD` y `M`.
- [ ] GUARDAR PUNTUACIÓN inserta una fila en `public.scores` con `game_id = 'chispa'` y aparece en `/salon?juego=chispa` y en `/juegos/chispa` al recargar.
- [ ] JUGAR DE NUEVO deja el HUD en 0 puntos, 3 vidas, nivel 01, circuito ARRABAL y `Racha ×1`, y vuelve a la pantalla de inicio sin batería ni efectos.
- [ ] Salir con SALIR o VOLVER AL VAULT no deja listeners, `requestAnimationFrame` ni `AudioContext` abiertos (en dev con Strict Mode tampoco hay dos loops).
- [ ] `/juegos/rocas/jugar`, `/juegos/caida/jugar`, `/juegos/bloque-buster/jugar` y `/juegos/serpentina/jugar` siguen funcionando igual. Los juegos sin `engine` siguen con la arena simulada.
- [ ] `components/game-player.tsx` no contiene código específico de `chispa`.
- [ ] `public.games` contiene todos los `id` de `GAMES` en `lib/data.ts`.
- [ ] `lib/games/chispa/*` no importa React ni declara estado a nivel de módulo.
- [ ] La consola del navegador no muestra errores ni avisos de hidratación en `/juegos/chispa/jugar`.

---

## Decisiones tomadas y descartadas

- **Sí:** cuatro mecánicas extra (batería, placa inestable, racha y vida extra). Cada una añade una decisión de riesgo y se implementa sin IA ni físicas. Decisión del agente, revisar.
- **No:** vehículos especiales con IA o patrullas con aviso. Más esfuerzo y más equilibrado que aporta.
- **Sí:** batería solo en la mediana. Obliga a una desviación lateral pero la fila es segura, así que el riesgo es el tiempo y la racha, no la vida.
- **Sí:** probabilidad 0,6 de batería por cruce. Es un valor de partida ajustable.
- **Sí:** placas inestables solo desde PUERTO. ARRABAL y AUTOPISTA siguen siendo el aprendizaje.
- **Sí:** el APAGÓN congela los temporizadores de las placas. Coherente con "congela todo".
- **Sí:** racha por avances rápidos y no por tiempo total. Premia saltar sin parar y castiga esperar, que es lo contrario de lo que hace el APAGÓN. Decisión del agente, revisar.
- **Sí:** la racha no multiplica bonus de tiempo ni de ciclo, para que el multiplicador no se dispare.
- **Sí:** vida extra cada 10.000 puntos con tope 5. Premia partidas largas sin romper la dificultad. Decisión del agente, revisar.
- **Sí:** efectos solo visuales, con listas de tope y sin influir en la lógica.
- **Sí:** el aviso de tiempo se dibuja en el canvas porque el HUD React no puede avisar con el marco de la pantalla. El `Tiempo` del HUD sigue siendo la fuente exacta.
- **Sí:** ajustes de partida a cuatro constantes (`ENERGY_PER_ROW`, `BLACKOUT_S`, `DEATH_PAUSE_S`, `INTERLUDE_S`). El resto se toca solo si la revisión visual lo exige y queda documentado.
- **No:** más circuitos, modos o logros. Cada uno requiere su propia spec.
- **Sí:** puntuación en Supabase con `submitScore`, sin cambios en el leaderboard.

---

## Riesgos

| Riesgo                                                          | Mitigación                                                                                      |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Flechas y Espacio hacen scroll de la página                     | Fuera de alcance. Si molesta, spec corta con `preventDefault` solo en esas teclas.              |
| Espacio reactiva el botón PAUSA o FIN con foco                  | Los botones hacen `blur()` tras el clic (ya existe).                                            |
| Strict Mode monta el efecto dos veces                           | `destroy()` cancela el loop, quita listeners y cierra el `AudioContext`. Está en los criterios. |
| `onStats` en cada frame provoca 60 renders por segundo          | Solo se emite cuando cambia algún valor. La racha cambia solo en avances.                       |
| `onGameOver` dos veces                                          | El motor marca la partida como terminada y emite una sola vez.                                  |
| Al reanudar efectos o racha saltan                              | `dt = 0` al reanudar y el reloj de racha solo suma `dt` con el mundo en marcha.                 |
| Las placas inestables hacen el canal injusto                    | Solo desde PUERTO, 1,2 s de margen, parpadeo previo y huecos de canal de 3 celdas como máximo.  |
| La racha y las baterías disparan la puntuación                  | Multiplicador máximo ×4, sin multiplicar bonus de tiempo ni ciclo. `MAX_SCORE` limita.          |
| La vida extra alarga demasiado las partidas                     | Tope de 5 vidas y 10.000 puntos por vida. El tiempo por cruce sigue corriendo.                  |
| Efectos tapan los peligros                                      | Alfa moderado, tamaños pequeños y listas con tope. Revisión visual con `/frontend-design`.      |
| El marco parpadeante resulta molesto                            | Frecuencia de 4 Hz, alfa máximo 0,7 y solo en los últimos 5 s. Se ajusta en la revisión.        |
| La clave `"<fila>:<índice>"` de las placas cambia entre vueltas | Los índices dependen solo de la geometría del carril y el mapa se vacía al cambiar de circuito. |
| Partículas con `Math.random` dificultan reproducir fallos       | No afectan a la lógica. La batería usa `Math.random` solo para el reparto de apariciones.       |

---

## Qué **no** está en esta spec

- Más circuitos, vehículos nuevos y enemigos con IA.
- Modos de juego, logros y selector de circuito.
- Música de fondo.
- Controles táctiles y móvil jugable.
- Auth, antitrampas, `best` y `plays` reales.
- Tests automatizados.

Cada uno, si se aborda, va en su propia spec.
