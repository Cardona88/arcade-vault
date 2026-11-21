# SPEC 05 — Juego real de asteroides en `/juegos/rocas/jugar`

> **Estado:** Implementado. 
> **Depende de:** SPEC 01, SPEC 02
> **Fecha:** 2026-11-19
> **Objetivo:** Portar a TypeScript el juego de `references/started-games/02-asteroids/` y montarlo en el reproductor de ROCAS, conectado al HUD, a la pausa y al modal de puntuación existentes.

---

## Por qué existe esta spec

Hoy todos los juegos del catálogo usan una arena falsa: `components/game-player.tsx` suma puntos al azar con un `setInterval`. ROCAS es el primer juego que pasa a ser jugable de verdad.

El juego ya existe como prototipo HTML5 Canvas de un solo archivo (`game.js`, con variables globales y listeners en `window`). Esta spec lo convierte en un motor TypeScript que se monta y se desmonta limpio dentro de React, y que comunica su estado al reproductor.

El patrón que se define aquí (motor en `lib/games/<juego>/` + componente cliente + campo `engine` en `Game`) es el que usarán los siguientes juegos de `references/started-games/`.

---

## Alcance

**Dentro:**

- Port de `game.js` a TypeScript en `lib/games/asteroids/`: clases `Bullet`, `Asteroid`, `PowerUp`, `Ship`, `Particle`, niveles, vidas, división de asteroides, partículas y power-up de triple disparo (3x), con las mismas constantes de física y puntuación.
- Sin variables globales ni listeners de módulo. Todo el estado vive en la instancia que devuelve `createAsteroidsGame()`.
- Pantalla de inicio dibujada en el canvas: título, controles y "PULSA ESPACIO PARA EMPEZAR". La partida empieza al pulsar Espacio.
- Teclas: `←` `→` rotar, `↑` propulsar, `Espacio` disparar, `P` y `Escape` alternan pausa.
- Componente cliente `components/games/asteroids-canvas.tsx` que monta el motor con `useEffect` y lo destruye al desmontar.
- `components/game-player.tsx` usa el motor real cuando `game.engine === "asteroids"`. El resto de juegos sigue con la arena simulada actual.
- HUD React con puntuación, vidas y nivel reales del motor. Indicador `3x {segundos}s` en el HUD mientras el triple disparo está activo.
- Se mantiene el HUD dibujado en canvas (`SCORE`, `NIVEL`, iconos de vida, `3x`) y el motor además notifica sus valores a React con `onStats`. Conviven los dos HUD. Se elimina solo el overlay `GAME OVER` del canvas.
- Botón PAUSA, `P` y `Escape` pausan el motor y muestran el overlay "EN PAUSA" existente.
- FIN o perder las 3 vidas terminan la partida y abren el modal existente "FIN DEL JUEGO" con la puntuación real. GUARDAR PUNTUACIÓN usa `saveScore` (localStorage) como hoy.
- JUGAR DE NUEVO reinicia el motor: puntuación 0, 3 vidas, nivel 1 y vuelta a la pantalla de inicio.
- Canvas con resolución interna fija 800×600, escalado por CSS al 100 % de `.crt-screen` (ya es 4:3).
- Paleta neón del vault en el canvas: nave cian, asteroides magenta, balas amarillas, power-up verde, partículas en `--ink`, fondo negro.
- `lib/data.ts`: campo opcional `engine?: "asteroids"` en `Game`, con valor en `rocas`. Se corrige la descripción larga de ROCAS, que menciona OVNIs que el juego no tiene.

**Fuera de alcance (para otras specs):**

- Los otros 7 juegos. Siguen con la arena simulada.
- Controles táctiles y soporte jugable en móvil. En móvil el canvas se ve escalado pero no hay botones en pantalla.
- WASD u otras teclas alternativas.
- Pausa automática al cambiar de pestaña (`visibilitychange`).
- Bloquear el scroll de la página con `preventDefault` en flechas y Espacio.
- Guardar puntuaciones en Supabase o validarlas en servidor. Se sigue usando `localStorage`.
- Sonido, OVNIs, hiperespacio y cualquier mecánica que no exista en `game.js`.
- Resolución adaptativa o `devicePixelRatio`.
- Tests automatizados.

---

## Modelo de datos

Sin persistencia nueva. La puntuación se guarda con el `saveScore` existente (`game: "rocas"`).

```ts
// lib/data.ts (cambio)
export type GameEngine = "asteroids";
export interface Game {
  // ...campos actuales
  engine?: GameEngine; // ausente = arena simulada
}
```

```ts
// lib/games/asteroids/engine.ts
export type AsteroidsPhase = "ready" | "playing" | "dead" | "gameover";

export interface AsteroidsStats {
  score: number;
  lives: number; // 0..3
  level: number; // empieza en 1
  tripleShot: number; // segundos restantes con 1 decimal; 0 = inactivo
}

export interface AsteroidsCallbacks {
  onStats: (stats: AsteroidsStats) => void; // solo cuando algún valor cambia
  onGameOver: (finalScore: number) => void; // una vez por partida
  onPauseRequest: () => void; // al pulsar P o Escape
}

export interface AsteroidsGame {
  setPaused: (paused: boolean) => void;
  end: () => void; // fuerza gameover y llama onGameOver
  reset: () => void; // vuelve a "ready" con score 0, 3 vidas, nivel 1
  destroy: () => void; // cancela requestAnimationFrame y quita listeners
}

export function createAsteroidsGame(
  canvas: HTMLCanvasElement,
  callbacks: AsteroidsCallbacks,
): AsteroidsGame;
```

```ts
// components/games/asteroids-canvas.tsx
export interface AsteroidsCanvasHandle {
  end: () => void;
  reset: () => void;
}

export function AsteroidsCanvas(props: {
  paused: boolean;
  onStats: (stats: AsteroidsStats) => void;
  onGameOver: (finalScore: number) => void;
  onPauseRequest: () => void;
  ref?: React.Ref<AsteroidsCanvasHandle>;
}): React.JSX.Element;
```

Constantes portadas sin cambios desde `game.js`:

| Constante                     | Valor                                                                          |
| ----------------------------- | ------------------------------------------------------------------------------ |
| Canvas                        | 800×600                                                                        |
| `RADII` / `SPEEDS` / `POINTS` | `[0,16,30,50]` / `[0,85,55,32]` / `[0,100,50,20]`                              |
| Nave                          | `ROT` 3.5 rad/s, `THRUST` 260 px/s², `DRAG` 0.987, radio 12, invencible 3 s    |
| Bala                          | 520 px/s, vida 1.1 s, cooldown 0.2 s                                           |
| Power-up                      | probabilidad 0.15, garantizado a las 5 bajas, dura 5 s, vive 12 s, 1 por nivel |
| Niveles                       | nivel 1 con 4 asteroides grandes, nivel N con 3 + N                            |
| `dt`                          | máximo 0.05 s                                                                  |

Estructura de archivos:

```
lib/
  data.ts                     # CAMBIA: GameEngine, engine en Game, rocas.engine y texto largo
  games/
    asteroids/
      constants.ts            # NUEVO: dimensiones, física, puntos, colores
      entities.ts             # NUEVO: Bullet, Asteroid, PowerUp, Ship, Particle
      engine.ts               # NUEVO: createAsteroidsGame, loop, input, colisiones, dibujo
components/
  games/
    asteroids-canvas.tsx      # NUEVO: cliente, monta/destruye el motor
  game-player.tsx             # CAMBIA: rama motor real vs arena simulada
app/
  globals.css                 # CAMBIA: estilo .game-canvas
```

Convenciones:

- `lib/games/asteroids/*` no importa React ni accede a `document` fuera de `createAsteroidsGame`. Las entidades reciben el `CanvasRenderingContext2D` en `draw(ctx)`.
- Los colores del canvas se definen en `constants.ts` con los mismos valores hex de `--cyan`, `--magenta`, `--yellow`, `--green` e `--ink`.
- El motor registra `keydown`/`keyup` en `window` dentro de `createAsteroidsGame` y los quita en `destroy()`.
- El motor ignora teclas cuyo `event.target` es `input`, `textarea` o `select`, para no interferir con el campo de iniciales del modal.
- Con el motor en pausa o en `gameover` solo responde `P`/`Escape` (pausa) y nada más.
- La fuente de verdad de la pausa es el estado `paused` de React. `P`/`Escape` llaman `onPauseRequest` y React llama `setPaused`.
- Al reanudar se descarta el `dt` acumulado (el siguiente frame usa `dt = 0`).
- `onStats` redondea `tripleShot` a 1 decimal y solo se llama si algún valor cambió respecto a la última emisión.
- Los botones PAUSA y FIN hacen `blur()` tras el clic para que Espacio no los vuelva a activar.
- `game-player.tsx`: con motor real, el nivel del HUD viene de `stats.level`. Con arena simulada sigue derivado de la puntuación.

---

## Plan de implementación

Antes del paso 1, leer en `node_modules/next/dist/docs/` la guía de Client Components y la de `ref` como prop en React 19 (ver `CLAUDE.md`). Aplicar el skill `/frontend-design` en la revisión visual del canvas y del HUD.

1. Crear `lib/games/asteroids/constants.ts` y `entities.ts` con las clases portadas y tipadas, cada una con `update(dt)` y `draw(ctx)`. Verificación: `npx tsc --noEmit` y `npm run lint` pasan.
2. Crear `lib/games/asteroids/engine.ts` con `createAsteroidsGame`: loop, fases, input, colisiones, niveles, power-up, pantalla de inicio, HUD del canvas y callbacks. Sin overlay `GAME OVER` en canvas. Verificación: `npx tsc --noEmit` pasa.
3. Añadir `GameEngine` y `engine?` a `lib/data.ts`, poner `engine: "asteroids"` en `rocas` y corregir su texto largo. Verificación: `npm run build` pasa y `/juegos/rocas` sigue mostrando la ficha.
4. Crear `components/games/asteroids-canvas.tsx` y el estilo `.game-canvas` en `globals.css`. Integrar en `game-player.tsx`: rama por `game.engine`, HUD con stats reales e indicador 3x, PAUSA/`P`/`Escape`, FIN, modal y JUGAR DE NUEVO con `reset()`. Verificación: `/juegos/rocas/jugar` muestra la pantalla de inicio, Espacio empieza, el HUD cambia al destruir asteroides y perder vidas.
5. Revisión final: `npm run lint`, `npx tsc --noEmit` y `npm run build` sin errores. Jugar una partida completa en `npm run dev` y recorrer los criterios. Abrir `/juegos/caida/jugar` y confirmar que la arena simulada no cambia.

---

## Criterios de aceptación

- [ ] `npm run lint`, `npx tsc --noEmit` y `npm run build` terminan sin errores.
- [ ] `/juegos/rocas/jugar` muestra un `<canvas width="800" height="600">` dentro de `.crt-screen`, escalado al ancho del CRT sin deformarse.
- [ ] Al cargar, el canvas muestra la pantalla de inicio con los controles y "PULSA ESPACIO PARA EMPEZAR". Ningún asteroide puede matar la nave antes de pulsar Espacio.
- [ ] `←` `→` rotan, `↑` propulsa con llama visible y `Espacio` dispara. Nave, balas y asteroides atraviesan los bordes y aparecen por el lado opuesto.
- [ ] Destruir un asteroide grande, mediano y pequeño suma 20, 50 y 100 puntos y el HUD React lo refleja en el momento.
- [ ] Un asteroide grande se parte en dos medianos y un mediano en dos pequeños. Los pequeños desaparecen.
- [ ] Al chocar, la nave explota, el HUD pierde un ♥ y la nave reaparece al centro a los 2 s parpadeando 3 s sin poder morir.
- [ ] Limpiar todos los asteroides sube el nivel del HUD en 1 y genera 3 + nivel asteroides grandes.
- [ ] Recoger el power-up verde muestra `3x` con la cuenta atrás en el HUD y dispara tres balas durante 5 s.
- [ ] Durante la partida el canvas dibuja `SCORE`, `NIVEL`, iconos de vida y `3x` con los mismos valores que el HUD React. El canvas no dibuja `GAME OVER`.
- [ ] Nave cian, asteroides magenta, balas amarillas y power-up verde.
- [ ] PAUSA, `P` y `Escape` congelan el juego y muestran "EN PAUSA". Repetir la acción lo reanuda sin salto de posición.
- [ ] Perder las 3 vidas abre el modal "FIN DEL JUEGO" una sola vez con la puntuación real.
- [ ] FIN abre el mismo modal con la puntuación actual y detiene el juego.
- [ ] Escribir las iniciales en el modal no mueve la nave ni dispara, incluido Espacio.
- [ ] GUARDAR PUNTUACIÓN guarda `{ game: "rocas", score, name }` en localStorage como hoy.
- [ ] JUGAR DE NUEVO deja el HUD en 0 puntos, 3 vidas, nivel 01 y vuelve a la pantalla de inicio.
- [ ] Salir con SALIR o VOLVER AL VAULT no deja listeners de teclado ni `requestAnimationFrame` activos (en dev con Strict Mode tampoco hay dos loops a la vez).
- [ ] `/juegos/caida/jugar` y el resto de juegos sin `engine` siguen con la arena simulada sin cambios.
- [ ] `lib/games/asteroids/*` no importa React ni declara variables de estado a nivel de módulo.
- [ ] La consola del navegador no muestra errores ni avisos de hidratación en `/juegos/rocas/jugar`.

---

## Decisiones tomadas y descartadas

- **Sí:** reusar la entrada `rocas` del catálogo. Ya es el hueco de asteroides: misma categoría, portada y URL.
- **No:** renombrar a `asteroides` o añadir una entrada nueva. Rompe URLs y datos mock o duplica el juego.
- **Sí:** port a TypeScript con motor sin globals. Se monta y desmonta limpio en React y es testeable más adelante.
- **No:** iframe con los archivos originales en `public/`. Sin comunicación limpia con el HUD ni con el modal.
- **No:** copiar `game.js` casi intacto. Mantiene globals y listeners que se duplican en cada montaje.
- **Sí:** integración completa con el reproductor. Un solo HUD, una sola pausa y un solo modal para todos los juegos.
- **Sí:** HUD doble en canvas y en React. El juego conserva su propio HUD y notifica a React. Decisión del usuario (corrige la versión inicial, que quitaba el HUD del canvas).
- **No:** overlay `GAME OVER` en canvas. El modal "FIN DEL JUEGO" es el único aviso de fin de partida.
- **Sí:** campo `engine` en `Game`. Los próximos juegos reales (`03-tetris`, `04-arkanoid`) solo añaden un valor.
- **No:** comparar `game.id === "rocas"` en el reproductor. Acopla el componente a un id concreto.
- **Sí:** pantalla "PULSA ESPACIO" antes de empezar. Evita perder una vida antes de tener las manos en el teclado.
- **Sí:** `P` y `Escape` como atajo de pausa, con la pausa controlada desde React.
- **No:** pausa automática al cambiar de pestaña. Decisión del usuario. El `dt` máximo de 0.05 s ya evita saltos grandes.
- **No:** WASD. Decisión del usuario.
- **No:** bloquear el scroll con `preventDefault`. Decisión del usuario. Ver riesgos.
- **Sí:** mantener el power-up 3x con indicador en el HUD React. Está en `game.js` aunque el README no lo mencione.
- **Sí:** nivel real del motor en el HUD. El nivel derivado de la puntuación solo sigue en la arena simulada.
- **Sí:** JUGAR DE NUEVO vuelve a la pantalla de inicio.
- **No:** reiniciar con Espacio tras `GAME OVER` como en el original. El modal es el único camino.
- **Sí:** resolución interna fija 800×600 escalada por CSS. `.crt-screen` ya es 4:3 y la física no cambia.
- **No:** controles táctiles. Móvil queda fuera de alcance.
- **Sí:** paleta neón del vault en el canvas. Encaja con el resto del sitio.
- **Sí:** corregir el texto largo de ROCAS. Menciona OVNIs que el juego no tiene.

---

## Riesgos

| Riesgo                                                            | Mitigación                                                                                                                                 |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Espacio y las flechas hacen scroll de la página mientras se juega | Decisión del usuario no bloquearlo. Si molesta en la prueba manual, abrir una spec corta para añadir `preventDefault` solo en esas teclas. |
| Espacio reactiva el botón PAUSA o FIN que tiene el foco           | Los botones hacen `blur()` tras el clic.                                                                                                   |
| Strict Mode monta el efecto dos veces y deja dos loops            | `destroy()` cancela el `requestAnimationFrame` y quita listeners. Está en los criterios.                                                   |
| Las teclas del modal mueven la nave                               | El motor ignora eventos con `target` en `input`, `textarea` o `select`, y no procesa input en `gameover`.                                  |
| `onStats` en cada frame provoca 60 renders por segundo            | Solo se emite cuando algún valor cambia. `tripleShot` va redondeado a 1 decimal.                                                           |
| `onGameOver` se llama dos veces (FIN y muerte en el mismo frame)  | El motor marca la partida como terminada y emite `onGameOver` una sola vez por partida.                                                    |
| `shadowBlur` para el brillo neón baja el rendimiento              | Usarlo solo en nave, balas y power-up, o quitarlo si baja de 60 FPS.                                                                       |

---

## Qué **no** está en esta spec

- Los otros juegos reales (`03-tetris`, `04-arkanoid`) y los juegos que siguen simulados.
- Controles táctiles, WASD y pausa por `visibilitychange`.
- Bloqueo de scroll del teclado.
- Puntuaciones en Supabase.
- Sonido y mecánicas nuevas.
- Tests automatizados.

Cada uno, si se aborda, va en su propia spec.
