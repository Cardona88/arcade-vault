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
