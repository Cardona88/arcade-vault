"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/session-provider";
import { updatePassword, type AuthActionState } from "@/app/acceso/actions";
import { createClient } from "@/lib/supabase/client";

const IDLE: AuthActionState = { status: "idle" };

type Check = "checking" | "ready" | "expired";

export function NewPasswordForm() {
  const router = useRouter();
  const { refresh } = useSession();
  // La sesión de recuperación la crea /auth/confirm al abrir el enlace del correo.
  const [check, setCheck] = useState<Check>("checking");
  const [state, action, pending] = useActionState(updatePassword, IDLE);

  useEffect(() => {
    let active = true;
    createClient()
      .auth.getUser()
      .then(({ data: { user } }) => {
        if (active) setCheck(user ? "ready" : "expired");
      })
      .catch(() => {
        if (active) setCheck("expired");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (state.status !== "ok") return;
    void refresh().then(() => router.push("/"));
  }, [state, refresh, router]);

  const passwordError = state.status === "invalid" ? state.message : null;

  return (
    <div className="av-auth-wrap fade-in">
      <div className="auth-card">
        <div className="auth-header">
          <div className="mark"></div>
          <h2 className="neon-cyan">ARCADE VAULT</h2>
          <div className="auth-sub">NUEVA CONTRASEÑA</div>
        </div>

        {check === "checking" && (
          <p className="auth-checking" role="status">
            COMPROBANDO EL ENLACE…
          </p>
        )}

        {check === "expired" && (
          <div className="auth-forgot-head" role="alert">
            <h3 className="auth-expired">ENLACE CADUCADO</h3>
            <p>
              El enlace para cambiar la contraseña ya no sirve. Pide uno nuevo desde «¿Olvidaste tu
              contraseña?».
            </p>
            <Link href="/acceso" className="btn ghost" style={{ width: "100%", marginTop: 18 }}>
              VOLVER AL ACCESO
            </Link>
          </div>
        )}

        {check === "ready" && (
          <>
            <div className="auth-forgot-head">
              <h3>ELIGE UNA CONTRASEÑA</h3>
              <p>Al guardarla entras al vault con ella. La anterior deja de funcionar.</p>
            </div>
            <form action={action} noValidate>
              <div className={"field" + (passwordError ? " has-error" : "")}>
                <label htmlFor="av-new-pass">Nueva contraseña</label>
                <input
                  id="av-new-pass"
                  name="password"
                  type="password"
                  placeholder="••••••••"
                  autoComplete="new-password"
                  aria-invalid={passwordError ? true : undefined}
                  aria-describedby="av-new-pass-help"
                />
                <span id="av-new-pass-help" className="field-help">
                  8 caracteres o más
                </span>
              </div>
              <div className={"field" + (passwordError ? " has-error" : "")}>
                <label htmlFor="av-new-pass-2">Repite la contraseña</label>
                <input
                  id="av-new-pass-2"
                  name="confirm"
                  type="password"
                  placeholder="••••••••"
                  autoComplete="new-password"
                  aria-invalid={passwordError ? true : undefined}
                  aria-describedby={passwordError ? "av-new-pass-error" : undefined}
                />
                {passwordError && (
                  <span id="av-new-pass-error" className="field-error">
                    {passwordError}
                  </span>
                )}
              </div>

              {state.status === "error" && (
                <p className="auth-notice error" role="alert">
                  NO SE PUDO GUARDAR. SI EL ENLACE CADUCÓ, PIDE UNO NUEVO DESDE EL ACCESO.
                </p>
              )}

              <button
                className="btn lg"
                type="submit"
                disabled={pending}
                aria-busy={pending}
                style={{ width: "100%", marginTop: 8 }}
              >
                {pending ? "GUARDANDO…" : "GUARDAR Y ENTRAR"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
