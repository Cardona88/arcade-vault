# CLAUDE.md

Este archivo proporciona orientación a Claude Code (claude.ai/code) al trabajar con el código de este repositorio.

## Proyecto

Arcade Vault: plataforma de juegos en línea donde los usuarios juegan y compiten por la mayor puntuación. Estética retro arcade/neón. Ver `README.md`.

Estado actual:

- Pantallas: home (`/`), biblioteca (`/biblioteca`), detalle de juego (`/juegos/[id]`), reproductor (`/juegos/[id]/jugar`), salón de la fama (`/salon`, con pestañas `?juego=`), acceso (`/acceso`, con `/acceso/nueva-clave` para cambiar la contraseña) y acerca de (`/acerca-de`, con formulario de contacto).
- 5 juegos jugables con motor real en canvas: ROCAS (asteroids), CAÍDA (tetris), BLOQUE BUSTER (arkanoid), SERPENTINA (snake) y CHISPA (chispa, juego original de la game jam). Todos tienen skins (`clasico`, `neon`, `retro`) y mando táctil en móvil. El resto del catálogo usa una "arena simulada". El detalle de cada juego (slug, motor, spec, código, assets y estado en la base de datos) está en `references/implemented-games.md`; actualízalo al añadir o implementar un juego.
- Leaderboard real en Supabase: al terminar una partida se guarda la puntuación y se muestra el top 10 por juego.
- Sesión real con Supabase Auth (SPEC 18): email y contraseña o OAuth con Google y GitHub, confirmación de correo obligatoria, recuperación de contraseña y alias único en `public.profiles`. El invitado sigue pudiendo jugar y guardar con un nombre libre que no sea el alias de un registrado.

## Comandos

- `npm run dev` — servidor de desarrollo (http://localhost:3000)
- `npm run build` — build de producción
- `npm run start` — sirve el build de producción
- `npm run lint` — ESLint (configuración flat en `eslint.config.mjs`, con `eslint-config-prettier` al final)
- Verificación de tipos: `npx tsc --noEmit`
- Formato: Prettier (`.prettierrc.json`, `printWidth: 100`)

No hay ningún test runner configurado. La verificación visual se hace con el navegador (capturas en `.playwright-screenshots/`, ignoradas por git).

## Flujo de trabajo: desarrollo guiado por specs

Toda funcionalidad grande empieza con una spec en `specs/NN-slug.md` (numeradas, actualmente 01–18). Las specs de la game jam viven en `specs/game-jam/<game-id>/` hasta moverse a `specs/NN-…`.

- `/spec <descripción>` — diseña una spec nueva en estado Borrador (skill en `.agents/skills/spec/`, enlazada desde `.claude/skills/spec`).
- `/spec-impl <NN-spec>` — implementa una spec **Aprobada**: crea la rama `spec-NN-slug` (automático según `specs/.spec-config.yml`) y avanza paso a paso. Al terminar, la spec se marca como `Implementado` y la rama se fusiona a `main`.
- `/spec-impl-game <NN-spec>` — skill propia (`.claude/skills/spec-impl-game/`) para specs de juegos: sigue el mismo flujo que `/spec-impl` (inyecta su `SKILL.md`) y, al terminar el último paso, lanza en secuencia el subagente `skin-designer` y después `mobile-porter`. No hace commits ni merges.
- `/new-game <carpeta de references/started-games/ o descripción>` — skill propia (`.claude/skills/new-game/`) que genera la spec de un juego nuevo integrado con el reproductor, el HUD y el leaderboard. Usa `template.md` y `engine-contract.md` de esa carpeta. Se implementa después con `/spec-impl-game`.
- Las skills `spec` y `spec-impl` vienen de `Klerith/fernando-skills` (`skills-lock.json`); se instalan con `npx skills@latest add Klerith/fernando-skills`.
- Commits en formato Conventional Commits (`feat(snake): …`, `fix(player): …`, `docs(spec): …`).

## Skills

- Usa siempre `/frontend-design` para diseñar la interfaz de usuario.
- Para juegos nuevos, usa `/new-game` en lugar de `/spec`.
- Para implementar specs de juegos, usa `/spec-impl-game` en lugar de `/spec-impl`.

## Subagentes

Definiciones en `.claude/agents/<nombre>.md` (léelas para el detalle). Los que tienen memoria de proyecto la guardan en `.claude/agent-memory/<nombre>/` (versionada con git). Las specs que generan quedan en Borrador.

- `game-planner` — propone y prioriza qué juego añadir al catálogo. Úsalo antes de `/new-game`. Con memoria.
- `game-jam` — a partir de un tema, diseña un juego original en 3 specs encadenadas + `pitch.md` en `specs/game-jam/<game-id>/`.
- `skin-designer` — audita las skins `clasico`/`neon`/`retro` de cada motor y diseña las que falten (`specs/NN-skins-…`). Con memoria.
- `mobile-porter` — audita la web móvil y el juego táctil (contrato de la SPEC 13) y diseña lo que falte (`specs/NN-movil-…`). Con memoria.
- `game-performance-booster` — recibe el slug de un juego y audita su rendimiento contra la SPEC 17 (`specs/NN-rendimiento-…`). Con memoria.

## Hooks y MCP

- `.claude/settings.json` define un hook `PostToolUse` (Write/Edit/MultiEdit) que ejecuta `.claude/hooks/format-lint.sh`: formatea con Prettier y aplica `eslint --fix` a cada archivo editado (excepto `node_modules/`, `.next/` y `references/`). Si quedan errores de ESLint, el hook los devuelve y hay que corregirlos.
- `.mcp.json` configura el servidor MCP de Supabase del proyecto (consultar tablas, migraciones, logs, generar tipos).

## Arquitectura

### Datos

- `lib/data.ts` — catálogo de juegos (`GAMES`), categorías (`CATS`) y tipos (`Game`, `GameEngine`, `ScoreRow`, `SessionUser`). `Game.engine` ausente = arena simulada. Los `id` son los slugs de la URL y deben coincidir con la tabla `games` de Supabase.
- `lib/home-data.ts` — contenido estático de la home.

### Supabase

**Regla: todo cambio en la base de datos de desarrollo se hace con una migración.** Así se puede repetir después en producción.

- Cualquier cambio de esquema o de datos de referencia (tablas, columnas, índices, restricciones, RLS y políticas, funciones, triggers, vistas, grants, filas de `games`) se escribe como migración. Nunca con `execute_sql` ni a mano en el dashboard. `execute_sql` queda solo para consultas de lectura y comprobaciones.
- Flujo: (1) crear `supabase/migrations/<timestamp>_<nombre>.sql` en el repo; (2) aplicarla en dev con el MCP `apply_migration` usando el mismo nombre y el mismo SQL; (3) comprobar con `list_migrations` que la versión de dev coincide con el archivo (si no, renombrar el archivo a la versión que asignó Supabase); (4) regenerar `lib/supabase/database.types.ts`; (5) crear `supabase/prod/NNN_<nombre>.sql` (mismo SQL en `begin; … commit;` + `insert` de la versión en `supabase_migrations.schema_migrations`) y actualizar `verificacion.sql` y `docs/produccion-supabase.md` si hace falta; (6) revisar `get_advisors` (security y performance).
- Las migraciones ya aplicadas no se editan: cualquier corrección va en una migración nueva.
- Si algo se cambió en dev sin migración, se recoge enseguida en una migración para que el repo y dev no diverjan.

- `lib/supabase/env.ts` valida `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- `lib/supabase/server.ts` (`createClient` async, con cookies; uno nuevo por petición) y `lib/supabase/client.ts` (navegador). Ambos tipados con `Database`.
- `lib/supabase/database.types.ts` — tipos generados. Regenerarlos tras cada migración (MCP de Supabase `generate_typescript_types`).
- `supabase/migrations/` — tablas `games`, `scores` y `profiles`, vista `leaderboard` (mejor marca por `player_name` y juego, `security_invoker`). Restricciones: nombre y alias `^[A-Z0-9_]{1,10}$`, score entre 0 y 10 000 000.
  - `profiles` (`id` → `auth.users`, `alias` único): lectura pública, sin políticas de escritura. La crea el trigger `security definer` `handle_new_user` al registrarse. Con email usa `raw_user_meta_data.alias` y, si el alias falla, Supabase rechaza el registro. Con OAuth (sin `alias`) genera uno único a partir de `user_name`, `preferred_username`, `name`/`full_name` o el email, con sufijo numérico si está ocupado.
  - `scores.user_id` (nullable, `on delete set null`). Insert en `scores`: `anon` solo con `user_id` nulo y un nombre que no sea un alias de `profiles`; `authenticated` solo con `user_id = auth.uid()` y su propio alias.
- Producción: Claude no tiene acceso (el MCP apunta solo a dev). Las migraciones se pasan a mano con los scripts de `supabase/prod/` en el SQL Editor; guía y checklist de Auth/OAuth en `docs/produccion-supabase.md`. Cada migración nueva necesita su `supabase/prod/NNN_….sql`.
- `lib/leaderboard.ts` — `getLeaderboard(gameId, limit)` (solo servidor; llama a `connection()` fuera del `try`). Devuelve `{ ok: true, rows } | { ok: false }`.
- `app/juegos/[id]/jugar/actions.ts` — Server Action `submitScore`, valida la entrada (no confía en el cliente) y devuelve `saved | invalid | name_taken | error`. Con sesión, alias y `user_id` salen de `getUser()` + `profiles` e ignora el `name` del cliente.
- `app/api/health/supabase/route.ts` — `GET /api/health/supabase` para comprobar la conexión.

### Autenticación (SPEC 18)

- `proxy.ts` (raíz) — refresca la cookie de sesión de Supabase en cada petición con `getUser()`. No protege rutas. El `matcher` excluye `_next/static`, `_next/image`, imágenes y `public/games/`.
- `app/acceso/actions.ts` — Server Actions `signIn`, `signUp` (comprueba el alias antes y lo pasa en `options.data`), `signOut`, `requestPasswordReset` (responde siempre `check_email`) y `updatePassword`. Devuelven `AuthActionState`. `signInWithProvider(formData)` inicia OAuth con `google` o `github` y redirige al proveedor (el `code_verifier` de PKCE queda en cookie).
- `app/auth/confirm/route.ts` — verifica los enlaces de los correos con `token_hash` + `verifyOtp` y redirige a `next` (solo rutas relativas, sin `//`) o a `/acceso?error=enlace`.
- `app/auth/callback/route.ts` — vuelta de OAuth: `exchangeCodeForSession(code)` y redirige a `next` o a `/acceso?error=oauth`. `lib/auth/safe-next.ts` (`safeNext`) filtra `next` en los dos Route Handlers.
- `components/auth-form.tsx` — vistas iniciar sesión, crear cuenta y recuperar contraseña con `useActionState`, más botones GOOGLE y GITHUB. `components/new-password-form.tsx` — formulario de `/acceso/nueva-clave` (sin sesión de recuperación muestra «ENLACE CADUCADO»).
- `components/session-provider.tsx` — carga el usuario en el cliente al montar (`getUser()` + alias de `profiles`) y escucha `onAuthStateChange`. Expone `user`, `refresh()` y `signOut()`. No se lee la sesión en `app/layout.tsx` para no hacer dinámicas todas las páginas con `cacheComponents`. Borra la clave antigua `av_user` de `localStorage`.
- Configuración manual en el dashboard de Supabase (Site URL, Redirect URLs, «Confirm email», contraseña mínima 8, plantillas con `token_hash`, proveedores Google y GitHub): ver la sección correspondiente de `specs/18-autenticacion-supabase.md`.

### Motores de juego

- `lib/games/types.ts` — contrato común: `EngineDefinition` (`create`, `width`, `height`, `label`, `hasLives`, `supportsSkins`, `touchControls?`), `EngineInstance` (`setPaused`, `end`, `reset`, `destroy` y opcionales `setSkin`, `input`, `setInputMode`, `getPerf`), `EngineCallbacks` (`onStats`, `onGameOver`, `onPauseRequest`) y `EngineOptions` (`skin`, `inputMode`, `perf?`).
- Skins: `lib/games/skins.ts` (`SkinId` = `clasico` | `neon` | `retro`, por defecto `clasico`; se guarda por juego en `localStorage` con la clave `av_skin_<id>`). `lib/games/crt-layer.ts` prerrenderiza scanlines y viñeta para las skins que las usan.
- Controles táctiles (SPEC 13): `components/games/touch-pad.tsx` (cruceta y botones según `touchControls`, con autorrepetición) y `components/games/use-input-mode.ts` (`keyboard` | `touch` por `(pointer: coarse)`).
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
