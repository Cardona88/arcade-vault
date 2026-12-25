-- Arcade Vault: verificación de PRODUCCIÓN (solo lectura, no cambia nada).
-- Ejecútalo después de 001_esquema_inicial.sql. Todas las filas deben decir OK
-- salvo, como mucho, «ensure_rls» (opcional: ver 002_rls_automatico_opcional.sql).

with checks (orden, comprobacion, ok) as (
  values
    (1, 'tabla games con RLS',
      coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.games')), false)),
    (2, 'tabla scores con RLS',
      coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.scores')), false)),
    (3, 'tabla profiles con RLS',
      coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.profiles')), false)),
    (4, 'vista leaderboard (security_invoker)',
      coalesce((select 'security_invoker=true' = any (reloptions) from pg_class
                where oid = to_regclass('public.leaderboard')), false)),
    (5, 'columna scores.user_id',
      exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'scores' and column_name = 'user_id')),
    (6, '5 políticas en public',
      (select count(*) from pg_policies where schemaname = 'public') = 5),
    (7, 'sin política «scores: insert público»',
      not exists (select 1 from pg_policies
                  where schemaname = 'public' and policyname = 'scores: insert público')),
    (8, 'trigger on_auth_user_created en auth.users',
      exists (select 1 from pg_trigger
              where tgname = 'on_auth_user_created' and tgrelid = 'auth.users'::regclass)),
    (9, 'handle_new_user no ejecutable por anon/authenticated',
      to_regprocedure('public.handle_new_user()') is not null
      and not has_function_privilege('anon', 'public.handle_new_user()', 'execute')
      and not has_function_privilege('authenticated', 'public.handle_new_user()', 'execute')),
    (10, '9 juegos en games',
      coalesce((select count(*) from public.games), 0) = 9),
    (11, 'scores y profiles vacías',
      not exists (select 1 from public.scores) and not exists (select 1 from public.profiles)),
    (12, '4 migraciones en el historial',
      coalesce((select count(*) from supabase_migrations.schema_migrations
                where version in ('20261122043340', '20261211040143',
                                  '20261220172953', '20261220222508')), 0) = 4),
    (13, 'ensure_rls (opcional)',
      exists (select 1 from pg_event_trigger where evtname = 'ensure_rls'))
)
select orden, comprobacion,
       case when ok then 'OK' when orden = 13 then 'FALTA (opcional)' else 'FALLA' end as resultado
from checks
order by orden;

-- Los juegos deben coincidir con lib/data.ts:
-- bloque-buster, caida, chispa, duelo-pixel, gloton, invasores, ranaria, rocas, serpentina.
select id, title from public.games order by id;
