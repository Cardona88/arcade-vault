# CLAUDE.md

Este archivo proporciona orientación a Claude Code (claude.ai/code) al trabajar con el código de este repositorio.

## Proyecto

Arcade Vault: plataforma de juegos en línea donde los usuarios juegan y compiten por la mayor puntuación. Estética retro arcade/neón. Ver `README.md`.

Estado actual:

- Pantallas: home (`/`), biblioteca (`/biblioteca`), detalle de juego (`/juegos/[id]`), reproductor (`/juegos/[id]/jugar`), salón de la fama (`/salon`, con pestañas `?juego=`), acceso (`/acceso`) y acerca de (`/acerca-de`, con formulario de contacto).
- 4 juegos jugables con motor real en canvas: ROCAS (asteroids), CAÍDA (tetris), BLOQUE BUSTER (arkanoid) y SERPENTINA (snake). El resto del catálogo usa una "arena simulada". El detalle de cada juego (slug, motor, spec, código, assets y estado en la base de datos) está en `references/implemented-games.md`; actualízalo al añadir o implementar un juego.
- Leaderboard real en Supabase: al terminar una partida se guarda la puntuación y se muestra el top 10 por juego.
- La sesión de usuario es simulada (`components/session-provider.tsx`, guarda el usuario en `localStorage` con la clave `av_user`). Todavía no hay Supabase Auth.

## Comandos

- `npm run dev` — servidor de desarrollo (http://localhost:3000)
- `npm run build` — build de producción
- `npm run start` — sirve el build de producción
- `npm run lint` — ESLint (configuración flat en `eslint.config.mjs`, con `eslint-config-prettier` al final)
- Verificación de tipos: `npx tsc --noEmit`
- Formato: Prettier (`.prettierrc.json`, `printWidth: 100`)

No hay ningún test runner configurado. La verificación visual se hace con el navegador (capturas en `.playwright-screenshots/`, ignoradas por git).

## Flujo de trabajo: desarrollo guiado por specs

Toda funcionalidad grande empieza con una spec en `specs/NN-slug.md` (numeradas, actualmente 01–09).

- `/spec <descripción>` — diseña una spec nueva en estado Borrador (skill en `.agents/skills/spec/`, enlazada desde `.claude/skills/spec`).
- `/spec-impl <NN-spec>` — implementa una spec **Aprobada**: crea la rama `spec-NN-slug` (automático según `specs/.spec-config.yml`) y avanza paso a paso. Al terminar, la spec se marca como `Implementado` y la rama se fusiona a `main`.
- `/spec-impl-game <NN-spec>` — skill propia (`.claude/skills/spec-impl-game/`) para specs de juegos: sigue el mismo flujo que `/spec-impl` (inyecta su `SKILL.md`) y, al terminar el último paso, lanza en secuencia el subagente `skin-designer` y después `mobile-porter`. No hace commits ni merges.
- `/new-game <carpeta de references/started-games/ o descripción>` — skill propia (`.claude/skills/new-game/`) que genera la spec de un juego nuevo integrado con el reproductor, el HUD y el leaderboard. Usa `template.md` y `engine-contract.md` de esa carpeta. Se implementa después con `/spec-impl`.
- Las skills `spec` y `spec-impl` vienen de `Klerith/fernando-skills` (`skills-lock.json`); se instalan con `npx skills@latest add Klerith/fernando-skills`.
- Commits en formato Conventional Commits (`feat(snake): …`, `fix(player): …`, `docs(spec): …`).

## Skills

- Usa siempre `/frontend-design` para diseñar la interfaz de usuario.
- Para juegos nuevos, usa `/new-game` en lugar de `/spec`.
- Para implementar specs de juegos, usa `/spec-impl-game` en lugar de `/spec-impl`.
- Para explorar juegos a partir de un tema, usa el subagente `game-jam` (`.claude/agents/game-jam.md`): diseña un juego y lo divide en 3 specs encadenadas en `specs/game-jam/<game-id>/` (`01-nucleo.md`, `02-contenido.md`, `03-pulido.md`, completas en formato SPEC 07–09, más `pitch.md`), en Borrador y para revisión. Se mueven en orden a `specs/NN-…` antes de `/spec-impl`.
- Para decidir qué juego añadir, usa antes el subagente `game-planner` (`.claude/agents/game-planner.md`). Tiene memoria de proyecto en `.claude/agent-memory/game-planner/` (registro de sugerencias y decisiones, versionado con git).
- Para revisar el sitio en móvil, usa el subagente `mobile-porter` (`.claude/agents/mobile-porter.md`): audita la web móvil (360–430 px, vertical y horizontal) y la experiencia de juego táctil según el contrato de la SPEC 13, y diseña lo que falte en una spec en Borrador (`specs/NN-movil-…`) para `/spec-impl`. Memoria de proyecto en `.claude/agent-memory/mobile-porter/` (estado y registro de hallazgos).
- Para las skins de los juegos, usa el subagente `skin-designer` (`.claude/agents/skin-designer.md`): audita que cada juego con motor tenga las skins `clasico` (por defecto), `neon` y `retro`, comprueba su contraste sobre el tema oscuro y diseña las que falten en una spec en Borrador (`specs/NN-skins-…`) para `/spec-impl`. Memoria de proyecto en `.claude/agent-memory/skin-designer/` (decisiones y registro de paletas por juego).
- Para revisar el rendimiento de un juego, usa el subagente `game-performance-booster` (`.claude/agents/game-performance-booster.md`): recibe el ID (slug) de un juego con motor, lo audita contra los puntos calientes que resolvió la SPEC 17 (`shadowBlur`/`ctx.filter` por frame, fondos y textos redibujados, asignaciones en el bucle, `emitStats`, CSS que repinta, medidor `?perf=1`) y diseña los arreglos que falten en una spec en Borrador (`specs/NN-rendimiento-…`) para `/spec-impl`. Memoria de proyecto en `.claude/agent-memory/game-performance-booster/` (lecciones y registro de auditorías por juego).

## Hooks y MCP

- `.claude/settings.json` define un hook `PostToolUse` (Write/Edit/MultiEdit) que ejecuta `.claude/hooks/format-lint.sh`: formatea con Prettier y aplica `eslint --fix` a cada archivo editado (excepto `node_modules/`, `.next/` y `references/`). Si quedan errores de ESLint, el hook los devuelve y hay que corregirlos.
- `.mcp.json` configura el servidor MCP de Supabase del proyecto (consultar tablas, migraciones, logs, generar tipos).

## Arquitectura

### Datos

- `lib/data.ts` — catálogo de juegos (`GAMES`), categorías (`CATS`) y tipos (`Game`, `GameEngine`, `ScoreRow`, `SessionUser`). `Game.engine` ausente = arena simulada. Los `id` son los slugs de la URL y deben coincidir con la tabla `games` de Supabase.
- `lib/home-data.ts` — contenido estático de la home.

### Supabase

- `lib/supabase/env.ts` valida `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- `lib/supabase/server.ts` (`createClient` async, con cookies; uno nuevo por petición) y `lib/supabase/client.ts` (navegador). Ambos tipados con `Database`.
- `lib/supabase/database.types.ts` — tipos generados. Regenerarlos tras cada migración (MCP de Supabase `generate_typescript_types`).
- `supabase/migrations/` — tablas `games` y `scores`, vista `leaderboard` (mejor marca por jugador y juego, `security_invoker`), RLS con lectura pública e insert público en `scores`. Restricciones: nombre `^[A-Z0-9_]{1,10}$`, score entre 0 y 10 000 000.
- `lib/leaderboard.ts` — `getLeaderboard(gameId, limit)` (solo servidor; llama a `connection()` fuera del `try`). Devuelve `{ ok: true, rows } | { ok: false }`.
- `app/juegos/[id]/jugar/actions.ts` — Server Action `submitScore`, valida la entrada (no confía en el cliente) y devuelve `saved | invalid | error`.
- `app/api/health/supabase/route.ts` — `GET /api/health/supabase` para comprobar la conexión.

### Motores de juego

- `lib/games/types.ts` — contrato común: `EngineDefinition` (`create`, `width`, `height`, `label`, `hasLives`), `EngineInstance` (`setPaused`, `end`, `reset`, `destroy`) y `EngineCallbacks` (`onStats`, `onGameOver`, `onPauseRequest`).
- `lib/games/registry.ts` — `ENGINES: Record<GameEngine, EngineDefinition>`; añadir un valor a `GameEngine` obliga a registrar su motor.
- `lib/games/<juego>/` — cada motor en TypeScript puro sobre canvas (sin React): `constants.ts`, `entities.ts`, `engine.ts` y, si aplica, `levels.ts` / `sprites.ts`. Resolución interna 800×600.
- `components/games/engine-canvas.tsx` monta el motor una sola vez y le pasa callbacks vía refs. `components/game-player.tsx` es el reproductor: HUD en React, pausa, game over y envío de la puntuación. Solo conoce el contrato, nunca un juego concreto.
- Medidor de rendimiento (SPEC 17): con `?perf=1` en `/juegos/<id>/jugar` (también en producción) el reproductor crea el motor con `EngineOptions.perf` y muestra `components/games/perf-overlay.tsx` (FPS, media, p95, máximo y frames largos de `update`+`draw`, cada 500 ms). `lib/games/frame-meter.ts` (`createFrameMeter`) usa una ventana de 120 frames sobre `Float64Array`, sin asignaciones por frame. Sin el parámetro no se crea el medidor y `getPerf()` devuelve `null`. Patrón del bucle en todos los motores: `meter?.frame(ts)` al inicio del callback de rAF, `meter?.begin()` antes de `update()`, `meter?.end()` después de `draw()`, y `meter?.reset()` en `setPaused` y `reset()`.
- CHISPA dibuja desde cachés prerrenderizadas (`lib/games/chispa/sprites.ts`: fondo, vehículos, nodos, chispa viva, pantalla de inicio y CTA), regeneradas en `setSkin` y `setInputMode`. Nada de `shadowBlur` por frame salvo en las animaciones de muerte.
- Assets de los juegos en `public/games/<juego>/` (sprites y sonidos).
- Para añadir un juego: nuevo valor en `GameEngine`, carpeta en `lib/games/`, entrada en `ENGINES`, `engine` en el juego de `lib/data.ts` (y fila en `games` si el id es nuevo).

### Otros

- `app/acerca-de/actions.ts` — Server Action `sendContactMessage` que envía el formulario de contacto con Resend (incluye honeypot `website`).
- `components/` — componentes por pantalla (`home/`, `about/`, `games/`) y compartidos (`nav`, `game-card`, `leaderboard-table`, etc.).
- `references/` — material de referencia, **no es código del producto** (excluido de ESLint y del hook): prototipos de diseño en `references/templates/`, juegos originales en JS en `references/started-games/` , assets fuente en `references/source-assets/` e inventario de juegos en `references/implemented-games.md`.

## Variables de entorno

Copiar `.env.template` a `.env.local` (ignorado por git):

- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — públicas. Nunca usar la secret key ni la `service_role`.
- `RESEND_API_KEY`, `CONTACT_TO_EMAIL`, `CONTACT_FROM_EMAIL` — solo servidor, sin prefijo `NEXT_PUBLIC_`.

## Stack y convenciones

- Next.js 16.4.5 (App Router, directorio `app/`), React 19.3, TypeScript en modo strict, Tailwind CSS v4 (procesado con `@tailwindcss/turbopack`).
- **Next.js tiene cambios incompatibles respecto a lo que suele conocerse por entrenamiento.** Antes de escribir código, lee la guía relevante en `node_modules/next/dist/docs/` (`01-app`, `03-architecture`, etc.). Presta atención a los avisos de deprecación. `AGENTS.md` repite esto y `next dev` lo vuelve a añadir.
- `next.config.ts` activa `cacheComponents` y `partialPrefetching`: los datos por petición deben ir dentro de `<Suspense>` o tras `connection()`; leer `params`/`searchParams` dentro de `Suspense`.
- `experimental.agentFeedback` está activo: `next dev` reescribe `AGENTS.md`. Commitear `AGENTS.md` cuando cambie.
- Alias de rutas: `@/*` apunta a la raíz del repositorio.
- Layouts y páginas usan los tipos globales `LayoutProps<"/">` / `PageProps<"…">` (sin importar) en lugar de tipos de props escritos a mano.
- Fuentes mediante `next/font/google`: Press Start 2P (`--font-press-start`), JetBrains Mono (`--font-jetbrains`) y Courier Prime (`--font-courier`), expuestas en el tema como `--pixel` y `--mono`.
- Tema único oscuro (no hay modo claro): tokens en `:root` de `app/globals.css` (`--bg`, `--ink`, `--cyan`, `--magenta`, `--yellow`, `--green`, `--line`…) y mapeados a Tailwind con `@theme inline`. Las clases propias usan el prefijo `av-`.
- Server Actions devuelven uniones discriminadas por `status` y registran errores con `console.error("[área] …")`.
- La interfaz, la documentación, las specs y el README están en español.
