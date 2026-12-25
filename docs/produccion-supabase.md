# Supabase en producción

Guía para dejar el proyecto de producción de Supabase igual que el de desarrollo, sin datos de prueba. Claude solo tiene acceso a dev (MCP). Todo lo de producción lo hace una persona desde el dashboard de Supabase.

`<dominio-prod>` y `<ref-prod>` son marcadores: el dominio y el hosting están pendientes de que los decida el instructor. `<ref-prod>` es el identificador del proyecto de producción (Project Settings → General).

## Qué se migra

- **Sí:** el esquema completo (tablas `games`, `scores` y `profiles`, vista `leaderboard`, políticas RLS, trigger `handle_new_user`) y los 9 juegos de `games`.
- **No:** puntuaciones, perfiles ni usuarios de dev. Producción empieza vacía.
- No hay buckets de Storage ni Edge Functions que pasar.

## 1. Base de datos (SQL Editor de producción)

Los scripts están en `supabase/prod/`. Copia cada uno entero en una consulta nueva del SQL Editor y ejecútalo.

1. `001_esquema_inicial.sql`: las 4 migraciones de `supabase/migrations/` en orden, dentro de una transacción. Si algo falla, no se aplica nada. Si el esquema ya existe, se detiene sin tocar nada. Al final registra las 4 versiones en `supabase_migrations.schema_migrations`.
2. `verificacion.sql`: solo lectura. Todas las filas deben decir `OK`, y la segunda consulta debe listar los 9 juegos.
3. `002_rls_automatico_opcional.sql`: solo si la fila «ensure_rls» dice `FALTA (opcional)`. Activa RLS automáticamente en las tablas nuevas de `public`, como en dev.
4. Database → Advisors → Security Advisor: sin avisos.

## 2. Auth (dashboard de producción)

- [ ] Authentication → URL Configuration → Site URL: `https://<dominio-prod>` _(pendiente del dominio)_.
- [ ] Authentication → URL Configuration → Redirect URLs: `https://<dominio-prod>/**`, sin `localhost` _(pendiente del dominio)_.
- [ ] Authentication → Sign In / Providers → Email: «Confirm email» activado.
- [ ] Authentication → Sign In / Providers → Email: «Minimum password length» = 8.
- [ ] Authentication → Emails → «Confirm signup»: enlace `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`
- [ ] Authentication → Emails → «Reset password»: enlace `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/acceso/nueva-clave`
- [ ] Authentication → Emails → SMTP Settings: SMTP propio (por ejemplo, Resend). El SMTP de serie de Supabase solo envía unos pocos correos por hora.

## 3. OAuth (Google y GitHub)

Las apps OAuth de dev apuntan al callback de dev. Para producción, crea apps nuevas (recomendado) o añade el callback de prod a las existentes.

- [ ] Google Cloud Console → credenciales OAuth: URI de redirección `https://<ref-prod>.supabase.co/auth/v1/callback`.
- [ ] GitHub → Settings → Developer settings → OAuth Apps: Authorization callback URL `https://<ref-prod>.supabase.co/auth/v1/callback` y Homepage `https://<dominio-prod>`.
- [ ] Supabase producción → Authentication → Sign In / Providers: activar Google y GitHub con su Client ID y Secret.

## 4. Variables de entorno en el hosting

Se configuran en el panel del hosting _(pendiente)_, nunca en el repo:

- [ ] `NEXT_PUBLIC_SUPABASE_URL` = `https://<ref-prod>.supabase.co`
- [ ] `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = publishable key de producción (`sb_publishable_…`). Nunca la secret key ni la `service_role`.
- [ ] `RESEND_API_KEY`, `CONTACT_TO_EMAIL`, `CONTACT_FROM_EMAIL`.

## 5. Verificación final

- [ ] `GET https://<dominio-prod>/api/health/supabase` responde ok.
- [ ] Registro con email: llega el correo, el enlace confirma y la sesión muestra el alias.
- [ ] Recuperar contraseña: el enlace lleva a `/acceso/nueva-clave`.
- [ ] Login con Google y con GitHub.
- [ ] Guardar una puntuación como invitado y otra con sesión, y verlas en `/salon`.

## Cambios futuros

Cada migración nueva en `supabase/migrations/` se aplica primero en dev. Para producción se crea `supabase/prod/NNN_<nombre>.sql` con el mismo SQL dentro de `begin; … commit;`, más el `insert` de su versión en `supabase_migrations.schema_migrations`. Después se actualiza `verificacion.sql` si cambia algo de lo que comprueba.
