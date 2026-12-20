// Vuelta del flujo OAuth de Google y GitHub (SPEC 18, ampliación):
// /auth/callback?code=…&next=/ruta
// Canjea el code por la sesión con el code_verifier de PKCE que guardó la
// Server Action signInWithProvider en una cookie.

import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/auth/safe-next";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNext(searchParams.get("next"));

  if (code) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) return NextResponse.redirect(new URL(next, request.url));
      console.error("[auth] exchangeCodeForSession falló:", error.code, error.message);
    } catch (err) {
      console.error("[auth] /auth/callback lanzó una excepción:", err);
    }
  } else {
    // El proveedor devuelve ?error=… si el usuario cancela o algo falla.
    const providerError = searchParams.get("error_description") ?? searchParams.get("error");
    if (providerError) console.error("[auth] El proveedor OAuth devolvió un error:", providerError);
  }

  return NextResponse.redirect(new URL("/acceso?error=oauth", request.url));
}
