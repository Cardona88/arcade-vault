// Verifica los enlaces de los correos de Supabase Auth (SPEC 18):
// /auth/confirm?token_hash=…&type=email|recovery&next=/ruta
// Usa token_hash + verifyOtp, que funciona aunque el enlace se abra en otro
// navegador o dispositivo.

import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/auth/safe-next";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_TYPES: EmailOtpType[] = ["email", "signup", "recovery"];

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = safeNext(searchParams.get("next"));

  if (tokenHash && type && ALLOWED_TYPES.includes(type)) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
      if (!error) return NextResponse.redirect(new URL(next, request.url));
      console.error("[auth] verifyOtp falló:", error.code, error.message);
    } catch (err) {
      console.error("[auth] /auth/confirm lanzó una excepción:", err);
    }
  }

  return NextResponse.redirect(new URL("/acceso?error=enlace", request.url));
}
