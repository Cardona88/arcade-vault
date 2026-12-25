-- Arcade Vault: esquema inicial de PRODUCCIÓN.
-- Generado a partir de supabase/migrations/ (las 4 migraciones, en orden).
-- Ejecútalo UNA vez en el SQL Editor del proyecto de producción.
-- Va en una sola transacción: si algo falla, no se aplica nada.
-- No migra datos de dev (ni scores, ni perfiles, ni usuarios); solo los juegos.

begin;

-- Guarda: aborta si el esquema ya está aplicado.
do $$
begin
  if to_regclass('public.games') is not null then
    raise exception 'public.games ya existe: este script ya se ejecutó en este proyecto.';
  end if;
end;
$$;

-- ============================================================
-- Migración: 20261122043340_create_games_and_scores.sql
-- ============================================================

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

-- ============================================================
-- Migración: 20261211040143_add_game_chispa.sql
-- ============================================================

insert into public.games (id, title) values ('chispa', 'CHISPA');

-- ============================================================
-- Migración: 20261220172953_auth_profiles.sql
-- ============================================================

-- SPEC 18: perfiles con alias único ligados a auth.users y puntuaciones
-- ligadas a la cuenta del usuario registrado.

create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  alias      text not null unique check (alias ~ '^[A-Z0-9_]{1,10}$'),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Los alias son públicos (aparecen en el leaderboard).
create policy "profiles: lectura pública" on public.profiles
  for select to anon, authenticated using (true);
-- Sin políticas de insert/update/delete: solo escribe el trigger.

-- Crea el perfil al registrarse. Si el alias es nulo, inválido o está
-- repetido, el insert falla y Supabase rechaza el registro entero.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, alias)
  values (new.id, new.raw_user_meta_data ->> 'alias');
  return new;
end;
$$;

-- La función solo la ejecuta el trigger; no se expone como RPC.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

alter table public.scores
  add column user_id uuid references auth.users (id) on delete set null;

create index scores_user_id_idx on public.scores (user_id);

drop policy "scores: insert público" on public.scores;

-- Invitado: sin user_id y con un nombre que no sea el alias de un registrado.
create policy "scores: insert invitado" on public.scores
  for insert to anon
  with check (
    user_id is null
    and not exists (
      select 1 from public.profiles p where p.alias = player_name
    )
  );

-- Registrado: solo con su propio user_id y su alias.
create policy "scores: insert usuario registrado" on public.scores
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and player_name = (
      select p.alias from public.profiles p where p.id = (select auth.uid())
    )
  );

-- ============================================================
-- Migración: 20261220222508_auth_oauth_alias.sql
-- ============================================================

-- SPEC 18 (ampliación OAuth): las cuentas de Google y GitHub no traen alias.
-- Si raw_user_meta_data.alias existe (registro con email) se inserta tal cual
-- y, si es inválido o está repetido, el registro falla como antes. Si no
-- existe, se genera uno único a partir de los datos del proveedor.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta      jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  base      text;
  candidate text;
  n         int := 0;
begin
  if meta ? 'alias' then
    insert into public.profiles (id, alias) values (new.id, meta ->> 'alias');
    return new;
  end if;

  base := upper(coalesce(
    nullif(meta ->> 'user_name', ''),
    nullif(meta ->> 'preferred_username', ''),
    nullif(meta ->> 'name', ''),
    nullif(meta ->> 'full_name', ''),
    split_part(coalesce(new.email, ''), '@', 1)
  ));
  base := left(regexp_replace(base, '[^A-Z0-9_]', '', 'g'), 10);
  if base = '' then
    base := 'JUGADOR';
  end if;

  candidate := base;
  while exists (select 1 from public.profiles p where p.alias = candidate) loop
    n := n + 1;
    if n > 9999 then
      -- Salida de seguridad: alias aleatorio de 10 caracteres.
      candidate := upper(left(replace(gen_random_uuid()::text, '-', ''), 10));
      exit;
    end if;
    candidate := left(base, 10 - length(n::text)) || n::text;
  end loop;

  insert into public.profiles (id, alias) values (new.id, candidate);
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

-- ============================================================
-- Historial de migraciones (el mismo que lleva la CLI de Supabase).
-- Así prod sabe qué versiones tiene y no se repiten si algún día se usa la CLI.
-- ============================================================

create schema if not exists supabase_migrations;

create table if not exists supabase_migrations.schema_migrations (
  version    text primary key,
  statements text[],
  name       text
);

insert into supabase_migrations.schema_migrations (version, name) values
  ('20261122043340', 'create_games_and_scores'),
  ('20261211040143', 'add_game_chispa'),
  ('20261220172953', 'auth_profiles'),
  ('20261220222508', 'auth_oauth_alias')
on conflict (version) do nothing;

commit;
