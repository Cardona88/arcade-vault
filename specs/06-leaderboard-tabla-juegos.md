# SPEC 06 — Leaderboard real y tabla de juegos en Supabase

> **Estado:** Implementado
> **Depende de:** SPEC 01, SPEC 04, SPEC 05
> **Fecha:** 2026-11-21
> **Objetivo:** Crear las tablas `games` y `scores` en Supabase para guardar las puntuaciones del modal "FIN DEL JUEGO" con una Server Action y mostrar el top 10 real por juego en `/salon` y en la ficha `/juegos/[id]`.

---

## Por qué existe esta spec

Hoy las puntuaciones se guardan en `localStorage` (`av_scores`) y nadie las lee. El Salón de la Fama y la ficha de cada juego muestran rankings inventados con `seededScores`. SPEC 04 dejó lista la conexión con Supabase pero sin tablas, y dejó pendiente cómo se gestionan las migraciones. Esta spec crea las primeras tablas y cierra esa decisión.

No hay Auth todavía. Cualquiera con la publishable key puede escribir. La spec lo acepta de forma explícita y limita el daño con validación en servidor y restricciones en la base de datos.

---

## Alcance

**Dentro:**

- Migración SQL que crea `public.games`, `public.scores`, la vista `public.leaderboard`, el índice, las políticas RLS y la siembra de los 8 juegos de `lib/data.ts`.
- Migraciones aplicadas con la herramienta MCP `apply_migration` y copiadas en `supabase/migrations/`.
- Regenerar `lib/supabase/database.types.ts` con la herramienta MCP `generate_typescript_types`.
- `lib/leaderboard.ts`: lectura del top 10 por juego desde el servidor.
- Server Action `submitScore` en `app/juegos/[id]/jugar/actions.ts` con validación e insert.
- Modal "FIN DEL JUEGO" (`components/game-player.tsx`): guarda en Supabase con estados GUARDANDO, GUARDADO y ERROR con reintento.
- `/salon`: Server Component, pestaña por `?juego=`, top 10 real, estado vacío y estado de error.
- Ficha `/juegos/[id]`: el bloque de ranking muestra el top 10 real con los mismos estados.
- Quitar `saveScore`, `av_scores`, `SavedScore` y `seededScores`.

**Fuera de alcance (para otras specs):**

- Supabase Auth y vincular puntuaciones a usuarios. La sesión sigue en `localStorage` (`av_user`).
- Migrar el catálogo a la base de datos. Biblioteca, ficha y reproductor siguen leyendo `lib/data.ts`.
- Calcular `best` y `plays` reales en tarjetas y ficha. Siguen siendo mock.
- La fila "TU MEJOR MARCA" del Salón de la Fama. Se elimina y vuelve con Auth.
- Antitrampas real (firmar partidas, validar en servidor la partida jugada). Sin Auth no es posible.
- Rate limiting de la Server Action.
- Paginación del ranking, rankings semanales o mensuales, filtros.
- Realtime (actualizar el ranking sin recargar).
- Moderar o borrar nombres ofensivos.
- Clave `service_role` / secret key.
- CLI de Supabase y proyecto local con Docker.
- Tests automatizados.

---

## Modelo de datos

### SQL (migración `create_games_and_scores`)

```sql
-- Juegos de referencia. Espejo de los ids de lib/data.ts.
create table public.games (
  id         text primary key,                 -- = Game.id (slug de la URL)
  title      text not null,
  created_at timestamptz not null default now()
);

create table public.scores (
  id          bigint generated always as identity primary key,
  game_id     text not null references public.games (id) on delete cascade,
  player_name text not null check (player_name ~ '^[A-Z0-9_]{1,10}$'),
  score       integer not null check (score between 0 and 10000000),
  created_at  timestamptz not null default now()
);

create index scores_game_score_idx on public.scores (game_id, score desc);

-- Mejor marca por nombre y juego. Empate: gana la más antigua.
create view public.leaderboard
with (security_invoker = true) as
select distinct on (game_id, player_name)
  game_id, player_name, score, created_at
from public.scores
order by game_id, player_name, score desc, created_at asc;

alter table public.games  enable row level security;
alter table public.scores enable row level security;

create policy "games: lectura pública" on public.games
  for select to anon, authenticated using (true);

create policy "scores: lectura pública" on public.scores
  for select to anon, authenticated using (true);

-- Los CHECK de la tabla limitan los valores. No hay UPDATE ni DELETE.
create policy "scores: insert público" on public.scores
  for insert to anon, authenticated with check (true);

insert into public.games (id, title) values
  ('bloque-buster', 'BLOQUE BUSTER'),
  ('caida',         'CAÍDA'),
  ('serpentina',    'SERPENTINA'),
  ('gloton',        'GLOTÓN'),
  ('invasores',     'INVASORES'),
  ('rocas',         'ROCAS'),
  ('ranaria',       'RANARIA'),
  ('duelo-pixel',   'DUELO PIXEL');
```

### TypeScript

```ts
// lib/data.ts — ScoreRow no cambia. Se reutiliza para las filas reales.
export interface ScoreRow {
  rank: number;
  name: string;
  score: number;
  date: string; // "DD/MM/AAAA"
}
// Se eliminan: SavedScore, PLAYERS y seededScores.

// lib/leaderboard.ts
export type LeaderboardResult =
  | { ok: true; rows: ScoreRow[] } // rows puede estar vacío
  | { ok: false };
export async function getLeaderboard(gameId: string, limit = 10): Promise<LeaderboardResult>;
// Consulta `leaderboard` con el cliente de servidor:
// .eq("game_id", gameId).order("score", desc).order("created_at", asc).limit(limit)
// rank = índice + 1. date = created_at en formato DD/MM/AAAA.
// Cualquier error de Supabase o de configuración → { ok: false } y console.error en servidor.

// app/juegos/[id]/jugar/actions.ts
("use server");
export type SubmitScoreState =
  | { status: "saved" }
  | { status: "invalid" } // juego desconocido, score o nombre fuera de rango
  | { status: "error" }; // Supabase falló o falta configuración
export async function submitScore(input: {
  gameId: string;
  name: string;
  score: number;
}): Promise<SubmitScoreState>;
// Valida: gameId existe en GAMES; score es entero entre 0 y 10.000.000;
// name, tras trim, cumple /^[A-Z0-9_]{1,10}$/.
// Inserta { game_id, player_name, score } con el cliente de servidor (publishable key).
```

### Estructura de archivos

```
supabase/
  migrations/
    <version>_create_games_and_scores.sql   # NUEVO: copia exacta del SQL aplicado por MCP
app/
  salon/page.tsx                            # CAMBIA: lee searchParams.juego y el ranking en servidor
  juegos/[id]/page.tsx                      # CAMBIA: ranking real dentro de <Suspense>
  juegos/[id]/jugar/actions.ts              # NUEVO: Server Action submitScore
components/
  hall-of-fame.tsx                          # CAMBIA: sin estado de pestaña, sin useSession, sin datos mock
  leaderboard-table.tsx                     # NUEVO: podio + tabla + estados vacío y error (Server Component)
  game-detail.tsx                           # CAMBIA: recibe el ranking como slot/children
  game-player.tsx                           # CAMBIA: modal llama a submitScore con estados
  session-provider.tsx                      # CAMBIA: se quitan saveScore y av_scores
lib/
  data.ts                                   # CAMBIA: se quitan SavedScore, PLAYERS y seededScores
  leaderboard.ts                            # NUEVO: getLeaderboard
  supabase/database.types.ts                # CAMBIA: regenerado
```

Convenciones:

- `<version>` es la que devuelve la herramienta MCP `list_migrations` tras aplicar la migración. El archivo del repo y la migración remota tienen el mismo nombre y el mismo SQL.
- `games.id` debe coincidir con `Game.id` de `lib/data.ts`. Un juego nuevo en `lib/data.ts` necesita una migración que lo inserte en `games`.
- La pestaña de `/salon` se elige con `?juego=<id>`. Sin parámetro o con un id desconocido se usa `GAMES[0].id`.
- El input del modal filtra al escribir: mayúsculas y solo `A-Z`, `0-9` y `_`, máximo 10 caracteres.

### Estados de UI

Modal "FIN DEL JUEGO":

| Estado    | Qué se ve                                                                                  |
| --------- | ------------------------------------------------------------------------------------------ |
| Inicial   | Input con el nombre y botón GUARDAR PUNTUACIÓN.                                            |
| Guardando | Botón deshabilitado con el texto `GUARDANDO...`. Input deshabilitado.                      |
| Guardado  | `▸ PUNTUACIÓN GUARDADA_` y enlace `VER SALÓN DE LA FAMA` a `/salon?juego=<id>`.            |
| Inválido  | Mensaje `NOMBRE NO VÁLIDO: 1-10 CARACTERES A-Z, 0-9 O _` y el botón vuelve a estar activo. |
| Error     | Mensaje `NO SE PUDO GUARDAR. INTÉNTALO DE NUEVO` y el botón vuelve a estar activo.         |

Ranking (`/salon` y ficha):

| Estado    | Qué se ve                                                                        |
| --------- | -------------------------------------------------------------------------------- |
| Cargando  | Fallback de `<Suspense>` con el texto `CARGANDO RANKING...`.                     |
| Con filas | Podio con las filas 1–3 que existan y tabla con todas (máximo 10).               |
| Vacío     | `AÚN NO HAY PUNTUACIONES. ¡SÉ EL PRIMERO!` y botón JUGAR a `/juegos/<id>/jugar`. |
| Error     | `NO SE PUDO CARGAR EL RANKING`. Cabecera y pestañas se siguen mostrando.         |

---

## Plan de implementación

Antes del paso 1, leer en `node_modules/next/dist/docs/` las guías de Server Actions, `searchParams` en páginas, `cacheComponents` y `<Suspense>` con datos dinámicos (ver `CLAUDE.md`). El proyecto tiene `cacheComponents: true`. Revisar con la herramienta MCP `list_tables` que el esquema `public` sigue vacío.

1. Aplicar la migración `create_games_and_scores` con `apply_migration` y guardar el SQL en `supabase/migrations/<version>_create_games_and_scores.sql`. Revisar `get_advisors` (seguridad) y corregir avisos que afecten a estas tablas. Verificación: `list_tables` muestra `games` (8 filas) y `scores`; un insert con `player_name = 'abc'` falla por el CHECK.
2. Regenerar `lib/supabase/database.types.ts` con `generate_typescript_types` y conservar el comentario inicial. Verificación: `npx tsc --noEmit` pasa.
3. Crear `lib/leaderboard.ts` con `getLeaderboard`. Verificación: `npx tsc --noEmit` y `npm run lint` pasan.
4. Crear `app/juegos/[id]/jugar/actions.ts` con `submitScore`. Conectar el modal de `game-player.tsx` con `useTransition` y los cinco estados. Filtrar el input. Quitar `saveScore` y `av_scores` de `session-provider.tsx` y `SavedScore` de `lib/data.ts`. Verificación: terminar una partida en `/juegos/rocas/jugar`, guardar y ver la fila nueva con `execute_sql`.
5. Crear `components/leaderboard-table.tsx`. Pasar `/salon` a Server Component con `?juego=`, pestañas como `Link` y la tabla dentro de `<Suspense>`. Quitar de `hall-of-fame.tsx` el estado de pestaña, `useSession`, la fila "TU MEJOR MARCA" y `seededScores`. Verificación: `/salon?juego=rocas` muestra la puntuación guardada en el paso 4; `/salon?juego=caida` muestra el estado vacío.
6. Usar `leaderboard-table.tsx` en la ficha `/juegos/[id]` dentro de `<Suspense>`, manteniendo `generateStaticParams`. Eliminar `PLAYERS` y `seededScores` de `lib/data.ts`. Verificación: `/juegos/rocas` muestra el mismo top que `/salon?juego=rocas`; `grep -r seededScores app components lib` no devuelve nada.
7. Revisión final: `npm run lint`, `npx tsc --noEmit` y `npm run build` sin errores. Recorrer los criterios en `npm run dev`, incluido el caso con `NEXT_PUBLIC_SUPABASE_URL` vacía.

---

## Criterios de aceptación

- [ ] `npm run lint`, `npx tsc --noEmit` y `npm run build` terminan sin errores.
- [ ] Existe `supabase/migrations/<version>_create_games_and_scores.sql` y su contenido es el mismo SQL que aparece en `list_migrations` del proyecto remoto.
- [ ] `public.games` tiene exactamente 8 filas y sus `id` coinciden con los `id` de `GAMES` en `lib/data.ts`.
- [ ] `public.games` y `public.scores` tienen RLS activado. Con la publishable key se puede leer ambas e insertar en `scores`, pero no hacer UPDATE ni DELETE en `scores` ni INSERT en `games`.
- [ ] Un INSERT en `scores` con `player_name` en minúsculas, de más de 10 caracteres, con `score` negativo o mayor que 10.000.000, o con un `game_id` inexistente falla en la base de datos.
- [ ] `get_advisors` de seguridad no muestra avisos sobre `games`, `scores` ni `leaderboard`.
- [ ] `database.types.ts` incluye `games`, `scores` y la vista `leaderboard`.
- [ ] Al pulsar GUARDAR PUNTUACIÓN el botón muestra `GUARDANDO...` deshabilitado y después `▸ PUNTUACIÓN GUARDADA_` con el enlace `VER SALÓN DE LA FAMA` a `/salon?juego=<id>`.
- [ ] Tras guardar, la fila existe en `public.scores` con el `game_id`, `player_name` y `score` correctos.
- [ ] Guardar ya no escribe la clave `av_scores` en `localStorage`.
- [ ] El input del modal no acepta caracteres fuera de `A-Z`, `0-9` y `_` ni más de 10 caracteres.
- [ ] Con un nombre vacío, `submitScore` devuelve `invalid`, el modal muestra el mensaje de nombre no válido y no se inserta nada.
- [ ] Llamar a `submitScore` con un `gameId` que no está en `GAMES` o un `score` no entero devuelve `invalid` y no inserta.
- [ ] Con Supabase inalcanzable o sin variables, el modal muestra `NO SE PUDO GUARDAR. INTÉNTALO DE NUEVO` y el botón se puede volver a pulsar.
- [ ] `/salon?juego=rocas` muestra como máximo 10 filas ordenadas por puntuación descendente, con rango, nombre, puntuación y fecha `DD/MM/AAAA` reales.
- [ ] Un mismo nombre aparece una sola vez por juego en el ranking, con su mejor marca.
- [ ] Las pestañas de `/salon` son enlaces a `/salon?juego=<id>` y la pestaña activa coincide con el parámetro.
- [ ] `/salon` sin parámetro o con `?juego=desconocido` muestra la pestaña de `GAMES[0]`.
- [ ] Con menos de 3 filas, el podio muestra solo los puestos que existen sin errores.
- [ ] Un juego sin puntuaciones muestra `AÚN NO HAY PUNTUACIONES. ¡SÉ EL PRIMERO!` con el botón JUGAR.
- [ ] Con Supabase inalcanzable, `/salon` y `/juegos/[id]` cargan con el texto `NO SE PUDO CARGAR EL RANKING` y sin datos inventados.
- [ ] Una puntuación recién guardada aparece en `/salon` y en la ficha al recargar la página.
- [ ] `/salon` no muestra la fila "TU MEJOR MARCA".
- [ ] La ficha `/juegos/[id]` muestra el mismo top 10 que `/salon?juego=<id>`.
- [ ] `seededScores`, `PLAYERS`, `SavedScore` y `saveScore` no existen en el código.
- [ ] Biblioteca, tarjetas, `best` y `plays` no cambian.
- [ ] El código no contiene ninguna `service_role` key ni secret key.
- [ ] La consola del navegador no muestra errores ni avisos de hidratación en `/salon`, `/juegos/rocas` y `/juegos/rocas/jugar`.

---

## Decisiones tomadas y descartadas

- **Sí:** tabla `games` solo como referencia (`id`, `title`). Da integridad a `scores` con una FK. Decisión del usuario.
- **No:** migrar el catálogo completo a la base de datos. Toca biblioteca, ficha y reproductor. Va en otra spec.
- **Sí:** Server Action con validación en servidor. Mismo patrón que `app/acerca-de/actions.ts`.
- **Sí:** insert con la publishable key y RLS con `with check (true)`, con los límites en los CHECK de la tabla. Simple y sin claves privilegiadas.
- **No:** función RPC `security definer`. Más SQL y la misma protección real sin Auth.
- **No:** secret key en servidor. Contradice SPEC 04.
- **Aceptado:** sin Auth, cualquiera con la publishable key puede insertar puntuaciones falsas dentro de los límites. Se resuelve con la spec de Auth.
- **Sí:** reemplazar `localStorage` (`av_scores`). Nadie lo leía y tener dos fuentes confunde.
- **No:** guardar en ambos sitios.
- **Sí:** `best` y `plays` siguen mock. Decisión del usuario para no tocar biblioteca ni ficha más allá del ranking.
- **Sí:** top 10 real también en la ficha. Así `seededScores` desaparece y no quedan rankings inventados.
- **Sí:** mejor marca por nombre con una vista `distinct on`. Evita que un jugador llene el podio.
- **No:** listar todas las partidas.
- **Sí:** vista con `security_invoker = true`. Respeta las políticas RLS de `scores` en lugar de las del dueño de la vista.
- **Sí:** `/salon` como Server Component con `?juego=`. URL compartible, datos frescos por petición y sin fetch en cliente.
- **No:** cargar los 8 rankings a la vez ni consultar desde el navegador.
- **Sí:** mensaje de error sin datos de respaldo. No esconder un fallo detrás de datos falsos.
- **Sí:** quitar la fila "TU MEJOR MARCA". Era inventada y sin Auth no hay identidad fiable.
- **Sí:** migraciones con MCP `apply_migration` y copia en `supabase/migrations/`. Cierra la decisión pendiente de SPEC 04: historial en git sin instalar la CLI. Esto reemplaza el criterio de SPEC 04 "no existe la carpeta `supabase/`".
- **No:** CLI de Supabase. Añade dependencia y login.
- **No:** solo MCP sin archivos. Sin historial en git.
- **Sí:** nombre limitado a `A-Z`, `0-9` y `_`, 1–10 caracteres. Coincide con el input actual y evita caracteres raros en el ranking. `INVITADO` cumple la regla.

---

## Riesgos

| Riesgo                                                           | Mitigación                                                                                                |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Puntuaciones falsas o spam con la publishable key                | CHECK en tabla y validación en la Server Action. Antitrampas y rate limiting quedan para la spec de Auth. |
| `cacheComponents: true` exige `<Suspense>` para datos dinámicos  | Leer la guía antes de empezar. Ranking dentro de `<Suspense>` y verificación con `npm run build`.         |
| `lib/data.ts` y `games` se desincronizan al añadir un juego      | Convención documentada y criterio de aceptación que compara los ids. Una migración por juego nuevo.       |
| Nombres ofensivos visibles en el ranking                         | Aceptado en esta spec. La moderación va en otra spec.                                                     |
| El archivo de `supabase/migrations/` no coincide con lo aplicado | Copiar el SQL exacto y usar la `<version>` de `list_migrations`. Criterio de aceptación lo comprueba.     |
| El proyecto gratuito de Supabase se pausa                        | Modal y rankings muestran sus estados de error. Reactivar el proyecto desde el dashboard.                 |

---

## Qué **no** está en esta spec

- Supabase Auth y puntuaciones ligadas a usuarios.
- Catálogo de juegos leído desde la base de datos.
- `best` y `plays` reales.
- Antitrampas, rate limiting y moderación de nombres.
- Paginación, rankings por periodo y Realtime.
- Secret key, CLI de Supabase y tests automatizados.

Cada uno, si se aborda, va en su propia spec.
