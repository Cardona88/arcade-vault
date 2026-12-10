# SPEC 13 — Controles táctiles para jugar en el móvil

> **Estado:** Implementado.
> **Depende de:** SPEC 05, SPEC 07, SPEC 08, SPEC 09, SPEC 10
> **Fecha:** 2026-12-09
> **Objetivo:** Que los 4 juegos con motor (ROCAS, CAÍDA, BLOQUE BUSTER y SERPENTINA) se puedan jugar de principio a fin en un móvil con pantalla táctil, en vertical y en horizontal, mediante un mando virtual común y los gestos nativos que encajen en cada juego.

---

## Por qué existe esta spec

Estado actual (auditoría del 2026-12-09):

| Pieza                           | Entrada hoy                                                                   | En un móvil                                       |
| ------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------- |
| `lib/games/asteroids/engine.ts` | `keydown`/`keyup` en `window` (`ArrowLeft`, `ArrowRight`, `ArrowUp`, `Space`) | No se puede jugar                                 |
| `lib/games/tetris/engine.ts`    | `keydown` en `window` con la repetición del sistema; `Enter` empieza          | No se puede jugar                                 |
| `lib/games/arkanoid/engine.ts`  | `keydown`/`keyup` (`ArrowLeft`, `ArrowRight`, `Space` empieza) y `mousemove`  | Arrastrar no mueve la pala; no se puede empezar   |
| `lib/games/snake/engine.ts`     | `keydown` con `e.key` (flechas, WASD, espacio empieza)                        | No se puede jugar                                 |
| Pantallas de inicio dibujadas   | «PULSA ESPACIO / ENTER PARA EMPEZAR» y teclas dibujadas con `drawControl`     | El texto no aplica                                |
| `components/game-player.tsx`    | PAUSA, FIN y SALIR son botones React; el modal usa un `<input>`               | Funcionan con el dedo                             |
| `app/globals.css` (`.crt`, HUD) | Bisel con `padding: 24px`; HUD en fila con `flex-wrap`                        | Canvas pequeño; en horizontal no cabe en pantalla |

El reproductor solo conoce el contrato de `lib/games/types.ts`. La entrada táctil se añade ampliando ese contrato, no simulando teclas.

---

## Alcance

**Dentro:**

- Contrato de entrada en `lib/games/types.ts`: acciones abstractas (`InputAction`), modo de entrada (`InputMode`) y declaración del mando por motor (`TouchControls`).
- Mando virtual en React (`components/games/touch-pad.tsx`): cruceta con las direcciones que declare el juego, uno o dos botones de acción, multitáctil, autorrepetición por botón y vibración breve.
- Detección del modo de entrada con `(pointer: coarse)`: CSS para mostrar el mando y un hook para informar al motor.
- Gestos nativos sobre el canvas: arrastrar la pala en BLOQUE BUSTER, deslizar para girar en SERPENTINA y tocar el canvas para empezar en los 4 juegos.
- Textos de inicio según el modo de entrada (sin teclas dibujadas en táctil).
- Pausa automática al ocultar la pestaña o al girar el dispositivo.
- Bloqueo de gestos del navegador (scroll, zoom por doble toque, selección, menú contextual) sobre el canvas y el mando.
- Layout táctil del reproductor: vertical (mando bajo el canvas) y horizontal (mando a los lados, canvas ajustado al alto visible), HUD compacto, bisel `.crt` reducido y selector de skin que quepa en 360–430 px.
- Documentación en `references/implemented-games.md` y `.claude/skills/new-game/engine-contract.md`.

**Fuera de alcance (para specs futuras):**

- Pantalla completa (Fullscreen API) y bloqueo de orientación.
- Ocultar la barra de navegación del sitio en `/jugar`.
- Controles táctiles para la arena simulada (no tiene entrada).
- Mandos físicos (Gamepad API).
- Revisión responsive del resto del sitio (home, biblioteca, salón, acceso, acerca de).
- Personalizar el mando (tamaño, posición, opacidad, zurdos).
- Deslizar el dedo de un botón a otro sin levantarlo.
- Cambios de jugabilidad, puntuación o dificultad para táctil.
- PWA, instalación en pantalla de inicio o modo sin conexión.
- Tests automatizados.

---

## Modelo de datos

Sin cambios en la base de datos ni en `localStorage`. Cambia el contrato común de los motores.

### TypeScript

```ts
// lib/games/types.ts (añadidos)

/** Acción abstracta de entrada. Cada motor decide qué hace con ella. */
export type InputAction = "left" | "right" | "up" | "down" | "primary" | "secondary";

/** "touch" si el puntero principal es grueso: (pointer: coarse). */
export type InputMode = "keyboard" | "touch";

export interface TouchActionButton {
  action: "primary" | "secondary";
  label: string; // texto del botón. Ej.: "DISPARO"
}

export interface TouchControls {
  dpad: ("left" | "right" | "up" | "down")[]; // direcciones visibles en la cruceta
  buttons: TouchActionButton[]; // 1 o 2; el primero es siempre "primary"
  repeat?: InputAction[]; // acciones con autorrepetición al mantener
}

export interface EngineOptions {
  skin: SkinId;
  inputMode: InputMode; // NUEVO
}

export interface EngineInstance {
  // … setPaused, end, reset, destroy, setSkin? (sin cambios)
  /** pressed = true al pulsar (y en cada repetición), false al soltar.
   *  Obligatorio si la definición declara touchControls. */
  input?: (action: InputAction, pressed: boolean) => void;
  /** Cambia los textos de inicio en caliente y repinta. Obligatorio si declara touchControls. */
  setInputMode?: (mode: InputMode) => void;
}

export interface EngineDefinition {
  // … create, width, height, label, hasLives, supportsSkins (sin cambios)
  /** Ausente = el reproductor no muestra mando. */
  touchControls?: TouchControls;
}
```

```ts
// components/games/engine-canvas.tsx
export interface EngineCanvasHandle {
  end: () => void;
  reset: () => void;
  input: (action: InputAction, pressed: boolean) => void; // NUEVO
}
```

### Mapeo por juego

Cada motor exporta `TOUCH_CONTROLS` desde su `constants.ts` y `registry.ts` lo asigna a `touchControls`.

| Juego         | `dpad`                        | `buttons`                               | `repeat`                | Gestos en el canvas                         |
| ------------- | ----------------------------- | --------------------------------------- | ----------------------- | ------------------------------------------- |
| ROCAS         | `left`, `right`, `up`         | `primary` «DISPARO»                     | —                       | Tocar para empezar                          |
| CAÍDA         | `left`, `right`, `down`       | `primary` «ROTAR», `secondary` «SOLTAR» | `left`, `right`, `down` | Tocar para empezar                          |
| BLOQUE BUSTER | `left`, `right`               | `primary` «LANZAR»                      | —                       | Tocar para empezar; arrastrar mueve la pala |
| SERPENTINA    | `up`, `down`, `left`, `right` | `primary` «EMPEZAR»                     | —                       | Tocar para empezar; deslizar gira           |

Semántica de cada acción en el motor (equivale a la tecla que ya existe):

| Juego         | `left` / `right`                       | `up`                 | `down`                     | `primary`                                | `secondary`      |
| ------------- | -------------------------------------- | -------------------- | -------------------------- | ---------------------------------------- | ---------------- |
| ROCAS         | Mantener = girar (`ArrowLeft`/`Right`) | Mantener = propulsar | —                          | Disparo por pulsación (`Space`); empieza | —                |
| CAÍDA         | Mover una columna por `pressed = true` | —                    | Bajada suave por `pressed` | Rotar; en inicio empieza (`Enter`)       | Soltar (`Space`) |
| BLOQUE BUSTER | Mantener = mover la pala               | —                    | —                          | En inicio empieza (`Space`)              | —                |
| SERPENTINA    | Girar (misma cola `turnQueue`)         | Girar                | Girar                      | En inicio empieza (`" "`)                | —                |

Reglas comunes de los motores:

- `input` se ignora en pausa, cargando y en gameover, igual que las teclas.
- Las acciones mantenidas se guardan en el mismo estado que las teclas (o en uno paralelo que se combina con él). `setPaused(true)`, `reset()` y `destroy()` las limpian.
- `pressed = false` solo importa en acciones mantenidas (ROCAS `left`/`right`/`up`, BLOQUE BUSTER `left`/`right`).
- El teclado sigue funcionando igual en cualquier modo de entrada.

### Constantes nuevas

| Constante            | Valor | Dónde                            | Uso                                                      |
| -------------------- | ----- | -------------------------------- | -------------------------------------------------------- |
| `REPEAT_DELAY_MS`    | `170` | `components/games/touch-pad.tsx` | Retardo antes de la primera repetición                   |
| `REPEAT_INTERVAL_MS` | `50`  | `components/games/touch-pad.tsx` | Intervalo entre repeticiones                             |
| `VIBRATE_MS`         | `10`  | `components/games/touch-pad.tsx` | Duración de la vibración al pulsar                       |
| `SWIPE_MIN_PX`       | `24`  | `lib/games/snake/constants.ts`   | Desplazamiento mínimo (px CSS) para contar como deslizar |
| `TAP_MAX_PX`         | `10`  | `lib/games/<juego>/constants.ts` | Movimiento máximo para que un toque cuente como «tocar»  |

### Detección del modo de entrada

- Mando: visible solo con `@media (pointer: coarse)` en CSS. Se renderiza siempre en el HTML (si el motor declara `touchControls`), así SSR e hidratación coinciden.
- Motor: `components/games/use-input-mode.ts` exporta `useInputMode(): InputMode` con `useSyncExternalStore` sobre `matchMedia("(pointer: coarse)")`. Instantánea del servidor: `"keyboard"`. Si la media query cambia (tablet con teclado), `EngineCanvas` llama a `setInputMode`.

### Textos de inicio en modo `"touch"`

- La llamada a la acción pasa a «TOCA LA PANTALLA PARA EMPEZAR», con tamaño de fuente interno ≥ 24 px (≈ 11 px CSS con el canvas a 360 px de ancho).
- Las filas de teclas (`drawControl`) se sustituyen por los botones del mando con el mismo `drawKey`:

| Juego         | Filas en `"touch"`                                        |
| ------------- | --------------------------------------------------------- |
| ROCAS         | `◄ ►` ROTAR · `▲` PROPULSAR · `DISPARO` DISPARAR          |
| CAÍDA         | `◄ ►` MOVER · `ROTAR` ROTAR · `▼` BAJAR · `SOLTAR` SOLTAR |
| BLOQUE BUSTER | `ARRASTRA` MOVER PALETA · `◄ ►` MOVER PALETA              |
| SERPENTINA    | `DESLIZA` GIRAR · `◄ ▲ ► ▼` GIRAR                         |

- La fila «P ESC — PAUSA» desaparece en táctil (la pausa es el botón PAUSA del HUD).

### Estructura de archivos

```
lib/games/types.ts                         # CAMBIA: InputAction, InputMode, TouchControls, EngineOptions.inputMode, input?, setInputMode?, touchControls?
lib/games/registry.ts                      # CAMBIA: touchControls en los 4 motores
lib/games/asteroids/constants.ts           # CAMBIA: TOUCH_CONTROLS, TAP_MAX_PX
lib/games/asteroids/engine.ts              # CAMBIA: input, setInputMode, tocar para empezar, textos táctiles
lib/games/tetris/constants.ts              # CAMBIA: TOUCH_CONTROLS, TAP_MAX_PX
lib/games/tetris/engine.ts                 # CAMBIA: ídem
lib/games/arkanoid/constants.ts            # CAMBIA: TOUCH_CONTROLS, TAP_MAX_PX
lib/games/arkanoid/engine.ts               # CAMBIA: ídem + mousemove pasa a pointermove (ratón y dedo)
lib/games/snake/constants.ts               # CAMBIA: TOUCH_CONTROLS, TAP_MAX_PX, SWIPE_MIN_PX
lib/games/snake/engine.ts                  # CAMBIA: ídem + deslizar para girar
components/games/use-input-mode.ts         # NUEVO: hook useInputMode
components/games/touch-pad.tsx             # NUEVO: mando virtual
components/games/engine-canvas.tsx         # CAMBIA: inputMode en options, setInputMode en caliente, input en el handle
components/game-player.tsx                 # CAMBIA: monta TouchPad, pausa automática, contenedor del layout táctil
app/globals.css                            # CAMBIA: estilos .touch-pad, layout vertical/horizontal táctil, HUD compacto, touch-action
references/implemented-games.md            # CAMBIA: controles táctiles por juego
.claude/skills/new-game/engine-contract.md # CAMBIA: contrato de entrada táctil para juegos nuevos
```

`skins.ts`, `entities.ts`, `levels.ts`, `sprites.ts`, la base de datos y las Server Actions no se tocan. `game-player.tsx`, `engine-canvas.tsx` y `touch-pad.tsx` no contienen código específico de ningún juego.

### Comportamiento del mando (`TouchPad`)

- Props: `controls: TouchControls`, `onInput: (action, pressed) => void`, `disabled: boolean` (pausa o gameover).
- Cada botón usa Pointer Events: `pointerdown` → `setPointerCapture`, `onInput(action, true)`, vibración; `pointerup`, `pointercancel` y `lostpointercapture` → `onInput(action, false)`.
- Multitáctil: cada botón guarda su propio `pointerId`; se pueden mantener ▲, ◀ y DISPARO a la vez.
- Autorrepetición: solo para acciones en `repeat`. Tras `REPEAT_DELAY_MS`, repite `onInput(action, true)` cada `REPEAT_INTERVAL_MS` mientras se mantenga.
- Vibración: `navigator.vibrate(VIBRATE_MS)` solo si existe, dentro de `try`. En iOS no hace nada.
- Al pasar a `disabled`, al perder la visibilidad y al desmontar: suelta todas las acciones mantenidas (`onInput(action, false)`) y cancela los temporizadores.
- Botones con `aria-label` (p. ej. «Izquierda», «Disparo»), `type="button"`, sin foco persistente, `onContextMenu` con `preventDefault`.
- Tamaño mínimo de cada botón: 56×56 px CSS. Estética `av-` coherente con los botones del sitio (borde neón, `--pixel` en las etiquetas).

### Layout táctil

| Situación                            | Disposición                                                                                                                                                    |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sin `(pointer: coarse)` (escritorio) | Sin cambios visibles respecto a hoy. El mando está oculto.                                                                                                     |
| Táctil vertical                      | HUD compacto arriba, canvas a todo el ancho disponible, mando debajo: cruceta a la izquierda y botones de acción a la derecha. Selector de skin bajo el mando. |
| Táctil horizontal                    | HUD compacto de una línea, cruceta a la izquierda del canvas y botones a la derecha. Alto del canvas ≤ `100dvh` − HUD; el ancho sale del `aspect-ratio: 4/3`.  |
| Ancho ≤ 560 px (cualquier puntero)   | `.crt` con `padding` reducido y `.crt-bottom` oculto; HUD con fuente menor y botones PAUSA/FIN/SALIR en una fila.                                              |

Reglas de CSS:

- `.game-canvas` y `.touch-pad`: `touch-action: none`, `user-select: none`, `-webkit-user-select: none`, `-webkit-touch-callout: none`.
- No se toca el `viewport` de `app/layout.tsx` ni se desactiva el zoom global (accesibilidad).
- Sin scroll horizontal entre 360 y 430 px de ancho.

### Pausa automática (en `game-player.tsx`)

| Evento                                            | Efecto                                     |
| ------------------------------------------------- | ------------------------------------------ |
| `visibilitychange` con `document.hidden === true` | `setPaused(true)` si no hay modal de fin   |
| Cambio de `matchMedia("(orientation: portrait)")` | `setPaused(true)` si no hay modal de fin   |
| Volver a la pestaña                               | Nada: sigue en pausa hasta pulsar REANUDAR |

Aplica también en escritorio (ocultar la pestaña pausa). Nunca reanuda solo.

### Estados de UI

| Estado                                     | Qué se ve                                                                          |
| ------------------------------------------ | ---------------------------------------------------------------------------------- |
| Escritorio                                 | Igual que hoy: textos con teclas, sin mando                                        |
| Táctil, pantalla de inicio                 | «TOCA LA PANTALLA PARA EMPEZAR», filas con los botones del mando, mando visible    |
| Táctil, jugando                            | Mando activo; los botones se iluminan mientras se mantienen                        |
| Táctil, en pausa                           | Velo «EN PAUSA»; mando atenuado y sin efecto                                       |
| Táctil, gameover (modal)                   | Modal encima; mando sin efecto; el `<input>` de nombre abre el teclado del sistema |
| Táctil, cargando sprites                   | «CARGANDO…»; el mando no hace nada                                                 |
| Juego sin `touchControls` (arena simulada) | Sin mando                                                                          |
| Girar el móvil jugando                     | Pausa automática y cambio de layout; la partida se conserva                        |

---

## Plan de implementación

Antes del paso 1, leer la guía de Next.js en `node_modules/next/dist/docs/` sobre componentes cliente e hidratación, y la sección «Skins» de `engine-contract.md` (patrón de opción + setter en caliente que aquí se repite).

1. **Contrato.** En `lib/games/types.ts`, añadir `InputAction`, `InputMode`, `TouchActionButton`, `TouchControls`, `EngineOptions.inputMode`, `EngineInstance.input?`, `EngineInstance.setInputMode?` y `EngineDefinition.touchControls?`. Los motores aún ignoran `inputMode`. Verificación: `npx tsc --noEmit` pasa; ningún juego cambia.
2. **Hook y canvas.** Crear `components/games/use-input-mode.ts`. En `engine-canvas.tsx`, pasar `inputMode` al crear el motor (vía ref, sin recrearlo), llamar a `setInputMode?` cuando cambie y exponer `input` en `EngineCanvasHandle`. Verificación: `tsc` y `lint` pasan; en escritorio todo sigue igual.
3. **Mando.** Crear `components/games/touch-pad.tsx` con el comportamiento descrito (Pointer Events, multitáctil, autorrepetición, vibración, liberación al deshabilitar o desmontar). Montarlo en `game-player.tsx` solo si `engine.touchControls` existe, con `disabled = paused || over`. Aún ningún motor lo declara, así que no aparece. Verificación: `tsc` y `lint` pasan.
4. **Layout táctil.** En `app/globals.css`: estilos de `.touch-pad`, `touch-action` en canvas y mando, layout vertical y horizontal bajo `(pointer: coarse)`, HUD compacto y `.crt` reducido en ≤ 560 px. Verificación: escritorio sin cambios (captura antes/después de `/juegos/rocas/jugar`); en emulación 390×844 no hay scroll horizontal.
5. **Pausa automática.** En `game-player.tsx`, listeners de `visibilitychange` y de la orientación. Verificación: cambiar de pestaña jugando deja el juego en pausa; al volver no se reanuda solo.
6. **SERPENTINA.** `TOUCH_CONTROLS`, `TAP_MAX_PX` y `SWIPE_MIN_PX` en `constants.ts`; en `engine.ts`, `input`, `setInputMode`, tocar el canvas para empezar, deslizar para girar (eje dominante, misma validación que `isValidTurn` y `MAX_TURN_QUEUE`) y textos táctiles. `touchControls` en `registry.ts`. Verificación: partida completa en emulación táctil con cruceta y con deslizar.
7. **BLOQUE BUSTER.** Ídem; `mousemove` pasa a `pointermove` (ratón, dedo y lápiz) para arrastrar la pala; `primary` empieza. Verificación: partida completa arrastrando y con ◀ ▶; en escritorio el ratón sigue moviendo la pala.
8. **ROCAS.** Ídem; `left`/`right`/`up` mantenidas combinadas con las teclas; `primary` dispara por pulsación y empieza. Verificación: girar, propulsar y disparar a la vez (tres dedos en móvil real o pruebas por separado en emulación).
9. **CAÍDA.** Ídem; `left`/`right`/`down` con autorrepetición del mando; `primary` rota y empieza; `secondary` suelta. Verificación: mantener ◀ mueve la pieza hasta la pared a ritmo constante; SOLTAR no se repite.
10. **Revisión visual con `/frontend-design`.** Capturas en `.playwright-screenshots/` con emulación táctil: `movil-<juego>-vertical-inicio.png`, `movil-<juego>-vertical-partida.png` y `movil-<juego>-horizontal-partida.png` (390×844 y 844×390) para los 4 juegos, más `escritorio-rocas-sin-cambios.png`.
11. **Prueba en móvil real.** El usuario abre el servidor de desarrollo por la red local en su teléfono y juega una partida de cada juego (vertical y horizontal). Los fallos encontrados se corrigen en este paso.
12. **Documentación.** `references/implemented-games.md` (mapeo táctil por juego) y `.claude/skills/new-game/engine-contract.md` (sección «Entrada táctil»: `touchControls`, `input`, `setInputMode`, textos de inicio en táctil, gestos opcionales). Verificación: un juego nuevo creado con `/new-game` sabría qué implementar.
13. **Revisión final.** `npm run lint`, `npx tsc --noEmit` y `npm run build` sin errores.

---

## Criterios de aceptación

- [x] `npm run lint`, `npx tsc --noEmit` y `npm run build` terminan sin errores.
- [x] Con emulación táctil (390×844), los 4 juegos se pueden empezar, jugar hasta el gameover y guardar la puntuación sin teclado.
- [x] El mando solo es visible con `(pointer: coarse)`; en escritorio `/juegos/<juego>/jugar` se ve igual que antes de esta spec.
- [x] El mando muestra exactamente las direcciones y botones de la tabla de mapeo de cada juego.
- [x] En ROCAS se puede mantener ▲, ◀ (o ▶) y pulsar DISPARO a la vez y las tres acciones se aplican.
- [x] En CAÍDA, mantener ◀, ▶ o ▼ repite el movimiento tras ~170 ms cada ~50 ms; ROTAR y SOLTAR no se repiten.
- [x] En BLOQUE BUSTER, arrastrar el dedo sobre el canvas mueve la pala; el ratón en escritorio también.
- [x] En SERPENTINA, deslizar ≥ 24 px sobre el canvas gira en la dirección dominante y respeta la regla de no dar media vuelta.
- [x] Tocar el canvas en la pantalla de inicio empieza la partida en los 4 juegos.
- [x] En modo táctil, las pantallas de inicio dicen «TOCA LA PANTALLA PARA EMPEZAR» y no muestran teclas de teclado.
- [x] El teclado sigue funcionando en los 4 juegos en cualquier modo.
- [x] En pausa, cargando o en gameover, el mando no tiene efecto.
- [x] Al pausar, al terminar o al salir de la página no queda ninguna acción «mantenida» (la nave no sigue girando al reanudar).
- [x] Ocultar la pestaña o girar el dispositivo jugando pausa la partida y no la reanuda sola.
- [x] Sobre el canvas y el mando no hay scroll, zoom por doble toque, selección de texto ni menú contextual.
- [x] Entre 360 y 430 px de ancho no hay scroll horizontal en `/juegos/<juego>/jugar`.
- [x] En horizontal (844×390) el canvas completo y el mando caben en la pantalla tras el scroll inicial.
- [x] Cada botón del mando mide al menos 56×56 px CSS y tiene `aria-label`.
- [x] `game-player.tsx`, `engine-canvas.tsx` y `touch-pad.tsx` no contienen código específico de ningún juego.
- [x] Los motores no importan React.
- [x] Las capturas del paso 10 existen en `.playwright-screenshots/`.
- [x] El usuario ha jugado una partida de cada juego en un móvil real (vertical y horizontal).
- [x] `references/implemented-games.md` y `engine-contract.md` documentan la entrada táctil.
- [x] Sin errores ni avisos de hidratación en la consola.

---

## Decisiones tomadas y descartadas

- **Sí:** mando virtual común más gestos nativos donde encajan (arrastrar en BLOQUE BUSTER, deslizar en SERPENTINA). Consistente entre juegos y natural donde importa.
- **No:** solo gestos sobre el canvas. ROCAS necesita tres acciones simultáneas y no tiene un gesto natural.
- **Sí:** ampliar el contrato con `InputAction` abstractas, `input` y `touchControls`. El reproductor sigue sin conocer juegos concretos.
- **No:** simular `KeyboardEvent` sobre `window`. Acopla el mando a los códigos de tecla y es frágil (SERPENTINA lee `e.key`; el resto, `e.code`).
- **Sí:** mostrar el mando con `(pointer: coarse)` en CSS. Sin desajuste de hidratación y sin afectar a escritorio.
- **No:** detección por ancho de pantalla. Falla en tablets grandes y en ventanas estrechas de escritorio.
- **No:** interruptor manual del mando. Más UI sin necesidad clara.
- **Sí:** `inputMode` como opción del motor con setter en caliente, mismo patrón que `skin` en la SPEC 10.
- **Sí:** la autorrepetición de CAÍDA la hace el mando (`repeat`), no el motor. Imita la repetición del teclado que el motor ya usa; el motor no cambia de modelo.
- **Sí:** tocar el canvas también empieza la partida, además del botón principal.
- **Sí:** pausa automática al ocultar la pestaña o girar el dispositivo, también en escritorio. Nunca reanuda sola.
- **Sí:** vibración breve aunque iOS no la soporte. Mejora en Android y no rompe nada en iOS.
- **Sí:** vertical y horizontal, con el canvas ajustado al alto visible en horizontal.
- **No:** pantalla completa ni bloqueo de orientación. Safari en iPhone no permite fullscreen en elementos que no sean vídeo.
- **No:** ocultar la barra de navegación en `/jugar`. Tocaría el layout global; basta un scroll inicial.
- **No:** desactivar el zoom global con `maximum-scale` en el viewport. Perjudica la accesibilidad; `touch-action` basta en las zonas de juego.
- **No:** deslizar el dedo de un botón a otro sin levantarlo. Cada botón captura su puntero; más simple y predecible.
- **Sí:** una sola spec con un paso por motor, en vez de dividirla. Es una funcionalidad coherente y cada paso deja el sistema funcional.
- **No:** `allowedDevOrigins` de `next.config.ts` forma parte de esta spec. Es configuración local del usuario para probar por la red local.

---

## Riesgos

| Riesgo                                                                   | Mitigación                                                                                                                                |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Texto del canvas ilegible a ~0.45 de escala en vertical                  | CTA ≥ 24 px internos en táctil; revisar en las capturas del paso 10 y en el móvil real                                                    |
| Una acción queda «mantenida» al perder el dedo (notificación, giro)      | `pointercancel`, `lostpointercapture`, `disabled`, `visibilitychange` y desmontaje sueltan todo; los motores limpian en `setPaused(true)` |
| Safari iOS hace zoom por doble toque o selecciona texto al mantener      | `touch-action: none`, `user-select` y `-webkit-touch-callout: none`; probar en iPhone real                                                |
| En horizontal el HUD y la navegación dejan poco alto para el canvas      | Alto del canvas ligado a `100dvh`; HUD de una línea                                                                                       |
| Desajuste de hidratación por detectar el modo en el cliente              | Mando por CSS; `useSyncExternalStore` con instantánea de servidor `"keyboard"`                                                            |
| Tablets con teclado conectado cambian de `(pointer: coarse)` en caliente | `setInputMode` repinta los textos; el teclado funciona en cualquier modo                                                                  |
| Deslizar en SERPENTINA se confunde con un toque                          | Umbral `SWIPE_MIN_PX = 24` y `TAP_MAX_PX = 10` distintos                                                                                  |
| `pointermove` en BLOQUE BUSTER cambia el comportamiento del ratón        | Misma fórmula de posición que hoy; verificar en escritorio en el paso 7                                                                   |

---

## Qué **no** está en esta spec

- Pantalla completa y bloqueo de orientación.
- Ocultar la navegación del sitio en `/jugar`.
- Controles para la arena simulada.
- Mandos físicos (Gamepad API).
- Revisión responsive del resto del sitio.
- Mando personalizable (tamaño, posición, opacidad, zurdos).
- Deslizar entre botones sin levantar el dedo.
- Cambios de jugabilidad o dificultad para táctil.
- PWA o modo sin conexión.
- Tests automatizados.
