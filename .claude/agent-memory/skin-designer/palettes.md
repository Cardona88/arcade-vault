# Registro de skins por juego

| Fecha      | Juego           | Motor     | Skin      | Estado    | Spec                      | Notas                                                                                                               |
| ---------- | --------------- | --------- | --------- | --------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| 2026-12-02 | `rocas`         | asteroids | `clasico` | implementada | `specs/10-skins-rocas.md` | Blanco sobre `#000000`, asteroide `#a0a0a0`, power-up `#33ff66`, sin glow. Contraste mín. 8.03:1.                   |
| 2026-12-02 | `rocas`         | asteroids | `neon`    | implementada | `specs/10-skins-rocas.md` | Hex actuales de `COLORS` + glow 10/20. Contraste mín. 5.48:1 (magenta).                                             |
| 2026-12-02 | `rocas`         | asteroids | `retro`   | implementada | `specs/10-skins-rocas.md` | Fondo `#030803`, medio `#46d65a`, brillante `#b6ffb0`, trazo 2 px, scanlines+viñeta prerrenderizadas. Mín. 10.60:1. |
| 2026-11-30 | `caida`         | tetris    | `clasico` | sin skin  | —                         | `COLORS` + `PIECE_COLORS` (8 piezas).                                                                               |
| 2026-11-30 | `caida`         | tetris    | `neon`    | sin skin  | —                         | Base: colores actuales.                                                                                             |
| 2026-11-30 | `caida`         | tetris    | `retro`   | sin skin  | —                         | 8 piezas a distinguir con paleta limitada.                                                                          |
| 2026-12-02 | `bloque-buster` | arkanoid  | `clasico` | implementada | `specs/11-skins-bloque-buster.md` | Vectorial plano (arcoíris, azul `#2f6df0`, verde `#12801f`), paleta `#d8d8d8`, pelota cuadrada, sin glow. Mín. 4.13:1; par adyacente mín. 1.33. |
| 2026-12-02 | `bloque-buster` | arkanoid  | `neon`    | implementada | `specs/11-skins-bloque-buster.md` | Spritesheet actual + hex de `COLORS`, glow 10 solo en paleta y pelota. Sprites medidos en navegador: mín. violeta 3.08, rojo 3.61; gris 2.90 -> `spriteFilters` `brightness(1.2)` = 3.80. |
| 2026-12-02 | `bloque-buster` | arkanoid  | `retro`   | implementada | `specs/11-skins-bloque-buster.md` | Vectorial, 2 tonos `#b6ffb0`/`#46d65a` x 4 patrones (sólido, rayas, puntos, contorno) para 7 tipos; CRT. Mín. 3.09 (rayas). |
| 2026-12-02 | `serpentina` | snake | `clasico` | propuesta | `specs/12-skins-serpentina.md` | Cuerpo `#a0a0a0`, cabeza `#fff`, fruta cuadrada vectorial `#33ff66`, sin glow. Mín. 8.03:1. |
| 2026-12-02 | `serpentina` | snake | `neon` | propuesta | `specs/12-skins-serpentina.md` | Hex actuales + glow 8/20/10, sprite PNG original con glow `#e6e9ff`. Mín. 15.50:1; frutas oscuras por medir en el navegador. |
| 2026-12-02 | `serpentina` | snake | `retro` | propuesta | `specs/12-skins-serpentina.md` | `#030803`/`#46d65a`/`#b6ffb0`, fruta = silueta tintada (atlas `source-in` prerrenderizado), scanlines+viñeta. Mín. 3.65:1 con viñeta. |
