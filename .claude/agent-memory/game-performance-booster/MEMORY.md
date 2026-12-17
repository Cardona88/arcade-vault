# Memoria de game-performance-booster

- Registro de auditorías: [audits.md](audits.md). Consultarlo antes de auditar y actualizarlo al terminar.

## Estado del contrato de rendimiento (revisado 2026-12-16)

- SPEC 17 implementada (2026-12-12): medidor `lib/games/frame-meter.ts`, `EngineOptions.perf`, `EngineInstance.getPerf`, overlay `components/games/perf-overlay.tsx` con `?perf=1`, integrado en los 5 motores.
- CSS común arreglado: `.av-bg-floor`/`.av-bg-lines` animan con `transform`; `.crt-screen::after` sin `mix-blend-mode`; nav con blur mantenida (medida, no aplicada por la regla 5).
- CHISPA dibuja desde cachés de `lib/games/chispa/sprites.ts` (fondo, vehículos, nodos, chispa, inicio, CTA), regeneradas en `setSkin` y `setInputMode`. Es la implementación de referencia.

## Lecciones de la SPEC 17

- En Apple Silicon a 4x, `update`+`draw` de los 5 motores no pasaba de 0,5 ms: el coste real estaba en _Paint_ (CSS que repintaba cada frame), no en _scripting_.
- El coste de `shadowBlur` y `ctx.filter` se paga al rasterizar (dentro de _Paint_), no aparece en el _Bottom-Up_ de scripting.
- La columna `>16,7` del overlay no sirve como indicador a 60 Hz: los intervalos rondan 16,67 ms.
- Un canvas fuera del DOM no hereda el `letter-spacing` del CSS: las capas con texto deben aplicarlo a mano.
- `toLocaleString` por render es caro: reutilizar un `Intl.NumberFormat`.

## Lecciones de la re-auditoría del 2026-12-16 (rocas, caida, bloque-buster, serpentina)

- La SPEC 17 solo midió el escenario «jugando». La pantalla de inicio (`phase === "ready"`) de ROCAS, CAÍDA, BLOQUE BUSTER y SERPENTINA se redibuja cada frame con `measureText` y glow en el título y la CTA, sin capa prerenderizada, y nunca se ha medido. Al auditar un motor, incluir el escenario «pantalla de inicio» en la medición.
- `.av-bg::after` (`app/globals.css:116-128`, scanlines globales) mantiene `mix-blend-mode: overlay` y quedó fuera de la SPEC 17, que solo arregló `.av-bg::before` y `.crt-screen::after`. Pendiente medir Paint y Composite con y sin él en `/jugar`.
- Si un juego ya figura como «medido, no aplicado» y `git log -- lib/games/<motor>/` no muestra cambios de dibujo, basta una re-auditoría estática breve. Para reabrir un punto caliente hace falta una medición nueva.
- En motores con pocas entidades, `filter`/`concat`/spread por frame y `save`/`restore` por entidad no justifican spec (regla 6).
