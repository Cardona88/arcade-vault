---
name: new-game
description: Diseña la spec de un juego jugable nuevo para Arcade Vault (port desde references/started-games/ o desde cero), integrado con el reproductor, el HUD y el leaderboard de Supabase. Genera specs/NN-juego-<slug>.md en Borrador; se implementa después con /spec-impl.
disable-model-invocation: true
argument-hint: "<carpeta de references/started-games/ o descripción del juego>"
allowed-tools: Read, Glob, Grep, Write, AskUserQuestion, Bash(ls:*), Bash(cat:*), Bash(date:*), Bash(grep:*)
---

# /new-game — Spec de un juego nuevo para Arcade Vault

## Contexto de la sesión

Fecha de hoy (úsala en la cabecera de la spec, nunca la inventes):
!`date +%F`

Specs que ya existen:
!`ls specs/ 2>/dev/null || echo "No existe la carpeta specs/"`

Juegos de referencia disponibles:
!`ls references/started-games/ 2>/dev/null || echo "No hay juegos de referencia"`

Motores ya portados:
!`ls lib/games/ 2>/dev/null || echo "No existe lib/games/"`

Catálogo actual (ids y motores en `lib/data.ts`):
!`grep -n 'id:\|engine:\|cat:\|cover:' lib/data.ts 2>/dev/null`

Migraciones de Supabase:
!`ls supabase/migrations/ 2>/dev/null || echo "No hay migraciones"`

---

Esta skill produce **una spec**, no código. La spec sigue el patrón de `specs/05-juego-asteroides-rocas.md` (motor real en el reproductor) y `specs/06-leaderboard-tabla-juegos.md` (puntuaciones en Supabase). Cuando la spec está escrita, la skill se detiene. El usuario la revisa, cambia el estado a Aprobado y ejecuta `/spec-impl NN`.

Lee antes de empezar:

- `.claude/skills/spec/template.md`: plantilla base de la skill `/spec`. Define la forma de toda spec del proyecto: cabecera, secciones obligatorias y opcionales, y reglas globales del documento. Es la fuente de verdad de la forma.
- `template.md` (en el mismo directorio que este archivo): contenido específico de un juego de Arcade Vault, ya colocado en las secciones de la plantilla base.
- `engine-contract.md` (en el mismo directorio que este archivo): contrato común de motor, paso 0 de refactor y checklist de integración.

Si `.claude/skills/spec/template.md` no existe, avisa al usuario de que falta la skill `/spec` (`npx skills@latest add Klerith/fernando-skills`) y continúa solo con `template.md`.

Si las dos plantillas no coinciden en la forma (cabecera, orden o nombre de secciones, reglas del documento), manda la plantilla de `/spec`. Adapta el contenido de `template.md` a esa forma. Las etiquetas van en español (`Estado`, `Depende de`, `Fecha`, `Objetivo`, `Borrador`), como en las specs existentes.

Si necesitas el detalle de una decisión ya tomada, lee las specs 05 y 06. No repitas debates que esas specs ya cerraron.

## Argumento recibido

`$ARGUMENTS`

---

## Fase 1 — Identificar el origen del juego

1. Si `$ARGUMENTS` está vacío, pregunta qué juego se quiere crear. Ofrece las carpetas de `references/started-games/` que aún no tienen motor portado y la opción "juego desde cero". Espera la respuesta.
2. Si `$ARGUMENTS` coincide con una carpeta de `references/started-games/` (nombre completo `03-tetris`, solo número `03` o solo slug `tetris`), el juego es un **port**:
   - Lee `README.md`, `CLAUDE.md`, `game.js`, `index.html`, `style.css` y cualquier archivo extra (`levels.js`, `assets/`, sonidos). Ignora `.github/`, `.agents/`, `.Claude/` y `skills-lock.json` de la referencia.
   - Si la referencia tiene `specs/`, léelas: describen mecánicas que el código puede no dejar claras.
   - Extrae: constantes (dimensiones, física, velocidades, puntos), entidades, fases del juego, controles, cálculo de la puntuación, vidas, niveles, condición de fin, assets (imágenes, sprites, sonidos), variables globales y listeners que hay que eliminar.
3. Si no coincide con ninguna carpeta, el juego es **desde cero**. Pide lo mínimo para escribir la spec: mecánica principal, controles, cómo se puntúa, vidas y niveles, condición de fin y referencia visual.

## Fase 2 — Comprobar el contrato común de motor

Comprueba si existen `lib/games/types.ts` y `lib/games/registry.ts`.

- Si **no** existen, la spec incluye el **paso 0 de refactor** de `engine-contract.md`. Ese paso generaliza ROCAS antes de añadir el juego nuevo.
- Si existen, léelos. La spec usa el contrato tal como está. Si el juego necesita algo que el contrato no cubre, la spec propone el cambio mínimo al contrato y lo justifica en "Decisiones".

## Fase 3 — Preguntas al usuario

Usa `AskUserQuestion`. Haz solo las preguntas cuya respuesta cambie la spec. Máximo 4 por llamada. Marca tu recomendación como primera opción con "(Recomendado)".

Preguntas obligatorias:

- **Hueco en el catálogo.** Opciones:
  - Reusar una entrada existente de `GAMES` sin `engine`. Sugiere la que encaje por categoría y portada (por ejemplo, un Tetris encaja con `caida`, un Arkanoid con `bloque-buster`). No necesita migración porque el id ya está en `public.games`.
  - Entrada nueva en `GAMES`. Necesita id (slug), título, categoría, color, portada CSS y una migración que inserte el id en `public.games`.
- **Alcance de mecánicas.** Qué partes del original se portan y cuáles quedan fuera (sonido, niveles extra, power-ups, modos).

Preguntas según el caso:

- Stats extra en el HUD React además de puntuación, vidas y nivel (por ejemplo, líneas en un Tetris).
- Juegos sin vidas: qué muestra el HUD en "Vidas" (por ejemplo, `—`).
- Controles: ratón, teclas alternativas, teclas del original que chocan con `P`/`Escape`.
- Assets: sprites o sonidos de la referencia que se copian a `public/games/<engine>/`.
- Puntuación que pueda superar 10.000.000: cómo se limita.

Si una respuesta deja algo ambiguo, vuelve a preguntar antes de escribir.

## Fase 4 — Escribir la spec

1. Calcula `NN`: siguiente número a la spec más alta de `specs/`, con dos dígitos.
2. Nombre del archivo: `specs/NN-juego-<slug>.md`. `<slug>` describe el juego y el hueco, por ejemplo `07-juego-tetris-caida.md`.
3. Rellena `template.md` entero, en español, con la forma de la plantilla de `/spec`. Cabecera con `Estado: Borrador`, la fecha de hoy y `Depende de: SPEC 05, SPEC 06` (añade la spec que introdujo el contrato común si ya existe).
4. Copia en la spec los tipos del contrato de `engine-contract.md` que el juego usa. La spec debe poder implementarse sin leer esta skill.
5. Escribe en la tabla de constantes los valores exactos de la referencia. No inventes valores. Si es un juego desde cero, marca los valores como iniciales y ajustables.
6. Antes de escribir, revisa la spec contra las reglas globales de la plantilla de `/spec`:
   - El objetivo cabe en una frase.
   - Hay una idea por frase.
   - Los nombres son concretos: rutas, claves y strings exactos.
   - No hay TODOs. Una decisión pendiente se anota con su motivo.
   - No hay código ejecutable largo, solo fragmentos cortos de tipos y estructuras.
   - Cada paso del plan deja el sistema funcionando y se puede commitear solo.
   - Cada criterio de aceptación se verifica con sí o no.
7. Escribe la spec con `Write`.
8. Muestra al usuario un resumen corto: archivo creado, hueco del catálogo, si incluye paso 0 y si incluye migración. Termina con: "Revisa la spec, cambia el estado a Aprobado y ejecuta `/spec-impl NN`."

**No escribas código. No apliques migraciones. No toques archivos fuera de `specs/`.**

---

## Reglas fijas para todos los juegos

La spec siempre incluye estas reglas. Vienen de SPEC 05 y SPEC 06.

### Motor

- El motor vive en `lib/games/<engine>/` con `constants.ts`, `entities.ts` (si hay entidades) y `engine.ts`.
- El motor no importa React y no declara estado a nivel de módulo. Todo el estado vive en la instancia que devuelve `create`.
- El motor registra `keydown`/`keyup` (y ratón si hace falta) en `window` o en el canvas dentro de `create`, y los quita en `destroy()`.
- El motor ignora eventos cuyo `target` es `input`, `textarea` o `select`.
- `dt` máximo de 0.05 s. Al reanudar, el siguiente frame usa `dt = 0`.
- Pantalla de inicio dibujada en el canvas con título, controles y "PULSA ESPACIO PARA EMPEZAR" (u otra tecla si Espacio es un control del juego).
- `P` y `Escape` llaman a `onPauseRequest`. La fuente de verdad de la pausa es React.
- Con el motor en pausa o en `gameover` solo responde la tecla de pausa.
- No hay overlay `GAME OVER` en el canvas. El modal "FIN DEL JUEGO" es el único aviso.
- `onGameOver` se llama una sola vez por partida, también si FIN y la muerte coinciden en el mismo frame.
- `onStats` solo se llama cuando algún valor cambia.
- Canvas con resolución interna fija, escalado por CSS a `.crt-screen` (4:3). Si el original no es 4:3, la spec decide cómo encaja (letterbox o cambio de resolución) y lo justifica.
- Colores del canvas en `constants.ts` con los hex de `--cyan`, `--magenta`, `--yellow`, `--green` e `--ink`.
- Assets en `public/games/<engine>/`, cargados dentro de `create`. La pantalla de inicio espera a que carguen.

### Integración con la plataforma

- `GameEngine` en `lib/data.ts` añade el valor del motor nuevo. La entrada del catálogo lleva `engine: "<engine>"`.
- `lib/games/registry.ts` añade la entrada del motor.
- `components/game-player.tsx` no gana ramas por juego. Todo pasa por el contrato común.
- Juegos sin `engine` siguen con la arena simulada sin cambios.

### Leaderboard

- No cambian `submitScore` (`app/juegos/[id]/jugar/actions.ts`), `lib/leaderboard.ts`, `components/leaderboard-table.tsx`, `/salon` ni la ficha. Funcionan por `gameId`.
- La puntuación final es un entero entre 0 y 10.000.000 (CHECK de `public.scores` y validación de `submitScore`).
- **Entrada nueva en `GAMES`:** migración `add_game_<slug>` con `insert into public.games (id, title) values (...)`. Se aplica con la herramienta MCP `apply_migration` y se copia en `supabase/migrations/<version>_add_game_<slug>.sql`, con la `<version>` de `list_migrations`. Se añade la clase `cover-<slug>` en `app/globals.css`.
- **Hueco reusado:** sin migración. Se actualizan `short` y `long` si no describen el juego real. `best` y `plays` siguen mock.

### Fuera de alcance por defecto

Controles táctiles y móvil jugable, Supabase Auth, antitrampas, rate limiting, `best` y `plays` reales, catálogo en la base de datos, tests automatizados. Solo entran si el usuario lo pide de forma explícita.

### Plan de implementación

El plan de la spec empieza siempre con: leer en `node_modules/next/dist/docs/` las guías de Client Components y `ref` como prop (ver `CLAUDE.md`), y aplicar `/frontend-design` en la revisión visual del canvas y del HUD.
