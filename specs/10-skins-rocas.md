# SPEC 10 — Skins `clasico`, `neon` y `retro` para ROCAS (y contrato de skins)

> **Estado:** Implementado.
> **Depende de:** SPEC 05, SPEC 07
> **Fecha:** 2026-12-02
> **Objetivo:** Crear el contrato de skins de los motores (`SkinId`, `PALETTES`, `setSkin`, selector en el reproductor con persistencia por juego) y entregar con él las tres skins de ROCAS: `clasico` (por defecto), `neon` (la paleta actual) y `retro` (fósforo verde con scanlines y viñeta). CAÍDA, BLOQUE BUSTER y SERPENTINA quedan para specs posteriores.

---

## Por qué existe esta spec

Hoy el proyecto no tiene ningún sistema de skins. Auditoría (2026-12-02):

- `grep -i skin` en `lib/`, `components/`, `app/` y `specs/` no devuelve nada: no hay `SkinId`, ni `PALETTES`, ni `setSkin`, ni selector.
- `EngineDefinition.create(canvas, callbacks)` no recibe opciones visuales y `EngineInstance` no tiene `setSkin`.
- ROCAS solo tiene una apariencia fija, la neón del vault: `COLORS` y `GLOW_BLUR` en `lib/games/asteroids/constants.ts`, importados por `entities.ts` y `engine.ts`.

| Juego | `clasico` | `neon`                                                                                         | `retro` | Contraste mínimo hoy                                     |
| ----- | --------- | ---------------------------------------------------------------------------------------------- | ------- | -------------------------------------------------------- |
| ROCAS | ❌        | ⚠️ existe como paleta única, sin selector ni persistencia (cumple la checklist de modo oscuro) | ❌      | 5.48:1 (asteroide `#ff006e` y subtítulo sobre `#000000`) |

La paleta actual cumple la checklist oscura (fondo `#000000`, todos los elementos de juego ≥ 5.48:1). Lo que falta es el sistema que permita elegir entre apariencias.

Colores fuera de la paleta (un skin no podría cambiarlos hoy):

| Dónde                          | Valor                                                                 | Qué hacer                                                                       |
| ------------------------------ | --------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `engine.ts`, `drawStartScreen` | `rgba(0, 0, 0, 0.55)` (velo de la pantalla de inicio)                 | Pasa a `palette.veil`                                                           |
| `entities.ts`, `PowerUp.draw`  | `"bold 12px monospace"` (fuente, no color)                            | Se mantiene                                                                     |
| `components/game-player.tsx`   | `rgba(0,0,0,0.6)` del velo "EN PAUSA" (React, no canvas)              | Fuera de alcance: es UI del reproductor                                         |
| `app/globals.css`              | `.game-canvas { background: #000 }` y `.hud-stat.triple` en `--green` | Fuera de alcance: HUD React del sitio. `#000` solo se ve antes del primer frame |

Todo lo demás (nave, llama, asteroides, balas, power-up, partículas, textos y teclas de la pantalla de inicio, HUD del canvas) ya lee `COLORS`.

Esta es la **primera spec de skins**, así que crea la infraestructura común. Se limita a ROCAS para mantener el cambio revisable. Los otros tres motores no se tocan: se registran con `supportsSkins: false` y el reproductor no muestra selector para ellos.

---

## Alcance

**Dentro:**

- `lib/games/skins.ts` con `SkinId`, `DEFAULT_SKIN`, `SKINS`, `isSkinId` y `skinStorageKey`.
- Contrato: `EngineDefinition.create(canvas, callbacks, options)`, `EngineDefinition.supportsSkins` y `EngineInstance.setSkin?`.
- ROCAS: `PALETTES: Record<SkinId, AsteroidsPalette>` (sustituye a `COLORS` y `GLOW_BLUR`), entidades y motor leyendo la paleta activa, `setSkin` en caliente sin reiniciar la partida.
- Capa CRT de `retro` (scanlines y viñeta) prerrenderizada en un canvas fuera de pantalla.
- Selector de skin en `components/game-player.tsx`, persistido en `localStorage` (`av_skin_<gameId>`) con try/catch. Diseñado con `/frontend-design`.
- `EngineCanvas` recibe la skin y la aplica con `setSkin` sin recrear el motor.
- Documentar las skins en `references/implemented-games.md` y en `.claude/skills/new-game/engine-contract.md`.

**Fuera de alcance (para otras specs):**

- Skins de CAÍDA, BLOQUE BUSTER (sprites PNG) y SERPENTINA (fruta PNG).
- Skins de la arena simulada (no tiene motor).
- Cambiar el HUD React (`.hud-stat`), el modal de fin de juego o el resto del sitio según la skin.
- Cambiar la jugabilidad: hitboxes, radios, velocidades y puntos no cambian.
- Sonido por skin.
- Guardar la skin en Supabase o ligarla al usuario.
- Skins desbloqueables o más de tres.

---

## Modelo de datos

Sin cambios en la base de datos.

### TypeScript

```ts
// lib/games/skins.ts (NUEVO)
export type SkinId = "clasico" | "neon" | "retro";

export const DEFAULT_SKIN: SkinId = "clasico";

export const SKINS: readonly { id: SkinId; label: string }[] = [
  { id: "clasico", label: "CLÁSICO" },
  { id: "neon", label: "NEÓN" },
  { id: "retro", label: "RETRO" },
];

export function isSkinId(value: unknown): value is SkinId {
  return SKINS.some((s) => s.id === value);
}

export const skinStorageKey = (gameId: string): string => `av_skin_${gameId}`;
```

```ts
// lib/games/types.ts (cambios)
import type { SkinId } from "./skins";

export interface EngineOptions {
  skin: SkinId;
}

export interface EngineInstance {
  setPaused: (paused: boolean) => void;
  end: () => void;
  reset: () => void;
  destroy: () => void;
  /** Cambia la paleta en caliente, sin reiniciar la partida y repintando aunque esté en pausa.
   *  Obligatorio si la definición declara supportsSkins: true. */
  setSkin?: (skin: SkinId) => void;
}

export interface EngineDefinition {
  create: (
    canvas: HTMLCanvasElement,
    callbacks: EngineCallbacks,
    options: EngineOptions,
  ) => EngineInstance;
  width: number;
  height: number;
  label: string;
  hasLives: boolean;
  /** true = el reproductor muestra el selector de skin. */
  supportsSkins: boolean;
}
```

Los motores de tetris, arkanoid y snake mantienen su firma `create(canvas, callbacks)`. TypeScript la acepta como `create` con tres parámetros, así que no cambian. Solo se añade `supportsSkins: false` a sus entradas de `registry.ts`. La entrada `asteroids` pasa a `supportsSkins: true`.

```ts
// lib/games/asteroids/constants.ts (COLORS y GLOW_BLUR desaparecen)
export interface AsteroidsPalette {
  background: string; // fondo del canvas
  ship: string; // nave y teclas de la pantalla de inicio
  flame: string; // llama del propulsor
  asteroid: string; // asteroides y subtítulo
  bullet: string; // balas y CTA
  powerUp: string; // power-up 3x y su contador del HUD del canvas
  particle: string; // partículas
  text: string; // HUD del canvas
  textDim: string; // texto de controles
  title: string; // título ROCAS
  keyCap: string; // borde y letra de las teclas
  veil: string; // velo de la pantalla de inicio
  lineWidth: number; // grosor de nave y asteroides, en px
  glow: number; // shadowBlur de nave, balas, power-up y CTA; 0 = sin glow
  titleGlow: number; // shadowBlur del título; 0 = sin glow
  scanlines: boolean; // capa CRT de líneas
  vignette: boolean; // capa CRT de viñeta
}

export const PALETTES: Record<SkinId, AsteroidsPalette> = { clasico: …, neon: …, retro: … };
```

### Paletas completas

**`clasico` (por defecto).** Vectorial blanco sobre negro, sin glow. Único acento: el power-up, que no existe en el género original.

| Clave                    | Hex                        | Uso                    |
| ------------------------ | -------------------------- | ---------------------- |
| `background`             | `#000000`                  | Fondo                  |
| `ship`                   | `#ffffff`                  | Nave                   |
| `flame`                  | `rgba(255, 255, 255, 0.7)` | Llama                  |
| `asteroid`               | `#a0a0a0`                  | Asteroides y subtítulo |
| `bullet`                 | `#ffffff`                  | Balas y CTA            |
| `powerUp`                | `#33ff66`                  | Power-up y contador 3x |
| `particle`               | `#ffffff`                  | Partículas             |
| `text`                   | `#ffffff`                  | HUD del canvas         |
| `textDim`                | `#c8c8c8`                  | Controles              |
| `title`                  | `#ffffff`                  | Título                 |
| `keyCap`                 | `#ffffff`                  | Teclas                 |
| `veil`                   | `rgba(0, 0, 0, 0.55)`      | Velo de inicio         |
| `lineWidth`              | `1.5`                      |                        |
| `glow` / `titleGlow`     | `0` / `0`                  |                        |
| `scanlines` / `vignette` | `false` / `false`          |                        |

**`neon`.** Conserva los hex actuales de `COLORS` y `GLOW_BLUR = 10`. Cambios visibles: ninguno.

| Clave                    | Hex                       | Token del vault                                    |
| ------------------------ | ------------------------- | -------------------------------------------------- |
| `background`             | `#000000`                 |                                                    |
| `ship`                   | `#00f5ff`                 | `--cyan`                                           |
| `flame`                  | `rgba(255, 130, 0, 0.85)` |                                                    |
| `asteroid`               | `#ff006e`                 | `--magenta`                                        |
| `bullet`                 | `#f5ff00`                 | `--yellow`                                         |
| `powerUp`                | `#00ff88`                 | `--green`                                          |
| `particle`               | `#e6e9ff`                 | `--ink`                                            |
| `text`                   | `#e6e9ff`                 | `--ink`                                            |
| `textDim`                | `#e6e9ff`                 | `--ink` (hoy los controles usan `COLORS.particle`) |
| `title`                  | `#00f5ff`                 | `--cyan`                                           |
| `keyCap`                 | `#00f5ff`                 | `--cyan`                                           |
| `veil`                   | `rgba(0, 0, 0, 0.55)`     |                                                    |
| `lineWidth`              | `1.5`                     |                                                    |
| `glow` / `titleGlow`     | `10` / `20`               |                                                    |
| `scanlines` / `vignette` | `false` / `false`         |                                                    |

**`retro`.** Monitor de fósforo verde: fondo negro verdoso y tres tonos (medio, brillante y llama derivada). Sin glow. Scanlines y viñeta.

| Clave                    | Hex                        | Uso                                                           |
| ------------------------ | -------------------------- | ------------------------------------------------------------- |
| `background`             | `#030803`                  | Fondo                                                         |
| `ship`                   | `#b6ffb0`                  | Nave (tono brillante)                                         |
| `flame`                  | `rgba(182, 255, 176, 0.8)` | Llama                                                         |
| `asteroid`               | `#46d65a`                  | Asteroides y subtítulo (tono medio)                           |
| `bullet`                 | `#b6ffb0`                  | Balas y CTA                                                   |
| `powerUp`                | `#b6ffb0`                  | Power-up y contador 3x (se distingue por forma, `3x` y pulso) |
| `particle`               | `#46d65a`                  | Partículas                                                    |
| `text`                   | `#b6ffb0`                  | HUD                                                           |
| `textDim`                | `#46d65a`                  | Controles                                                     |
| `title`                  | `#b6ffb0`                  | Título                                                        |
| `keyCap`                 | `#46d65a`                  | Teclas                                                        |
| `veil`                   | `rgba(3, 8, 3, 0.55)`      | Velo de inicio                                                |
| `lineWidth`              | `2`                        | Trazo más grueso, aspecto de píxel                            |
| `glow` / `titleGlow`     | `0` / `0`                  |                                                               |
| `scanlines` / `vignette` | `true` / `true`            |                                                               |

Capa CRT de `retro` (constantes en `constants.ts`):

| Constante         | Valor                                    |
| ----------------- | ---------------------------------------- |
| `SCANLINE_PERIOD` | 3 px (1 px oscura cada 3)                |
| `SCANLINE_ALPHA`  | `0.22` de negro                          |
| `VIGNETTE_INNER`  | 0.55 del radio (transparente hasta aquí) |
| `VIGNETTE_ALPHA`  | `0.45` de negro en el borde              |

La capa se dibuja una sola vez en un `HTMLCanvasElement` fuera de pantalla de 800×600 al activar `retro` y se aplica con un único `drawImage` al final de cada frame (sobre todo, incluido el HUD). Coste: un `drawImage` de 800×600 por frame.

### Contrastes calculados (WCAG, fondo del canvas)

Calculados con Node (luminancia relativa), sin escribir archivos en el repo.

| Skin      | Fondo     | Lum. fondo | Fondo vs `--bg` `#0a0a0f` |
| --------- | --------- | ---------- | ------------------------- |
| `clasico` | `#000000` | 0.0000     | 1.06:1                    |
| `neon`    | `#000000` | 0.0000     | 1.06:1                    |
| `retro`   | `#030803` | 0.0020     | 1.02:1                    |

| Elemento                          | `clasico` | `neon`                | `retro`                    | Umbral                                       |
| --------------------------------- | --------- | --------------------- | -------------------------- | -------------------------------------------- |
| Nave                              | 21.00     | 15.50                 | 17.23                      | ≥ 3                                          |
| Asteroide                         | 8.03      | 5.48                  | 10.60                      | ≥ 3                                          |
| Bala                              | 21.00     | 19.19                 | 17.23                      | ≥ 3                                          |
| Power-up                          | 15.64     | 15.66                 | 17.23                      | ≥ 3                                          |
| Partícula                         | 21.00     | 17.46                 | 10.60                      | ≥ 3                                          |
| Llama (compuesta sobre fondo)     | 10.02     | 6.22                  | 11.00                      | ≥ 3                                          |
| HUD / título / CTA                | 21.00     | 17.46 / 15.50 / 19.19 | 17.23                      | ≥ 4.5                                        |
| Subtítulo                         | 8.03      | 5.48                  | 10.60                      | ≥ 4.5                                        |
| Controles (`textDim`)             | 12.55     | 17.46                 | 10.60                      | ≥ 4.5                                        |
| Velo `rgba` compuesto sobre fondo | negro     | negro                 | `#030803`×0.45 sobre negro | texto sobre velo: igual o mayor que sin velo |

Distinción entre elementos (solo color, umbral ≥ 1.3; además todas difieren en forma):

| Par                   | `clasico` | `neon`                  | `retro`                                                   |
| --------------------- | --------- | ----------------------- | --------------------------------------------------------- |
| Nave vs asteroide     | 2.61      | 2.83                    | 1.63                                                      |
| Power-up vs asteroide | 1.95      | 2.86                    | 1.63                                                      |
| Power-up vs nave      | 1.34      | n/a (distintos matices) | 1.00 (misma tinta; difiere por forma, texto `3x` y pulso) |
| Bala vs asteroide     | 2.61      | 3.50                    | 1.63                                                      |

Retro con scanlines (fila oscurecida, ×0.78): asteroide 6.52:1, nave 10.27:1 sobre el fondo (también oscurecido a ×0.78 entre ambos: 6.58 y 10.37). Con viñeta en el borde (×0.55 del fondo y de los trazos) el contraste relativo nave/fondo sigue en 5.35:1 como mínimo. Todo cumple.

Checklist de modo oscuro:

| #   | Punto                                      | `clasico`                                           | `neon`       | `retro`                      |
| --- | ------------------------------------------ | --------------------------------------------------- | ------------ | ---------------------------- |
| 1   | Fondo ≤ 0.05 de luminancia                 | ✅ 0.0000                                           | ✅ 0.0000    | ✅ 0.0020                    |
| 2   | Texto ≥ 4.5:1                              | ✅ mín. 8.03                                        | ✅ mín. 5.48 | ✅ mín. 10.60                |
| 3   | Elementos ≥ 3:1                            | ✅ mín. 8.03                                        | ✅ mín. 5.48 | ✅ mín. 10.60                |
| 4   | Distinción ≥ 1.3:1 solo por color          | ✅ mín. 1.34                                        | ✅ mín. 2.83 | ✅ 1.63 (power-up por forma) |
| 5   | Borde del canvas                           | ✅ enmarcado por `.crt` (`#050507` + aro `#1b1b22`) | ✅ igual     | ✅ igual                     |
| 6   | Sin deslumbrar (relleno grande lum. ≤ 0.7) | ✅ ningún relleno grande, solo trazos               | ✅           | ✅                           |

### Estructura de archivos

```
lib/
  games/
    skins.ts                  # NUEVO: SkinId, DEFAULT_SKIN, SKINS, isSkinId, skinStorageKey
    types.ts                  # CAMBIA: EngineOptions, create con options, setSkin?, supportsSkins
    registry.ts               # CAMBIA: supportsSkins en las 4 entradas (true solo asteroids)
    asteroids/
      constants.ts            # CAMBIA: AsteroidsPalette + PALETTES; se eliminan COLORS y GLOW_BLUR; constantes CRT
      entities.ts             # CAMBIA: draw(ctx, palette) en Bullet, Asteroid, PowerUp, Ship y Particle
      engine.ts               # CAMBIA: options.skin, palette activa, setSkin, capa CRT prerrenderizada
components/
  games/engine-canvas.tsx     # CAMBIA: prop skin; create con { skin } y setSkin en un efecto
  game-player.tsx             # CAMBIA: estado de skin, lectura/escritura en localStorage, selector
app/
  globals.css                 # CAMBIA: estilos del selector (.skin-picker, prefijo av- o clases del reproductor)
references/implemented-games.md              # CAMBIA: skins de ROCAS y columna "Skins"
.claude/skills/new-game/engine-contract.md   # CAMBIA: sección de skins para juegos nuevos
```

Los motores tetris, arkanoid y snake no se editan.

Convenciones:

- La paleta activa es una variable de la instancia (`let palette = PALETTES[options.skin]`). Ningún color del dibujo se escribe a mano fuera de ella.
- Las entidades no guardan la paleta: reciben `palette` en `draw(ctx, palette)`, así `setSkin` solo cambia una variable.
- `setSkin(skin)` valida con `isSkinId` (valor desconocido = `DEFAULT_SKIN`), cambia la paleta, reconstruye la capa CRT si hace falta y llama a `draw()` para repintar aunque el motor esté en pausa. No toca `phase`, `score`, `lives`, `level`, entidades ni el loop.
- `ctx.shadowBlur` solo se asigna si `palette.glow > 0`. Con glow 0 no se toca `shadowColor`, para no pagar el coste del desenfoque.
- `lineWidth` de la llama y de las partículas no cambia (1.5 y 1). Solo nave y asteroides usan `palette.lineWidth`. La hitbox no cambia.

### Estados de UI

El selector de skin aparece solo si `engine.supportsSkins` es `true`. Su ubicación exacta (barra de acciones del HUD o línea bajo el `.crt`) y su estética (segmentos arcade con el `--pixel`, estados activo/foco/hover) se deciden con `/frontend-design` en el paso 8.

| Estado                                                    | Descripción                                                                                                                                           |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Inicial (SSR y primer render)                             | `DEFAULT_SKIN` (`CLÁSICO`) marcada. Evita diferencias de hidratación                                                                                  |
| Skin recuperada                                           | Tras montar, se lee `av_skin_<gameId>`. Si es un `SkinId` válido, se marca y se aplica con `setSkin`                                                  |
| Valor inválido o ausente                                  | `DEFAULT_SKIN`, sin error                                                                                                                             |
| `localStorage` no disponible (modo privado, cuota)        | try/catch: la skin funciona en memoria durante la visita y no se persiste                                                                             |
| Cambio durante la partida                                 | Aplica en el siguiente frame, sin reiniciar y sin perder puntuación                                                                                   |
| Cambio en pausa                                           | Repinta el canvas al instante y la pausa se mantiene                                                                                                  |
| Cambio en la pantalla de inicio o tras fin de partida     | Aplica sin otros efectos                                                                                                                              |
| Foco del teclado                                          | Cada opción es un botón (`aria-pressed`). Tras el clic se hace `blur()`, como PAUSA y FIN, para que `Espacio` no vuelva a activarla mientras se juega |
| Juego sin skins (`supportsSkins: false`) y arena simulada | No se renderiza selector                                                                                                                              |

---

## Plan de implementación

Antes del paso 1, leer en `node_modules/next/dist/docs/` la guía de Client Components y la de `ref` como prop en React 19 (ver `CLAUDE.md`).

1. Crear `lib/games/skins.ts`. Verificación: `npx tsc --noEmit` pasa.
2. Actualizar `lib/games/types.ts` (`EngineOptions`, `create` con `options`, `setSkin?`, `supportsSkins`) y `registry.ts` (`supportsSkins`; `true` solo en `asteroids`). Verificación: `npx tsc --noEmit` pasa; tetris, arkanoid y snake compilan sin editarlos.
3. En `lib/games/asteroids/constants.ts`, definir `AsteroidsPalette` y `PALETTES` con los hex de esta spec, y las constantes de la capa CRT. Eliminar `COLORS` y `GLOW_BLUR`. Verificación: `npx tsc --noEmit` falla solo en `entities.ts` y `engine.ts` (pendientes del paso 4).
4. Adaptar `entities.ts` (`draw(ctx, palette)`) y `engine.ts` (`options.skin`, variable `palette`, sustitución de todos los usos de `COLORS` y `GLOW_BLUR`, velo con `palette.veil`, `setSkin`). Verificación: `npx tsc --noEmit` y `npm run lint` pasan. `grep -n "COLORS\|GLOW_BLUR" lib/games/asteroids` no devuelve nada. `grep -nE "#[0-9a-fA-F]{3,6}|rgba?\(" lib/games/asteroids/entities.ts lib/games/asteroids/engine.ts` no devuelve colores.
5. Añadir en `engine.ts` la capa CRT: canvas fuera de pantalla con scanlines y viñeta construido en `setSkin` y en `create` solo si la paleta lo pide, y `drawImage` al final de `draw()`. Verificación: con `retro`, las dos capas se ven; con `clasico` y `neon`, ninguna. Medir que el frame sigue en ~16 ms (Performance del navegador).
6. Actualizar `components/games/engine-canvas.tsx`: prop `skin`, `engine.create(canvas, callbacks, { skin: skinRef.current })` y un efecto que llama `gameRef.current?.setSkin?.(skin)` al cambiar. Verificación: cambiar de skin no recrea el motor (la puntuación y los asteroides se conservan).
7. Actualizar `components/game-player.tsx`: estado `skin` (inicial `DEFAULT_SKIN`), lectura de `skinStorageKey(game.id)` en un efecto con try/catch y validación con `isSkinId`, escritura en try/catch al cambiar. El selector se muestra solo con `engine.supportsSkins`. Verificación: sin código específico de `asteroids` en el reproductor; `/juegos/caida/jugar` no muestra selector.
8. Diseñar el selector con `/frontend-design` (estética del vault, `--pixel`, `--cyan`, accesible con teclado y `aria-pressed`) y añadir sus estilos a `app/globals.css`. Verificación visual con capturas en `.playwright-screenshots/`: `rocas-clasico-inicio.png`, `rocas-neon-inicio.png`, `rocas-retro-inicio.png`, `rocas-<skin>-partida.png` (nave, asteroides, balas, power-up 3x y HUD) y `rocas-selector.png`.
9. Pruebas funcionales en `/juegos/rocas/jugar`: cambiar de skin en inicio, jugando y en pausa; recargar y comprobar la persistencia; borrar `av_skin_rocas` o poner un valor inválido (`localStorage.setItem("av_skin_rocas","x")`) y comprobar `CLÁSICO`; simular `localStorage` bloqueado. Verificación: criterios de aceptación.
10. Documentar: `references/implemented-games.md` (skins de ROCAS y nota de que los demás motores aún no tienen) y `.claude/skills/new-game/engine-contract.md` (`PALETTES`, `setSkin`, `supportsSkins`, checklist oscura, convención de colores). Verificación: un juego nuevo generado con `/new-game` hereda las tres skins.
11. Revisión final: `npm run lint`, `npx tsc --noEmit` y `npm run build` sin errores. Abrir `/juegos/caida/jugar`, `/juegos/bloque-buster/jugar` y `/juegos/serpentina/jugar` y comprobar que siguen igual.

---

## Criterios de aceptación

- [x] `npm run lint`, `npx tsc --noEmit` y `npm run build` terminan sin errores.
- [x] `lib/games/skins.ts` exporta `SkinId`, `DEFAULT_SKIN = "clasico"` y `SKINS` con `CLÁSICO`, `NEÓN` y `RETRO`.
- [x] `PALETTES` de asteroides tiene exactamente las mismas claves en las tres skins (lo garantiza `Record<SkinId, AsteroidsPalette>`).
- [x] `lib/games/asteroids/` no contiene `COLORS`, `GLOW_BLUR` ni hex o `rgba(` fuera de `constants.ts`.
- [x] Primera visita a `/juegos/rocas/jugar`: skin `CLÁSICO` (blanco sobre negro, sin glow, sin scanlines).
- [x] La skin `NEÓN` se ve igual que el ROCAS actual (mismos hex y glow).
- [x] La skin `RETRO` muestra fósforo verde, scanlines y viñeta, sin glow.
- [x] En las tres skins se ven con claridad la pantalla de inicio (título, subtítulo, teclas, controles, CTA), la nave, la llama, los asteroides de los tres tamaños, las balas (simples y triples), el power-up `3x`, las partículas, el HUD del canvas y el contador `3x`.
- [x] Cambiar de skin jugando no reinicia la partida: puntuación, vidas, nivel, asteroides, balas y power-ups se conservan.
- [x] Cambiar de skin con el juego en pausa repinta el canvas al instante y mantiene la pausa.
- [x] Hitboxes, radios, velocidades y puntos son idénticos en las tres skins (el diff de `constants.ts` fuera de `PALETTES` y de la capa CRT es nulo).
- [x] La skin elegida se guarda en `localStorage` con la clave `av_skin_rocas` y se recupera al recargar.
- [x] Valor inválido, ausente o `localStorage` bloqueado: `CLÁSICO` y sin errores en consola.
- [x] El selector solo aparece en ROCAS. CAÍDA, BLOQUE BUSTER, SERPENTINA y la arena simulada no lo muestran y siguen funcionando igual.
- [x] El selector se maneja con teclado (`Tab`, `Enter`) y tras activarlo `Espacio` no lo vuelve a activar mientras se juega.
- [x] `components/game-player.tsx` y `engine-canvas.tsx` no contienen código específico de `asteroids`.
- [x] Checklist de modo oscuro (tablas de esta spec) verificada para las tres skins con el cálculo de contraste: fondo ≤ 0.05, texto ≥ 4.5:1, elementos ≥ 3:1, distinción ≥ 1.3:1 y sin rellenos deslumbrantes.
- [x] El motor sigue sin importar React ni declarar estado a nivel de módulo; `destroy()` libera la capa CRT.
- [x] El frame de `retro` se mantiene fluido (≈ 60 fps) con la capa CRT en pantalla de 4:3 estándar.
- [x] `references/implemented-games.md` y `.claude/skills/new-game/engine-contract.md` documentan las skins.
- [x] La consola del navegador no muestra errores ni avisos de hidratación en `/juegos/rocas/jugar`.

---

## Decisiones tomadas y descartadas

- **Sí:** esta spec crea la infraestructura común y las skins de ROCAS. Así el contrato se valida con un solo motor antes de extenderlo.
- **No:** las skins de los cuatro motores en una sola spec. Es un cambio muy grande (dos juegos con sprites PNG) y difícil de revisar.
- **Sí:** `clasico` por defecto y `neon` = paleta actual con los mismos hex. Decisión del usuario (2026-11-30).
- **Sí:** `setSkin` en caliente y paleta como variable de la instancia. No se recrea el motor, para no perder la partida.
- **No:** guardar la paleta dentro de cada entidad. Obligaría a recorrer todas las entidades al cambiar de skin.
- **Sí:** `supportsSkins` en `EngineDefinition` y `setSkin` opcional. Permite entregar ROCAS sin tocar los otros tres motores. Cuando todos los motores tengan skins, una spec posterior hará `setSkin` obligatorio y quitará `supportsSkins`.
- **No:** `setSkin` obligatorio ya. Rompería la compilación de tetris, arkanoid y snake.
- **Sí:** `clasico` con asteroides en gris `#a0a0a0` y nave/balas en blanco. Mantiene el look vectorial de los 80 y deja los asteroides distinguibles de la nave (2.61:1) además de por la forma.
- **Sí:** power-up verde plano `#33ff66` en `clasico`. Es el único elemento que no existía en el género original; el color lo distingue de la nave (1.34:1) y de los asteroides (1.95:1), además de su forma y su texto `3x`.
- **Sí:** `retro` con tres tonos de fósforo (fondo, medio y brillante) y trazo de 2 px. El tono distingue nave (brillante) de asteroides (medio) a 1.63:1; los demás elementos se distinguen por forma.
- **Sí:** power-up en `retro` con la misma tinta brillante que la nave. Se distingue por forma (rombo), `3x` y pulso, y se evita introducir un segundo matiz que rompa la paleta limitada.
- **Sí:** scanlines y viñeta prerrenderizadas en un canvas fuera de pantalla. Un `drawImage` por frame en lugar de 200 `fillRect`.
- **No:** `ctx.filter` ni modos de composición por frame. ROCAS es vectorial y no los necesita.
- **Sí:** texto del canvas (inicio, controles, CTA, HUD) con la paleta activa. El HUD React y el modal no cambian.
- **Sí:** persistir por juego con `av_skin_<gameId>`, valor validado con `isSkinId`. Decisión del usuario (2026-11-30).
- **Sí:** leer `localStorage` tras montar y aplicar con `setSkin`. Evita diferencias de hidratación a costa de un primer frame en `CLÁSICO` si la skin guardada es otra.
- **No:** leer `localStorage` en el render inicial. Rompería la hidratación.

---

## Riesgos

| Riesgo                                                                             | Mitigación                                                                                                                                                                             |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Parpadeo de `CLÁSICO` antes de aplicar la skin guardada                            | El efecto de lectura corre justo tras montar y `setSkin` repinta de inmediato. Si se nota, pasar la skin inicial al montar con un flag de "lista" antes de crear el motor (spec corta) |
| Las scanlines y la viñeta reducen la legibilidad del texto pequeño del HUD (12 px) | Contraste calculado con ×0.78 (scanline) y ×0.55 (viñeta): ≥ 5.35:1. Revisión visual con capturas                                                                                      |
| Coste de la capa CRT en equipos lentos                                             | Un `drawImage` por frame. Se mide en el paso 5                                                                                                                                         |
| Se cuela un color escrito a mano al refactorizar                                   | `grep` de hex y `rgba(` en `entities.ts` y `engine.ts` en el paso 4 y en los criterios                                                                                                 |
| Cambiar de skin en pausa no repinta (el loop no dibuja en pausa)                   | `setSkin` llama a `draw()` directamente                                                                                                                                                |
| `Espacio` activa un botón del selector con foco y dispara la nave o cambia la skin | `blur()` tras el clic, como PAUSA y FIN                                                                                                                                                |
| `setSkin` llamado con un valor desconocido (storage manipulado)                    | `isSkinId` en el reproductor y fallback a `DEFAULT_SKIN` en el motor                                                                                                                   |
| `retro` con power-up e idéntica tinta que la nave                                  | Forma, `3x` y pulso lo distinguen; se revisa visualmente en el paso 8                                                                                                                  |
| Los otros tres juegos quedan sin skins y la experiencia es desigual                | Aviso en la spec; sin selector para ellos. Siguientes specs en `palettes.md`                                                                                                           |

---

## Qué **no** está en esta spec

- Skins de CAÍDA, BLOQUE BUSTER y SERPENTINA (incluida la estrategia de sprites PNG).
- Cambios del HUD React, el modal de fin de juego, la pausa o el resto del sitio según la skin.
- Skins en la arena simulada.
- Cambios de jugabilidad.
- Sonido por skin.
- Persistencia en Supabase o por usuario.
- Más de tres skins o skins desbloqueables.
- Tests automatizados.

Cada uno, si se aborda, va en su propia spec.
