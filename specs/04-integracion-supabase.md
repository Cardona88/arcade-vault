# SPEC 04 — Integración base de Supabase en Next.js

> **Estado:** Implementado
> **Depende de:** SPEC 01
> **Fecha:** 2026-11-19
> **Objetivo:** Conectar la aplicación de Next.js al proyecto remoto de Supabase con clientes tipados de servidor y navegador, y verificar la conexión con la ruta `GET /api/health/supabase`.

---

## Por qué existe esta spec

Hoy la sesión y las puntuaciones viven en `localStorage` y el catálogo de juegos es mock (`lib/data.ts`). Las specs futuras de autenticación, puntuaciones y catálogo necesitan una conexión a Supabase ya resuelta.

Esta spec solo crea esa conexión. No cambia ninguna pantalla ni ningún comportamiento visible. El usuario decidió de forma explícita dejar fuera la autenticación, las tablas y las migraciones.

El proyecto remoto ya existe (`https://jvvfsmhhzvkvqayjwmrx.supabase.co`) y hoy no tiene tablas ni migraciones.

---

## Alcance

**Dentro:**

- Dependencias `@supabase/supabase-js` y `@supabase/ssr`.
- Variables de entorno `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, documentadas en `.env.template`.
- `lib/supabase/env.ts`: lee y valida las dos variables y lanza un error claro si falta alguna.
- `lib/supabase/client.ts`: cliente de navegador con `createBrowserClient<Database>`.
- `lib/supabase/server.ts`: cliente de servidor con `createServerClient<Database>` y las cookies de `next/headers`.
- `lib/supabase/database.types.ts`: tipos generados desde el proyecto remoto con la herramienta MCP `generate_typescript_types`.
- Route Handler `app/api/health/supabase/route.ts` que comprueba la conexión y responde JSON.

**Fuera de alcance (para otras specs):**

- Supabase Auth: login, registro, confirmación de correo, cierre de sesión y reemplazo de `components/session-provider.tsx` y `components/auth-form.tsx`.
- `proxy.ts` para refrescar la cookie de sesión. Entra con la spec de Auth.
- OAuth con Google o GitHub.
- Tablas (`profiles`, `scores`, juegos), políticas RLS y migraciones. No se crea `supabase/migrations/` ni se instala la CLI de Supabase.
- Migrar el catálogo de `lib/data.ts` o el Salón de la Fama a la base de datos.
- Clave `service_role` / secret key y cualquier cliente con privilegios de administrador.
- Proyecto local con Docker (`supabase start`).
- Tests automatizados.

---

## Modelo de datos

No hay tablas nuevas. Las estructuras nuevas son de configuración y de respuesta.

Variables de entorno (en `.env.local`, ignorado por git):

```
NEXT_PUBLIC_SUPABASE_URL=https://jvvfsmhhzvkvqayjwmrx.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxx
```

`SUPABASE_DB_PASSWORD` sigue en `.env.template` sin cambios. Esta spec no la usa.

```ts
// lib/supabase/env.ts
export function getSupabaseEnv(): { url: string; publishableKey: string };
// Lanza Error("Falta NEXT_PUBLIC_SUPABASE_URL") o
// Error("Falta NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY") si alguna está vacía.
// Lee process.env.NEXT_PUBLIC_* de forma literal para que Next las incruste en el cliente.

// lib/supabase/client.ts
export function createClient(): SupabaseClient<Database>;

// lib/supabase/server.ts
export async function createClient(): Promise<SupabaseClient<Database>>;
// Usa `await cookies()` de next/headers con getAll / setAll.
// setAll va en try/catch: desde un Server Component no se pueden escribir cookies
// y el error se ignora (el refresco de sesión llegará con proxy.ts en la spec de Auth).

// lib/supabase/database.types.ts
export type Database = {/* generado; hoy el esquema public está vacío */};
```

Respuesta de `GET /api/health/supabase`:

```ts
type HealthResponse =
  | { ok: true; latencyMs: number } // HTTP 200
  | { ok: false; error: string }; // HTTP 503
```

- La ruta llama a `getSupabaseEnv()`, crea el cliente de servidor y hace `fetch` a `${url}/auth/v1/health` con la cabecera `apikey: publishableKey`.
- `error` es un texto corto y genérico: `"config"` si faltan variables y `"unreachable"` si la petición falla o no devuelve 2xx. El detalle va solo al log del servidor.
- La respuesta lleva `Cache-Control: no-store`.

Estructura de archivos:

```
app/
  api/
    health/
      supabase/
        route.ts            # NUEVO: GET de verificación
lib/
  supabase/
    env.ts                  # NUEVO
    client.ts               # NUEVO: cliente navegador
    server.ts               # NUEVO: cliente servidor
    database.types.ts       # NUEVO: generado, no se edita a mano
.env.template               # CAMBIA: añade las dos variables NEXT_PUBLIC_SUPABASE_*
package.json                # CAMBIA: @supabase/supabase-js y @supabase/ssr
```

Convenciones:

- Ningún componente ni pantalla existente importa `lib/supabase/*` en esta spec.
- `database.types.ts` lleva un comentario inicial que indica que se genera con la herramienta MCP `generate_typescript_types` y que no se edita a mano.
- Solo se usa la publishable key. Ninguna variable secreta lleva prefijo `NEXT_PUBLIC_`.

---

## Plan de implementación

Antes del paso 1, leer en `node_modules/next/dist/docs/` las guías de Route Handlers, `cookies()` de `next/headers` y variables de entorno (ver `CLAUDE.md`). Consultar la guía actual de `@supabase/ssr` para Next.js App Router.

1. Instalar `@supabase/supabase-js` y `@supabase/ssr`. Añadir `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` a `.env.template` con valores de ejemplo y comentarios. Verificación: `npm run build` pasa y `.env.template` no contiene claves reales.
2. Generar `lib/supabase/database.types.ts` con la herramienta MCP `generate_typescript_types` y añadir el comentario inicial. Verificación: `npx tsc --noEmit` pasa.
3. Crear `lib/supabase/env.ts`, `lib/supabase/client.ts` y `lib/supabase/server.ts`. Verificación: `npx tsc --noEmit` y `npm run lint` pasan.
4. Crear `app/api/health/supabase/route.ts`. Verificación: con `.env.local` correcto, `curl -i http://localhost:3000/api/health/supabase` devuelve 200 y `{"ok":true,...}`. Sin `NEXT_PUBLIC_SUPABASE_URL` devuelve 503 y `{"ok":false,"error":"config"}`.
5. Revisión final: `npm run lint`, `npx tsc --noEmit` y `npm run build` sin errores. Recorrer `/`, `/biblioteca`, `/salon`, `/acceso` y `/acerca-de` y confirmar que no cambian.

---

## Criterios de aceptación

- [x] `npm run lint`, `npx tsc --noEmit` y `npm run build` terminan sin errores.
- [x] `package.json` incluye `@supabase/supabase-js` y `@supabase/ssr` en `dependencies`.
- [x] `.env.template` documenta `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` sin valores reales.
- [x] `.env.local` sigue ignorado por git.
- [x] Existen `lib/supabase/env.ts`, `client.ts`, `server.ts` y `database.types.ts`.
- [x] Los dos clientes usan el genérico `Database` de `database.types.ts`.
- [x] `lib/supabase/server.ts` lee las cookies con `await cookies()` de `next/headers`.
- [x] Con credenciales válidas, `GET /api/health/supabase` responde 200 con `{ "ok": true, "latencyMs": <número> }`.
- [x] Sin `NEXT_PUBLIC_SUPABASE_URL` o sin `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, la ruta responde 503 con `{ "ok": false, "error": "config" }` y no lanza una excepción sin capturar.
- [x] Con una URL inalcanzable, la ruta responde 503 con `{ "ok": false, "error": "unreachable" }`.
- [x] La respuesta de la ruta lleva `Cache-Control: no-store`.
- [x] El código no contiene ninguna `service_role` key ni secret key.
- [x] No existen `proxy.ts`, `middleware.ts` ni la carpeta `supabase/`.
- [x] Ninguna pantalla existente cambia su comportamiento. `session-provider.tsx` y `auth-form.tsx` no se modifican.

---

## Decisiones tomadas y descartadas

- **Sí:** solo integración base. El usuario la pidió de forma explícita. Auth, tablas y migraciones van en specs propias.
- **No:** incluir Supabase Auth. Toca `/acceso`, el navbar y la sesión, y abre decisiones de login, confirmación de correo y OAuth.
- **Sí:** proyecto remoto existente. Ya está creado y conectado por MCP.
- **No:** proyecto local con Docker. Añade una dependencia de entorno sin necesidad todavía.
- **Sí:** `@supabase/ssr` con clientes separados de servidor y navegador. Es el patrón oficial para App Router y deja lista la gestión de cookies para Auth.
- **No:** `proxy.ts` ahora. Sin sesiones reales no refresca nada. Entra con la spec de Auth.
- **Sí:** publishable key (`sb_publishable_...`). Es el formato actual de Supabase.
- **No:** anon key legacy (JWT). Formato antiguo.
- **Sí:** generar `database.types.ts` ya, aunque el esquema esté vacío. Las specs con tablas solo regeneran el archivo.
- **Sí:** tipos generados con MCP. La CLI de Supabase no se instala en esta spec.
- **Pendiente:** cómo se gestionan las migraciones (CLI con archivos en el repo, MCP con copia en el repo, o solo MCP). Se decide en la primera spec que cree tablas.
- **Sí:** verificación con `GET /api/health/supabase`. Comprueba variables, construcción del cliente y conectividad sin UI nueva.
- **No:** script npm de verificación. Necesita ejecutar TypeScript fuera de Next y no prueba el entorno real del servidor.
- **Sí:** errores genéricos (`config`, `unreachable`) en la respuesta. La ruta es pública y no debe revelar detalles de la configuración.

---

## Riesgos

| Riesgo                                                    | Mitigación                                                                                        |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| La ruta `/api/health/supabase` es pública en producción   | Solo devuelve `ok`, latencia y un código genérico. No expone claves, URL ni mensajes internos.    |
| Faltan variables en el entorno de despliegue              | `getSupabaseEnv()` lanza un error claro y la ruta de salud responde 503 con `config`.             |
| `setAll` falla al llamarse desde un Server Component      | `setAll` va en `try/catch`. El refresco real de sesión llegará con `proxy.ts` en la spec de Auth. |
| El proyecto gratuito de Supabase se pausa por inactividad | La ruta responde 503 con `unreachable`. Reactivar el proyecto desde el dashboard.                 |
| La guía de Supabase o de Next 16 cambia la API de cookies | Leer las guías actuales antes del paso 1, como pide `CLAUDE.md`.                                  |

---

## Qué **no** está en esta spec

- Supabase Auth, `proxy.ts` y OAuth.
- Tablas, RLS y migraciones.
- Migrar el catálogo, la sesión o las puntuaciones fuera de `localStorage` y `lib/data.ts`.
- Clientes con `service_role` o secret key.
- Tests automatizados.

Cada uno, si se aborda, va en su propia spec.
