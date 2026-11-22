# SPEC NN — Juego real de <nombre> en `/juegos/<id>/jugar`

> **Estado:** Borrador
> **Depende de:** SPEC 05, SPEC 06
> **Fecha:** AAAA-MM-DD
> **Objetivo:** <Portar a TypeScript el juego de `references/started-games/<carpeta>/` | Crear desde cero el juego <nombre>> y montarlo en el reproductor de <TÍTULO>, conectado al HUD, a la pausa, al modal de puntuación y al leaderboard de Supabase.

---

## Por qué existe esta spec

<Qué juego es, de dónde viene (referencia o desde cero) y qué hueco ocupa en el catálogo. Si es un port: qué tiene el original que hay que limpiar (globals, listeners de módulo, DOM). Si incluye el paso 0: por qué se introduce ahora el contrato común de motor.>

---

## Alcance

**Dentro:**

- <Paso 0 si aplica: contrato común de motor (`lib/games/types.ts`, `registry.ts`, `engine-canvas.tsx`) y ROCAS adaptado a él.>
- Port / implementación en TypeScript en `lib/games/<engine>/`: <entidades, fases, niveles, puntuación, mecánicas concretas>.
- Sin variables globales ni listeners de módulo. Todo el estado vive en la instancia que devuelve `create<Nombre>Game()`.
- Pantalla de inicio en el canvas: título, controles y "PULSA <TECLA> PARA EMPEZAR".
- Teclas: <controles>. `P` y `Escape` alternan pausa.
- HUD React con puntuación, vidas y nivel reales del motor. <Extras del HUD.>
- <HUD en canvas: se mantiene o no.> Sin overlay `GAME OVER` en el canvas.
- FIN o <condición de fin> abren el modal "FIN DEL JUEGO" con la puntuación real. GUARDAR PUNTUACIÓN la guarda en Supabase con `submitScore`.
- JUGAR DE NUEVO reinicia el motor y vuelve a la pantalla de inicio.
- Canvas con resolución interna fija <W>×<H>, escalado por CSS a `.crt-screen`.
- Paleta neón del vault en el canvas: <qué color para cada elemento>.
- `lib/data.ts`: `"<engine>"` en `GameEngine` y `engine: "<engine>"` en `<id>`. <Textos `short`/`long` corregidos.>
- <Entrada nueva: entrada en `GAMES`, migración `add_game_<slug>` y clase `cover-<slug>`.>

**Fuera de alcance (para otras specs):**

- Controles táctiles y soporte jugable en móvil.
- <Mecánicas del original que no se portan.>
- Pausa automática al cambiar de pestaña y bloqueo del scroll con `preventDefault`.
- Supabase Auth, antitrampas y rate limiting.
- `best` y `plays` reales.
- Tests automatizados.

---

## Modelo de datos

<Si hay entrada nueva:>

### SQL (migración `add_game_<slug>`)

```sql
insert into public.games (id, title) values ('<id>', '<TÍTULO>');
```

<Si se reusa hueco: "Sin cambios en la base de datos. `<id>` ya existe en `public.games` (SPEC 06).">

### TypeScript

```ts
// lib/data.ts (cambio)
export type GameEngine = "asteroids" | "<engine>";
```

```ts
// lib/games/types.ts — contrato común (copiar de engine-contract.md si lo crea esta spec)
```

```ts
// lib/games/<engine>/engine.ts
export function create<Nombre>Game(
  canvas: HTMLCanvasElement,
  callbacks: EngineCallbacks,
): EngineInstance;
// Fases: <"ready" | "playing" | ... | "gameover">
// extras emitidos: <key/label/value o "ninguno">
```

Constantes <portadas sin cambios desde `game.js` | iniciales y ajustables>:

| Constante | Valor   |
| --------- | ------- |
| Canvas    | <W>×<H> |
| <...>     | <...>   |

### Estructura de archivos

```
lib/
  data.ts                     # CAMBIA: GameEngine, engine en <id>, textos
  games/
    types.ts                  # NUEVO (paso 0) / sin cambios
    registry.ts               # NUEVO (paso 0) / CAMBIA: entrada <engine>
    <engine>/
      constants.ts            # NUEVO
      entities.ts             # NUEVO
      engine.ts               # NUEVO
components/
  games/
    engine-canvas.tsx         # NUEVO (paso 0) / sin cambios
  game-player.tsx             # CAMBIA solo en el paso 0
public/
  games/<engine>/             # NUEVO si hay assets
supabase/
  migrations/
    <version>_add_game_<slug>.sql   # NUEVO solo si hay entrada nueva
app/
  globals.css                 # CAMBIA solo si hay portada nueva
```

Convenciones:

- `lib/games/<engine>/*` no importa React ni declara estado a nivel de módulo.
- Listeners registrados dentro de `create<Nombre>Game` y retirados en `destroy()`.
- El motor ignora eventos con `target` en `input`, `textarea` o `select`.
- Con el motor en pausa o en `gameover` solo responde `P`/`Escape`.
- La pausa la controla React. Al reanudar, `dt = 0`. `dt` máximo 0.05 s.
- `onStats` solo se emite si algún valor cambió. `onGameOver` una vez por partida.
- Colores del canvas en `constants.ts` con los hex de las variables del vault.
- Puntuación final entera entre 0 y 10.000.000.

### Estados de UI

Sin estados nuevos. El modal "FIN DEL JUEGO" y el ranking usan los estados de SPEC 06.

---

## Plan de implementación

Antes del paso 1, leer en `node_modules/next/dist/docs/` la guía de Client Components y la de `ref` como prop en React 19 (ver `CLAUDE.md`). Aplicar `/frontend-design` en la revisión visual del canvas y del HUD.

0. <Solo si aplica.> Contrato común de motor y refactor de ROCAS (ver pasos en la spec). Verificación: `npx tsc --noEmit`, `npm run lint` y `npm run build` pasan; `/juegos/rocas/jugar` funciona igual que antes.
1. Crear `lib/games/<engine>/constants.ts` y `entities.ts`. Verificación: `npx tsc --noEmit` y `npm run lint` pasan.
2. Crear `lib/games/<engine>/engine.ts` con `create<Nombre>Game`: loop, fases, input, <mecánicas>, pantalla de inicio y callbacks. Verificación: `npx tsc --noEmit` pasa.
3. <Solo si hay entrada nueva.> Aplicar la migración `add_game_<slug>` con `apply_migration` y copiarla en `supabase/migrations/`. Verificación: `execute_sql` muestra `<id>` en `public.games`.
4. Actualizar `lib/data.ts` y `lib/games/registry.ts`. <Portada CSS si aplica.> Verificación: `npm run build` pasa y `/juegos/<id>` muestra la ficha.
5. Probar en `/juegos/<id>/jugar`: pantalla de inicio, controles, HUD, pausa, FIN, modal y guardado. Verificación: la fila aparece en `public.scores` con `execute_sql` y en `/salon?juego=<id>`.
6. Revisión final: `npm run lint`, `npx tsc --noEmit` y `npm run build` sin errores. Jugar una partida completa y recorrer los criterios. Abrir `/juegos/rocas/jugar` y un juego simulado para confirmar que no cambian.

---

## Criterios de aceptación

- [ ] `npm run lint`, `npx tsc --noEmit` y `npm run build` terminan sin errores.
- [ ] `/juegos/<id>/jugar` muestra un `<canvas width="<W>" height="<H>">` dentro de `.crt-screen`, escalado sin deformarse.
- [ ] Al cargar, el canvas muestra la pantalla de inicio con los controles. La partida no avanza antes de pulsar <tecla>.
- [ ] <Criterios de controles y mecánicas concretas del juego.>
- [ ] <Criterios de puntuación: cada acción suma los puntos de la tabla y el HUD React lo refleja en el momento.>
- [ ] El HUD React muestra puntuación, vidas y nivel reales<, y los extras>.
- [ ] PAUSA, `P` y `Escape` congelan el juego y muestran "EN PAUSA". Repetir la acción lo reanuda sin saltos.
- [ ] <Condición de fin> abre el modal "FIN DEL JUEGO" una sola vez con la puntuación real.
- [ ] FIN abre el mismo modal con la puntuación actual y detiene el juego.
- [ ] Escribir en el input del modal no afecta al juego, incluidas las teclas de control.
- [ ] GUARDAR PUNTUACIÓN inserta una fila en `public.scores` con `game_id = '<id>'`, el nombre y la puntuación correctos.
- [ ] La puntuación guardada aparece en `/salon?juego=<id>` y en `/juegos/<id>` al recargar.
- [ ] JUGAR DE NUEVO deja el HUD en el estado inicial y vuelve a la pantalla de inicio.
- [ ] Salir con SALIR o VOLVER AL VAULT no deja listeners ni `requestAnimationFrame` activos (en dev con Strict Mode tampoco hay dos loops).
- [ ] `/juegos/rocas/jugar` sigue funcionando igual y los juegos sin `engine` siguen con la arena simulada.
- [ ] `components/game-player.tsx` no contiene código específico de `<engine>`.
- [ ] `public.games` contiene todos los `id` de `GAMES` en `lib/data.ts`.
- [ ] `lib/games/<engine>/*` no importa React ni declara estado a nivel de módulo.
- [ ] La consola del navegador no muestra errores ni avisos de hidratación en `/juegos/<id>/jugar`.

---

## Decisiones tomadas y descartadas

- **Sí:** <hueco del catálogo elegido y por qué>.
- **Sí:** motor en TypeScript sin globals que cumple el contrato común. El reproductor no conoce el juego.
- **No:** iframe con los archivos originales. Sin comunicación con el HUD ni con el modal.
- **No:** ramas por juego en `game-player.tsx`.
- **No:** overlay `GAME OVER` en el canvas. El modal es el único aviso.
- **Sí:** puntuación en Supabase con `submitScore`, sin cambios en el leaderboard.
- <Decisiones del usuario sobre mecánicas, controles, HUD y assets.>

---

## Riesgos

| Riesgo                                                                               | Mitigación                                                                         |
| ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| Flechas y Espacio hacen scroll de la página                                          | Fuera de alcance. Si molesta, spec corta con `preventDefault` solo en esas teclas. |
| Espacio reactiva el botón PAUSA o FIN con foco                                       | Los botones hacen `blur()` tras el clic (ya existe).                               |
| Strict Mode monta el efecto dos veces                                                | `destroy()` cancela el loop y quita listeners. Está en los criterios.              |
| `onStats` en cada frame provoca 60 renders por segundo                               | Solo se emite cuando algún valor cambia.                                           |
| `onGameOver` dos veces (FIN y fin real en el mismo frame)                            | El motor marca la partida como terminada y emite una sola vez.                     |
| `lib/data.ts` y `public.games` se desincronizan                                      | Migración por juego nuevo y criterio que compara ids.                              |
| <Riesgos propios del juego: rendimiento, assets que no cargan, puntuación muy alta.> | <...>                                                                              |

---

## Qué **no** está en esta spec

- Controles táctiles y móvil jugable.
- <Mecánicas fuera de alcance.>
- Auth, antitrampas, `best` y `plays` reales.
- Tests automatizados.

Cada uno, si se aborda, va en su propia spec.
