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
