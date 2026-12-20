// Refresca la cookie de sesión de Supabase Auth en cada petición (SPEC 18).
// No protege rutas: solo mantiene viva la sesión para Server Components,
// Server Actions y Route Handlers.

import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/lib/supabase/database.types";
import { getSupabaseEnv } from "@/lib/supabase/env";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, publishableKey } = getSupabaseEnv();

  const supabase = createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        // Cabeceras de no-caché para que un CDN no guarde la cookie de otro usuario.
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  // No poner código entre createServerClient y getUser(): getUser() valida el
  // token con Supabase y dispara el refresco de la cookie si ha caducado.
  await supabase.auth.getUser();

  return response;
}

export const config = {
  matcher: [
    // Todo salvo estáticos de Next, imágenes, favicon y assets de juegos.
    "/((?!_next/static|_next/image|favicon.ico|games/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp3|wav|ogg)$).*)",
  ],
};
