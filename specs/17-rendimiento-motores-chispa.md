# SPEC 17 — Rendimiento de los motores: medidor, arreglos comunes y CHISPA

> **Estado:** Implementado.
> **Depende de:** SPEC 10, SPEC 13, SPEC 14, SPEC 15, SPEC 16
> **Fecha:** 2026-12-12
> **Objetivo:** Medir el coste por frame de los 5 juegos con motor con un medidor propio (`?perf=1`) y Chrome DevTools, y dejarlos todos a 60 FPS con la CPU a 4x quitando los puntos calientes ya identificados: el CSS que repinta encima del canvas, el dibujo de CHISPA y tres casos concretos en SERPENTINA, BLOQUE BUSTER y ROCAS.

---

## Por qué existe esta spec

Nadie ha notado un problema de rendimiento: la spec es **preventiva**. CHISPA (el juego de cruzar carriles) es el motor más reciente y el que más dibuja en cada frame, y una auditoría estática del 2026-12-12 encontró patrones caros en él, en el CSS común del reproductor y en tres motores más. No hay hoy ninguna forma de medir el coste de un frame, así que tampoco hay manera de detectar regresiones.

Esta spec se implementa **después de las SPEC 15 y 16**: ambas reescriben las funciones de dibujo de CHISPA (paleta por skin, `setSkin`, `setInputMode`, pantalla de inicio táctil). Las cachés de esta spec se construyen ya a partir de la `palette` activa y se regeneran en `setSkin` y `setInputMode`.

### Auditoría estática (2026-12-12)

**Común a todos los juegos (CSS del sitio y del reproductor):**

| Dónde                                                     | Qué pasa                                                                                                                                                                                    | Coste estimado                                                            |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `.av-bg::before` (`app/globals.css`, `app/layout.tsx:37`) | Rejilla fija a pantalla completa con `perspective`, `rotateX` y `mask-image` que anima `background-position` (`gridscroll 8s`). Está en todas las páginas, también en `/juegos/[id]/jugar`. | Repintado de una capa grande en **cada frame**, a la vez que el canvas.   |
| `.crt-screen::after` (`app/globals.css`)                  | Scanlines con `mix-blend-mode: multiply` justo encima del canvas.                                                                                                                           | La mezcla se recompone cada vez que el canvas cambia (cada frame).        |
| `.av-nav` (`app/globals.css`)                             | Nav sticky con `backdrop-filter: blur(8px)`.                                                                                                                                                | Solo cuesta si el canvas queda bajo la nav (scroll en `/jugar`). A medir. |

**CHISPA (`lib/games/chispa/engine.ts`, estado tras las SPEC 15 y 16):**

| Función           | Qué pasa                                                                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `drawVehicles`    | `shadowBlur` en **cada vehículo** (≈ 15 por frame en `neon`) y `lanes.filter(...)` nuevo en cada frame.                                          |
| `drawBands`       | Canal (4 olas de 81 puntos con `Math.sin`), carretera, discontinuas y zonas seguras redibujadas enteras cada frame, aunque nunca cambian.        |
| `drawNodes`       | Hexágonos trazados cada frame; `shadowBlur` en cada nodo encendido.                                                                              |
| `drawChispa`      | `shadowBlur` en el rombo cada frame.                                                                                                             |
| `drawStartScreen` | Velo, título con `shadowBlur`, panel, 4 filas de controles con `measureText` repetido y CTA con `shadowBlur`, todo cada frame en fase `"ready"`. |
| `emitStats`       | Crea arrays y strings en **cada frame** (`filter`, `map`, `join`) solo para compararlos con el frame anterior: basura constante para el GC.      |

**Otros motores:**

| Juego         | Dónde                                            | Qué pasa                                                                                                                                 |
| ------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| SERPENTINA    | `lib/games/snake/engine.ts` `drawSnake`          | `shadowBlur` en **cada segmento** con `palette.glow > 0` (`neon`): el coste crece con la longitud.                                       |
| BLOQUE BUSTER | `lib/games/arkanoid/engine.ts` `drawSpriteScene` | `ctx.filter = "brightness(1.2)"` por cada bloque gris en `neon` (`palette.spriteFilters`). `ctx.filter` es de lo más caro del canvas 2D. |
| ROCAS         | `lib/games/asteroids/engine.ts` `emitStats`      | El extra `3x ${tripleShot.toFixed(1)}s` cambia cada 0,1 s: ~10 renders de React por segundo durante el power-up.                         |
| CAÍDA         | —                                                | Sin puntos calientes relevantes. Solo se mide.                                                                                           |

---

## Alcance

**Dentro:**

- Medidor de frames compartido (`lib/games/frame-meter.ts`) integrado en los 5 bucles, activo solo con `?perf=1` y disponible también en producción.
- Overlay de rendimiento en el reproductor (`components/games/perf-overlay.tsx`).
- Protocolo de medición con Chrome DevTools (4x CPU) y tabla de resultados antes/después en esta spec.
- CSS común: scanlines del CRT sin `mix-blend-mode`; fondo global animado con `transform` en todo el sitio.
- Nav: medir su coste en `/jugar`; pasar a fondo opaco en el reproductor **solo si** la medición lo justifica (regla en la decisión 5).
- CHISPA: capa de fondo prerenderizada, sprites prerenderizados (vehículos, nodos, chispa), pantalla de inicio en capa, `emitStats` sin asignaciones.
- SERPENTINA, BLOQUE BUSTER y ROCAS: el arreglo de su punto caliente, **solo si** la medición lo confirma (regla en la decisión 6).
- Documentar el medidor en `CLAUDE.md`.

**Fuera de alcance:**

- Optimizar CAÍDA o cualquier otro punto de los motores que no esté en la auditoría.
- Cambios de jugabilidad, velocidades, hitboxes o puntuación.
- Escalado del canvas a `devicePixelRatio`, `OffscreenCanvas`, Web Workers o WebGL.
- La rejilla animada de la arena simulada (`.game-arena .grid-floor`) y el resto de animaciones CSS del sitio (home, salón, tarjetas).
- Desactivar el fondo animado con `prefers-reduced-motion` (mejora de accesibilidad para otra spec).
- Medir en dispositivos móviles reales como criterio de aceptación (se puede hacer con `?perf=1`, pero el objetivo se valida con throttling).
- Tests automáticos o CI de rendimiento.

---

## Modelo de datos

### Medidor de frames — `lib/games/frame-meter.ts` (nuevo)

```ts
/** Resumen de la ventana de frames medida. */
export interface FrameSample {
  fps: number; // frames por segundo según los intervalos entre rAF
  avgMs: number; // media de update+draw en ms
  p95Ms: number; // percentil 95 de update+draw en ms
  maxMs: number; // peor update+draw de la ventana
  longFrames: number; // intervalos entre rAF > 16,7 ms en la ventana
}

export interface FrameMeter {
  frame: (ts: number) => void; // al inicio de cada callback de rAF (intervalo)
  begin: () => void; // antes de update()
  end: () => void; // después de draw()
  snapshot: () => FrameSample;
  reset: () => void; // al pausar, reanudar y en reset()
}

/** Ventana deslizante de `size` frames sobre Float64Array: sin asignaciones por frame. */
export function createFrameMeter(size?: number): FrameMeter; // size por defecto 120
```

### Contrato de motores — `lib/games/types.ts`

```ts
export interface EngineOptions {
  // … skin, inputMode (existentes)
  perf?: boolean; // true = el motor crea un FrameMeter; ausente/false = coste cero
}

export interface EngineInstance {
  // … existentes
  getPerf?: () => FrameSample | null; // null si el motor se creó sin perf
}
```

Uso en el bucle de cada motor (mismo patrón en los 5):

```ts
const meter = options?.perf ? createFrameMeter() : null;

const loop = (ts: number) => {
  if (destroyed) return;
  meter?.frame(ts);
  if (!paused) {
    meter?.begin();
    update(dt);
    draw();
    meter?.end();
  }
  // …
};
```

### Reproductor

- `EngineCanvasHandle` gana `getPerf: () => FrameSample | null`.
- `EngineCanvas` lee `?perf=1` con `new URLSearchParams(window.location.search)` **dentro del efecto que crea el motor** (solo cliente; sin `useSearchParams`, que obligaría a otro `<Suspense>`) y lo pasa en `EngineOptions.perf`.
- `GamePlayer` decide si muestra el overlay con la misma lectura en un `useEffect` (estado `perfEnabled`, `false` en servidor).
- `PerfOverlay` recibe una función `read: () => FrameSample | null`, la consulta cada 500 ms con `setInterval` y pinta una línea:

```
FPS 60 · 2,1 ms · p95 3,4 · máx 7,9 · >16,7: 0
```

Se coloca sobre la esquina superior izquierda de `.crt-screen`, con `pointer-events: none`, fuente `--mono` a 11 px, fondo `rgba(0,0,0,0.7)` y clase `av-perf`. Con el motor sin datos muestra `PERF: sin datos`.

### CHISPA — cachés prerenderizadas (`lib/games/chispa/sprites.ts`, nuevo)

Todas son `HTMLCanvasElement` creados con `document.createElement("canvas")` (como `createCrtLayer`), a la resolución interna de 800×600, y se construyen a partir de la `palette` activa de la SPEC 15.

```ts
export interface ChispaSprites {
  background: HTMLCanvasElement; // 800×600: drawBands completo (canal, olas, carretera, discontinuas, zonas seguras)
  vehicles: Map<string, HTMLCanvasElement>; // clave `${size}|${dir}|${color}`, con glow y margen
  nodeOn: HTMLCanvasElement; // hexágono encendido con glow
  nodeOff: HTMLCanvasElement; // hexágono apagado
  chispa: HTMLCanvasElement; // rombo vivo con halo y núcleo
  startScreen: HTMLCanvasElement; // 800×600: velo, título, textos, panel y controles (sin CTA)
  cta: HTMLCanvasElement; // texto de la CTA con su glow
}

export const SPRITE_GLOW_PAD = 2; // margen = glow × SPRITE_GLOW_PAD por lado, para no recortar el halo

export function createChispaSprites(
  palette: ChispaPalette,
  pixelFont: string,
  inputMode: InputMode,
): ChispaSprites;
```

- Se crean en `createChispaGame` y se regeneran **enteras** en `setSkin` y en `setInputMode` (la pantalla de inicio y la CTA dependen del modo; las SPEC 15 y 16 ya llaman a `draw()` después).
- Vehículos: como máximo 10 claves (5 carriles de carretera × 2 colores alternos, con su `size` y `dir`).
- Las animaciones de muerte (onda de ahogo, aspa de choque y rombo apagado) **siguen siendo vectoriales**: duran `DEATH_PAUSE_S` y solo hay una a la vez.
- Fuente: `createChispaSprites` espera a `document.fonts.ready` antes de dibujar textos; si aún no ha cargado, la pantalla de inicio se dibuja vectorial (como hoy) y la capa se construye cuando la promesa resuelve.

### CHISPA — `emitStats` sin asignaciones

- Contador `litCount` mantenido en `reachNode` e `initGame` (sustituye a `nodesLit.filter(Boolean).length`).
- Comparación por primitivas con el frame anterior: `score`, `lives`, `level`, `Math.ceil(timeLeft)`, `litCount` y el estado del APAGÓN (`Math.ceil(freezeTimer)`, `energy >= ENERGY_MAX`, `Math.floor(energy)`). El array `extras` solo se construye cuando algo cambia.
- `roadLanes: Lane[]` calculado en `initGame` (sustituye al `lanes.filter(...)` de `drawVehicles`).

### Otros motores (si la regla de la decisión 6 se cumple)

- **SERPENTINA:** el cuerpo se dibuja como **un solo path** (`rect` por segmento y un `fill()` con `shadowBlur` aplicado una vez); la cabeza sigue aparte con `palette.glow * HEAD_GLOW_FACTOR`. Dos sombras por frame en lugar de N.
- **BLOQUE BUSTER:** por cada color con entrada en `palette.spriteFilters`, se prerenderiza su sprite filtrado en un canvas al crear el motor y en `setSkin`; `drawSpriteScene` usa ese canvas sin tocar `ctx.filter`.
- **ROCAS:** el extra pasa a segundos enteros, `3x ${Math.ceil(tripleShot)} s` (mismo formato que `ACTIVO N s` de CHISPA): un render por segundo.

### Estructura de archivos

| Archivo                                                        | Cambio                                                                                                                                                            |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lib/games/frame-meter.ts`                                     | **Nuevo.** `createFrameMeter`, `FrameMeter`, `FrameSample`.                                                                                                       |
| `lib/games/types.ts`                                           | `EngineOptions.perf?`, `EngineInstance.getPerf?`.                                                                                                                 |
| `lib/games/{asteroids,tetris,arkanoid,snake,chispa}/engine.ts` | Medidor en el bucle y `getPerf`.                                                                                                                                  |
| `lib/games/chispa/sprites.ts`                                  | **Nuevo.** `createChispaSprites`.                                                                                                                                 |
| `lib/games/chispa/engine.ts`                                   | Dibujo con cachés, `emitStats` por primitivas, `roadLanes`, regeneración en `setSkin`/`setInputMode`.                                                             |
| `lib/games/snake/engine.ts`                                    | Cuerpo en un solo path (si aplica).                                                                                                                               |
| `lib/games/arkanoid/engine.ts`                                 | Sprites filtrados prerenderizados (si aplica).                                                                                                                    |
| `lib/games/asteroids/engine.ts`                                | Extra del triple disparo en segundos enteros (si aplica).                                                                                                         |
| `components/games/engine-canvas.tsx`                           | Lectura de `?perf=1`, `EngineOptions.perf`, `getPerf` en el handle.                                                                                               |
| `components/games/perf-overlay.tsx`                            | **Nuevo.** Overlay de medición.                                                                                                                                   |
| `components/game-player.tsx`                                   | `perfEnabled` y `<PerfOverlay>` dentro de `.crt-screen`.                                                                                                          |
| `app/layout.tsx`                                               | `.av-bg` pasa a contener `<div className="av-bg-floor"><div className="av-bg-lines" /></div>`.                                                                    |
| `app/globals.css`                                              | `.av-bg::before` → `.av-bg-floor`/`.av-bg-lines` con `transform`; `.crt-screen::after` sin `mix-blend-mode`; `.av-perf`; nav opaca en el reproductor (si aplica). |
| `CLAUDE.md`                                                    | Medidor `?perf=1` y patrón del bucle en «Motores de juego».                                                                                                       |

### CSS común

- **Scanlines:** `.crt-screen::after` pierde `mix-blend-mode: multiply` y mantiene `rgba(0, 0, 0, 0.18)`. Es el mismo resultado: negro al 18 % con `multiply` da `c × 0,82`, igual que negro al 18 % con mezcla normal.
- **Fondo global:** `.av-bg-floor` hereda posición, tamaño, `transform: perspective(600px) rotateX(60deg)`, `transform-origin`, `mask-image`, `opacity` y `overflow: hidden` del antiguo `::before`, **sin animación**. Dentro, `.av-bg-lines` lleva las dos `linear-gradient` de 60 px, es 60 px más alto (`top: -60px`) y se anima con `@keyframes av-floor-slide { to { transform: translateY(60px); } }` a `8s linear infinite`. La máscara queda quieta y solo se mueven las líneas: misma imagen, sin repintado (solo compositor). `@keyframes gridscroll` se conserva para `.game-arena .grid-floor`.
- **Nav (si aplica):** `body:has(.player-stage) .av-nav { backdrop-filter: none; background: rgba(10, 10, 15, 0.96); }`. Sin JavaScript.

---

## Protocolo de medición

- Build de producción: `npm run build && npm run start`, Chrome estable, ventana de 1440×900, sin extensiones (perfil de invitado), pantalla a 60 Hz (en una de 120 Hz el objetivo de FPS es el 95 % de la frecuencia).
- DevTools → Performance → **CPU: 4x slowdown**. Grabación de 20 s por escenario, con `?perf=1` en la URL.
- Se anota, por escenario: FPS medio y `p95Ms` del overlay al final de la grabación, y de DevTools el tiempo total de _Scripting_, _Rendering_ y _Painting_ de la grabación. Para atribuir coste a una función, el _Bottom-Up_ del perfil.
- **Paint flashing** (DevTools → Rendering) durante una partida: no debe destellar nada fuera del canvas.
- Escenarios (el peor caso alcanzable jugando en ~2 min, en la skin con glow, `neon`):

| Juego         | Escenario                                                                                   |
| ------------- | ------------------------------------------------------------------------------------------- |
| CHISPA        | A) pantalla de inicio; B) partida en nivel 1 con tráfico; C) partida con el APAGÓN activo.  |
| SERPENTINA    | Partida con longitud ≥ 40.                                                                  |
| BLOQUE BUSTER | Nivel 1 con todos los bloques y la pelota en juego.                                         |
| ROCAS         | Oleada 2 o más con el triple disparo activo.                                                |
| CAÍDA         | Partida a mitad de tablero.                                                                 |
| Nav           | `/juegos/chispa/jugar` con el scroll que deja el canvas bajo la nav, escenario B de CHISPA. |

### Resultados

Rellenada al implementar (paso 1 «antes», paso 8 «después»). FPS y p95 son la media de las lecturas del overlay durante la grabación; _Paint_ es el tiempo total de pintado, rasterizado y composición en los 20 s de la traza (≈ 1 200 frames).

**Cómo se midió.** La grabación se automatizó con `puppeteer-core` sobre Chrome estable con ventana (no _headless_), perfil temporal sin extensiones, 1440×900 y 60 Hz, contra `npm run build && npm run start`, con `Emulation.setCPUThrottlingRate` a 4x (lo mismo que _CPU: 4x slowdown_ de DevTools), traza de DevTools (`devtools.timeline`) y perfil de CPU con _source maps_ para el _Bottom-Up_. Para llegar a cada escenario en ~2 s se compiló con parches **temporales, nunca commiteados**, que solo fuerzan el estado: SERPENTINA arranca con longitud 44 y quieta, ROCAS en oleada 2 con el triple disparo recargado e invulnerable y disparando, BLOQUE BUSTER con la paleta siguiendo a la pelota, CAÍDA con 10 filas llenas, CHISPA sin muertes y con el APAGÓN recargado en C. Máquina: Mac con Apple Silicon.

**Lectura del «antes».** Todos los escenarios ya cumplen el objetivo (≥ 58 FPS, p95 ≤ 6 ms): con un Apple Silicon a 4x el trabajo de `update`+`draw` no pasa de 0,5 ms. Lo que sí confirma la traza es el repintado del CSS común: `.av-bg` y el documento se pintan **en cada frame** en los 8 escenarios (~1 200 _Paint_ en 20 s), y en ROCAS el HUD se repinta ~13 veces por segundo por el extra del triple disparo. El coste de `shadowBlur` y `ctx.filter` no aparece en el _scripting_: se paga al rasterizar en la GPU, dentro de _Paint_. La columna `>16,7` del overlay no sirve como indicador a 60 Hz: los intervalos rondan 16,67 ms y la mitad supera el umbral por décimas.

**Nav (paso 3).** Con el canvas bajo la nav sticky (escenario «Nav», CHISPA B) la traza no registra ningún _Paint_ de `.av-nav` ni de sus hijos, y _Painting_ total es el mismo que en CHISPA B sin scroll (986 frente a 998 ms en 20 s); FPS 59,9. No llega a los 2 ms por frame ni baja de 58 FPS: la nav opaca **no se aplica**.

**Otros motores (paso 7, regla 6).** Los tres escenarios cumplen el objetivo, así que decide el peso de la función señalada en el _Bottom-Up_ (_Self time_ del perfil de 20 s con CPU 4x):

- **SERPENTINA:** el bucle de segmentos de `drawSnake` suma el 11,1 % (y, aunque se le atribuyera todo el `fillRect` nativo, 22,8 %). Por debajo del 25 %: **no se aplica** el cuerpo en un solo path.
- **BLOQUE BUSTER:** `drawSpriteScene` tiene un 6,8 % propio; el `drawImage` nativo pesa un 33,7 %, pero es el de todos los sprites, no el del filtro. Una prueba A/B en el mismo build, quitando solo `ctx.filter` de los bloques grises, no cambia nada medible (`drawImage` 35,6 % con filtro y 41,9 % sin él; _Painting_ 539 y 634 ms en 20 s: ruido). El coste de `ctx.filter` no llega al 25 %: **no se aplica**.
- **ROCAS:** `emitStats` no aparece entre las 12 funciones con más _Self time_; el render de `GamePlayer` que provoca supone un 3,4 % y el repintado del HUD (~13 por segundo) 12,8 ms en 20 s. **No se aplica**: el HUD sigue mostrando `3x N.Ns`.

**Coste del overlay** (CHISPA B, mismo escenario con y sin `?perf=1`): +45 ms de _scripting_ en 20 s (≈ 0,04 ms por frame). Tras la medición se cambió `toLocaleString` por un `Intl.NumberFormat` reutilizado, que era lo más caro del overlay.

| Escenario                  | FPS antes | p95 antes (ms) | Paint antes (ms) | FPS después | p95 después (ms) | Paint después (ms) | Arreglo aplicado                                                        |
| -------------------------- | --------- | -------------- | ---------------- | ----------- | ---------------- | ------------------ | ----------------------------------------------------------------------- |
| CHISPA A — inicio          | 59,9      | 0,46           | 1 251            | 59,8        | 0,11             | 253                | CSS común (paso 2) + capas de inicio y CTA (paso 6)                     |
| CHISPA B — tráfico         | 59,9      | 0,24           | 998              | 59,9        | 0,12             | 305                | CSS común (paso 2) + fondo y sprites (pasos 4–5) + `emitStats` (paso 6) |
| CHISPA C — APAGÓN          | 59,9      | 0,25           | 1 057            | 59,9        | 0,16             | 400                | CSS común (paso 2) + fondo y sprites (pasos 4–5) + `emitStats` (paso 6) |
| SERPENTINA — longitud ≥ 40 | 59,8      | 0,22           | 1 156            | 59,9        | 0,11             | 304                | CSS común (paso 2); cuerpo en un path: medido, no aplicado (regla 6)    |
| BLOQUE BUSTER — nivel 1    | 59,8      | 0,41           | 1 333            | 59,9        | 0,32             | 565                | CSS común (paso 2); sprites filtrados: medido, no aplicado (regla 6)    |
| ROCAS — triple disparo     | 59,9      | 0,31           | 1 139            | 59,8        | 0,50             | 622                | CSS común (paso 2); segundos enteros: medido, no aplicado (regla 6)     |
| CAÍDA — mitad de tablero   | 59,8      | 0,31           | 1 042            | 59,9        | 0,21             | 364                | CSS común (paso 2); motor: medido, no aplicado (fuera de alcance)       |
| Nav sobre el canvas        | 59,9      | 0,21           | 986              | 59,8        | 0,14             | 343                | CSS común (paso 2); nav opaca: medido, no aplicado (regla 5)            |

**Lectura del «después».** Todos los escenarios siguen a 60 FPS con p95 ≤ 0,5 ms. El _Painting_ baja entre un 45 % y un 80 % en todos: con el fondo animado por `transform` el documento solo se pinta cuando cambia el HUD o el overlay (de ~1 200 _Paint_ en 20 s a 33–69, y 281 en ROCAS por su HUD). En CHISPA el _scripting_ baja de 140 a 76 ms (B) y de 251 a 69 ms (A) en 20 s, y el _Bottom-Up_ queda dominado por `drawImage`. Con el overlay desactivado, CHISPA B gasta 64 ms de _scripting_ frente a 76 con él.

**Comprobación visual** (capturas del canvas con el mundo congelado, comparadas píxel a píxel con las de antes de la spec, en `clasico`, `neon` y `retro`):

- CHISPA partida y APAGÓN: diferencia máxima de 5/255 por canal (redondeo al componer sprites con alfa). Halos completos.
- CHISPA inicio (teclado y táctil): mismas métricas de texto; solo cambia el suavizado de los bordes de las letras, que no se distingue ni ampliado 4x. Para conseguirlo, las capas con texto aplican el mismo `letter-spacing` que Chrome hereda del CSS en el canvas visible (0,28 px por carácter con DPR 2) y que un canvas fuera del DOM no hereda.
- Cambio de skin en caliente (`clasico` → `neon` → `retro` → `clasico`) y de teclado a táctil y vuelta en la pantalla de inicio: idéntico a cargar la página con esa skin y ese modo (0 píxeles con diferencia > 8).
- SERPENTINA y BLOQUE BUSTER: sin cambios en el motor; capturas idénticas.
- Home y `/juegos/<id>/jugar`: el fondo y las scanlines del CRT se ven igual.

---

## Plan de implementación

1. **Medidor y overlay.** `frame-meter.ts`, `perf?`/`getPerf?` en el contrato, integración en los 5 bucles, `EngineCanvas`, `PerfOverlay` y estilos `.av-perf`. Medir todos los escenarios y rellenar las columnas «antes». Sin `?perf=1` nada cambia.
2. **CSS común.** Scanlines sin `mix-blend-mode`; fondo global con `.av-bg-floor`/`.av-bg-lines` y `transform`. Comparar capturas de la home y de `/jugar` antes/después y comprobar con _Paint flashing_ que el fondo ya no repinta.
3. **Nav.** Medir el escenario «Nav». Aplicar la regla de la decisión 5 y anotar el resultado en la tabla (aplicado o «medido, no aplicado»).
4. **CHISPA — fondo.** `sprites.ts` con la capa `background`; `drawBands` pasa a un `drawImage`. Regeneración en `setSkin`.
5. **CHISPA — sprites.** Vehículos, nodos y chispa viva desde las cachés; `roadLanes`. Ningún `shadowBlur` en el dibujo por frame salvo en las animaciones de muerte.
6. **CHISPA — inicio y stats.** Capas `startScreen` y `cta` (regeneradas en `setSkin` y `setInputMode`, con espera a `document.fonts.ready`); `emitStats` por primitivas con `litCount`.
7. **Otros motores.** Para SERPENTINA, BLOQUE BUSTER y ROCAS: aplicar la regla de la decisión 6 con los datos del paso 1 y, si se cumple, su arreglo. Anotar el resultado en la tabla.
8. **Cierre.** Medir todos los escenarios «después», completar la tabla, comparar capturas de las 3 skins de los juegos tocados, documentar en `CLAUDE.md`, y pasar `npm run lint`, `npx tsc --noEmit` y `npm run build`.

Cada paso deja el sitio funcionando y con el mismo aspecto.

---

## Criterios de aceptación

**Medidor:**

- [ ] Con `?perf=1` en `/juegos/<id>/jugar` de los 5 juegos con motor aparece el overlay con FPS, media, p95, máximo y frames largos, actualizado cada 500 ms, también con `npm run start`.
- [ ] Sin `?perf=1` el overlay no se renderiza y ningún motor crea un `FrameMeter` (`getPerf()` devuelve `null`).
- [ ] `createFrameMeter` no asigna memoria por frame (solo `Float64Array` creados en la construcción).
- [ ] El overlay no intercepta clics ni toques (`pointer-events: none`) y no tapa el mando táctil.
- [ ] La arena simulada (juegos sin motor) no muestra el overlay ni falla con `?perf=1`.

**Objetivo de rendimiento (Chrome, 4x CPU, build de producción, skin `neon`):**

- [ ] Cada escenario de la tabla alcanza ≥ 58 FPS de media (≥ 95 % de la frecuencia de refresco) en la medición «después».
- [ ] Cada escenario de los 5 motores tiene `p95Ms` ≤ 6 ms en la medición «después».
- [ ] La tabla «Resultados» está completa: ninguna celda vacía y cada fila con su arreglo aplicado o «medido, no aplicado».

**CSS común:**

- [ ] `.crt-screen::after` no usa `mix-blend-mode` y las capturas del reproductor antes/después no muestran diferencia visible.
- [ ] Con _Paint flashing_ activo durante una partida, no destella ninguna zona fuera del canvas (ni el fondo ni el marco CRT).
- [ ] La rejilla del fondo se sigue moviendo a la misma velocidad en la home y en el resto de páginas, y su degradado de transparencia no salta al reiniciar el ciclo.
- [ ] `.game-arena .grid-floor` sigue animándose como antes.

**CHISPA:**

- [ ] `drawBands`, `drawVehicles`, `drawNodes` y `drawChispa` (vivo) no asignan `shadowBlur` ni recorren `Math.sin` en cada frame: dibujan con `drawImage` desde `ChispaSprites`.
- [ ] Las capturas de CHISPA en `clasico`, `neon` y `retro` (inicio, partida y APAGÓN) no muestran diferencias visibles respecto a las de antes de la spec, y ningún halo aparece recortado.
- [ ] Cambiar de skin en caliente redibuja el fondo, los vehículos, los nodos, la chispa y la pantalla de inicio con la paleta nueva en el mismo frame.
- [ ] Cambiar entre teclado y táctil en la pantalla de inicio muestra los textos de la SPEC 16 correspondientes.
- [ ] `emitStats` no crea arrays ni strings en frames sin cambios (comprobado leyendo el código: la construcción de `extras` queda dentro del `if` de cambio).
- [ ] La jugabilidad no cambia: colisiones, arrastre en el canal, APAGÓN, nodos y puntuación funcionan como en la SPEC 14.

**Otros motores:**

- [ ] SERPENTINA en `neon`: si se aplicó el arreglo, el cuerpo usa un solo `fill()` con sombra por frame y las capturas no muestran diferencia visible.
- [ ] BLOQUE BUSTER en `neon`: si se aplicó el arreglo, `ctx.filter` no se asigna dentro de `draw()` y los bloques grises se ven igual.
- [ ] ROCAS: si se aplicó el arreglo, el HUD muestra `3x N s` y cambia una vez por segundo.

**General:**

- [ ] `npm run lint`, `npx tsc --noEmit` y `npm run build` terminan sin errores.
- [ ] `CLAUDE.md` documenta `?perf=1`, `frame-meter.ts` y el patrón del bucle.
- [ ] `game-player.tsx` y `engine-canvas.tsx` siguen sin conocer ningún juego concreto.

---

## Decisiones tomadas y descartadas

1. **Spec preventiva con auditoría + arreglo común** (elegida) frente a «solo CHISPA» (deja sin tocar el CSS que afecta a todos) o «los 5 motores a fondo» (demasiado grande, habría que partirla). Los otros motores solo entran con sus puntos calientes ya vistos.
2. **Medidor propio + DevTools** (elegida). El overlay detecta regresiones al momento y sirve en un móvil real; DevTools atribuye el coste a funciones y mide pintado y composición, que el overlay no ve. Descartado «solo DevTools» (no queda nada para el futuro) y «solo overlay» (no ve el CSS).
3. **Overlay también en producción con `?perf=1`** (elegida) frente a solo desarrollo: permite medir el build desplegado en un móvil. Sin el parámetro, el coste es cero (no se crea el medidor).
4. **Objetivo: 60 FPS y p95 ≤ 6 ms con 4x CPU** (elegido) frente a «60 FPS sin throttling» (no representa un móvil de gama media) o «mejor que antes» (no es verificable). 6 ms deja margen dentro de los 16,7 ms del frame para el navegador.
5. **Nav solo si la medición lo muestra** (elegida). Regla: se aplica la nav opaca en el reproductor si, en el escenario «Nav», _Painting_ + _Composite_ atribuibles a la nav superan 2 ms por frame o los FPS bajan de 58. Descartado quitar el blur sin medir (cambio visual quizá innecesario).
6. **Puntos calientes de otros motores solo si la medición los confirma** (elegida). Regla: se aplica el arreglo si su escenario incumple el objetivo **o** si la función señalada supone ≥ 25 % del _Self time_ de scripting del motor en el _Bottom-Up_. Si no, se anota «medido, no aplicado».
7. **Cambios visuales solo si son imperceptibles** (elegida): se cambia la técnica (capas y sprites prerenderizados, una sombra por path) sin cambiar el aspecto. Descartado reducir o quitar el glow.
8. **Fondo global animado con `transform` en todo el sitio** (elegida) frente a detenerlo solo en `/jugar` (deja el problema en el resto de páginas) o ambas (la rejilla quieta durante la partida es un cambio visual innecesario si ya no repinta). La máscara pasa a un contenedor quieto para que no salte con el ciclo.
9. **Después de las SPEC 15 y 16** (elegida): las cachés de CHISPA se construyen sobre la `palette` y el `inputMode` que esas specs introducen. Descartado ir antes (habría que reescribir ambas specs).
10. **Cachés con `document.createElement("canvas")`**, como `createCrtLayer`, en lugar de `OffscreenCanvas` (soporte desigual en Safari y sin beneficio sin workers).
11. **Lectura de `?perf=1` con `window.location.search` dentro de efectos** en lugar de `useSearchParams`: evita otro `<Suspense>` con `cacheComponents` y el valor solo se necesita en cliente.
12. **ROCAS con segundos enteros** (`3x N s`): un render por segundo y el mismo formato que el APAGÓN de CHISPA. Es el único cambio visible de la spec y solo se aplica si la regla 6 se cumple.
13. **Animaciones de muerte de CHISPA vectoriales**: duran un instante y solo hay una a la vez; cachearlas complica sin ganancia medible.

---

## Riesgos

| Riesgo                                                                               | Mitigación                                                                                                                             |
| ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Halos recortados en los sprites prerenderizados.                                     | Margen `glow × SPRITE_GLOW_PAD` por lado; criterio de capturas sin recortes en las 3 skins.                                            |
| Cachés obsoletas tras cambiar de skin o de modo de entrada.                          | `setSkin` y `setInputMode` regeneran **todas** las cachés; criterio de cambio en caliente.                                             |
| La fuente pixel no ha cargado cuando se prerenderiza la pantalla de inicio.          | Espera a `document.fonts.ready`; mientras tanto, dibujo vectorial como hoy.                                                            |
| `drawImage` en coordenadas fraccionarias suaviza los bordes distinto que `fillRect`. | Mismo antialiasing por defecto (`imageSmoothingEnabled`); se valida con capturas. No se redondea la x (evita saltos a baja velocidad). |
| Un solo path con sombra en SERPENTINA suma menos brillo donde se solapan segmentos.  | Se compara con capturas; si se nota, se descarta el arreglo y se anota en la tabla.                                                    |
| El throttling 4x no representa todos los móviles.                                    | El overlay permite medir en un móvil real con `?perf=1`; queda como comprobación opcional.                                             |
| Las mediciones varían entre ejecuciones.                                             | Misma máquina, mismo perfil de invitado, 20 s por escenario; si un valor queda en el límite, se repite y se anota la media de 3.       |
| El propio overlay añade coste.                                                       | Un render de React cada 500 ms y lecturas de un `Float64Array`; se mide una vez con y sin overlay en CHISPA B.                         |

---

## Qué **no** está en esta spec

- Optimizar CAÍDA o cualquier punto no listado en la auditoría.
- `devicePixelRatio`, `OffscreenCanvas`, workers o WebGL.
- Animaciones CSS del resto del sitio y la arena simulada.
- `prefers-reduced-motion` para el fondo global.
- Pruebas de rendimiento automáticas o en CI.
