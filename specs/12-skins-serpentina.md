# SPEC 12 — Skins `clasico`, `neon` y `retro` para SERPENTINA

> **Estado:** Aprobado.
> **Depende de:** SPEC 09, SPEC 10
> **Fecha:** 2026-12-02
> **Objetivo:** Dar a SERPENTINA las tres skins del contrato de la SPEC 10: `clasico` (por defecto, serpiente blanca y fruta cuadrada, sin glow), `neon` (la paleta actual con las frutas pixel-art y glow) y `retro` (fósforo verde con scanlines, viñeta y frutas en silueta). Resuelve la estrategia para el sprite PNG de las frutas.

> Nota de numeración: la spec 11 la reserva otro agente para BLOQUE BUSTER. Esta spec no depende de ella. Ambas tocan `lib/games/registry.ts` (`supportsSkins`) y los docs; al fusionar la segunda puede haber un conflicto trivial.

---

## Por qué existe esta spec

El contrato de skins ya existe en el código (SPEC 10, implementada): `lib/games/skins.ts` (`SkinId`, `DEFAULT_SKIN`, `SKINS`, `isSkinId`, `skinStorageKey`), `EngineOptions`, `EngineInstance.setSkin?`, `EngineDefinition.supportsSkins`, selector y persistencia (`av_skin_<gameId>`) en `components/game-player.tsx`, y prop `skin` en `EngineCanvas`. Solo ROCAS lo usa.

Auditoría de SERPENTINA (2026-12-02):

| Juego      | `clasico` | `neon`                                                           | `retro` | Contraste mínimo hoy                            |
| ---------- | --------- | ---------------------------------------------------------------- | ------- | ----------------------------------------------- |
| SERPENTINA | ❌        | ⚠️ existe como `COLORS` fijo, sin selector (cumple la checklist) | ❌      | 15.50:1 (cabeza `#00f5ff`); ver nota de sprites |

- `registry.ts`: `snake` tiene `supportsSkins: false`; `createSnakeGame(canvas, callbacks)` ignora `options`; no hay `setSkin`.
- `lib/games/snake/constants.ts` exporta `COLORS` (`background #000000`, `grid #4a4f70` con `gridAlpha 0.18`, `body #00ff88`, `head #00f5ff`, `title #00f5ff`, `cta #f5ff00`, `controls #8a8fb5`, `text #e6e9ff`, `veil rgba(0,0,0,0.6)`).
- La fruta es un sprite PNG (`public/games/snake/fruits.png`, 3790×160, 22 frutas pixel-art de colores propios). Sus colores no están en ninguna paleta.

Colores y constantes de estilo fuera de la paleta (una skin no podría cambiarlos hoy):

| Dónde                                               | Valor                            | Qué hacer                                                               |
| --------------------------------------------------- | -------------------------------- | ----------------------------------------------------------------------- |
| `engine.ts`, `SNAKE_GLOW`, `TITLE_GLOW`, `CTA_GLOW` | 8 (cabeza ×1.6), 20, 10          | Pasan a `palette.glow`, `titleGlow`, `ctaGlow`                          |
| `engine.ts`, `SEGMENT_INSET`                        | 2 px                             | Pasa a `palette.segmentInset` (solo estética; la colisión es por celda) |
| `engine.ts`, `drawSnake` ojos                       | `COLORS.background`              | Pasa a `palette.eye`                                                    |
| `engine.ts`, `drawKey`                              | `COLORS.title` para teclas       | Pasa a `palette.keyCap`                                                 |
| `engine.ts`, `drawLoadingScreen`                    | `COLORS.cta`, `controls`, `text` | Se mantienen vía paleta                                                 |
| `engine.ts`, `drawFruit`                            | sprite PNG sin tinte             | Estrategia por skin (ver abajo)                                         |
| `app/globals.css` `.game-canvas`, HUD React         | `#000`, tokens                   | Fuera de alcance                                                        |

---

## Alcance

**Dentro:**

- `lib/games/snake/constants.ts`: `SnakePalette` y `PALETTES: Record<SkinId, SnakePalette>` (sustituye a `COLORS`, `SNAKE_GLOW`, `TITLE_GLOW`, `CTA_GLOW` y `SEGMENT_INSET`), más las constantes de la capa CRT.
- `engine.ts`: `options.skin`, variable `palette`, `setSkin` en caliente sin reiniciar, estrategia de fruta por skin, capa CRT de `retro`.
- `registry.ts`: `supportsSkins: true` en `snake`.
- Documentar en `references/implemented-games.md` y, si aporta, en `engine-contract.md` (estrategia de sprites silueta).

**Fuera de alcance:** skins de CAÍDA y BLOQUE BUSTER (spec 11 para este último), HUD React, modal, jugabilidad (celdas, tick, puntos), sonido, nuevas frutas o sprites, persistencia en Supabase.

---

## Modelo de datos

Sin cambios en la base de datos ni en el contrato común (`types.ts`, `skins.ts`, `game-player.tsx` y `engine-canvas.tsx` no se tocan).

### TypeScript

```ts
// lib/games/snake/constants.ts (COLORS, SNAKE_GLOW, TITLE_GLOW, CTA_GLOW, SEGMENT_INSET desaparecen)
export type FruitStyle = "square" | "sprite" | "silhouette";

export interface SnakePalette {
  background: string; // fondo del canvas
  grid: string; // color de la cuadrícula
  gridAlpha: number; // 0 = sin cuadrícula
  body: string; // segmentos del cuerpo
  head: string; // cabeza
  eye: string; // ojos (hueco sobre la cabeza)
  fruitStyle: FruitStyle; // cómo se dibuja la fruta
  fruitColor: string; // color de "square" y "silhouette"; en "sprite" solo se usa para el glow
  title: string; // título SERPENTINA
  cta: string; // llamada a la acción y mensajes de error
  controls: string; // subtítulo y acciones de controles
  text: string; // "CARGANDO…"
  keyCap: string; // borde y letra de las teclas
  veil: string; // velo de la pantalla de inicio
  segmentInset: number; // hueco entre segmentos, en px
  glow: number; // shadowBlur de cuerpo (cabeza ×1.6) y fruta; 0 = sin glow
  titleGlow: number; // shadowBlur del título; 0 = sin glow
  ctaGlow: number; // shadowBlur del CTA; 0 = sin glow
  scanlines: boolean;
  vignette: boolean;
}

export const PALETTES: Record<SkinId, SnakePalette> = { clasico: …, neon: …, retro: … };
```

### Estrategia para el sprite de frutas

| Skin      | Estrategia                                                                                                                                                                                                | Justificación y coste                                                                                                                                                                                                                |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `clasico` | **Vectorial:** cuadrado plano `fruitColor` de 13×13 px centrado en la celda, sin sprite.                                                                                                                  | El género original usaba un píxel/bloque como comida. Coste: un `fillRect`. Elimina la dependencia del PNG en esta skin.                                                                                                             |
| `neon`    | **Sprite original** (`drawImage` de siempre) con `shadowColor = #e6e9ff` y `shadowBlur = glow`.                                                                                                           | Conserva el aspecto actual y las 22 frutas. Coste: un `drawImage` de 25 px con sombra por frame (despreciable, hay una sola fruta).                                                                                                  |
| `retro`   | **Silueta tintada prerrenderizada:** atlas fuera de pantalla (3790×160) con el PNG pintado y `globalCompositeOperation = "source-in"` relleno con `fruitColor`. Se usa con el mismo `drawImage` por rect. | Paleta limitada: sin colores propios por fruta. Se construye una vez al activar `retro` (≈ 600 000 px, un solo paso) y se libera en `destroy`/al cambiar de skin. Coste por frame: igual que `sprite`. Mantiene 22 formas distintas. |

Descartado: `ctx.filter` por frame (`grayscale`/`brightness`; coste en cada `drawImage`, soporte desigual en Safari), sprite alternativo recortado de `references/source-assets/` (mismo arte, sin ganancia) y tinte multiplicativo que conserva el sombreado (las frutas oscuras, como uva o berenjena, caerían bajo 3:1 sobre el fondo `retro`).

`neon` debe verificarse a ojo/por muestreo: las frutas oscuras (brócoli, uva, berenjena) son las de menor luminancia. El glow `#e6e9ff` las aísla del fondo. Si alguna se pierde en el paso 8, fallback acordado: usar silueta también en `neon` con `fruitColor #ff3b3b`.

### Paletas completas

**`clasico` (por defecto).** Blanco sobre negro, sin glow. Único acento: la fruta, verde plano (como el power-up de ROCAS, ver SPEC 10).

| Clave                            | Valor                | Uso                            |
| -------------------------------- | -------------------- | ------------------------------ |
| `background`                     | `#000000`            | Fondo                          |
| `grid`                           | `#ffffff`            | Cuadrícula (muy tenue)         |
| `gridAlpha`                      | `0.06`               | Casi invisible; `0` si molesta |
| `body`                           | `#a0a0a0`            | Cuerpo                         |
| `head`                           | `#ffffff`            | Cabeza                         |
| `eye`                            | `#000000`            | Ojos                           |
| `fruitStyle`                     | `"square"`           | Cuadrado plano                 |
| `fruitColor`                     | `#33ff66`            | Fruta                          |
| `title`                          | `#ffffff`            | Título                         |
| `cta`                            | `#ffffff`            | CTA y errores                  |
| `controls`                       | `#c8c8c8`            | Subtítulo y controles          |
| `text`                           | `#ffffff`            | CARGANDO                       |
| `keyCap`                         | `#ffffff`            | Teclas                         |
| `veil`                           | `rgba(0, 0, 0, 0.6)` | Velo                           |
| `segmentInset`                   | `2`                  | Igual que hoy                  |
| `glow` / `titleGlow` / `ctaGlow` | `0` / `0` / `0`      |                                |
| `scanlines` / `vignette`         | `false` / `false`    |                                |

**`neon`.** Hex actuales de `COLORS` con glow 8/20/10 (mismos valores que hoy). Cambios visibles: ninguno.

| Clave                            | Valor                | Token                          |
| -------------------------------- | -------------------- | ------------------------------ |
| `background`                     | `#000000`            |                                |
| `grid`                           | `#4a4f70`            | `--ink-faint`                  |
| `gridAlpha`                      | `0.18`               |                                |
| `body`                           | `#00ff88`            | `--green`                      |
| `head`                           | `#00f5ff`            | `--cyan`                       |
| `eye`                            | `#000000`            | fondo                          |
| `fruitStyle`                     | `"sprite"`           |                                |
| `fruitColor`                     | `#e6e9ff`            | `--ink` (solo glow del sprite) |
| `title`                          | `#00f5ff`            | `--cyan`                       |
| `cta`                            | `#f5ff00`            | `--yellow`                     |
| `controls`                       | `#8a8fb5`            | `--ink-dim`                    |
| `text`                           | `#e6e9ff`            | `--ink`                        |
| `keyCap`                         | `#00f5ff`            | `--cyan`                       |
| `veil`                           | `rgba(0, 0, 0, 0.6)` |                                |
| `segmentInset`                   | `2`                  |                                |
| `glow` / `titleGlow` / `ctaGlow` | `8` / `20` / `10`    |                                |
| `scanlines` / `vignette`         | `false` / `false`    |                                |

**`retro`.** Fósforo verde: fondo negro verdoso y dos tonos (medio y brillante). Sin glow, scanlines y viñeta. Mismos hex que ROCAS para coherencia.

| Clave                            | Valor                | Uso                                    |
| -------------------------------- | -------------------- | -------------------------------------- |
| `background`                     | `#030803`            | Fondo                                  |
| `grid`                           | `#46d65a`            | Cuadrícula                             |
| `gridAlpha`                      | `0.10`               | Tenue                                  |
| `body`                           | `#46d65a`            | Cuerpo (tono medio)                    |
| `head`                           | `#b6ffb0`            | Cabeza (tono brillante)                |
| `eye`                            | `#030803`            | Ojos                                   |
| `fruitStyle`                     | `"silhouette"`       | Silueta tintada                        |
| `fruitColor`                     | `#b6ffb0`            | Fruta (tono brillante)                 |
| `title`                          | `#b6ffb0`            | Título                                 |
| `cta`                            | `#b6ffb0`            | CTA y errores                          |
| `controls`                       | `#46d65a`            | Controles (≥ `#46d65a` por scanlines)  |
| `text`                           | `#b6ffb0`            | CARGANDO                               |
| `keyCap`                         | `#46d65a`            | Teclas                                 |
| `veil`                           | `rgba(3, 8, 3, 0.6)` | Velo                                   |
| `segmentInset`                   | `1`                  | Segmentos más compactos, aspecto píxel |
| `glow` / `titleGlow` / `ctaGlow` | `0` / `0` / `0`      |                                        |
| `scanlines` / `vignette`         | `true` / `true`      |                                        |

Capa CRT de `retro`: mismas constantes que ROCAS (`SCANLINE_PERIOD = 3`, `SCANLINE_ALPHA = 0.22`, `VIGNETTE_INNER = 0.55`, `VIGNETTE_ALPHA = 0.45`), prerrenderizada en un canvas fuera de pantalla 800×600 y aplicada con un `drawImage` al final de `draw()`. La pantalla de inicio de `retro` queda bajo la capa (como en ROCAS). Si hay helper compartido tras la SPEC 10, reutilizarlo; si no, duplicar la función (no mover código de ROCAS en esta spec).

### Contrastes calculados (WCAG, fondo del canvas)

Calculados con Node (luminancia relativa), sin escribir archivos en el repo.

| Skin      | Fondo     | Lum. fondo | Fondo vs `--bg` `#0a0a0f` |
| --------- | --------- | ---------- | ------------------------- |
| `clasico` | `#000000` | 0.0000     | 1.06:1                    |
| `neon`    | `#000000` | 0.0000     | 1.06:1                    |
| `retro`   | `#030803` | 0.0020     | 1.02:1                    |

| Elemento                | `clasico` | `neon`                         | `retro`                                                     | Umbral |
| ----------------------- | --------- | ------------------------------ | ----------------------------------------------------------- | ------ |
| Cuerpo                  | 8.03      | 15.66                          | 10.60                                                       | ≥ 3    |
| Cabeza                  | 21.00     | 15.50                          | 17.23                                                       | ≥ 3    |
| Fruta                   | 15.64     | sprite (ver nota) + glow 17.46 | 17.23                                                       | ≥ 3    |
| Título                  | 21.00     | 15.50                          | 17.23                                                       | ≥ 4.5  |
| CTA                     | 21.00     | 19.19                          | 17.23                                                       | ≥ 4.5  |
| Controles / subtítulo   | 12.55     | 6.68                           | 10.60                                                       | ≥ 4.5  |
| Texto (CARGANDO)        | 21.00     | 17.46                          | 17.23                                                       | ≥ 4.5  |
| Velo `rgba` sobre fondo | negro     | negro                          | `#030803`×0.6 sobre negro: texto igual o mayor que sin velo | —      |

Distinción entre elementos (solo color, umbral ≥ 1.3; todos difieren además en forma):

| Par              | `clasico` | `neon`                                                         | `retro`                                                                      |
| ---------------- | --------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Cabeza vs cuerpo | 2.61      | 1.01 (hoy; cian vs verde, distintos matices, ojos y glow ×1.6) | 1.63                                                                         |
| Fruta vs cuerpo  | 1.95      | n/a (sprite multicolor)                                        | 1.63                                                                         |
| Fruta vs cabeza  | 1.34      | n/a                                                            | 1.00 (misma tinta; difiere por forma: silueta de fruta vs cuadrado con ojos) |

Con scanlines (×0.78) en `retro`: cuerpo 6.58:1 y cabeza 10.37:1 sobre el fondo oscurecido; con viñeta (×0.55) el cuerpo cae a 3.65:1, aún ≥ 3. Cuadrícula `retro` y `clasico`: decorativa, no cuenta como elemento de juego.

Nota sobre sprites en `neon`: no se pudo calcular el contraste de las 22 frutas por falta de decodificador PNG en el entorno. Se mide en el paso 8 muestreando los píxeles del sprite en el navegador (mediana de luminancia por fruta frente al fondo `#000000`, umbral 3:1 con el glow `#e6e9ff` como respaldo).

Medición del paso 8 (navegador, píxeles opacos de cada rect de `FRUIT_SPRITES` frente a `#000000`; media / mediana):

| Fruta (`FruitName`) | Media | Mediana  |     | Fruta       | Media | Mediana |
| ------------------- | ----- | -------- | --- | ----------- | ----- | ------- |
| `banana`            | 5.73  | 5.29     |     | `pepper`    | 5.07  | 5.62    |
| `orange`            | 11.34 | 13.09    |     | `kiwi`      | 7.19  | 5.29    |
| `grape`             | 6.75  | 6.78     |     | `lemon`     | 6.06  | 6.17    |
| `garlic`            | 3.02  | **2.78** |     | `peach`     | 8.73  | 9.46    |
| `eggplant`          | 8.12  | 8.12     |     | `peanut`    | 13.63 | 13.60   |
| `strawberry`        | 14.24 | 16.27    |     | `apple`     | 8.86  | 8.91    |
| `cherry`            | 4.10  | 3.18     |     | `tomato`    | 8.71  | 9.05    |
| `carrot`            | 5.74  | 4.85     |     | `berries`   | 7.48  | 7.97    |
| `mushroom`          | 5.83  | 5.29     |     | `grapes2`   | 5.48  | 5.47    |
| `broccoli`          | 8.56  | 8.90     |     | `pineapple` | 5.71  | 5.46    |
| `watermelon`        | 10.11 | 7.11     |     | `melon`     | 7.28  | 7.19    |

21 de 22 frutas cumplen ≥ 3:1 por mediana. `garlic` queda en 2.78:1 por mediana (3.02:1 por media) sin contar el glow `#e6e9ff`. **Decisión pendiente del usuario** sobre el fallback: el texto de la spec pide silueta `#ff3b3b` en `neon` si alguna falla, pero eso contradice el criterio "`NEÓN` se ve igual que hoy". Mientras tanto `neon` queda sin cambios.

Checklist de modo oscuro:

| #   | Punto                             | `clasico`                                 | `neon`                                                                        | `retro`                        |
| --- | --------------------------------- | ----------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------ |
| 1   | Fondo ≤ 0.05 de luminancia        | ✅ 0.0000                                 | ✅ 0.0000                                                                     | ✅ 0.0020                      |
| 2   | Texto ≥ 4.5:1                     | ✅ mín. 12.55                             | ✅ mín. 6.68                                                                  | ✅ mín. 10.60                  |
| 3   | Elementos ≥ 3:1                   | ✅ mín. 8.03                              | ⚠️ cuerpo/cabeza ✅ 15.50; frutas 21/22 (`garlic` 2.78 mediana, ver medición) | ✅ mín. 3.65 con viñeta        |
| 4   | Distinción ≥ 1.3:1 solo por color | ✅ mín. 1.34                              | ✅ distintos matices + forma                                                  | ✅ por forma (fruta vs cabeza) |
| 5   | Borde del canvas                  | ✅ enmarcado por `.crt`                   | ✅ igual                                                                      | ✅ igual                       |
| 6   | Sin deslumbrar                    | ✅ sin rellenos grandes (celdas de 21 px) | ✅                                                                            | ✅                             |

### Estructura de archivos

```
lib/games/snake/
  constants.ts   # CAMBIA: SnakePalette + PALETTES; se eliminan COLORS, SNAKE_GLOW, TITLE_GLOW, CTA_GLOW, SEGMENT_INSET; constantes CRT
  engine.ts      # CAMBIA: options.skin, palette, setSkin, fruta por estilo, atlas de siluetas, capa CRT
lib/games/registry.ts                      # CAMBIA: snake -> supportsSkins: true
references/implemented-games.md            # CAMBIA: skins de SERPENTINA
.claude/skills/new-game/engine-contract.md # CAMBIA: nota de silueta tintada para sprites
```

`entities.ts`, `sprites.ts`, `types.ts`, `skins.ts`, `game-player.tsx`, `engine-canvas.tsx` y `globals.css` no se editan (el selector ya existe).

Convenciones: las de la SPEC 10 (paleta como variable de la instancia; `shadowBlur` solo si `glow > 0`; `setSkin` valida con `isSkinId`, no toca fase, serpiente, fruta, puntos ni loop, y llama a `draw()`). Además: el atlas de siluetas se crea solo con `fruitStyle === "silhouette"` y cuando la imagen está cargada (si `setSkin` llega antes de `onload`, se construye en `onload`); se descarta al cambiar a otra skin y en `destroy`. La fruta cuadrada de `clasico` no necesita el PNG, pero la fase `loading` sigue esperando la imagen para que cambiar de skin en caliente no deje al juego sin sprite.

### Estados de UI

El selector ya existe y su comportamiento está definido en la SPEC 10 (estado inicial `CLÁSICO`, recuperación de `av_skin_serpentina`, valor inválido, `localStorage` bloqueado, cambio en partida/pausa/inicio/fin, foco con `blur()`). Esta spec solo hace que aparezca en `/juegos/serpentina/jugar` al poner `supportsSkins: true`.

| Estado adicional                        | Descripción                                                                   |
| --------------------------------------- | ----------------------------------------------------------------------------- |
| Cambio a `retro` antes de cargar el PNG | El atlas se construye en cuanto carga la imagen; mientras, no se dibuja fruta |
| Cambio de skin con la fruta en pantalla | La fruta conserva celda y tipo (`sprite` de `Fruit`); solo cambia su dibujo   |
| Error de carga del PNG                  | Mismo aviso de hoy, con colores de la skin activa                             |

---

## Plan de implementación

Antes del paso 1, repasar la SPEC 10 y la sección "Skins" de `engine-contract.md`.

1. En `constants.ts`, definir `FruitStyle`, `SnakePalette`, `PALETTES` (hex de esta spec) y las constantes CRT; eliminar `COLORS`, `SNAKE_GLOW`, `TITLE_GLOW`, `CTA_GLOW`, `SEGMENT_INSET`. Verificación: `npx tsc --noEmit` falla solo en `engine.ts`.
2. Adaptar `engine.ts`: firma `createSnakeGame(canvas, callbacks, options)`, `let palette = PALETTES[options.skin]`, sustituir todos los usos (cuadrícula con `gridAlpha`, serpiente, ojos, teclas, textos, velo), glow condicionado a `> 0`, `setSkin`. Verificación: `npx tsc --noEmit` y `npm run lint` pasan; `grep -nE "COLORS|SNAKE_GLOW|TITLE_GLOW|CTA_GLOW|SEGMENT_INSET" lib/games/snake` vacío; `grep -nE "#[0-9a-fA-F]{3,6}|rgba?\(" lib/games/snake/engine.ts` vacío.
3. Implementar `drawFruit` por `fruitStyle`: `square` (13×13 centrado), `sprite` (con glow si procede) y `silhouette` (atlas prerrenderizado con `source-in`). Verificación: las tres se ven; cambiar de skin no cambia la fruta ni su celda.
4. Añadir la capa CRT prerrenderizada y su `drawImage` final; liberar atlas y capa en `setSkin` y `destroy`. Verificación: solo `retro` muestra scanlines y viñeta; el frame sigue en ~16 ms (Performance del navegador).
5. `registry.ts`: `supportsSkins: true` en `snake`. Verificación: `/juegos/serpentina/jugar` muestra el selector; `/juegos/caida/jugar` y `/juegos/bloque-buster/jugar` no cambian por esta spec.
6. Pruebas funcionales: cambiar de skin en inicio, jugando y en pausa (serpiente, puntuación y fruta se conservan); recargar y comprobar `av_skin_serpentina`; valor inválido y `localStorage` bloqueado (`CLÁSICO`).
7. Revisión visual con `/frontend-design`: capturas en `.playwright-screenshots/`: `serpentina-clasico-inicio.png`, `serpentina-neon-inicio.png`, `serpentina-retro-inicio.png`, `serpentina-<skin>-partida.png` (serpiente de 8+ segmentos, fruta, HUD) y `serpentina-retro-siluetas.png` (varias frutas distintas, comprobar que se reconocen).
8. Medir en el navegador la luminancia de las 22 frutas del sprite sobre `#000000` (criterio 3:1 en `neon`). Si alguna falla, aplicar el fallback de silueta en `neon`.
9. Documentar en `references/implemented-games.md` (skins de SERPENTINA, contador de juegos con skins y nota del registro) y `engine-contract.md` (silueta tintada como estrategia de sprites). Verificación: coherente con la SPEC 10 y la spec 11.
10. Revisión final: `npm run lint`, `npx tsc --noEmit` y `npm run build` sin errores; ROCAS sigue igual.

---

## Criterios de aceptación

- [ ] `npm run lint`, `npx tsc --noEmit` y `npm run build` terminan sin errores.
- [ ] `PALETTES` de snake tiene las mismas claves en las tres skins (`Record<SkinId, SnakePalette>`).
- [ ] `lib/games/snake/` no contiene `COLORS`, glow constantes ni hex/`rgba(` fuera de `constants.ts`.
- [ ] Primera visita a `/juegos/serpentina/jugar`: `CLÁSICO` (serpiente gris/blanca, fruta cuadrada verde, sin glow ni scanlines).
- [ ] `NEÓN` se ve igual que la SERPENTINA actual (mismos hex, glow y frutas pixel-art).
- [ ] `RETRO` muestra fósforo verde, frutas en silueta reconocibles, scanlines y viñeta, sin glow.
- [ ] En las tres skins se ven con claridad título, subtítulo, teclas, controles, CTA, cuerpo, cabeza con ojos, fruta y cuadrícula.
- [ ] Cambiar de skin jugando o en pausa no reinicia la partida ni mueve la fruta; repinta al instante.
- [ ] Celdas, tick, puntos y colisiones son idénticos en las tres skins (el diff de `constants.ts` fuera de `PALETTES` y capa CRT es nulo).
- [ ] La skin se guarda en `av_skin_serpentina` y se recupera; valor inválido o `localStorage` bloqueado = `CLÁSICO` sin errores.
- [ ] El selector aparece en SERPENTINA y ROCAS, no en CAÍDA, BLOQUE BUSTER ni la arena simulada (salvo que la spec 11 lo cambie).
- [ ] `components/game-player.tsx` y `engine-canvas.tsx` no contienen código específico de `snake`.
- [ ] Checklist de modo oscuro verificada con los contrastes de esta spec; frutas de `neon` medidas (≥ 3:1) o con fallback aplicado.
- [ ] `destroy()` libera atlas de siluetas y capa CRT; el motor no importa React.
- [ ] `retro` se mantiene a ~60 fps.
- [ ] `references/implemented-games.md` y `engine-contract.md` documentan las skins de SERPENTINA.
- [ ] Sin errores ni avisos de hidratación en la consola.

---

## Decisiones tomadas y descartadas

- **Sí:** reutilizar el contrato de la SPEC 10 sin cambiarlo; esta spec solo toca el motor snake y el registro.
- **Sí:** `neon` conserva hex, glow y sprites actuales (decisión del usuario, 2026-11-30).
- **Sí:** `clasico` con fruta cuadrada vectorial verde `#33ff66`, cuerpo `#a0a0a0` y cabeza blanca. El cuerpo en `#d0d0d0` daba fruta/cuerpo 1.15:1 (< 1.3); con `#a0a0a0` sube a 1.95:1.
- **Decisión pendiente del usuario:** en `clasico` la fruta pierde las 22 frutas pixel-art. Alternativa: usar el sprite original también en `clasico` (menos fiel al género, más variedad y menos trabajo).
- **Sí:** `retro` con siluetas tintadas prerrenderizadas en un solo tono brillante. Coste por frame igual al sprite normal.
- **No:** `ctx.filter` por frame, tinte multiplicativo con sombreado (frutas oscuras bajo 3:1) ni sprite alternativo de `source-assets`.
- **Sí:** fruta y cabeza de `retro` en la misma tinta, distinguidas por forma, para mantener la paleta limitada (mismo criterio que power-up y nave en ROCAS).
- **Sí:** `segmentInset` y glows en la paleta, ya que son aspecto, no jugabilidad.
- **Sí:** esperar al PNG en la fase `loading` aunque `clasico` no lo use, para poder cambiar de skin en caliente.

---

## Riesgos

| Riesgo                                                   | Mitigación                                                                                                     |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Frutas oscuras de `neon` poco visibles sobre negro       | Glow `#e6e9ff` y medición en el paso 8; fallback de silueta                                                    |
| Siluetas de `retro` poco reconocibles a 25 px            | Captura `serpentina-retro-siluetas.png` en el paso 7; ajustar `fruitColor`                                     |
| Fruta y cabeza de `retro` confundibles (misma tinta)     | Forma distinta (silueta con tallo vs cuadrado con ojos); si falla, cabeza `#b6ffb0` y fruta con parpadeo lento |
| Scanlines reducen la legibilidad del texto de 10 px      | Textos ≥ `#46d65a` (6.58:1 con ×0.78)                                                                          |
| `setSkin` llega antes de cargar el PNG                   | Atlas se construye en `onload`; no se dibuja fruta hasta entonces                                              |
| Conflicto trivial con la spec 11 en `registry.ts` y docs | Cada spec toca solo su línea; resolver al fusionar                                                             |
| Se cuela un color a mano al refactorizar                 | `grep` de hex y `rgba(` en el paso 2                                                                           |

---

## Qué **no** está en esta spec

- Skins de CAÍDA y BLOQUE BUSTER.
- Cambios del HUD React, modal, pausa o resto del sitio según la skin.
- Cambios de jugabilidad, nuevas frutas o sprites, sonido por skin.
- Hacer `setSkin` obligatorio y retirar `supportsSkins` (spec posterior cuando todos los motores tengan skins).
- Persistencia en Supabase o por usuario.
- Tests automatizados.
