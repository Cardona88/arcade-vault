# Registro de auditorías de rendimiento por juego

Estado inicial tomado de la SPEC 17 (medición del 2026-12-12, Chrome, CPU 4x, skin `neon`).

| Fecha      | Juego           | Motor     | Resultado           | Spec                                     | Notas                                                                                                 |
| ---------- | --------------- | --------- | ------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| 2026-12-12 | `chispa`        | chispa    | spec implementada   | `specs/17-rendimiento-motores-chispa.md` | Cachés prerenderizadas, `emitStats` por primitivas, `roadLanes`. Después: 59,9 FPS, p95 0,12–0,16 ms. |
| 2026-12-12 | `serpentina`    | snake     | medido, no aplicado | `specs/17-rendimiento-motores-chispa.md` | `shadowBlur` por segmento en `neon`: 11,1 % del Self time (< 25 %). Después: 59,9 FPS, p95 0,11 ms.   |
| 2026-12-12 | `bloque-buster` | arkanoid  | medido, no aplicado | `specs/17-rendimiento-motores-chispa.md` | `ctx.filter` en bloques grises `neon`: A/B sin diferencia medible. Después: 59,9 FPS, p95 0,32 ms.    |
| 2026-12-12 | `rocas`         | asteroids | medido, no aplicado | `specs/17-rendimiento-motores-chispa.md` | Extra `3x N.Ns` causa ~13 repintados de HUD/s; 3,4 % del Self time. Después: 59,8 FPS, p95 0,50 ms.   |
| 2026-12-12 | `caida`         | tetris    | cumple              | `specs/17-rendimiento-motores-chispa.md` | Sin puntos calientes en la auditoría. Después: 59,9 FPS, p95 0,21 ms.                                 |
