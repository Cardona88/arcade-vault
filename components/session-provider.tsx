"use client";

// Sesión de usuario sobre Supabase Auth (SPEC 18). Se carga en el cliente al
// montar y no en el layout raíz: con cacheComponents, leer cookies en
// app/layout.tsx haría dinámicas todas las páginas.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { signOut as signOutAction } from "@/app/acceso/actions";
import type { SessionUser } from "@/lib/data";
import { createClient } from "@/lib/supabase/client";

// Clave de la sesión simulada anterior. Se borra sin migrar.
const LEGACY_USER_KEY = "av_user";

interface SessionContextValue {
  user: SessionUser | null;
  /** Vuelve a leer la sesión (tras signIn o updatePassword en el servidor). */
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

async function loadUser(): Promise<SessionUser | null> {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("alias")
    .eq("id", user.id)
    .maybeSingle();
  if (error) console.error("[auth] No se pudo leer el perfil:", error.message);
  if (!profile) return null;

  return { id: user.id, name: profile.alias, email: user.email ?? "" };
}

export function SessionProvider({ children }: { children: ReactNode }) {
  // Primer render siempre "sin sesión" para no romper la hidratación.
  const [user, setUser] = useState<SessionUser | null>(null);

  const refresh = useCallback(async () => {
    try {
      setUser(await loadUser());
    } catch (err) {
      console.error("[auth] No se pudo cargar la sesión:", err);
      setUser(null);
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.removeItem(LEGACY_USER_KEY);
    } catch {
      // localStorage bloqueado: nada que borrar.
    }

    let active = true;
    const load = () => {
      loadUser()
        .then((u) => {
          if (active) setUser(u);
        })
        .catch((err) => {
          console.error("[auth] No se pudo cargar la sesión:", err);
          if (active) setUser(null);
        });
    };
    load();

    const supabase = createClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "INITIAL_SESSION") return;
      // Llamar a Supabase dentro del callback puede bloquear el cliente:
      // se difiere al siguiente tick.
      setTimeout(load, 0);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const signOut = useCallback(async () => {
    await signOutAction();
    await refresh();
  }, [refresh]);

  const value = useMemo(() => ({ user, refresh, signOut }), [user, refresh, signOut]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession debe usarse dentro de <SessionProvider>");
  return ctx;
}
