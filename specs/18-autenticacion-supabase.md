# SPEC 18 — Autenticación con Supabase Auth: registro, acceso y recuperación de contraseña

> **Estado:** Implementado
> **Depende de:** SPEC 01, SPEC 04, SPEC 06
> **Fecha:** 2026-12-17
> **Objetivo:** Sustituir la sesión simulada de `localStorage` por Supabase Auth con email y contraseña (registro con alias único, confirmación de correo, acceso, cierre de sesión y recuperación de contraseña) y con OAuth de Google y GitHub, y ligar las puntuaciones de los usuarios registrados a su cuenta.

---

## Por qué existe esta spec

Hoy `/acceso` es un formulario de mentira. `components/auth-form.tsx` acepta cualquier usuario y contraseña, y `components/session-provider.tsx` guarda `{ name }` en `localStorage` con la clave `av_user`. Cualquiera puede firmar una puntuación con cualquier nombre, también con el de otro jugador.

La SPEC 04 dejó fuera de alcance, de forma explícita, Supabase Auth, `proxy.ts` y la sustitución de `session-provider.tsx` y `auth-form.tsx`. Esta spec cierra ese hueco.

Decisiones ya tomadas por el usuario en la fase de preguntas:

- Email y contraseña. ~~OAuth (Google, GitHub) va en otra spec.~~ **Ampliado el 2026-12-20:** OAuth con Google y GitHub entra en esta spec (ver «Ampliación: OAuth con Google y GitHub»).
- Tabla `public.profiles` con alias único compatible con el leaderboard (`^[A-Z0-9_]{1,10}$`). Se entra con el email.
- Confirmación de correo obligatoria.
- Recuperación de contraseña completa.
- Columna `user_id` opcional en `scores`. El invitado sigue pudiendo jugar y guardar con un nombre libre, **salvo** un alias que ya pertenezca a un registrado.
- Flujo con Server Actions y `proxy.ts`.
- ~~Se quitan los botones de Google y GitHub.~~ **Ampliado:** los botones de Google y GitHub vuelven y funcionan con OAuth. Se mantiene «JUGAR COMO INVITADO».

---

## Alcance

**Dentro:**

- Migración: tabla `public.profiles`, trigger que crea el perfil al registrarse, columna `scores.user_id` y nuevas políticas RLS de insert en `scores`.
- Tipos regenerados en `lib/supabase/database.types.ts`.
- `proxy.ts` en la raíz que refresca la cookie de sesión de Supabase en cada petición.
- Server Actions de auth en `app/acceso/actions.ts`: `signIn`, `signUp`, `signOut`, `requestPasswordReset` y `updatePassword`.
- Route Handler `app/auth/confirm/route.ts` que verifica los enlaces de los correos (`token_hash` + `type`).
- `components/auth-form.tsx` reescrito con tres vistas: iniciar sesión, crear cuenta y recuperar contraseña. Más el estado «REVISA TU CORREO» tras registrarse o pedir el reset.
- Página `app/acceso/nueva-clave/page.tsx` con el formulario de nueva contraseña.
- `components/session-provider.tsx` reescrito sobre Supabase Auth. Borra la clave antigua `av_user` de `localStorage`.
- `SessionUser` ampliado con `id` y `email`.
- Nav: el botón del alias cierra la sesión con la Server Action `signOut`.
- Reproductor: el usuario registrado guarda con su alias fijo (sin campo editable). El invitado no puede usar un alias registrado.
- `submitScore` actualizado: alias y `user_id` salen del servidor, nunca del cliente; nuevo estado `name_taken`.
- Configuración manual del proyecto Supabase (plantillas de correo, Site URL, URLs de redirección, longitud mínima de contraseña), documentada como paso del plan.
- `CLAUDE.md` actualizado (sección de sesión y Supabase).
- **Ampliación:** acceso con Google y GitHub (OAuth): botones en `/acceso`, Server Action `signInWithProvider`, Route Handler `app/auth/callback/route.ts` y alias automático en el trigger para las cuentas OAuth.

**Fuera de alcance (para otras specs):**

- Magic link y acceso por alias.
- Página de perfil: cambiar alias, cambiar email, borrar cuenta.
- Rutas protegidas (ninguna pantalla exige sesión).
- Parámetro `?next=` para volver a la página de origen tras entrar.
- SMTP propio (Resend) para los correos de Supabase Auth.
- Migrar puntuaciones antiguas de invitados a cuentas.
- Captcha, 2FA y límites de intentos propios (se usan los de Supabase).
- Créditos del nav (`CRÉDITOS · 03` sigue siendo decorativo).

---

## Modelo de datos

### Migración `supabase/migrations/<timestamp>_auth_profiles.sql`

```sql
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
```

Trigger `public.handle_new_user()` (`security definer`, `set search_path = ''`), `after insert on auth.users`: inserta `(new.id, new.raw_user_meta_data ->> 'alias')` en `public.profiles`. Si el alias es nulo, inválido o está repetido, el insert falla y Supabase rechaza el registro entero.

```sql
alter table public.scores
  add column user_id uuid references auth.users (id) on delete set null;
```

Políticas de insert en `scores` (sustituyen a `"scores: insert público"`):

| Política                            | Rol             | `with check`                                                                                                         |
| ----------------------------------- | --------------- | -------------------------------------------------------------------------------------------------------------------- |
| `scores: insert invitado`           | `anon`          | `user_id is null` y ningún `profiles.alias = player_name`                                                            |
| `scores: insert usuario registrado` | `authenticated` | `user_id = (select auth.uid())` y `player_name = (select alias from public.profiles where id = (select auth.uid()))` |

La vista `leaderboard` no cambia: sigue agrupando por `player_name`.

### Tipos TypeScript

```ts
// lib/data.ts
export interface SessionUser {
  id: string; // auth.users.id
  name: string; // profiles.alias: mayúsculas, máx. 10 caracteres
  email: string;
}
```

```ts
// app/acceso/actions.ts
export type AuthActionState =
  | { status: "idle" }
  | { status: "ok" } // signIn / updatePassword
  | { status: "check_email" } // signUp / requestPasswordReset
  | { status: "invalid"; field: "email" | "password" | "alias"; message: string }
  | { status: "alias_taken" }
  | { status: "bad_credentials" } // email o contraseña incorrectos
  | { status: "email_not_confirmed" }
  | { status: "error" }; // Supabase falló o falta configuración
```

```ts
// app/juegos/[id]/jugar/actions.ts
export type SubmitScoreState =
  | { status: "saved" }
  | { status: "invalid" }
  | { status: "name_taken" } // invitado con un alias registrado
  | { status: "error" };
```

### Reglas de validación (servidor)

- Email: formato válido, recortado y en minúsculas.
- Contraseña: mínimo 8 caracteres. Se configura también en Supabase (Auth → Providers → Email → Minimum password length).
- Alias: se pasa a mayúsculas y debe cumplir `^[A-Z0-9_]{1,10}$`.

### Rutas y redirecciones

| Ruta                  | Qué hace                                                                                                                              |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `/acceso`             | Formulario con vistas `in` / `up` / `forgot`. Tras `signIn` correcto, `router.push("/")`.                                             |
| `/auth/confirm`       | `GET ?token_hash=…&type=email\|recovery&next=…`. `verifyOtp` y redirige a `next` (por defecto `/`). Si falla, `/acceso?error=enlace`. |
| `/acceso/nueva-clave` | Formulario de nueva contraseña. Sin sesión de recuperación, muestra «ENLACE CADUCADO» y un enlace a `/acceso`.                        |

Plantillas de correo de Supabase (se cambian en el dashboard):

- Confirm signup: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`
- Reset password: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/acceso/nueva-clave`

### Ampliación: OAuth con Google y GitHub

Los proveedores Google y GitHub ya están configurados en el dashboard de Supabase (Client ID y Secret en Authentication → Sign In / Providers).

**Flujo.** El botón envía un formulario a la Server Action `signInWithProvider(formData)` con `provider = "google" | "github"`. La acción llama a `supabase.auth.signInWithOAuth({ provider, options: { redirectTo: "<origin>/auth/callback" } })` con el cliente de servidor (guarda el `code_verifier` de PKCE en una cookie) y redirige a `data.url`. El proveedor vuelve a Supabase y Supabase a `/auth/callback?code=…`.

| Ruta             | Qué hace                                                                                                                                                        |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/auth/callback` | `GET ?code=…&next=…`. `exchangeCodeForSession(code)` y redirige a `next` (mismas reglas que `/auth/confirm`, por defecto `/`). Si falla, `/acceso?error=oauth`. |

**Alias de las cuentas OAuth.** El proveedor no envía `alias`. `public.handle_new_user()` se amplía:

- Si `raw_user_meta_data.alias` existe (registro con email), se comporta igual que antes: se inserta tal cual y, si es inválido o está repetido, el registro falla.
- Si no existe (OAuth), genera uno: toma `user_name` (GitHub), `preferred_username`, `name`/`full_name` (Google) o la parte local del email, en ese orden; lo pasa a mayúsculas, quita lo que no sea `[A-Z0-9_]` y lo corta a 10 caracteres (si queda vacío, `JUGADOR`). Si ya existe, prueba con sufijo numérico (`KAI1`, `KAI2`…, recortando la base para no pasar de 10).

Cambiar el alias generado queda fuera de alcance (página de perfil).

**Mismo email.** Supabase enlaza automáticamente la identidad OAuth con una cuenta existente si el email coincide y está verificado. No se añade lógica propia.

**Errores.** Proveedor inválido en la Server Action o fallo de `signInWithOAuth`: redirige a `/acceso?error=oauth`. `/acceso` muestra «NO SE PUDO ENTRAR CON GOOGLE O GITHUB. INTÉNTALO DE NUEVO.».

### Configuración del proyecto Supabase (paso 2)

Proyecto: `https://jvvfsmhhzvkvqayjwmrx.supabase.co`. El MCP de Supabase no puede cambiar la configuración de Auth ni las plantillas de correo, así que estos ajustes se hacen a mano en el dashboard. Estado: **pendiente de hacer por el usuario**.

- [ ] Authentication → URL Configuration → Site URL: `http://localhost:3000` (o la URL de producción si existe).
- [ ] Authentication → URL Configuration → Redirect URLs: `http://localhost:3000/**` (y `https://<producción>/**`). Cubre también `/auth/callback` de OAuth.
- [x] Authentication → Sign In / Providers: Google y GitHub activados con su Client ID y Secret (hecho por el usuario). En las apps OAuth de Google y GitHub, la URL de callback es `https://jvvfsmhhzvkvqayjwmrx.supabase.co/auth/v1/callback`.
- [ ] Authentication → Sign In / Providers → Email: «Confirm email» activado.
- [ ] Authentication → Sign In / Providers → Email: «Minimum password length» = 8.
- [ ] Authentication → Emails → Templates → «Confirm signup»: enlace `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`.
- [ ] Authentication → Emails → Templates → «Reset password»: enlace `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/acceso/nueva-clave`.

---

## Plan de implementación

1. **Leer la documentación.** Leer en `node_modules/next/dist/docs/` las guías de `proxy.ts`, Server Actions, `cookies()` y autenticación. Comprobar la API actual de `@supabase/ssr` para `proxy.ts`. Sin cambios de código.
2. **Configurar Supabase (manual, dashboard).** Site URL `http://localhost:3000` (y la de producción si existe) y añadirlas a Redirect URLs. Activar «Confirm email». Contraseña mínima 8. Cambiar las plantillas «Confirm signup» y «Reset password» a las URLs de la sección anterior. Registrar en esta spec lo hecho.
3. **Migración.** Crear `supabase/migrations/<timestamp>_auth_profiles.sql` con `profiles`, el trigger, `scores.user_id` y las nuevas políticas. Aplicarla con el MCP de Supabase (`apply_migration`). Verificar con `list_tables` y `get_advisors` (sin avisos de seguridad nuevos). El sitio sigue funcionando: los invitados guardan igual.
4. **Tipos.** Regenerar `lib/supabase/database.types.ts` con `generate_typescript_types`. Ampliar `SessionUser` en `lib/data.ts`. `npx tsc --noEmit` pasa.
5. **`proxy.ts`.** Crear el proxy que refresca la sesión con `createServerClient` y llama a `supabase.auth.getUser()`. Excluir `_next/static`, `_next/image`, imágenes y `public/games/`. Manual: la home carga igual y sin errores.
6. **Server Actions de auth.** Crear `app/acceso/actions.ts` con `signIn`, `signUp` (comprueba antes que el alias esté libre; pasa el alias en `options.data`; mapea el error del trigger a `alias_taken`), `signOut`, `requestPasswordReset` y `updatePassword`. Todas validan la entrada y registran con `console.error("[auth] …")`.
7. **`/auth/confirm`.** Crear `app/auth/confirm/route.ts`. Solo acepta `next` relativos que empiecen por `/` (sin `//`).
8. **SessionProvider.** Reescribir `components/session-provider.tsx`: primer render sin sesión; al montar, `supabase.auth.getUser()` con el cliente de navegador y lectura del alias en `profiles`; suscripción a `onAuthStateChange`; expone `user`, `refresh()` y `signOut()` (llama a la Server Action y después a `refresh()`). Borra `av_user` de `localStorage`.
9. **Formulario de acceso.** Reescribir `components/auth-form.tsx` con `useActionState`: vistas `in` / `up` / `forgot`, mensajes de error por estado, botón deshabilitado durante el envío, vista «REVISA TU CORREO», aviso si llega `?error=enlace`. Quitar los botones de Google y GitHub y el separador «O CONTINÚA CON». Mantener «JUGAR COMO INVITADO». Diseño con `/frontend-design`, misma estética de la tarjeta actual.
10. **Nueva contraseña.** Crear `app/acceso/nueva-clave/page.tsx` con su formulario (contraseña + repetir). Tras guardar, redirige a `/`.
11. **Nav.** El botón del alias usa `signOut` del contexto. Comprobar el panel móvil.
12. **Puntuaciones.** Actualizar `submitScore`: con sesión, el alias y `user_id` salen de `getUser()` + `profiles` y se ignora `name` del cliente; sin sesión, rechaza con `name_taken` un nombre que exista en `profiles`. En `components/game-player.tsx`, con sesión no se muestra el campo de nombre; con `name_taken`, se muestra «ESE ALIAS ES DE UN JUGADOR REGISTRADO».
13. **Documentación.** Actualizar `CLAUDE.md` (sesión real, `proxy.ts`, `profiles`, rutas nuevas, nuevas políticas de `scores`) y `README.md` si menciona la sesión simulada.

**Ampliación OAuth (pasos 14–17):**

14. **Migración del trigger.** Nueva migración `<timestamp>_auth_oauth_alias.sql` con `create or replace function public.handle_new_user()` que genera el alias para cuentas OAuth. Mantener `security definer`, `search_path = ''` y el `revoke execute`. Verificar con `get_advisors`.
15. **OAuth en servidor.** Server Action `signInWithProvider` en `app/acceso/actions.ts` y Route Handler `app/auth/callback/route.ts`. Extraer `safeNext` a un módulo compartido con `/auth/confirm`.
16. **Botones.** Volver a añadir en `components/auth-form.tsx` el separador «O CONTINÚA CON» y los botones GOOGLE y GITHUB (solo en las vistas `in` y `up`), deshabilitados mientras se envía. Aviso para `?error=oauth`.
17. **Documentación.** Actualizar `CLAUDE.md` con OAuth y el alias automático.

---

## Criterios de aceptación

> Verificación del 2026-12-20. Marcados solo los comprobados: en el navegador, con `curl` contra los Route Handlers, con SQL en transacciones revertidas (RLS y trigger) y con el login real de Google y GitHub (perfil `JUANMANUEL` con las dos identidades enlazadas). El flujo de email y contraseña queda pendiente de cambiar las plantillas de correo en el dashboard.

- [x] `npm run build`, `npm run lint` y `npx tsc --noEmit` terminan sin errores.
- [ ] Registrarse con email, contraseña de 8+ caracteres y alias libre muestra «REVISA TU CORREO» y no inicia sesión.
- [ ] El correo de confirmación lleva a `/auth/confirm`, inicia sesión y redirige a `/` con el alias visible en el nav.
- [ ] Registrarse con un alias ya usado muestra el error de alias ocupado y no crea usuario en `auth.users`.
- [ ] Un alias con minúsculas (`kai_01`) se guarda como `KAI_01`.
- [x] Un alias con caracteres fuera de `[A-Z0-9_]` o de más de 10 caracteres muestra error de validación sin llamar a Supabase.
- [x] Una contraseña de 7 caracteres muestra error de validación.
- [ ] Entrar con email y contraseña correctos lleva a `/` con el alias en el nav.
- [x] Entrar con contraseña incorrecta muestra «EMAIL O CONTRASEÑA INCORRECTOS».
- [ ] Entrar con una cuenta sin confirmar muestra el aviso de confirmar el correo.
- [ ] Recargar la página mantiene la sesión.
- [ ] Pulsar el alias en el nav cierra la sesión; al recargar sigue cerrada.
- [ ] «¿Olvidaste tu contraseña?» envía el correo; su enlace abre `/acceso/nueva-clave`; la nueva contraseña permite entrar y la antigua ya no.
- [x] `/acceso/nueva-clave` sin sesión de recuperación muestra «ENLACE CADUCADO».
- [x] Un enlace de correo manipulado o caducado redirige a `/acceso?error=enlace` y muestra un aviso.
- [x] `/auth/confirm?…&next=//evil.com` no redirige fuera del sitio.
- [ ] Con sesión, al terminar una partida no hay campo de nombre; la fila nueva en `scores` lleva el alias y el `user_id` del usuario.
- [ ] Como invitado, guardar con un nombre libre funciona y la fila lleva `user_id` nulo.
- [ ] Como invitado, guardar con un alias registrado muestra el aviso y no inserta fila.
- [x] Un insert directo con la publishable key (rol `anon`) con un alias registrado o con `user_id` no nulo es rechazado por RLS.
- [ ] «JUGAR COMO INVITADO» lleva a `/` sin sesión.
- [ ] ~~`/acceso` no muestra botones de Google ni GitHub.~~ (sustituido por los criterios de OAuth)
- [x] `/acceso` muestra los botones GOOGLE y GITHUB en las vistas de iniciar sesión y crear cuenta.
- [x] Pulsar GOOGLE o GITHUB lleva a la pantalla del proveedor; al aceptar vuelve a `/` con sesión y un alias en el nav.
- [x] La primera entrada por OAuth crea una fila en `profiles` con un alias válido (`^[A-Z0-9_]{1,10}$`), único aunque el nombre ya esté ocupado.
- [ ] Una partida guardada tras entrar con OAuth lleva ese alias y el `user_id`.
- [x] `/auth/callback` sin `code` o con un `code` inválido redirige a `/acceso?error=oauth` y muestra el aviso.
- [x] `/auth/callback?…&next=//evil.com` no redirige fuera del sitio.
- [x] El registro con email sigue rechazando un alias ocupado (el trigger no le genera otro).
- [x] Tras cargar la app, `localStorage` no contiene `av_user`.
- [x] `get_advisors` (security) no devuelve avisos nuevos sobre `profiles`, `scores` ni el trigger.
- [x] `/acceso` y `/acceso/nueva-clave` se ven bien a 360 px de ancho.

---

## Decisiones

- **Sí:** email y contraseña. Es el método base de Supabase y no necesita apps externas.
- ~~**No:** OAuth en esta spec.~~ **Sí (ampliación 2026-12-20):** OAuth con Google y GitHub. Los proveedores ya están configurados en el dashboard.
- **Sí:** alias automático para cuentas OAuth generado en el trigger. Mantiene el registro atómico y sin políticas de escritura en `profiles`. Pedir el alias tras el primer login exigiría una pantalla y una política de insert propias.
- **Sí:** iniciar OAuth desde una Server Action con el cliente de servidor. El `code_verifier` de PKCE queda en cookie y `/auth/callback` lo usa en el servidor.
- **No:** magic link. El usuario eligió contraseña.
- **Sí:** tabla `profiles` con alias único. Garantiza que nadie más firme con tu nombre en el leaderboard.
- **No:** alias en `user_metadata`. No garantiza unicidad y el usuario puede editarlo desde el cliente.
- **No:** entrar con el alias. Obliga a buscar el email por alias en el servidor; se entra con email.
- **Sí:** perfil creado por trigger `security definer`. El registro y el perfil quedan atómicos; los clientes no tienen permiso de insert en `profiles`.
- **Sí:** comprobar el alias antes de `signUp`. Da un error claro; el trigger cubre la carrera entre dos registros simultáneos.
- **Sí:** confirmación de correo obligatoria. Evita cuentas con emails falsos.
- **Sí:** plantillas con `token_hash` y `verifyOtp`. Funcionan aunque el enlace se abra en otro navegador o dispositivo (el flujo PKCE con `code` necesita el mismo navegador).
- **Sí:** recuperación de contraseña dentro de esta spec.
- **Sí:** contraseña mínima de 8 caracteres. Más segura que el mínimo por defecto de Supabase (6). Ajustable en la revisión de la spec.
- **Sí:** `scores.user_id` nullable con `on delete set null`. El invitado sigue jugando y borrar una cuenta no borra el historial.
- **Sí:** bloquear alias registrados a los invitados, en la Server Action **y** en RLS. La Server Action da el mensaje; RLS impide saltárselo con la publishable key.
- **Sí:** alias y `user_id` del registrado salen del servidor. No se confía en el cliente (mismo criterio que la SPEC 06).
- **Sí:** Server Actions y `proxy.ts`. Validación en servidor y cookie de sesión refrescada.
- **Sí:** el `SessionProvider` carga el usuario en el cliente al montar, no en el layout raíz. Con `cacheComponents`, leer cookies en `app/layout.tsx` haría dinámicas todas las páginas. El nav muestra «Iniciar Sesión» un instante antes de hidratar, igual que hoy.
- **No:** rutas protegidas. Ninguna pantalla actual lo necesita.
- ~~**Sí:** quitar Google y GitHub del formulario.~~ **Sí:** botones de Google y GitHub con OAuth real.
- **Sí:** mantener «JUGAR COMO INVITADO».
- **Sí:** borrar `av_user` sin migrarlo. Era un nombre sin cuenta; no hay nada que conservar.

---

## Riesgos

| Riesgo                                                                                           | Mitigación                                                                                                                                |
| ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| El SMTP por defecto de Supabase envía muy pocos correos por hora.                                | Suficiente para desarrollo. Si se queda corto, configurar Resend como SMTP en otra spec.                                                  |
| Las plantillas de correo no se cambian y los enlaces llegan con `code` en lugar de `token_hash`. | El paso 2 es explícito. `/auth/confirm` redirige a `/acceso?error=enlace` si faltan parámetros.                                           |
| El trigger falla y Supabase devuelve «Database error saving new user» sin detalle.               | Pre-comprobación del alias en `signUp`; cualquier otro fallo del trigger se mapea a `alias_taken` si el alias ya existe, si no a `error`. |
| Redirección abierta en `/auth/confirm` con `next`.                                               | Solo `next` relativos que empiezan por `/` y no por `//`. Criterio de aceptación propio.                                                  |
| Enumeración de emails en «recuperar contraseña».                                                 | `requestPasswordReset` responde siempre `check_email`, exista o no la cuenta.                                                             |
| Un usuario autenticado inserta con otro alias saltándose la Server Action.                       | La política `authenticated` exige `player_name` igual a su alias y `user_id = auth.uid()`.                                                |
| `proxy.ts` añade latencia a cada petición.                                                       | El `matcher` excluye estáticos, imágenes y assets de juegos.                                                                              |
| El alias generado para OAuth no gusta al usuario (p. ej. `JUGADOR3`).                            | Cambiar el alias va en la spec de perfil. El generador prioriza el usuario de GitHub y el nombre de Google.                               |
| El callback de OAuth no está en Redirect URLs y Supabase redirige a la Site URL sin sesión.      | `http://localhost:3000/**` cubre `/auth/callback`. Está en la checklist del paso 2.                                                       |

---

## Lo que **no** entra en esta spec

- Magic link y acceso con alias.
- Página de perfil: cambiar alias o email, borrar cuenta.
- Rutas protegidas y `?next=` tras el login.
- SMTP propio para los correos de auth.
- Migrar puntuaciones antiguas de invitados a cuentas.
- Captcha, 2FA y límites de intentos propios.

Cada una, si llega, va en su propia spec.
