// GET /api/health/supabase — comprueba la conexión con Supabase.
// Respuesta pública: solo devuelve ok, latencia y un código de error genérico.
// El detalle de cualquier fallo va únicamente al log del servidor.

import { connection } from "next/server";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

type HealthResponse =
  | { ok: true; latencyMs: number }
  | { ok: false; error: "config" | "unreachable" };

const HEADERS = { "Cache-Control": "no-store" };

function respond(body: HealthResponse, status: number) {
  return Response.json(body, { status, headers: HEADERS });
}

export async function GET() {
  // cacheComponents está activo: sin esto el build intentaría prerenderizar
  // la ruta. La comprobación solo tiene sentido en tiempo de petición.
  await connection();

  let url: string;
  let publishableKey: string;

  try {
    ({ url, publishableKey } = getSupabaseEnv());
    await createClient();
  } catch (err) {
    console.error("[health/supabase] configuración inválida:", err);
    return respond({ ok: false, error: "config" }, 503);
  }

  const start = performance.now();
  try {
    const res = await fetch(`${url}/auth/v1/health`, {
      headers: { apikey: publishableKey },
      cache: "no-store",
    });
    if (!res.ok) {
      console.error(`[health/supabase] respuesta HTTP ${res.status}`);
      return respond({ ok: false, error: "unreachable" }, 503);
    }
  } catch (err) {
    console.error("[health/supabase] petición fallida:", err);
    return respond({ ok: false, error: "unreachable" }, 503);
  }

  const latencyMs = Math.round(performance.now() - start);
  return respond({ ok: true, latencyMs }, 200);
}
