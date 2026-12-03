# SPEC 11 — Skins `clasico`, `neon` y `retro` para BLOQUE BUSTER

> **Estado:** Implementado.
> **Depende de:** SPEC 08, SPEC 10
> **Fecha:** 2026-12-02
> **Objetivo:** Dar a BLOQUE BUSTER las tres skins del vault, `clasico` (por defecto), `neon` y `retro`, con el contrato y el selector que creó la SPEC 10. El juego tiene sprites PNG, así que la spec fija la estrategia de dibujo por skin: `neon` conserva el spritesheet actual con glow; `clasico` y `retro` dibujan bloques, paleta y pelota en vectorial (`fillRect`) con paleta propia.

---

## Por qué existe esta spec

Auditoría (2026-12-02, rama `spec-10-skins-rocas`, infraestructura de la SPEC 10 ya en el código: `lib/games/skins.ts`, `EngineOptions`, `supportsSkins`, `setSkin?`, `skin` en `EngineCanvas` y selector en el reproductor):

- `lib/games/registry.ts`: la entrada `arkanoid` tiene `supportsSkins: false`, así que el reproductor no muestra selector.
- `createArkanoidGame(canvas, callbacks)` ignora `options` y no devuelve `setSkin`.
- `lib/games/arkanoid/constants.ts` solo tiene `COLORS` (6 claves, para textos y velo). Bloques, paleta, pelota, vidas del HUD y explosiones salen del spritesheet `public/games/arkanoid/spritesheet-breakout.png`, que no se puede recolorear con una paleta.

| Juego         | `clasico` | `neon`                                                                                          | `retro` | Contraste mínimo hoy                                                          |
| ------------- | --------- | ----------------------------------------------------------------------------------------------- | ------- | ----------------------------------------------------------------------------- |
| BLOQUE BUSTER | ❌        | ⚠️ existe como look único (sprites + `COLORS`), sin selector; textos cumplen, sprites sin medir | ❌      | 6.68:1 en textos (`controls` `#8a8fb5` sobre `#000000`); sprites: ver riesgos |

Colores escritos a mano fuera de la paleta (una skin no podría cambiarlos hoy):

| Dónde                                              | Valor                                    | Qué hacer                                                                               |
| -------------------------------------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------- |
| `engine.ts` `drawScene` y `drawHUD` (`drawSprite`) | Colores de los sprites PNG               | Pasan a depender de `palette.render` (`sprites` o `vector`)                             |
| `engine.ts` `drawKey`                              | `COLORS.title`                           | `palette.keyCap`                                                                        |
| `entities.ts` `BlockColor`, `levels.ts`            | Nombres de color de bloque (`red`, etc.) | Se conservan como **tipos de bloque**; cada skin les asigna estilo. Sin cambio de nivel |
| `components/game-player.tsx` y `app/globals.css`   | Velo de pausa y `.game-canvas { #000 }`  | Fuera de alcance (UI del reproductor)                                                   |

Todo lo demás (HUD del canvas, título, subtítulo, controles, CTA, velo, carga y error) ya lee `COLORS` y pasa a `palette`.

---

## Alcance

**Dentro:**

- `PALETTES: Record<SkinId, ArkanoidPalette>` en `lib/games/arkanoid/constants.ts` (sustituye a `COLORS`).
- `createArkanoidGame(canvas, callbacks, options)` con `palette` como variable de la instancia y `setSkin` en caliente, sin reiniciar la partida (también en pausa y en `loading`).
- Un módulo nuevo `lib/games/arkanoid/render.ts` con el dibujo vectorial de bloques, paleta, pelota y explosiones (funciones puras que reciben `ctx` y `palette`).
- Capa CRT de `retro` (scanlines y viñeta) prerrenderizada, igual que en ROCAS.
- `registry.ts`: `arkanoid` pasa a `supportsSkins: true`.
- Documentar en `references/implemented-games.md` y en el apartado de sprites de `.claude/skills/new-game/engine-contract.md`.

**Fuera de alcance:**

- Skins de CAÍDA (y SERPENTINA, spec 12 en paralelo).
- Recortar o crear sprites alternativos nuevos en `references/source-assets/`.
- Cambios de jugabilidad: hitboxes (bloque 64×24, paleta 81×14, pelota 16×16), velocidades, niveles y puntos.
- HUD React, modal, pausa, sonidos por skin.
- Cambios en el reproductor o en `EngineCanvas`: ya soportan `skin`/`setSkin` (SPEC 10).

---

## Modelo de datos

Sin cambios en la base de datos.

### Estrategia de sprites por skin

| Skin      | Estrategia                                                                                                     | Justificación y coste                                                                                                                                                                                                                                                                                          |
| --------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `neon`    | Spritesheet actual sin filtro. Glow con `shadowColor`/`shadowBlur` **solo** en paleta y pelota (2 `drawImage`) | Conserva el look actual (decisión del usuario: `neon` = lo que hay hoy). Aplicar `shadowBlur` a 60 bloques por frame sería caro, así que el glow va solo en los dos elementos móviles. Coste extra: 2 sombras por frame                                                                                        |
| `clasico` | Vectorial: `fillRect` plano por bloque, paleta rectangular y pelota cuadrada. Sin sprites, sin glow            | El look sobrio de Breakout/Arkanoid de los 80 es de rectángulos planos. `fillRect` es más barato que `drawImage`. Un `ctx.filter` sobre el sprite no puede lograr colores planos ni eliminar el biselado                                                                                                       |
| `retro`   | Vectorial en dos tonos de fósforo + patrón por bloque (sólido, rayas, puntos, contorno)                        | Con 2 tonos solo se obtienen 2 tipos; los patrones dan los 7. Un tinte con `globalCompositeOperation` por bloque exigiría un canvas auxiliar por tono y no da patrones. Coste: hasta 60 bloques × ≤ 12 `fillRect` por frame (≈ 700), prerrenderizable en un `OffscreenCanvas`/canvas por tipo si se mide lento |

Con `clasico` y `retro` el spritesheet no se usa (la fase `loading` solo espera a la imagen si la skin activa es `neon`; ver paso 5). `setSkin` hacia `neon` con la imagen aún sin cargar muestra "CARGANDO…" hasta que cargue, como hoy.

### TypeScript

```ts
// lib/games/arkanoid/constants.ts (COLORS desaparece)
import type { SkinId } from "../skins";
import type { BlockColor } from "./entities";

export type BlockPattern = "solid" | "stripes" | "dots" | "outline";

export interface BlockStyle {
  fill: string; // color del bloque
  pattern: BlockPattern; // en `clasico` siempre "solid"
}

export interface ArkanoidPalette {
  render: "sprites" | "vector"; // sprites = spritesheet PNG; vector = dibujo con fillRect
  background: string;
  hudText: string; // puntos y nivel del HUD del canvas
  title: string; // título y subtítulo no; solo "BLOQUE BUSTER"
  subtitle: string; // línea "ROMPE LOS 5 MUROS…"
  cta: string;
  controls: string; // texto de controles y "CARGANDO…"
  keyCap: string; // borde y letra de las teclas
  veil: string;
  // Solo se leen con render === "vector":
  blocks: Record<BlockColor, BlockStyle>;
  paddle: string;
  ball: string; // pelota (cuadrada) y vidas del HUD
  blockGap: number; // px de separación entre bloques (el bloque se dibuja recortado, la hitbox no cambia)
  spriteFilters: Partial<Record<BlockColor, string>>; // solo con "sprites": ctx.filter por tipo (paso 8)
  // Efectos:
  glow: number; // shadowBlur de paleta y pelota con render "sprites"; 0 = sin glow
  titleGlow: number;
  ctaGlow: number;
  scanlines: boolean;
  vignette: boolean;
}

export const PALETTES: Record<SkinId, ArkanoidPalette> = { clasico: …, neon: …, retro: … };
```

`SPRITES`, `EXPLOSION_FRAMES` y `ASSETS` no cambian. `TITLE_GLOW` y `CTA_GLOW` salen de `engine.ts` y pasan a `titleGlow`/`ctaGlow` de la paleta.

### Paletas completas

**`clasico` (por defecto).** Colores planos y saturados sobre negro, sin glow, sin scanlines. Franjas de arcoíris como en el género.

| Clave                            | Valor                 | Uso                                           |
| -------------------------------- | --------------------- | --------------------------------------------- |
| `render`                         | `"vector"`            |                                               |
| `background`                     | `#000000`             | Fondo                                         |
| `hudText`                        | `#ffffff`             | Puntos y nivel                                |
| `title`                          | `#ffffff`             | Título                                        |
| `subtitle`                       | `#c8c8c8`             | Subtítulo                                     |
| `cta`                            | `#ffffff`             | CTA                                           |
| `controls`                       | `#c8c8c8`             | Controles y "CARGANDO…"                       |
| `keyCap`                         | `#ffffff`             | Teclas                                        |
| `veil`                           | `rgba(0, 0, 0, 0.6)`  | Velo de inicio                                |
| `blocks.red`                     | `#e03c31`, `solid`    |                                               |
| `blocks.hotpink`                 | `#ffa030`, `solid`    | Naranja (el tipo conserva su clave histórica) |
| `blocks.yellow`                  | `#f0d020`, `solid`    |                                               |
| `blocks.green`                   | `#12801f`, `solid`    |                                               |
| `blocks.cyan`                    | `#2f6df0`, `solid`    | Azul                                          |
| `blocks.magenta`                 | `#d060e0`, `solid`    | Violeta                                       |
| `blocks.gray`                    | `#b8b8b8`, `solid`    |                                               |
| `paddle` / `ball`                | `#d8d8d8` / `#ffffff` | Paleta rectangular, pelota cuadrada 16×16     |
| `blockGap`                       | `2`                   | Rejilla visible entre bloques                 |
| `glow` / `titleGlow` / `ctaGlow` | `0` / `0` / `0`       |                                               |
| `scanlines` / `vignette`         | `false` / `false`     |                                               |

**`neon`.** Spritesheet actual + los hex actuales de `COLORS`; glow solo en paleta y pelota.

| Clave                                  | Valor                                                             | Token del vault                             |
| -------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------- |
| `render`                               | `"sprites"`                                                       |                                             |
| `background`                           | `#000000`                                                         |                                             |
| `hudText`                              | `#e6e9ff`                                                         | `--ink`                                     |
| `title`                                | `#00f5ff`                                                         | `--cyan`                                    |
| `subtitle`                             | `#8a8fb5`                                                         | `--ink-dim`                                 |
| `cta`                                  | `#f5ff00`                                                         | `--yellow`                                  |
| `controls`                             | `#8a8fb5`                                                         | `--ink-dim`                                 |
| `keyCap`                               | `#00f5ff`                                                         | `--cyan`                                    |
| `veil`                                 | `rgba(0, 0, 0, 0.6)`                                              |                                             |
| `blocks`, `paddle`, `ball`, `blockGap` | valores ficticios (no se leen con `sprites`): mismos de `clasico` |                                             |
| `glow` / `titleGlow` / `ctaGlow`       | `10` / `20` / `10`                                                | Paleta y pelota con `shadowColor` `#00f5ff` |
| `scanlines` / `vignette`               | `false` / `false`                                                 |                                             |

El color del glow de paleta y pelota es el `title` (`--cyan`). El requisito de "mismos valores no leídos" evita `Partial`: las tres paletas tienen exactamente las mismas claves.

**`retro`.** Fósforo verde, dos tonos sobre negro verdoso (mismos hex que ROCAS). Siete tipos de bloque con tono + patrón. Scanlines y viñeta, sin glow.

| Clave                            | Valor                 | Uso                                                   |
| -------------------------------- | --------------------- | ----------------------------------------------------- |
| `render`                         | `"vector"`            |                                                       |
| `background`                     | `#030803`             | Fondo                                                 |
| `hudText`                        | `#b6ffb0`             | Tono brillante                                        |
| `title`                          | `#b6ffb0`             |                                                       |
| `subtitle`                       | `#46d65a`             | Tono medio                                            |
| `cta`                            | `#b6ffb0`             |                                                       |
| `controls`                       | `#46d65a`             |                                                       |
| `keyCap`                         | `#46d65a`             |                                                       |
| `veil`                           | `rgba(3, 8, 3, 0.6)`  |                                                       |
| `blocks.red`                     | `#b6ffb0`, `solid`    |                                                       |
| `blocks.yellow`                  | `#46d65a`, `solid`    |                                                       |
| `blocks.cyan`                    | `#b6ffb0`, `stripes`  | Rayas horizontales (1 px sí, 1 no)                    |
| `blocks.magenta`                 | `#46d65a`, `stripes`  |                                                       |
| `blocks.hotpink`                 | `#b6ffb0`, `dots`     | Puntos 2×2 en rejilla de 4 px                         |
| `blocks.green`                   | `#46d65a`, `dots`     |                                                       |
| `blocks.gray`                    | `#46d65a`, `outline`  | Solo contorno de 2 px                                 |
| `paddle` / `ball`                | `#b6ffb0` / `#b6ffb0` | Paleta rectangular, pelota cuadrada                   |
| `blockGap`                       | `2`                   |                                                       |
| `glow` / `titleGlow` / `ctaGlow` | `0` / `0` / `0`       |                                                       |
| `scanlines` / `vignette`         | `true` / `true`       | Capa CRT de la SPEC 10 (mismas constantes, ver abajo) |

Asignación de patrones comprobada contra los niveles (`levels.ts`): dos filas adyacentes nunca comparten tono **y** patrón (nivel 1: B-sólido, M-sólido, B-rayas, M-rayas, B-puntos, M-puntos; nivel 2: M-contorno, B-rayas, B-puntos, M-sólido, M-rayas, M-puntos; nivel 4: B-rayas, M-rayas, M-puntos, M-sólido, B-puntos, B-sólido). Pares de nivel 2 y 4 con igual tono se distinguen por patrón (`yellow`/`magenta`, `magenta`/`green`, `green`/`yellow`).

Patrones (sobre el área de bloque ya recortada por `blockGap`): `stripes` rellena filas pares de 1 px; `dots` rellena cuadrados de 2×2 cada 4 px; `outline` dibuja un marco de 2 px; `solid` rellena todo.

Capa CRT de `retro`: mismas constantes que ROCAS (`SCANLINE_PERIOD = 3`, `SCANLINE_ALPHA = 0.22`, `VIGNETTE_INNER = 0.55`, `VIGNETTE_ALPHA = 0.45`), prerrenderizada una vez en un canvas fuera de pantalla 800×600 y aplicada con un `drawImage` al final de `draw()`. Para no duplicar código, **se mueve** a `lib/games/crt-layer.ts` (función `createCrtLayer(width, height): HTMLCanvasElement` más las constantes) y ROCAS pasa a importarlo (cambio mecánico, sin cambio visual). Ver decisiones.

### Dibujo vectorial (`render.ts`)

```ts
export function drawVectorBlock(ctx, style: BlockStyle, x, y, w, h, gap: number): void;
export function drawVectorExplosion(
  ctx,
  style: BlockStyle,
  x,
  y,
  w,
  h,
  frame: number,
  gap: number,
): void;
export function drawVectorPaddle(ctx, color: string, x, y, w, h): void;
export function drawVectorBall(ctx, color: string, x, y, size: number): void;
```

- Bloque: `fillRect(x+gap/2, y+gap/2, w-gap, h-gap)` según patrón. La hitbox sigue siendo 64×24.
- Explosión (4 frames, 150 ms, igual que hoy): el bloque se divide en una rejilla de 4×2 celdas; en el frame `f` (0–3) cada celda se encoge `f*1.5` px por lado y la opacidad (`globalAlpha`) es `1 - f*0.25`. Restaurar `globalAlpha = 1` al terminar.
- Paleta: `fillRect` plano de 81×14. Pelota: cuadrado 16×16 (la hitbox ya es un cuadrado). Vidas del HUD: cuadrados de 16×16 con el color de `ball`.
- `neon` sigue usando `drawSprite` y `EXPLOSION_FRAMES` sin cambios.

### Contrastes calculados (WCAG, fondo del canvas)

Calculados con Node (luminancia relativa), sin escribir archivos en el repo.

| Skin      | Fondo     | Lum. fondo | Fondo vs `--bg` `#0a0a0f` |
| --------- | --------- | ---------- | ------------------------- |
| `clasico` | `#000000` | 0.0000     | 1.06:1                    |
| `neon`    | `#000000` | 0.0000     | 1.06:1                    |
| `retro`   | `#030803` | 0.0020     | 1.02:1                    |

Elementos de juego sobre el fondo (umbral ≥ 3):

| Elemento                   | `clasico`         | `neon`                                    | `retro`           |
| -------------------------- | ----------------- | ----------------------------------------- | ----------------- |
| Bloque rojo                | 4.86              | 3.61                                      | 17.23 (`#b6ffb0`) |
| Bloque naranja (`hotpink`) | 10.32             | 6.73                                      | 17.23             |
| Bloque amarillo            | 13.75             | 9.32                                      | 10.60 (`#46d65a`) |
| Bloque verde               | 4.13              | 7.35                                      | 10.60             |
| Bloque azul (`cyan`)       | 4.57              | 8.97                                      | 17.23             |
| Bloque violeta (`magenta`) | 6.43              | 3.08                                      | 10.60             |
| Bloque gris                | 10.59             | 3.80 (2.90 sin filtro; `brightness(1.2)`) | 10.60 (contorno)  |
| Paleta                     | 14.73 (`#d8d8d8`) | 10.86 + glow                              | 17.23             |
| Pelota                     | 21.00             | 9.29 + glow                               | 17.23             |

Medición del sprite `neon` (paso 8, en el navegador): luminancia relativa media de los píxeles opacos de cada sprite del spritesheet, contra el fondo `#000000`. El gris quedaba en 2.90:1, así que la paleta `neon` le aplica `ctx.filter = "brightness(1.2)"` (clave `spriteFilters`), que lo sube a 3.80:1. El violeta (3.08:1) y el rojo (3.61:1) cumplen sin ajuste. Las explosiones grises usan los frames del rojo.

Textos (umbral ≥ 4.5):

| Texto                 | `clasico`             | `neon`                | `retro`                                  |
| --------------------- | --------------------- | --------------------- | ---------------------------------------- |
| HUD / título / CTA    | 21.00 / 21.00 / 21.00 | 17.46 / 15.50 / 19.19 | 17.23 / 17.23 / 17.23                    |
| Subtítulo / controles | 12.55 / 12.55         | 6.68 / 6.68           | 10.60 / 10.60                            |
| Teclas (`keyCap`)     | 21.00                 | 15.50                 | 10.60                                    |
| Velo `rgba(…, 0.6)`   | negro; igual          | negro; igual          | `#030803`×0.4 sobre negro; igual o mejor |

Distinción entre tipos de bloque que se tocan en algún nivel (solo color, umbral ≥ 1.3) en `clasico`:

| Par adyacente (niveles 1, 2, 4, 5) | Contraste |
| ---------------------------------- | --------- |
| rojo / amarillo                    | 2.83      |
| amarillo / azul                    | 3.01      |
| azul / violeta                     | 1.41      |
| violeta / naranja                  | 1.61      |
| naranja / verde                    | 2.50      |
| gris / azul                        | 2.32      |
| azul / naranja                     | 2.26      |
| naranja / amarillo                 | 1.33      |
| amarillo / violeta                 | 2.14      |
| violeta / verde                    | 1.56      |
| verde / amarillo                   | 3.33      |
| naranja / rojo                     | 2.12      |

Mínimo 1.33:1 (naranja/amarillo) y, además, 2 px de `blockGap` negro entre bloques. En `retro` la distinción es por tono (1.63:1 entre `#b6ffb0` y `#46d65a`) **y** patrón, no solo color. `neon` conserva los colores del sprite, ya distinguibles a simple vista.

Retro con scanlines (fila oscurecida ×0.78): tono medio 6.58:1 y brillante 10.37:1 sobre el fondo (también ×0.78). Rayas y puntos (cobertura ≈ 50%, mezcla efectiva `#236b2d` del tono medio): 3.09:1 como mínimo; cumple ≥ 3 por área media, y los bordes del patrón siguen a 10.60:1.

Checklist de modo oscuro:

| #   | Punto                                      | `clasico`                             | `neon`                                       | `retro`                                                |
| --- | ------------------------------------------ | ------------------------------------- | -------------------------------------------- | ------------------------------------------------------ |
| 1   | Fondo ≤ 0.05 de luminancia                 | ✅ 0.0000                             | ✅ 0.0000                                    | ✅ 0.0020                                              |
| 2   | Texto ≥ 4.5:1                              | ✅ mín. 12.55                         | ✅ mín. 6.68                                 | ✅ mín. 10.60                                          |
| 3   | Elementos ≥ 3:1                            | ✅ mín. 4.13 (verde)                  | ✅ mín. 3.08 (violeta); gris 3.80 con filtro | ✅ mín. 3.09 (patrón); 10.60 en el borde               |
| 4   | Distinción ≥ 1.3:1 solo por color          | ✅ mín. 1.33                          | ✅ sprites con color propio                  | ✅ por tono y patrón                                   |
| 5   | Borde del canvas                           | ✅ enmarcado por `.crt` (SPEC 10)     | ✅ igual                                     | ✅ igual                                               |
| 6   | Sin deslumbrar (relleno grande lum. ≤ 0.7) | ✅ máx. 0.637 (amarillo); paleta 0.69 | ✅ sprites                                   | ⚠️ `#b6ffb0` (lum. 0.846) en bloques sólidos: ver nota |

Nota del punto 6 en `retro`: los bloques `solid` brillantes y la paleta superan 0.7, pero son rellenos pequeños (64×24 px cada uno) y el nivel 1 tiene una sola fila de ellos; la viñeta y las scanlines los atenúan ×0.78. Se acepta y se revisa en el paso 8. Si molestara, la alternativa es bajar `red` de `solid` a `stripes` y `paddle` a `#46d65a`.

### Estructura de archivos

```
lib/
  games/
    crt-layer.ts              # NUEVO: createCrtLayer + constantes CRT, movidas de ROCAS
    registry.ts               # CAMBIA: arkanoid supportsSkins: true
    asteroids/engine.ts       # CAMBIA (mecánico): importa crt-layer.ts
    arkanoid/
      constants.ts            # CAMBIA: ArkanoidPalette + PALETTES; se elimina COLORS
      render.ts               # NUEVO: dibujo vectorial (bloque, explosión, paleta, pelota)
      engine.ts               # CAMBIA: options.skin, palette, setSkin, capa CRT, dibujo según palette.render
references/implemented-games.md              # CAMBIA: skins de BLOQUE BUSTER
.claude/skills/new-game/engine-contract.md   # CAMBIA: ejemplo de skins con sprites PNG
```

`components/game-player.tsx`, `components/games/engine-canvas.tsx` y `globals.css` no cambian: el selector aparece por `supportsSkins`.

Convenciones (mismas que la SPEC 10):

- `let palette = PALETTES[options.skin]` en la instancia; ningún color del dibujo fuera de ella.
- `setSkin(skin)` valida con `isSkinId` (desconocido = `DEFAULT_SKIN`), cambia la paleta, reconstruye la capa CRT si hace falta y llama a `draw()`. No toca `phase`, `score`, `lives`, `level`, `blocks`, `ball`, `paddle` ni `explosions`.
- `shadowBlur` solo si `palette.glow > 0`; se restablece a 0 tras dibujar con `ctx.save()/restore()`.
- `blockGap`, patrones y formas son solo visuales: `collideAABB` sigue usando 64×24.

### Estados de UI

Igual que la SPEC 10: el selector aparece al pasar `supportsSkins` a `true`, con `CLÁSICO` por defecto, lectura de `av_skin_bloque-buster`, try/catch, valor inválido = `CLÁSICO`, cambio en caliente sin reiniciar y repintado en pausa. Casos propios de este motor:

| Estado                                                     | Descripción                                                                                             |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Cambio a `neon` con el spritesheet sin cargar              | Se muestra "CARGANDO…" hasta que cargue; no hay error                                                   |
| Cambio a `clasico` o `retro` con el spritesheet sin cargar | Se puede jugar de inmediato: no necesitan la imagen                                                     |
| Error de carga del spritesheet                             | Con `neon`, "ERROR AL CARGAR SPRITES" como hoy; con `clasico`/`retro` no se muestra y el juego funciona |
| Cambio de skin con explosiones en curso                    | Cada explosión se redibuja con el estilo de la nueva skin en el siguiente frame                         |

---

## Plan de implementación

Antes del paso 1, leer la SPEC 10 implementada y `lib/games/asteroids/engine.ts` (capa CRT y `setSkin`).

1. Mover la capa CRT de ROCAS a `lib/games/crt-layer.ts` (`createCrtLayer`, `SCANLINE_*`, `VIGNETTE_*`) y adaptar `asteroids/engine.ts` y `asteroids/constants.ts`. Verificación: `npx tsc --noEmit`; ROCAS `retro` se ve igual.
2. En `arkanoid/constants.ts`, definir `ArkanoidPalette` y `PALETTES` con los valores de esta spec; eliminar `COLORS`. Verificación: `tsc` falla solo en `engine.ts`.
3. Crear `arkanoid/render.ts` con el dibujo vectorial. Verificación: `tsc` y `npm run lint`.
4. Adaptar `engine.ts`: firma `createArkanoidGame(canvas, callbacks, options)`, variable `palette`, sustitución de `COLORS`, `TITLE_GLOW`, `CTA_GLOW`; `drawScene` y `drawHUD` bifurcan por `palette.render`; glow de paleta y pelota con `render: "sprites"`. Verificación: `grep -nE "COLORS|#[0-9a-fA-F]{3,6}|rgba?\(" lib/games/arkanoid/engine.ts lib/games/arkanoid/render.ts` sin resultados.
5. Añadir `setSkin`, capa CRT, y condicionar la fase `loading`: la imagen solo es necesaria si `palette.render === "sprites"`. Verificación: con `clasico` el juego es jugable sin esperar al PNG (se puede comprobar con red lenta en el navegador).
6. `registry.ts`: `arkanoid.supportsSkins = true`. Verificación: aparece el selector en `/juegos/bloque-buster/jugar`; CAÍDA y SERPENTINA según su estado.
7. Revisión visual con `/frontend-design` y capturas en `.playwright-screenshots/`: `bloque-buster-<skin>-inicio.png`, `bloque-buster-<skin>-partida.png` (niveles 1, 2 y 5, con bloques, explosión, paleta, pelota y vidas), `bloque-buster-selector.png`. Comprobar patrones de `retro` bajo scanlines y el glow de `neon`.
8. Medir el contraste real del spritesheet (muestreo de píxeles de cada bloque, paleta y pelota) y completar la tabla `neon`. Si algún bloque < 3:1, aplicar el ajuste descrito. Verificación: tabla actualizada en la spec.
9. Pruebas funcionales: cambiar de skin en inicio, jugando, en pausa y durante una explosión; recargar y comprobar persistencia `av_skin_bloque-buster`; valor inválido; `localStorage` bloqueado; comparar `collideAABB` (mismos tiempos de rebote). Medir el frame de `retro` (≈ 16 ms).
10. Documentar en `references/implemented-games.md` (skins de BLOQUE BUSTER, estrategia de sprites) y en `engine-contract.md` (ejemplo de juego con sprites). Verificación: un juego nuevo con sprites hereda la guía.
11. Revisión final: `npm run lint`, `npx tsc --noEmit`, `npm run build`. Abrir ROCAS, CAÍDA y SERPENTINA y comprobar que siguen igual.

---

## Criterios de aceptación

- [x] `npm run lint`, `npx tsc --noEmit` y `npm run build` terminan sin errores.
- [x] `PALETTES` de arkanoid tiene las mismas claves en las tres skins (`Record<SkinId, ArkanoidPalette>`).
- [x] `lib/games/arkanoid/` no contiene `COLORS`, ni hex ni `rgba(` fuera de `constants.ts`.
- [x] Primera visita a `/juegos/bloque-buster/jugar`: `CLÁSICO` (bloques planos de colores, paleta y pelota cuadrada, sin glow).
- [x] `NEÓN` se ve como el BLOQUE BUSTER actual, con glow cian en paleta y pelota.
- [x] `RETRO` muestra fósforo verde con scanlines y viñeta; los 7 tipos de bloque se distinguen por tono y patrón.
- [x] En las tres skins se ven con claridad la pantalla de inicio, los bloques de los 5 niveles, las explosiones de 4 frames, la paleta, la pelota, las vidas y el HUD del canvas.
- [x] Cambiar de skin jugando, en pausa o durante una explosión no reinicia la partida (puntos, vidas, nivel, bloques vivos, posición de pelota y paleta se conservan).
- [x] Hitboxes, velocidades, niveles y puntos idénticos en las tres skins.
- [x] `clasico` y `retro` funcionan sin que el spritesheet haya cargado.
- [x] La skin se guarda en `av_skin_bloque-buster`; valor inválido, ausente o `localStorage` bloqueado = `CLÁSICO` sin errores.
- [x] El selector aparece en BLOQUE BUSTER y los demás juegos no cambian.
- [x] Checklist de modo oscuro cumplida con los contrastes de esta spec, incluida la medición del sprite `neon` (paso 8).
- [x] El motor sigue sin importar React ni tener estado de módulo; `destroy()` libera la capa CRT.
- [x] El frame de `retro` se mantiene a ≈ 60 fps.
- [x] `references/implemented-games.md` y `engine-contract.md` documentan las skins de BLOQUE BUSTER.
- [x] La consola no muestra errores ni avisos de hidratación.

---

## Decisiones tomadas y descartadas

- **Sí:** `neon` conserva el spritesheet actual (es "lo que hay hoy") y añade glow solo en paleta y pelota. **No:** vectorizar también `neon`; cambiaría un look que el usuario ya conoce.
- **Sí:** `clasico` y `retro` en vectorial. **No:** `ctx.filter` sobre el sprite (no da colores planos ni quita el biselado y es caro) ni tinte con `globalCompositeOperation` (exige canvas auxiliar por color y no da patrones). **No:** sprites alternativos nuevos recortados de `references/source-assets/`: no existen y el arte original sería de un tercero.
- **Sí:** `blockGap = 2` solo visual; la hitbox no cambia.
- **Sí:** en `retro`, 2 tonos × 4 patrones para 7 tipos. Mantiene paleta limitada y cada tipo distinguible.
- **Sí:** mover la capa CRT a `lib/games/crt-layer.ts` compartido (también lo usarán CAÍDA y SERPENTINA). Riesgo: toca ROCAS; es mecánico. Alternativa descartada: copiar el código (tres copias).
- **Sí:** naranja para `hotpink` en `clasico` y gris `#b8b8b8`, verde `#12801f`, azul `#2f6df0`, violeta `#d060e0`: elegidos para que ningún par adyacente en los 5 niveles quede < 1.3:1.
- **Sí:** paleta `neon` con las mismas claves que las demás (valores no usados). **No:** uniones discriminadas, que complican `Record<SkinId, …>`.
- **Sí:** el spritesheet solo bloquea el inicio con `neon`.

---

## Riesgos

| Riesgo                                                                | Mitigación                                                                                                    |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Contraste del sprite `neon` sin medir (rojo cerca de 4:1)             | Paso 8: muestreo real y ajuste (`brightness`) o vectorial para ese tipo                                       |
| Rayas y puntos de `retro` se pierden con las scanlines (período 3 px) | Rayas de 1 px sobre período 2 y puntos 2×2; revisión con capturas; alternativa: rayas de 2 px                 |
| Bloques `solid` brillantes de `retro` deslumbran (lum. 0.846)         | Se aceptan por tamaño pequeño; alternativa descrita en la checklist                                           |
| Coste del dibujo vectorial de patrones (~700 `fillRect` por frame)    | Medir en el paso 9; si falla, prerrenderizar un patrón por tipo en un canvas pequeño                          |
| Tocar ROCAS al extraer la capa CRT                                    | Paso 1 aislado con verificación visual de ROCAS `retro`                                                       |
| Spec 12 (SERPENTINA) también necesita la capa CRT compartida          | Coordinar: quien se implemente primero crea `crt-layer.ts`; el otro lo reutiliza (ver decisiones del usuario) |
| Parpadeo de `CLÁSICO` antes de aplicar la skin guardada               | Igual que SPEC 10 (riesgo ya aceptado)                                                                        |

---

## Qué **no** está en esta spec

- Skins de CAÍDA y SERPENTINA.
- Sprites o arte nuevos; recoloreado del PNG.
- Cambios de jugabilidad, niveles o sonido por skin.
- Cambios del HUD React, modal, pausa o resto del sitio.
- Persistencia en Supabase o por usuario.
- Hacer `setSkin` obligatorio y quitar `supportsSkins` (spec posterior cuando todos los motores tengan skins).
- Tests automatizados.

Cada uno, si se aborda, va en su propia spec.
