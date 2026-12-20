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
