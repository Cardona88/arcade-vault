# SPEC 15 — Skins `clasico`, `neon` y `retro` para CHISPA y CAÍDA

> **Estado:** Implementado.
> **Depende de:** SPEC 07, SPEC 10, SPEC 13, SPEC 14
> **Fecha:** 2026-12-10
> **Objetivo:** Dar a CHISPA y a CAÍDA las tres skins del contrato de la SPEC 10: `clasico` (por defecto, colores planos sin glow), `neon` (la paleta actual del vault con glow) y `retro` (fósforo verde con scanlines y viñeta, con las 8 piezas de CAÍDA distinguidas por tono y patrón). Con esta spec los 5 juegos con motor tienen skins y `supportsSkins` queda en `true` en todos.

---

## Por qué existe esta spec

El contrato de skins ya existe en el código (SPEC 10): `lib/games/skins.ts`, `EngineOptions`, `EngineInstance.setSkin?`, `EngineDefinition.supportsSkins`, selector y persistencia (`av_skin_<gameId>`) en `components/game-player.tsx` y la capa CRT compartida `lib/games/crt-layer.ts` (`createCrtLayer`). ROCAS, BLOQUE BUSTER y SERPENTINA ya lo usan. Esta spec solo toca los dos motores que faltan y `registry.ts`.

Auditoría (2026-12-10):

| Juego         | `clasico` | `neon`                                                                          | `retro` | Contraste mínimo hoy              |
| ------------- | --------- | ------------------------------------------------------------------------------- | ------- | --------------------------------- |
| ROCAS         | ✅        | ✅                                                                              | ✅      | 5.48:1 (neon), SPEC 10            |
| BLOQUE BUSTER | ✅        | ✅                                                                              | ✅      | 3.08:1 (SPEC 11)                  |
| SERPENTINA    | ✅        | ✅ (`garlic` aceptada por el usuario)                                           | ✅      | 2.78:1 mediana `garlic` (SPEC 12) |
| CAÍDA         | ❌        | ⚠️ existe como `COLORS`/`PIECE_COLORS` fijos, sin selector (punto 4, ver abajo) | ❌      | 5.48:1 (T y J)                    |
| CHISPA        | ❌        | ⚠️ existe como `COLORS` fijo, sin selector (punto 3: `nodeOff`)                 | ❌      | 2.64:1 (`nodeOff` `#4a4f70`)      |

- `registry.ts`: `tetris` y `chispa` tienen `supportsSkins: false`; `createTetrisGame` recibe `options` pero solo usa `inputMode`; `createChispaGame(canvas, callbacks)` ignora `options`. Ninguno tiene `setSkin`.
- CHISPA (`lib/games/chispa/constants.ts`) exporta `COLORS` (20 claves). CAÍDA (`lib/games/tetris/constants.ts`) exporta `COLORS` (6 claves), `PIECE_COLORS` (8 colores), `BLOCK_HIGHLIGHT`, `GHOST_ALPHA` y `GLOW_BLUR`.
- Hallazgo de CHISPA en `neon`: `nodeOff` (`#4a4f70`, nodo por encender) da 2.64:1 sobre `#000000`, por debajo de 3:1. Es un elemento de juego. Esta spec lo sube a `#8a8fb5` (6.68:1) en `neon`; es el único cambio visible de `neon` (decisión 1).
- Hallazgo de CAÍDA: en `neon` y `clasico` varios pares de piezas tienen casi la misma luminancia y solo se diferencian por matiz y por forma (T/J 1.00, I/S 1.01 en `neon`; Z/J 1.02, L/N 1.03 en `clasico`). Se acepta porque cada tetromino tiene una silueta única y es el criterio de CAÍDA desde la SPEC 07; en `retro` (donde el matiz desaparece) se resuelve con patrón.

Colores y constantes de estilo fuera de la paleta (una skin no podría cambiarlos hoy):

| Dónde                                        | Valor                                                  | Qué hacer                                                  |
| -------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------- |
| `chispa/engine.ts` `drawVehicles`            | `shadowBlur = 8`, faros `COLORS.cta`                   | `palette.glow`; faros pasan a `palette.headlight`          |
| `chispa/engine.ts` `drawChispa`              | `shadowBlur = 18`, núcleo `chispaHalo`                 | `palette.chispaGlow`; `palette.chispaCore`                 |
| `chispa/engine.ts` `drawNodes`               | `shadowBlur = 16`                                      | `palette.nodeGlow`                                         |
| `chispa/engine.ts` `drawStartScreen`         | `shadowBlur` 18 (título) y 12 (CTA)                    | `palette.titleGlow`, `palette.ctaGlow`                     |
| `chispa/engine.ts` `drawKey` / `drawControl` | `COLORS.controls`                                      | Se mantiene vía paleta                                     |
| `tetris/engine.ts` `drawStartScreen`         | `"rgba(0, 0, 0, 0.7)"` (velo)                          | `palette.veil`                                             |
| `tetris/engine.ts` `drawBlock`               | `PIECE_COLORS`, `BLOCK_HIGHLIGHT`, `BLOCK_HIGHLIGHT_H` | `palette.pieces`, `palette.highlight`, patrones en `retro` |
| `tetris/engine.ts` título y CTA              | `GLOW_BLUR * 2` y `GLOW_BLUR`                          | `palette.titleGlow`, `palette.ctaGlow`                     |
| `tetris/engine.ts` `drawGrid` / `drawNext`   | `COLORS.grid` (rejilla y borde del pozo)               | `palette.grid` y `palette.border` (separados)              |
| `app/globals.css` `.game-canvas`, HUD React  | `#000`, tokens                                         | Fuera de alcance                                           |

---

## Alcance

**Dentro:**

- `lib/games/chispa/constants.ts`: `ChispaPalette` y `PALETTES: Record<SkinId, ChispaPalette>` (sustituye a `COLORS`).
- `lib/games/chispa/engine.ts`: `options.skin`, variable `palette`, `setSkin` en caliente, glows condicionados, capa CRT de `retro`.
- `lib/games/tetris/constants.ts`: `TetrisPalette`, `BlockPattern` y `PALETTES` (sustituyen a `COLORS`, `PIECE_COLORS`, `BLOCK_HIGHLIGHT`, `GLOW_BLUR`).
- `lib/games/tetris/engine.ts`: `options.skin`, `palette`, `setSkin`, bloques con patrón en `retro` (tiles prerrenderizados), capa CRT.
- `registry.ts`: `supportsSkins: true` en `tetris` y `chispa`.
- Documentar en `references/implemented-games.md` y en `.claude/skills/new-game/engine-contract.md` (cambiar el aviso de motores sin skins; patrón por tipo de pieza como estrategia de `retro`).

**Fuera de alcance:** controles táctiles de CHISPA, HUD React, modal, jugabilidad (celdas, velocidades, hitboxes, puntos, APAGÓN, niveles), sonido, nuevos assets, persistencia en Supabase, las specs 02 y 03 de CHISPA (ver riesgos).

---

## Modelo de datos

Sin cambios en la base de datos ni en el contrato común (`types.ts`, `skins.ts`, `crt-layer.ts`, `game-player.tsx` y `engine-canvas.tsx` no se tocan).

### TypeScript — CHISPA

```ts
// lib/games/chispa/constants.ts (COLORS desaparece)
export interface ChispaPalette {
  background: string; // fondo del canvas; también cabina de vehículos y núcleo de la chispa muerta
  river: string; // relleno del canal (puede ser rgba)
  wave: string; // líneas de ola
  waveAlpha: number;
  road: string; // relleno de la carretera
  laneLine: string; // discontinua entre carriles y borde del panel de controles
  safe: string; // relleno de mediana y salida
  safeBorder: string; // filetes de las zonas seguras
  platform: string; // contorno y juntas de las placas
  platformFill: string; // relleno de las placas
  vehicleA: string; // vehículos de carriles pares
  vehicleB: string; // vehículos de carriles impares
  headlight: string; // faros (antes COLORS.cta)
  chispa: string; // rombo de la chispa
  chispaCore: string; // núcleo (antes chispaHalo)
  chispaHalo: string; // color del halo (shadowColor)
  chispaDead: string; // chispa muerta, onda y aspa
  nodeOff: string; // nodo por encender
  nodeOn: string; // nodo encendido
  title: string; // título CHISPA
  cta: string; // llamada a la acción
  controls: string; // subtítulo, teclas y acciones
  veil: string; // velo de la pantalla de inicio
  panel: string; // fondo de los controles de inicio
  blackoutVeil: string; // velo del APAGÓN
  glow: number; // shadowBlur de los vehículos; 0 = sin glow
  chispaGlow: number; // shadowBlur de la chispa
  nodeGlow: number; // shadowBlur de los nodos encendidos
  titleGlow: number;
  ctaGlow: number;
  scanlines: boolean;
  vignette: boolean;
}

export const PALETTES: Record<SkinId, ChispaPalette> = { clasico: …, neon: …, retro: … };
```

### TypeScript — CAÍDA

```ts
// lib/games/tetris/constants.ts (COLORS, PIECE_COLORS, BLOCK_HIGHLIGHT y GLOW_BLUR desaparecen)
/** Relleno de un bloque: liso, rayas, puntos o solo contorno (`retro`). */
export type BlockPattern = "solid" | "stripes" | "dots" | "outline";

export interface TetrisPalette {
  background: string;
  grid: string; // rejilla interior del pozo y marco de SIGUIENTE
  border: string; // borde exterior del pozo
  text: string; // valores del panel y controles
  title: string; // etiquetas, título y teclas
  dim: string; // subtítulo y acciones
  accent: string; // CTA
  pieces: readonly string[]; // índice 1..8; el 0 queda vacío ("")
  patterns: readonly BlockPattern[]; // índice 1..8; el 0 queda "solid"
  highlight: string; // franja superior de brillo; "" = sin brillo
  veil: string; // velo de la pantalla de inicio
  glow: number; // shadowBlur de los bloques (0 en las tres; reservado)
  titleGlow: number;
  ctaGlow: number;
  scanlines: boolean;
  vignette: boolean;
}
```

`PIECES`, `GHOST_ALPHA`, `GRID_LINE_WIDTH`, `BLOCK`, geometría y puntuación no cambian.

### Paletas completas de CHISPA

**`clasico` (por defecto).** Colores planos y saturados, sin glow: canal azul, carretera gris casi negra, zonas seguras verde oscuro, placas marrones, vehículos rojo y azul claro, chispa amarilla.

| Clave                                                        | Valor                       | Uso                           |
| ------------------------------------------------------------ | --------------------------- | ----------------------------- |
| `background`                                                 | `#000000`                   | Fondo                         |
| `river`                                                      | `#0a1a66`                   | Canal (plano)                 |
| `wave`                                                       | `#4a6cff`                   | Olas                          |
| `waveAlpha`                                                  | `0.5`                       |                               |
| `road`                                                       | `#1c1c1c`                   | Carretera                     |
| `laneLine`                                                   | `#8a8a8a`                   | Discontinua y borde del panel |
| `safe`                                                       | `#0c4a16`                   | Mediana y salida              |
| `safeBorder`                                                 | `#33ff66`                   | Filetes                       |
| `platform`                                                   | `#d9a05b`                   | Contorno de placas            |
| `platformFill`                                               | `#6b3f12`                   | Relleno de placas             |
| `vehicleA`                                                   | `#ff4040`                   | Vehículos                     |
| `vehicleB`                                                   | `#4aa3ff`                   | Vehículos                     |
| `headlight`                                                  | `#ffd800`                   | Faros                         |
| `chispa`                                                     | `#ffee33`                   | Rombo                         |
| `chispaCore`                                                 | `#000000`                   | Núcleo                        |
| `chispaHalo`                                                 | `#ffee33`                   | Sin efecto (`chispaGlow` = 0) |
| `chispaDead`                                                 | `#ff4040`                   | Chispa muerta, onda y aspa    |
| `nodeOff`                                                    | `#8a8a8a`                   | Nodo por encender             |
| `nodeOn`                                                     | `#33ff66`                   | Nodo encendido                |
| `title`                                                      | `#ffffff`                   | Título                        |
| `cta`                                                        | `#ffffff`                   | CTA                           |
| `controls`                                                   | `#c8c8c8`                   | Subtítulo y controles         |
| `veil`                                                       | `rgba(0, 0, 0, 0.6)`        | Velo                          |
| `panel`                                                      | `rgba(0, 0, 0, 0.88)`       | Panel de controles            |
| `blackoutVeil`                                               | `rgba(255, 255, 255, 0.08)` | Velo del APAGÓN               |
| `glow` / `chispaGlow` / `nodeGlow` / `titleGlow` / `ctaGlow` | `0` / `0` / `0` / `0` / `0` |                               |
| `scanlines` / `vignette`                                     | `false` / `false`           |                               |

**`neon`.** Hex actuales de `COLORS`, con los glows de hoy (8 / 18 / 16 / 18 / 12). Único cambio: `nodeOff` pasa de `#4a4f70` a `#8a8fb5` (`--ink-dim`).

| Clave                                                        | Valor                           | Token / nota                            |
| ------------------------------------------------------------ | ------------------------------- | --------------------------------------- |
| `background`                                                 | `#000000`                       |                                         |
| `river`                                                      | `rgba(0, 245, 255, 0.10)`       | `--cyan`                                |
| `wave`                                                       | `#00f5ff`                       | `--cyan`                                |
| `waveAlpha`                                                  | `0.18`                          |                                         |
| `road`                                                       | `#0f0f18`                       |                                         |
| `laneLine`                                                   | `#4a4f70`                       | `--ink-faint` (decorativo)              |
| `safe`                                                       | `rgba(0, 255, 136, 0.12)`       | `--green`                               |
| `safeBorder`                                                 | `#00ff88`                       | `--green`                               |
| `platform`                                                   | `#00ff88`                       | `--green`                               |
| `platformFill`                                               | `rgba(0, 255, 136, 0.18)`       |                                         |
| `vehicleA`                                                   | `#ff006e`                       | `--magenta`                             |
| `vehicleB`                                                   | `#e6e9ff`                       | `--ink`                                 |
| `headlight`                                                  | `#f5ff00`                       | `--yellow` (antes `cta`)                |
| `chispa`                                                     | `#f5ff00`                       | `--yellow`                              |
| `chispaCore`                                                 | `#00f5ff`                       | `--cyan`                                |
| `chispaHalo`                                                 | `#00f5ff`                       | `--cyan`                                |
| `chispaDead`                                                 | `#ff006e`                       | `--magenta`                             |
| `nodeOff`                                                    | `#8a8fb5`                       | `--ink-dim` (**cambia**, era `#4a4f70`) |
| `nodeOn`                                                     | `#00ff88`                       | `--green`                               |
| `title`                                                      | `#00f5ff`                       | `--cyan`                                |
| `cta`                                                        | `#f5ff00`                       | `--yellow`                              |
| `controls`                                                   | `#8a8fb5`                       | `--ink-dim`                             |
| `veil`                                                       | `rgba(0, 0, 0, 0.6)`            |                                         |
| `panel`                                                      | `rgba(0, 0, 0, 0.88)`           |                                         |
| `blackoutVeil`                                               | `rgba(0, 245, 255, 0.08)`       |                                         |
| `glow` / `chispaGlow` / `nodeGlow` / `titleGlow` / `ctaGlow` | `8` / `18` / `16` / `18` / `12` |                                         |
| `scanlines` / `vignette`                                     | `false` / `false`               |                                         |

**`retro`.** Fósforo verde, 5 colores: `#030803` (fondo), `#0a160a` (carretera), `#2e9a40` (líneas, solo decorativo), `#46d65a` (medio) y `#b6ffb0` (brillante). Sin glow, con scanlines y viñeta. Mismos hex que ROCAS, BLOQUE BUSTER y SERPENTINA.

| Clave                                                        | Valor                       | Uso                                                            |
| ------------------------------------------------------------ | --------------------------- | -------------------------------------------------------------- |
| `background`                                                 | `#030803`                   | Fondo                                                          |
| `river`                                                      | `rgba(70, 214, 90, 0.14)`   | Canal                                                          |
| `wave`                                                       | `#46d65a`                   | Olas                                                           |
| `waveAlpha`                                                  | `0.30`                      |                                                                |
| `road`                                                       | `#0a160a`                   | Carretera                                                      |
| `laneLine`                                                   | `#2e9a40`                   | Discontinua y borde del panel (decorativo)                     |
| `safe`                                                       | `rgba(70, 214, 90, 0.18)`   | Mediana y salida                                               |
| `safeBorder`                                                 | `#46d65a`                   | Filetes                                                        |
| `platform`                                                   | `#b6ffb0`                   | Contorno de placas (tono brillante)                            |
| `platformFill`                                               | `rgba(70, 214, 90, 0.30)`   | Relleno de placas                                              |
| `vehicleA`                                                   | `#46d65a`                   | Vehículos (tono medio)                                         |
| `vehicleB`                                                   | `#46d65a`                   | Igual: los carriles se distinguen por sentido y tamaño         |
| `headlight`                                                  | `#b6ffb0`                   | Faros                                                          |
| `chispa`                                                     | `#b6ffb0`                   | Rombo brillante: la chispa es el único objeto brillante grande |
| `chispaCore`                                                 | `#030803`                   | Núcleo hueco                                                   |
| `chispaHalo`                                                 | `#b6ffb0`                   | Sin efecto (`chispaGlow` = 0)                                  |
| `chispaDead`                                                 | `#46d65a`                   | Chispa muerta, onda y aspa (más tenue que la viva)             |
| `nodeOff`                                                    | `#46d65a`                   | Contorno hueco                                                 |
| `nodeOn`                                                     | `#b6ffb0`                   | Relleno                                                        |
| `title`                                                      | `#b6ffb0`                   | Título                                                         |
| `cta`                                                        | `#b6ffb0`                   | CTA                                                            |
| `controls`                                                   | `#46d65a`                   | Controles (≥ `#46d65a` por scanlines)                          |
| `veil`                                                       | `rgba(3, 8, 3, 0.6)`        | Velo                                                           |
| `panel`                                                      | `rgba(3, 8, 3, 0.88)`       | Panel de controles                                             |
| `blackoutVeil`                                               | `rgba(182, 255, 176, 0.08)` | Velo del APAGÓN                                                |
| `glow` / `chispaGlow` / `nodeGlow` / `titleGlow` / `ctaGlow` | `0` / `0` / `0` / `0` / `0` |                                                                |
| `scanlines` / `vignette`                                     | `true` / `true`             |                                                                |

### Paletas completas de CAÍDA

Orden de piezas (índices 1–8): I, O, T, S, Z, J, L, N (tuerca).

**`clasico` (por defecto).** Colores planos y saturados sobre negro, sin glow ni brillo, rejilla casi invisible.

| Clave                            | Valor                                                                                          |
| -------------------------------- | ---------------------------------------------------------------------------------------------- |
| `background`                     | `#000000`                                                                                      |
| `grid`                           | `#262626`                                                                                      |
| `border`                         | `#8a8a8a`                                                                                      |
| `text`                           | `#ffffff`                                                                                      |
| `title`                          | `#ffffff`                                                                                      |
| `dim`                            | `#a8a8a8`                                                                                      |
| `accent`                         | `#ffffff`                                                                                      |
| `pieces`                         | `["", "#00c8e0", "#f0d000", "#b84fe0", "#28c850", "#e03030", "#3d6bff", "#f08000", "#a0a0a0"]` |
| `patterns`                       | `["solid", ×8 "solid"]`                                                                        |
| `highlight`                      | `""` (sin franja de brillo; bloques planos)                                                    |
| `veil`                           | `rgba(0, 0, 0, 0.7)`                                                                           |
| `glow` / `titleGlow` / `ctaGlow` | `0` / `0` / `0`                                                                                |
| `scanlines` / `vignette`         | `false` / `false`                                                                              |

**`neon`.** Hex actuales de `COLORS`, `PIECE_COLORS` y `BLOCK_HIGHLIGHT`, con glows de hoy (título 20, CTA 10, bloques 0). Cambios visibles: ninguno.

| Clave                            | Valor                                                                                          | Token          |
| -------------------------------- | ---------------------------------------------------------------------------------------------- | -------------- |
| `background`                     | `#000000`                                                                                      |                |
| `grid`                           | `#4a4f70`                                                                                      | `--ink-faint`  |
| `border`                         | `#4a4f70`                                                                                      | igual que hoy  |
| `text`                           | `#e6e9ff`                                                                                      | `--ink`        |
| `title`                          | `#00f5ff`                                                                                      | `--cyan`       |
| `dim`                            | `#8a8fb5`                                                                                      | `--ink-dim`    |
| `accent`                         | `#f5ff00`                                                                                      | `--yellow`     |
| `pieces`                         | `["", "#00f5ff", "#f5ff00", "#ff006e", "#00ff88", "#ff3b3b", "#3d7bff", "#ff8a00", "#8a8fb5"]` |                |
| `patterns`                       | todas `"solid"`                                                                                |                |
| `highlight`                      | `rgba(255,255,255,0.12)`                                                                       | franja de 4 px |
| `veil`                           | `rgba(0, 0, 0, 0.7)`                                                                           |                |
| `glow` / `titleGlow` / `ctaGlow` | `0` / `20` / `10`                                                                              |                |
| `scanlines` / `vignette`         | `false` / `false`                                                                              |                |

**`retro`.** Fósforo verde en dos tonos; las 8 piezas se distinguen por **tono + patrón** (4 patrones × 2 tonos), no por matiz.

| Clave                            | Valor                                                                                     |
| -------------------------------- | ----------------------------------------------------------------------------------------- |
| `background`                     | `#030803`                                                                                 |
| `grid`                           | `#1d5a28` (decorativa, 2.45:1; no es elemento de juego)                                   |
| `border`                         | `#46d65a`                                                                                 |
| `text`                           | `#b6ffb0`                                                                                 |
| `title`                          | `#b6ffb0`                                                                                 |
| `dim`                            | `#46d65a`                                                                                 |
| `accent`                         | `#b6ffb0`                                                                                 |
| `pieces`                         | `["", B, M, B, M, B, M, B, M]` con B = `#b6ffb0` y M = `#46d65a`                          |
| `patterns`                       | `["solid", "solid", "solid", "stripes", "stripes", "dots", "dots", "outline", "outline"]` |
| `highlight`                      | `""`                                                                                      |
| `veil`                           | `rgba(3, 8, 3, 0.7)`                                                                      |
| `glow` / `titleGlow` / `ctaGlow` | `0` / `0` / `0`                                                                           |
| `scanlines` / `vignette`         | `true` / `true`                                                                           |

Asignación `retro` por pieza:

| Pieza | Tono | Patrón    |
| ----- | ---- | --------- |
| I     | B    | `solid`   |
| O     | M    | `solid`   |
| T     | B    | `stripes` |
| S     | M    | `stripes` |
| Z     | B    | `dots`    |
| J     | M    | `dots`    |
| L     | B    | `outline` |
| N     | M    | `outline` |

Definición de los patrones sobre el bloque de 28×28 px (celda de 30 px con 1 px de margen): `solid` = relleno completo; `stripes` = relleno y 2 filas de `background` cada 4 px; `dots` = relleno y cuadrados de 2×2 px de `background` en retícula de 6 px; `outline` = anillo de 4 px de ancho, interior `background`. Los 8 tiles (30×30) se prerrenderizan una vez por skin en canvas fuera de pantalla y cada bloque se pinta con un `drawImage`; la pieza fantasma usa el mismo tile con `globalAlpha = GHOST_ALPHA`.

Capa CRT de `retro` en ambos juegos: la de `lib/games/crt-layer.ts` (`createCrtLayer(W, H, palette)`), aplicada con un `drawImage` al final de `draw()`. La pantalla de inicio queda bajo la capa, como en ROCAS.

### Contrastes calculados (WCAG, fondo del canvas)

Calculados con Node (luminancia relativa), sin escribir archivos en el repo.

| Skin      | Fondo     | Lum. fondo | Fondo vs `--bg` `#0a0a0f` |
| --------- | --------- | ---------- | ------------------------- |
| `clasico` | `#000000` | 0.0000     | 1.06:1                    |
| `neon`    | `#000000` | 0.0000     | 1.06:1                    |
| `retro`   | `#030803` | 0.0020     | 1.02:1                    |

**CHISPA: elementos de juego** (sobre el fondo donde se dibujan; umbral ≥ 3):

| Elemento                            | `clasico`                 | `neon`                             | `retro`                            |
| ----------------------------------- | ------------------------- | ---------------------------------- | ---------------------------------- |
| Chispa vs canal                     | 12.96                     | 16.69                              | 13.94                              |
| Chispa vs carretera                 | 14.23                     | 17.41                              | 15.83                              |
| Chispa vs zona segura               | 8.74                      | 16.00                              | 12.74                              |
| Chispa vs relleno de placa          | 7.48                      | 13.68                              | 9.31                               |
| Contorno de placa vs canal          | 6.75                      | 13.63                              | 13.94                              |
| Vehículo A vs carretera             | 4.92                      | 4.97                               | 9.74                               |
| Vehículo B vs carretera             | 6.47 | 15.85                              | 9.74                               |
| Filete de zona segura vs su relleno | 7.79                      | n/a (rgba sobre negro, decorativo) | 7.84                               |
| Nodo por encender vs fondo          | 6.08                      | 6.68 (era 2.64 con `#4a4f70`)      | 10.60 (3.59 en el nodo con viñeta) |
| Nodo encendido vs fondo             | 15.64                     | 15.66                              | 17.23                              |
| Chispa muerta vs carretera / canal  | 4.92 / 4.48               | 4.97 / 4.77                        | 9.74 / n/a                         |

Nota `clasico`: `vehicleB` `#4aa3ff` sobre `#1c1c1c` = 6.47:1; vehículo A vs B = 1.32:1 (≥ 1.3, además de forma y carril distintos); faros `#ffd800` vs B = 1.89.

**CHISPA: texto** (umbral ≥ 4.5; los textos de inicio van sobre el fondo con velo, que solo oscurece):

| Texto                 | `clasico` | `neon` | `retro`                    |
| --------------------- | --------- | ------ | -------------------------- |
| Título                | 21.00     | 15.50  | 17.23                      |
| CTA                   | 21.00     | 19.19  | 17.23                      |
| Controles / subtítulo | 12.55     | 6.68   | 10.60 (6.58 con scanlines) |

**CHISPA: distinción por color** (umbral ≥ 1.3, solo cuando no hay otra señal):

| Par                      | `clasico`                                               | `neon`                          | `retro`                                                         |
| ------------------------ | ------------------------------------------------------- | ------------------------------- | --------------------------------------------------------------- |
| Vehículo A vs vehículo B | 1.32 | 3.19                            | 1.00 (misma tinta; se diferencian por carril, sentido y tamaño) |
| Chispa vs vehículo       | forma (rombo vs rectángulo); 2.20 con B                      | forma y 3.50 (A)                | 1.63 y forma (rombo con núcleo hueco vs rectángulo con cabina)  |
| Canal vs carretera       | matiz azul vs gris, olas, 1.10                          | cian tenue vs gris, olas, 1.04  | 1.24, olas y discontinua                                        |
| Faros vs vehículo        | 2.49 (A) / 1.89 (B)                                     | 3.50 (A) / 1.10 (B, decorativo) | 1.63                                                            |

Las zonas (canal, carretera) se distinguen por posición fija en filas conocidas, olas y discontinua, no por color solo. Los faros de `neon` sobre `vehicleB` ya son de 1.10 hoy; son un detalle decorativo, el vehículo se identifica por el cuerpo.

Con scanlines y viñeta (sRGB ×0.78 y ×0.70 en la fila de nodos; ×0.55 solo en las esquinas): nodo `retro` apagado 3.59:1 en su posición, 2.56:1 en el extremo de la esquina (no hay nodos allí), nodo encendido 5.29:1.

**CAÍDA: piezas sobre el fondo** (umbral ≥ 3):

| Pieza | `clasico` | `neon` | `retro`             |
| ----- | --------- | ------ | ------------------- |
| I     | 10.34     | 15.50  | 17.23 (B, sólido)   |
| O     | 13.73     | 19.19  | 10.60 (M, sólido)   |
| T     | 5.23      | 5.48   | 17.23 (B, rayas)    |
| S     | 9.47      | 15.66  | 10.60 (M, rayas)    |
| Z     | 4.63      | 5.94   | 17.23 (B, puntos)   |
| J     | 4.75      | 5.48   | 10.60 (M, puntos)   |
| L     | 7.79      | 8.89   | 17.23 (B, contorno) |
| N     | 8.03      | 6.68   | 10.60 (M, contorno) |

En `retro` el contraste es el de la tinta, no el del área media del bloque (los patrones dejan la mitad o más del bloque en `background`); con scanlines (×0.78) y viñeta en el borde del pozo la tinta M baja a 3.59:1 como mínimo (≥ 3).

**CAÍDA: texto y marcos:**

| Elemento                  | `clasico` | `neon`  | `retro`                    | Umbral     |
| ------------------------- | --------- | ------- | -------------------------- | ---------- |
| Texto (valores del panel) | 21.00     | 17.46 | 17.23                      | ≥ 4.5      |
| Título y etiquetas        | 21.00     | 15.50   | 17.23                      | ≥ 4.5      |
| Dim (subtítulo, acciones) | 8.83      | 6.68    | 10.60 (6.58 con scanlines) | ≥ 4.5      |
| CTA                       | 21.00     | 19.19   | 17.23                      | ≥ 4.5      |
| Borde del pozo            | 6.08      | 2.64    | 10.60                      | decorativo |
| Rejilla                   | 1.39      | 2.64    | 2.45                       | decorativo |


**CAÍDA: distinción de piezas por color** (umbral ≥ 1.3; mínimos por luminancia):

| Skin      | Pares críticos                                                     | Resolución                                                      |
| --------- | ------------------------------------------------------------------ | --------------------------------------------------------------- |
| `clasico` | Z/J 1.02, L/N 1.03, I/S 1.09, T/J 1.10                             | Matiz distinto + silueta única del tetromino (criterio SPEC 07) |
| `neon`    | T/J 1.00, I/S 1.01, T/Z 1.08, Z/J 1.08                             | Igual que hoy: matiz distinto + silueta; no se cambia `neon`    |
| `retro`   | Mismo tono ≥ 1.63 entre B y M; mismas tintas se separan por patrón | Cada pareja tono+patrón es única (tabla de asignación)          |

Checklist de modo oscuro:

| #   | Punto                             | CHISPA `clasico`           | CHISPA `neon`                          | CHISPA `retro`             | CAÍDA `clasico`                               | CAÍDA `neon`                        | CAÍDA `retro`              |
| --- | --------------------------------- | -------------------------- | -------------------------------------- | -------------------------- | --------------------------------------------- | ----------------------------------- | -------------------------- |
| 1   | Fondo ≤ 0.05 de luminancia        | ✅ 0.0000                  | ✅ 0.0000                              | ✅ 0.0020                  | ✅ 0.0000                                     | ✅ 0.0000                           | ✅ 0.0020                  |
| 2   | Texto ≥ 4.5:1                     | ✅ mín. 12.55              | ✅ mín. 6.68                           | ✅ mín. 6.58 con scanlines | ✅ mín. 8.83                                  | ✅ mín. 6.68                        | ✅ mín. 6.58 con scanlines |
| 3   | Elementos ≥ 3:1                   | ✅ mín. 4.48               | ✅ mín. 4.77 (con `nodeOff` `#8a8fb5`) | ✅ mín. 3.59 con viñeta    | ✅ mín. 4.63                                  | ✅ mín. 5.48                        | ✅ mín. 3.59 con viñeta    |
| 4   | Distinción ≥ 1.3:1 solo por color | ✅ por luminancia + forma  | ✅ matiz + forma                       | ✅ tono + forma            | ⚠️ matiz + silueta (mín. 1.02 por luminancia) | ⚠️ igual (mín. 1.00)                | ✅ tono + patrón           |
| 5   | Borde del canvas                  | ✅ enmarcado por `.crt`    | ✅ igual                               | ✅ igual                   | ✅ igual                                      | ✅ igual                            | ✅ igual                   |
| 6   | Sin deslumbrar                    | ✅ rellenos grandes < 0.05 | ✅                                     | ✅                         | ✅ bloques de 28 px, máx. 0.64                | ✅ máx. 0.91 (bloque `O`, como hoy) | ✅ máx. 0.81               |

Los ⚠️ del punto 4 en CAÍDA `clasico` y `neon` son los pares de matiz parecido; se aceptan como en la SPEC 07 (decisión 4). Por el punto 6, el amarillo `#f5ff00` de la pieza O de `neon` supera 0.7 pero solo en bloques de 28×28 px, no en áreas grandes.

### Estructura de archivos

```
lib/games/chispa/
  constants.ts   # CAMBIA: ChispaPalette + PALETTES; se elimina COLORS
  engine.ts      # CAMBIA: options.skin, palette, setSkin, glows condicionados, capa CRT
lib/games/tetris/
  constants.ts   # CAMBIA: TetrisPalette, BlockPattern, PALETTES; se eliminan COLORS, PIECE_COLORS, BLOCK_HIGHLIGHT, GLOW_BLUR
  engine.ts      # CAMBIA: options.skin, palette, setSkin, tiles por patrón en retro, capa CRT
lib/games/registry.ts                      # CAMBIA: tetris y chispa -> supportsSkins: true
references/implemented-games.md            # CAMBIA: skins de CAÍDA y CHISPA, contadores y nota del registro
.claude/skills/new-game/engine-contract.md # CAMBIA: todos los motores con skins; patrón por tipo de pieza
```

`entities.ts`, `types.ts`, `skins.ts`, `crt-layer.ts`, `game-player.tsx`, `engine-canvas.tsx` y `globals.css` no se editan (el selector ya existe).

Convenciones (las de la SPEC 10): paleta como variable de la instancia (`let palette = PALETTES[isSkinId(options.skin) ? options.skin : DEFAULT_SKIN]`); `shadowBlur` solo si el valor de la paleta es > 0 (y siempre se restablece a 0); `setSkin` valida con `isSkinId`, no toca fase, estado ni loop, recrea la capa CRT y llama a `draw()`; CAÍDA reconstruye sus 8 tiles de bloque en `setSkin` y los descarta en `destroy`. Ningún hex ni `rgba(` queda fuera de `constants.ts` (ni en `engine.ts`).

### Estados de UI

El selector ya existe y su comportamiento está definido en la SPEC 10 (estado inicial `CLÁSICO`, recuperación de `av_skin_<id>`, valor inválido, `localStorage` bloqueado, cambio en partida/pausa/inicio/fin, foco con `blur()`). Esta spec solo hace que aparezca en `/juegos/caida/jugar` y `/juegos/chispa/jugar`.

| Estado adicional                              | Descripción                                                                                    |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Cambio de skin con una pieza en caída (CAÍDA) | Pieza, fantasma, tablero y SIGUIENTE conservan forma y posición; solo cambia su dibujo         |
| Cambio de skin con muerte en curso (CHISPA)   | `deathTimer`, causa y posición se conservan; el aspa o la onda se repintan con la paleta nueva |
| Cambio de skin durante el APAGÓN (CHISPA)     | `freezeTimer` sigue; el velo `blackoutVeil` toma el color de la skin                           |
| Cambio de skin en la pantalla de inicio       | Se repinta inmediatamente (CTA parpadeante incluido)                                           |

---

## Plan de implementación

Antes del paso 1, repasar la SPEC 10, la SPEC 12 (referencia más cercana) y la sección "Skins" de `engine-contract.md`.

1. **CHISPA, constantes.** En `chispa/constants.ts` definir `ChispaPalette` y `PALETTES` (hex de esta spec); eliminar `COLORS`. Verificación: `npx tsc --noEmit` falla solo en `chispa/engine.ts`.
2. **CHISPA, motor.** Firma `createChispaGame(canvas, callbacks, options)`, `let palette = PALETTES[…]`, sustituir todos los usos de `COLORS` (bandas, olas, nodos, placas, vehículos con `headlight`, chispa con `chispaCore`, controles, velo, panel, `blackoutVeil`), glow condicionado, `setSkin` (con `draw()`), capa CRT. Verificación: `npx tsc --noEmit` y `npm run lint` pasan; `grep -nE "COLORS" lib/games/chispa` vacío; `grep -nE "#[0-9a-fA-F]{3,6}|rgba?\(" lib/games/chispa/engine.ts` vacío.
3. **CHISPA, registro.** `registry.ts`: `chispa` -> `supportsSkins: true`. Verificación: `/juegos/chispa/jugar` muestra el selector; la partida y el APAGÓN funcionan igual en las tres skins.
4. **CAÍDA, constantes.** En `tetris/constants.ts` definir `BlockPattern`, `TetrisPalette` y `PALETTES`; eliminar `COLORS`, `PIECE_COLORS`, `BLOCK_HIGHLIGHT` y `GLOW_BLUR` (conservar `BLOCK_HIGHLIGHT_H`, `GHOST_ALPHA`, `GRID_LINE_WIDTH`). Verificación: `npx tsc --noEmit` falla solo en `tetris/engine.ts`.
5. **CAÍDA, motor.** `let palette = PALETTES[options.skin]` (validado), sustituir usos (rejilla con `grid`, borde del pozo con `border`, panel, teclas, velo `palette.veil`, glow condicionado, brillo solo si `highlight !== ""`), `setSkin`. Los bloques de `retro` se pintan con los 8 tiles prerrenderizados; los de `clasico` y `neon` siguen siendo `fillRect`. Capa CRT. `inputMode`, `input` y la pausa no cambian. Verificación: `npx tsc --noEmit` y `npm run lint` pasan; `grep -nE "COLORS|PIECE_COLORS|BLOCK_HIGHLIGHT\b|GLOW_BLUR" lib/games/tetris` vacío; `grep -nE "#[0-9a-fA-F]{3,6}|rgba?\(" lib/games/tetris/engine.ts` vacío.
6. **CAÍDA, registro.** `registry.ts`: `tetris` -> `supportsSkins: true`. Verificación: selector en `/juegos/caida/jugar`; `touchControls` sigue declarado.
7. **Pruebas funcionales (ambos juegos).** Cambiar de skin en inicio, jugando y en pausa (puntos, nivel, líneas, vidas, nodos, tiempo y posición se conservan; no se reinicia); recargar y comprobar `av_skin_caida` / `av_skin_chispa`; valor inválido y `localStorage` bloqueado = `CLÁSICO`; cambio en táctil con el mando virtual de CAÍDA (SPEC 13).
8. **Revisión visual con `/frontend-design`**, capturas en `.playwright-screenshots/`: `chispa-<skin>-inicio.png`, `chispa-<skin>-partida.png` (carretera, canal, plataformas y nodos encendidos), `chispa-<skin>-apagon.png`, `chispa-<skin>-muerte.png` (crash y drown) y `caida-<skin>-inicio.png`, `caida-<skin>-partida.png` (pozo con las 8 piezas, incluida la tuerca N, y SIGUIENTE) para `clasico`, `neon` y `retro`. En `retro`, comprobar que las 8 piezas se distinguen a 1x y que la chispa es identificable entre vehículos del mismo tono. Ajustar patrones o tonos si no.
9. **Contrastes finales.** Recalcular con Node los valores de esta spec contra el código implementado. En el navegador, medir una muestra del tile de cada patrón de `retro` frente a `#030803`.
10. **Rendimiento.** Performance del navegador: ~16 ms por frame en `retro` (tablero lleno de CAÍDA y tráfico máximo de CHISPA), con la capa CRT y los tiles.
11. **Documentación.** `references/implemented-games.md` (columna `Skins`, "Con skins" = 5, nota del registro) y `engine-contract.md` (todos los motores con skins; patrón por tipo como estrategia de `retro` cuando el tono no basta). Verificación: coherente con las SPEC 10, 11 y 12.
12. **Revisión final:** `npm run lint`, `npx tsc --noEmit` y `npm run build` sin errores; ROCAS, BLOQUE BUSTER y SERPENTINA siguen igual.

---

## Criterios de aceptación

- [ ] `npm run lint`, `npx tsc --noEmit` y `npm run build` terminan sin errores.
- [ ] `PALETTES` de `chispa` y de `tetris` tienen las mismas claves en las tres skins (`Record<SkinId, …>`).
- [ ] `lib/games/chispa/` y `lib/games/tetris/` no contienen `COLORS`/`PIECE_COLORS`, constantes de glow sueltas ni hex/`rgba(` fuera de `constants.ts`.
- [ ] Primera visita a `/juegos/chispa/jugar` y `/juegos/caida/jugar`: `CLÁSICO` (colores planos, sin glow ni scanlines).
- [ ] `NEÓN` se ve igual que hoy, salvo el nodo por encender de CHISPA (`#8a8fb5`).
- [ ] `RETRO` muestra fósforo verde, scanlines y viñeta, sin glow; las 8 piezas de CAÍDA se distinguen por tono y patrón.
- [ ] En las tres skins se ven con claridad título, subtítulo, teclas, controles y CTA de ambos juegos.
- [ ] Cambiar de skin jugando o en pausa no reinicia la partida ni mueve ningún objeto; repinta al instante (también la muerte y el APAGÓN de CHISPA y la pieza fantasma de CAÍDA).
- [ ] Geometría, velocidades, hitboxes, puntuación y niveles son idénticos en las tres skins (el diff de `constants.ts` fuera de `PALETTES` es nulo).
- [ ] La skin se guarda en `av_skin_caida` y `av_skin_chispa` y se recupera; valor inválido o `localStorage` bloqueado = `CLÁSICO` sin errores.
- [ ] El selector aparece en los 5 juegos con motor y no en la arena simulada.
- [ ] `components/game-player.tsx` y `engine-canvas.tsx` no contienen código específico de `tetris` ni `chispa`.
- [ ] Checklist de modo oscuro verificada con los contrastes de esta spec (los dos ⚠️ del punto 4 de CAÍDA quedan documentados).
- [ ] `destroy()` libera la capa CRT (y los tiles de `retro` en CAÍDA); el motor no importa React.
- [ ] `retro` se mantiene a ~60 fps.
- [ ] `references/implemented-games.md` y `engine-contract.md` documentan las skins de CAÍDA y CHISPA.
- [ ] Sin errores ni avisos de hidratación en la consola.

---

## Decisiones tomadas y descartadas

- **Sí:** una sola spec para CHISPA y CAÍDA: ambos motores son los únicos pendientes, el contrato ya existe y el trabajo es el mismo patrón por motor (misma decisión de agrupar que la SPEC 10 al crear el contrato).
- **Sí:** `neon` conserva los hex y glows actuales (decisión del usuario, 2026-11-30), con una única excepción: `nodeOff` de CHISPA sube de `#4a4f70` (2.64:1) a `#8a8fb5` (6.68:1) para cumplir 3:1.
- **Sí:** `clasico` de CHISPA con colores planos (canal azul, carretera gris, placas marrones, vehículos rojo y azul claro, chispa amarilla) sin glow; de CAÍDA con 7 colores saturados más gris para la tuerca y sin franja de brillo.
- **Sí:** `retro` de CAÍDA distingue las 8 piezas por tono + patrón, con tiles prerrenderizados (coste por frame igual al de `fillRect` por bloque). Mismo criterio que BLOQUE BUSTER (SPEC 11).
- **Sí:** `retro` de CHISPA usa la misma tinta media en los dos tipos de vehículo y reserva el tono brillante para la chispa, las placas y los nodos encendidos; la chispa se distingue por rombo con núcleo hueco.
- **Sí:** `grid` y `border` separados en CAÍDA para que `clasico` tenga rejilla casi invisible y pozo bien marcado.
- **Sí:** `glow` de los bloques de CAÍDA queda en 0 en las tres skins (hoy no hay glow en bloques; 200 bloques con `shadowBlur` costaría rendimiento). La clave `glow` queda en la paleta por simetría con el resto de motores.
- **No:** cambiar la silueta ni los colores de las piezas de `neon` para separar T/J o I/S por luminancia (sería cambiar la skin que el usuario pidió conservar).
- **No:** `ctx.filter` ni nuevos assets: ambos motores son vectoriales.
- **Decisión pendiente del usuario:** en `clasico` de CHISPA, la chispa pierde el halo cian y es un rombo amarillo plano. Alternativa: conservar un halo tenue también en `clasico` (menos fiel al género).
- **Decisión pendiente del usuario:** aceptar los dos ⚠️ del punto 4 de CAÍDA (pares de matiz parecido y luminancia casi igual, resueltos por silueta), o forzar luminancias distintas en `clasico` (y quedar con colores menos reconocibles).

---

## Riesgos

| Riesgo                                                                                             | Mitigación                                                                                                                            |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Las specs 02 y 03 de CHISPA (Borrador, sin numerar) añadirán elementos con color                   | Implementar esta spec antes, o revisar esas specs para que usen `PALETTES` y no un `COLORS` nuevo. Hoy no mencionan `COLORS` ni skins |
| Conflicto trivial con el trabajo de móvil en `registry.ts` (CHISPA aún no declara `touchControls`) | Cada spec toca solo su línea; resolver al fusionar                                                                                    |
| Patrones de `retro` poco legibles a 28 px (rayas y puntos se confunden)                            | Capturas del paso 8; ajustar el período de las rayas (4 px) y de los puntos (6 px) o su tamaño                                        |
| Chispa y vehículo de `retro` confundibles (mismo rango de tono, ambos brillantes)                  | Rombo con núcleo hueco y tono más brillante; si falla, vehículos con cabina `#030803` más grande o contorno hueco                     |
| Scanlines reducen la legibilidad del texto de 9-10 px                                              | Textos ≥ `#46d65a` (6.58:1 con ×0.78)                                                                                                 |
| `clasico` de CHISPA: canal y carretera casi iguales en luminancia (1.10:1)                         | Matiz azul/gris, olas y discontinua; subir luminancia del canal en el paso 8 si no se distingue                                       |
| Se cuela un color a mano al refactorizar                                                           | `grep` de hex y `rgba(` en los pasos 2 y 5                                                                                            |
| `setSkin` en CAÍDA pierde los tiles al pasar de `retro` a otra skin                                | Reconstruir/descartar los tiles en `setSkin`, probado en el paso 7                                                                    |

---

## Qué **no** está en esta spec

- Controles táctiles de CHISPA ni cambios del mando virtual.
- Cambios del HUD React, modal, pausa o resto del sitio según la skin.
- Cambios de jugabilidad, nuevas piezas, vehículos o niveles, sonido por skin.
- Las specs de contenido y pulido de CHISPA (`specs/game-jam/chispa/02-contenido.md` y `03-pulido.md`).
- Hacer `setSkin` obligatorio y retirar `supportsSkins` (spec posterior, ahora que todos los motores tendrán skins).
- Persistencia en Supabase o por usuario.
- Tests automatizados.
