# SPEC 16 — Controles táctiles para CHISPA

> **Estado:** Implementado.
> **Depende de:** SPEC 13, SPEC 14 (SPEC 15 solo toca otra línea de `registry.ts`)
> **Fecha:** 2026-12-10
> **Objetivo:** Que CHISPA se pueda jugar de principio a fin en un móvil con pantalla táctil, en vertical y en horizontal, con el contrato de entrada de la SPEC 13: mando virtual (cruceta de 4 direcciones y botón APAGÓN), deslizar sobre el canvas para saltar, tocar para empezar y textos de inicio propios del modo táctil.

---

## Por qué existe esta spec

La SPEC 14 dejó CHISPA jugable solo con teclado (los controles táctiles quedaron fuera de su alcance). Es el único juego con motor que incumple el contrato táctil de la SPEC 13.

Auditoría del 2026-12-10 (estática; faltan las capturas móviles de CHISPA, ver «Revisión visual»):

| Punto de la checklist                 | CHISPA                                                                                                                           | Estado          |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| 1. `TOUCH_CONTROLS` y `touchControls` | No existe en `constants.ts`; `registry.ts:49` lo declara ausente a propósito                                                     | ❌              |
| 2. `input(action, pressed)`           | No existe en `engine.ts`                                                                                                         | ❌              |
| 3. Liberación en pausa/reset/destroy  | No aplica hoy (no hay acciones mantenidas); falta limpiar el gesto en curso al añadirlo                                          | ⚠️              |
| 4. Autorrepetición                    | Sin `repeat`: los saltos son de una celda y el teclado ignora `e.repeat` (`engine.ts:267`)                                       | ✅ (a declarar) |
| 5. Tocar para empezar                 | No hay Pointer Events; solo Espacio (`engine.ts:262`)                                                                            | ❌              |
| 6. Gesto nativo                       | No existe; deslizar encaja con saltos de una celda                                                                               | ❌              |
| 7. Textos de inicio en `"touch"`      | `drawStartScreen` dibuja siempre teclas (`←↑→↓`, `WASD`, `ESPACIO`, `P ESC`) y «PULSA ESPACIO» a 14 px; `setInputMode` no existe | ❌              |
| 8. Legibilidad del canvas a 360 px    | Textos de 10 px internos = 4,5 px CSS a 360 px; la CTA de 14 px = 6,3 px CSS (la regla pide ≥ 24 px = 10,8 px CSS)               | ❌              |
| 9. Teclado intacto                    | Funciona (`onKeyDown` en `window`)                                                                                               | ✅              |
| 10. Sin código específico             | `game-player.tsx`, `engine-canvas.tsx` y `touch-pad.tsx` no conocen ningún juego; el motor no importa React                      | ✅              |

Prioridad: **bloqueante** (en un móvil no se puede ni empezar la partida). Los puntos 2 a 8 son la misma carencia y se resuelven juntos.

Web móvil de las pantallas que toca CHISPA (revisión estática, sin capturas):

| Pantalla                                | Resultado                                                                                                                                                                                                                                                                                                                          |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.cover-chispa` (`app/globals.css:741`) | ✅ Solo degradados con porcentajes, sin anchos fijos ni `:hover`; se adapta a cualquier tarjeta. `drop-shadow` estático, sin animación.                                                                                                                                                                                            |
| Home y biblioteca                       | ✅ La tarjeta de CHISPA usa la misma rejilla `auto-fill minmax(280px, 1fr)` (cabe en 328 px útiles a 360 px). Sin hallazgos propios de CHISPA.                                                                                                                                                                                     |
| Ficha `/juegos/chispa`                  | ✅ Usa el mismo componente que el resto; sin texto ni medidas específicas de CHISPA. Pendiente de captura.                                                                                                                                                                                                                         |
| `/juegos/chispa/jugar` (layout)         | ⚠️ El layout táctil de la SPEC 13 (`.player-stage.has-pad`) es genérico y valdrá, pero el HUD de CHISPA lleva 6 estadísticas (Puntos, Vidas, Nivel, Tiempo, Nodos, Apagón): hay que comprobar que en 844×390 (HUD de una línea, `flex-wrap: nowrap`, `app/globals.css:1536`) no desborde y que en 390×844 no ocupe más de 3 filas. |

Hallazgos de web móvil del resto del sitio (home, salón, acceso, acerca de, `<input>` con `font-size` < 16 px en `app/globals.css:539`): fuera de esta spec; se registran en la memoria del agente y pueden ir en una spec móvil aparte.

---

## Alcance

**Dentro:**

- `TOUCH_CONTROLS` en `lib/games/chispa/constants.ts` y `touchControls` en `registry.ts`.
- `input(action, pressed)` y `setInputMode(mode)` en el motor; `EngineOptions.inputMode` para la pantalla de inicio.
- Gestos en el canvas con Pointer Events (solo dedo y lápiz, nunca ratón): tocar para empezar y deslizar para saltar.
- Pantalla de inicio en modo `"touch"`: textos de ≥ 24 px, filas con los botones del mando y sin teclas dibujadas.
- Limpieza del gesto en curso en `setPaused(true)`, `reset()` y `destroy()`.
- Comprobación del layout del reproductor con el HUD de 6 estadísticas (ajuste de CSS solo si desborda).
- Documentación en `references/implemented-games.md`.

**Fuera de alcance:**

- Cambios de jugabilidad, velocidades, hitboxes, tiempos o puntuación para táctil.
- Un indicador de «APAGÓN listo» en el propio botón del mando (el HUD ya muestra `LISTO`; el contrato no permite estado por botón).
- Skins de CHISPA (SPEC 15) y las specs 02 y 03 del juego (circuitos, sprites, sonido, extras). Cuando lleguen, deberán respetar el modo táctil en sus textos de canvas (banner de circuito ≥ 24 px).
- Todo lo que la SPEC 13 dejó fuera: pantalla completa, ocultar la navegación en `/jugar`, mando personalizable, Gamepad API, PWA.
- Revisión responsive del resto del sitio.
- Tests automatizados.

---

## Modelo de datos

Sin cambios en la base de datos ni en `localStorage`. El contrato de `lib/games/types.ts` no cambia: CHISPA solo lo cumple.

### Mapeo

```ts
// lib/games/chispa/constants.ts (añadidos)
import type { TouchControls } from "../types";

export const TOUCH_CONTROLS: TouchControls = {
  dpad: ["up", "down", "left", "right"],
  buttons: [{ action: "primary", label: "APAGÓN" }],
  // Sin `repeat`: cada pulsación es un salto de una celda.
};

/** Movimiento máximo (px CSS) para que un toque cuente como «tocar». */
export const TAP_MAX_PX = 10;
/** Desplazamiento mínimo (px CSS) para que un gesto cuente como «deslizar». */
export const SWIPE_MIN_PX = 24;
```

| Acción                                      | En `"ready"` (inicio)                    | En `"playing"` sin muerte en curso         | Con muerte en curso, en pausa o en gameover |
| ------------------------------------------- | ---------------------------------------- | ------------------------------------------ | ------------------------------------------- |
| `left`/`right`/`up`/`down` `pressed = true` | Nada (igual que las flechas del teclado) | `jump(dir)` (mismas reglas que el teclado) | Se ignora                                   |
| `primary` `pressed = true`                  | Empieza la partida (como `ESPACIO`)      | `triggerBlackout()` (como `ESPACIO`)       | Se ignora                                   |
| Cualquier acción `pressed = false`          | Se ignora                                | Se ignora (no hay acciones mantenidas)     | Se ignora                                   |

Reglas:

- Un solo toque hace una sola acción: el `primary` que empieza la partida no lanza el APAGÓN (igual que la regla del teclado en `engine.ts:260`).
- Las acciones de teclado y las de `input` entran por las mismas funciones (`jump`, `triggerBlackout`, `startGame`); no se simulan `KeyboardEvent`.
- El teclado sigue funcionando igual en cualquier modo.

### Gestos en el canvas

| Gesto (solo `pointerType !== "mouse"`)         | Efecto                                                                                                               |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Tocar (movimiento ≤ `TAP_MAX_PX`) en `"ready"` | Empieza la partida (`startGame`)                                                                                     |
| Tocar en `"playing"`                           | Nada (evita saltos o APAGONES accidentales)                                                                          |
| Deslizar ≥ `SWIPE_MIN_PX` en `"playing"`       | Un salto en la dirección del eje dominante, disparado en cuanto se supera el umbral (sin esperar a levantar el dedo) |
| Mantener el dedo tras un deslizamiento         | No encadena saltos: el gesto se consume; para otro salto hay que levantar y volver a deslizar                        |
| Deslizar en `"ready"`                          | Nada                                                                                                                 |

Notas:

- Se registran `pointerdown`/`pointermove`/`pointerup`/`pointercancel` en el canvas, con un solo gesto activo (guarda `pointerId`); un segundo dedo en el canvas se ignora mientras haya uno activo. El mando usa `setPointerCapture` en sus propios botones, así que un dedo en la cruceta y otro deslizando en el canvas no se estorban.
- `touch-action: none` ya está aplicado a `.game-canvas` (SPEC 13); no hay scroll ni zoom sobre el canvas.
- Las distancias se miden en píxeles CSS (`clientX`/`clientY`), como en SERPENTINA. A 360 px de ancho una celda mide 22,5 px CSS, así que 24 px equivale a casi una celda: un deslizamiento corto basta, y un toque (≤ 10 px) no salta.
- El ratón no cambia: en escritorio el canvas no escucha punteros de tipo `mouse`.

### Pantalla de inicio en modo `"touch"`

`EngineOptions.inputMode` y `setInputMode(mode)` siguen el patrón de los otros motores: guardan el modo y repintan al instante (incluso en pausa). Textos (la fuente interna se cuenta a 800 px de ancho; a 360 px de ancho CSS el factor es 0,45):

| Elemento                 | Teclado (hoy)                                       | Táctil                                                                   | Tamaño táctil | CSS a 360 / 390 / 430 px |
| ------------------------ | --------------------------------------------------- | ------------------------------------------------------------------------ | ------------- | ------------------------ |
| Título                   | `CHISPA` 48 px                                      | Igual                                                                    | 48 px         | 21,6 / 23,4 / 25,8       |
| Descripción              | 2 líneas de 10 px                                   | 3 líneas: `CRUZA LA AUTOPISTA` · `Y EL CANAL Y ENCIENDE` · `LOS 5 NODOS` | 24 px         | 10,8 / 11,7 / 12,9       |
| Filas de controles       | `←↑→↓`, `WASD`, `ESPACIO`, `P ESC` (4 filas, 10 px) | 3 filas: `◄ ▲ ► ▼` SALTAR · `DESLIZA` SALTAR · `APAGÓN` APAGÓN           | 20 px         | 9,0 / 9,8 / 10,8         |
| Fila de pausa por teclas | `P ESC` PAUSA                                       | Desaparece (la pausa es el botón PAUSA del HUD)                          | —             | —                        |
| Llamada a la acción      | `PULSA ESPACIO PARA EMPEZAR` 14 px                  | `TOCA LA PANTALLA PARA EMPEZAR` (29 caracteres = 696 px, cabe en 800)    | 24 px         | 10,8 / 11,7 / 12,9       |

Las filas usan el mismo `drawKey` con cajas de ≥ 44 px de alto internos. El panel opaco tras los controles se ajusta a las 3 filas. El tráfico quieto no debe competir con el texto (se mantiene el panel `COLORS.panel`).

### Estructura de archivos

```
lib/games/chispa/constants.ts          # CAMBIA: TOUCH_CONTROLS, TAP_MAX_PX, SWIPE_MIN_PX
lib/games/chispa/engine.ts             # CAMBIA: input, setInputMode, gestos, textos de inicio táctiles, limpieza del gesto
lib/games/registry.ts                  # CAMBIA: touchControls en chispa (quita el comentario «Sin touchControls»)
app/globals.css                        # SOLO SI hace falta: ajuste del HUD de 6 estadísticas en táctil
references/implemented-games.md        # CAMBIA: controles táctiles de CHISPA
```

`entities.ts`, la base de datos, las Server Actions, `game-player.tsx`, `engine-canvas.tsx` y `touch-pad.tsx` no se tocan. El motor sigue sin importar React.

---

## Layout por situación

| Situación                            | Disposición                                                                                                                                                                                                 |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sin `(pointer: coarse)` (escritorio) | Sin cambios visibles. Mando oculto; textos de inicio con teclas.                                                                                                                                            |
| Táctil vertical (390×844)            | Layout de la SPEC 13: HUD compacto, canvas a todo el ancho, cruceta de 4 direcciones a la izquierda y botón APAGÓN a la derecha. Sin selector de skin hasta que llegue la SPEC 15 (después, bajo el mando). |
| Táctil horizontal (844×390)          | HUD de una línea, cruceta a la izquierda del canvas y APAGÓN a la derecha; el alto del canvas sale de `100dvh − 124 px`. Comprobar que las 6 estadísticas caben sin desbordar.                              |
| Ancho ≤ 560 px (cualquier puntero)   | Bisel `.crt` reducido y HUD con fuente menor (ya existente).                                                                                                                                                |

## Estados de UI

| Estado                          | Qué se ve                                                                                                                                               |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Escritorio                      | Igual que hoy                                                                                                                                           |
| Táctil, inicio                  | «TOCA LA PANTALLA PARA EMPEZAR», 3 filas de controles, mando visible                                                                                    |
| Táctil, jugando                 | Cruceta salta una celda por pulsación; deslizar salta; APAGÓN lanza el congelado si la energía está al 100 %; si no, no pasa nada (el HUD muestra `n%`) |
| Táctil, muerte en curso (0,7 s) | Entrada ignorada, como con teclado                                                                                                                      |
| Táctil, en pausa                | Velo «EN PAUSA»; mando atenuado; el gesto en curso se descarta                                                                                          |
| Táctil, gameover                | Modal encima; mando sin efecto                                                                                                                          |
| Girar el móvil jugando          | Pausa automática (SPEC 13); la partida se conserva                                                                                                      |

---

## Plan de implementación

Antes del paso 1, leer `specs/13-controles-tactiles-movil.md` y los motores de SERPENTINA (gestos y deslizar) y CAÍDA (tocar para empezar) como patrón.

1. **Constantes y registro.** Añadir `TOUCH_CONTROLS`, `TAP_MAX_PX` y `SWIPE_MIN_PX` a `constants.ts`; declarar `touchControls: CHISPA_TOUCH` en `registry.ts`. Verificación: `npx tsc --noEmit` pasa; en emulación táctil aparece el mando con ▲ ▼ ◄ ► y APAGÓN (aún sin efecto).
2. **`input` y `setInputMode`.** Opción `inputMode` en la creación del motor; `input` según la tabla (ignora pausa, muerte, gameover y `pressed = false`); `setInputMode` guarda y repinta. Verificación: con el mando, empezar con APAGÓN, saltar en las 4 direcciones; el APAGÓN que empieza no lanza el congelado; el teclado sigue igual.
3. **Gestos.** Pointer Events en el canvas: tocar para empezar, deslizar para saltar (un salto por gesto, un solo puntero activo, nunca con ratón); limpiar el gesto en `setPaused(true)`, `reset()` y `destroy()` y quitar los listeners en `destroy()`. Verificación: en emulación táctil, tocar empieza; deslizar salta en la dirección dominante; un toque en partida no hace nada; el ratón en escritorio no cambia nada.
4. **Pantalla de inicio táctil.** Rama `"touch"` en `drawStartScreen` según la tabla de textos (descripción y CTA a 24 px, filas a 20 px, sin fila de pausa, panel ajustado). Verificación: comparar con la captura de teclado; sin teclas dibujadas; `setInputMode` repinta en caliente.
5. **Layout y HUD.** Revisar `/juegos/chispa/jugar` en 360, 390 y 430 px de ancho (vertical) y 844×390 (horizontal): sin scroll horizontal, HUD sin desbordar con 6 estadísticas, canvas y mando completos tras el scroll inicial. Solo si falla, ajustar `app/globals.css` (por ejemplo, reducir el gap del HUD en horizontal). Verificación: sin cambios en los otros 4 juegos.
6. **Revisión visual con `/frontend-design`.** Capturas en `.playwright-screenshots/` con emulación táctil (`(pointer: coarse)`): `movil-chispa-vertical-inicio.png` y `movil-chispa-vertical-partida.png` (390×844), `movil-chispa-horizontal-partida.png` (844×390), más `escritorio-chispa-sin-cambios.png`. Además, para la web: `movil-home-vertical.png`, `movil-biblioteca-vertical.png` y `movil-chispa-ficha-vertical.png` a 390×844 (portada `.cover-chispa`).
7. **Prueba en móvil real.** El usuario abre el servidor de desarrollo por la red local y juega una partida completa en vertical y en horizontal (ver «Probar en móvil real»). Los fallos se corrigen en este paso.
8. **Documentación.** `references/implemented-games.md`: mapeo táctil de CHISPA y gestos.
9. **Revisión final.** `npm run lint`, `npx tsc --noEmit` y `npm run build` sin errores.

---

## Criterios de aceptación

- [ ] `npm run lint`, `npx tsc --noEmit` y `npm run build` terminan sin errores.
- [ ] Con emulación táctil (390×844), CHISPA se puede empezar, jugar hasta el gameover y guardar la puntuación sin teclado.
- [ ] El mando muestra exactamente ▲ ▼ ◄ ► y un botón APAGÓN, cada uno de ≥ 56×56 px CSS y con `aria-label`.
- [ ] Cada pulsación de la cruceta salta una sola celda; mantener pulsado no repite.
- [ ] Deslizar ≥ 24 px sobre el canvas salta una celda en la dirección dominante; un toque (≤ 10 px) en partida no hace nada; un gesto no encadena saltos.
- [ ] Tocar el canvas en el inicio empieza la partida; el botón APAGÓN también.
- [ ] El `primary` o el toque que empiezan la partida no lanzan el APAGÓN.
- [ ] APAGÓN con la energía al 100 % congela el tráfico 2,5 s; con menos, no hace nada.
- [ ] En pausa, con muerte en curso o en gameover, el mando y los gestos no tienen efecto; al pausar se descarta el gesto en curso.
- [ ] En modo táctil el inicio dice «TOCA LA PANTALLA PARA EMPEZAR» a ≥ 24 px internos (≥ 10,8 px CSS a 360 px), sin teclas dibujadas ni fila de pausa por teclas.
- [ ] En escritorio, el inicio, el teclado y el ratón se ven y funcionan igual que antes.
- [ ] El teclado sigue funcionando en cualquier modo de entrada.
- [ ] Entre 360 y 430 px de ancho no hay scroll horizontal en `/juegos/chispa/jugar`, y el HUD de 6 estadísticas no desborda en 844×390.
- [ ] Ocultar la pestaña o girar el dispositivo jugando pausa la partida y no la reanuda sola (comportamiento ya existente de la SPEC 13).
- [ ] `game-player.tsx`, `engine-canvas.tsx` y `touch-pad.tsx` siguen sin código específico de ningún juego; el motor no importa React.
- [ ] Las capturas del paso 6 existen en `.playwright-screenshots/`.
- [ ] El usuario ha jugado una partida completa de CHISPA en un móvil real (vertical y horizontal).
- [ ] `references/implemented-games.md` documenta la entrada táctil de CHISPA.
- [ ] Sin errores ni avisos de hidratación en la consola.

---

## Decisiones tomadas y descartadas

- **Sí:** cruceta de 4 direcciones y un botón (`primary` = APAGÓN, que además empieza la partida). Cubre todas las acciones del juego con el mismo patrón que SERPENTINA.
- **Sí:** sin `repeat`. Los saltos son discretos y el teclado ya ignora `e.repeat`; repetir en el mando haría saltar al agua sin querer.
- **Sí:** deslizar para saltar además de la cruceta. Es el gesto natural en este tipo de juego y deja el mando para quien prefiera botones. Las constantes son las de SERPENTINA.
- **No:** tocar en partida para hacer algo. Un toque accidental no debe lanzar el APAGÓN ni saltar.
- **Sí:** un salto por gesto, disparado al cruzar el umbral. Respuesta inmediata sin saltos encadenados por un dedo largo.
- **Sí:** el botón se llama `APAGÓN` aunque en el inicio empiece la partida. La CTA y la fila de controles lo explican; el botón no cambia de texto (el contrato no lo permite y no merece ampliarlo).
- **No:** botón secundario. El juego tiene una sola acción especial.
- **No:** estado «listo» en el botón APAGÓN. Requeriría ampliar `TouchControls`; el HUD ya lo muestra.
- **Sí:** filas de controles a 20 px y descripción y CTA a 24 px. La regla de legibilidad de la SPEC 13 exige ≥ 24 px a la CTA; las filas repiten lo que ya dice el mando (decisión del usuario si prefiere 24 px también en las filas).
- **Sí:** una sola spec pequeña, separada de la SPEC 15 (skins) y de las specs 02 y 03 del juego, para poder fusionarla sin esperar a ellas.

---

## Riesgos

| Riesgo                                                                        | Mitigación                                                                                                            |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| El HUD de 6 estadísticas desborda en horizontal (844×390, una sola línea)     | Paso 5: comprobar y, si falla, reducir gap o permitir 2 filas solo en ese caso                                        |
| Celdas de 22,5 px CSS a 360 px: el deslizar corto se confunde con un toque    | `SWIPE_MIN_PX = 24` frente a `TAP_MAX_PX = 10`; probar en móvil real                                                  |
| Un deslizamiento diagonal salta en la dirección equivocada                    | Eje dominante; en empate, el vertical (avanzar). Verificar en móvil real                                              |
| Texto de la descripción a 24 px ocupa el hueco del panel de controles         | Layout vertical calculado en el paso 4 (título ~120, descripción 180–252, panel 300–470, CTA 520); revisar en captura |
| Las specs 02 y 03 de CHISPA añaden textos de canvas pequeños (banner, avisos) | Anotado en «Fuera de alcance»; deberán respetar el modo táctil                                                        |
| Conflicto trivial en `registry.ts` con la SPEC 15 (`supportsSkins`)           | Cada spec toca una línea distinta de la entrada `chispa`; resolver al fusionar                                        |
| Teclado y gestos a la vez en tablets con teclado                              | Ambas vías llaman a las mismas funciones; `setInputMode` solo cambia textos                                           |

---

## Qué **no** está en esta spec

- Cambios de jugabilidad, tiempos, velocidades o puntuación.
- Skins de CHISPA (SPEC 15) y las specs 02 (circuitos, sprites, sonido) y 03 (pulido) del juego.
- Indicador de APAGÓN listo en el botón.
- Pantalla completa, ocultar la navegación en `/jugar`, mando personalizable, Gamepad API, PWA.
- Revisión responsive del resto del sitio.
- Tests automatizados.
