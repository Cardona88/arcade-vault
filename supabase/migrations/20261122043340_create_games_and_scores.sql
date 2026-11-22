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
