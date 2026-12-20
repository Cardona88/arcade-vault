"use client";

import { Suspense, useActionState, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "@/components/session-provider";
import {
  requestPasswordReset,
  signIn,
  signInWithProvider,
  signUp,
  type AuthActionState,
} from "@/app/acceso/actions";

type View = "in" | "up" | "forgot";
type Field = "email" | "password" | "alias";

const IDLE: AuthActionState = { status: "idle" };

const SUBMIT_LABEL: Record<View, [idle: string, pending: string]> = {
  in: ["ENTRAR AL VAULT", "ENTRANDO…"],
  up: ["CREAR CUENTA", "CREANDO…"],
  forgot: ["ENVIAR ENLACE", "ENVIANDO…"],
};

function fieldError(state: AuthActionState, field: Field): string | null {
  return state.status === "invalid" && state.field === field ? state.message : null;
}

/** Mensaje general (no ligado a un campo) para cada estado de error. */
function formError(state: AuthActionState): { text: string; tone: "error" | "warn" } | null {
  switch (state.status) {
    case "bad_credentials":
      return { text: "EMAIL O CONTRASEÑA INCORRECTOS", tone: "error" };
    case "email_not_confirmed":
      return {
        text: "CONFIRMA TU CORREO ANTES DE ENTRAR. BUSCA EL ENLACE EN TU BANDEJA DE ENTRADA.",
        tone: "warn",
      };
    case "alias_taken":
      return { text: "ESE ALIAS YA TIENE DUEÑO. PRUEBA CON OTRO.", tone: "error" };
    case "error":
      return { text: "EL SERVIDOR NO RESPONDE. INTÉNTALO DE NUEVO EN UN MOMENTO.", tone: "error" };
    default:
      return null;
  }
}

const URL_ERRORS: Record<string, string> = {
  enlace: "EL ENLACE NO ES VÁLIDO O HA CADUCADO. PIDE UNO NUEVO.",
  oauth: "NO SE PUDO ENTRAR CON GOOGLE O GITHUB. INTÉNTALO DE NUEVO.",
};

function LinkErrorNotice() {
  const params = useSearchParams();
  const message = URL_ERRORS[params.get("error") ?? ""];
  if (!message) return null;
  return (
    <p className="auth-notice warn" role="alert">
      {message}
    </p>
  );
}

/** Botones de Google y GitHub. Deshabilitados mientras se redirige al proveedor. */
function OAuthButtons() {
  const { pending, data } = useFormStatus();
  const sending = pending ? data?.get("provider") : null;
  return (
    <div className="social">
      <button className="btn ghost" type="submit" name="provider" value="google" disabled={pending}>
        {sending === "google" ? "ABRIENDO…" : <>◆&nbsp; GOOGLE</>}
      </button>
      <button className="btn ghost" type="submit" name="provider" value="github" disabled={pending}>
        {sending === "github" ? "ABRIENDO…" : <>▣&nbsp; GITHUB</>}
      </button>
    </div>
  );
}

export function AuthForm() {
  const router = useRouter();
  const { refresh, signOut } = useSession();
  const [view, setView] = useState<View>("in");
  const [email, setEmail] = useState("");
  const [alias, setAlias] = useState("");
  // Resultados ya vistos: al cambiar de vista dejan de mostrarse.
  const [dismissed, setDismissed] = useState<AuthActionState[]>([]);

  const [inState, inAction, inPending] = useActionState(signIn, IDLE);
  const [upState, upAction, upPending] = useActionState(signUp, IDLE);
  const [forgotState, forgotAction, forgotPending] = useActionState(requestPasswordReset, IDLE);

  const byView = {
    in: [inState, inAction, inPending],
    up: [upState, upAction, upPending],
    forgot: [forgotState, forgotAction, forgotPending],
  } as const;
  const [state, action, pending] = byView[view];

  useEffect(() => {
    if (inState.status !== "ok") return;
    void refresh().then(() => router.push("/"));
  }, [inState, refresh, router]);

  const goTo = (next: View) => {
    setDismissed((prev) => [...prev, state]);
    setView(next);
  };

  const guest = async () => {
    await signOut();
    router.push("/");
  };

  const shown = dismissed.includes(state) ? IDLE : state;
  const mailSent = shown.status === "check_email";
  const general = formError(shown);
  const emailError = fieldError(shown, "email");
  const passwordError = fieldError(shown, "password");
  const aliasError = fieldError(shown, "alias");

  return (
    <div className="av-auth-wrap fade-in">
      <div className="auth-card">
        <div className="auth-header">
          <div className="mark"></div>
          <h2 className="neon-cyan">ARCADE VAULT</h2>
          <div className="auth-sub">ACCESO AL SISTEMA · v2.6</div>
        </div>

        <Suspense fallback={null}>
          <LinkErrorNotice />
        </Suspense>

        {mailSent ? (
          <div className="auth-mail slide-in" role="status">
            <div className="auth-mail-icon" aria-hidden="true"></div>
            <h3>REVISA TU CORREO</h3>
            <p>
              {view === "up"
                ? "Te enviamos un enlace para confirmar la cuenta a"
                : "Si hay una cuenta con ese correo, te enviamos un enlace para cambiar la contraseña a"}
            </p>
            <p className="auth-mail-to">{email}</p>
            <p className="auth-mail-hint">
              {view === "up"
                ? "Ábrelo para activar tu alias y entrar al vault."
                : "El enlace caduca en una hora."}
            </p>
            <button
              type="button"
              className="btn ghost"
              style={{ width: "100%" }}
              onClick={() => goTo("in")}
            >
              VOLVER A INICIAR SESIÓN
            </button>
          </div>
        ) : (
          <>
            {view === "forgot" ? (
              <div className="auth-forgot-head">
                <h3>RECUPERAR CONTRASEÑA</h3>
                <p>Escribe tu correo y te enviamos un enlace para elegir una contraseña nueva.</p>
              </div>
            ) : (
              <div className="auth-tabs" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={view === "in"}
                  className={view === "in" ? "on" : ""}
                  onClick={() => goTo("in")}
                >
                  INICIAR SESIÓN
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={view === "up"}
                  className={view === "up" ? "on" : ""}
                  onClick={() => goTo("up")}
                >
                  CREAR CUENTA
                </button>
              </div>
            )}

            <form action={action} noValidate>
              {view === "up" && (
                <div className={"field slide-in" + (aliasError ? " has-error" : "")}>
                  <label htmlFor="av-alias">Alias</label>
                  <input
                    id="av-alias"
                    name="alias"
                    value={alias}
                    onChange={(e) => setAlias(e.target.value.toUpperCase())}
                    placeholder="PX_KAI"
                    maxLength={10}
                    autoComplete="username"
                    autoCapitalize="characters"
                    spellCheck={false}
                    aria-invalid={aliasError ? true : undefined}
                    aria-describedby="av-alias-help"
                  />
                  <span id="av-alias-help" className={aliasError ? "field-error" : "field-help"}>
                    {aliasError ?? "Así apareces en el salón de la fama. Hasta 10: A-Z, 0-9 y _"}
                  </span>
                </div>
              )}

              <div className={"field" + (emailError ? " has-error" : "")}>
                <label htmlFor="av-email">Correo electrónico</label>
                <input
                  id="av-email"
                  name="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="jugador@vault.gg"
                  autoComplete="email"
                  spellCheck={false}
                  aria-invalid={emailError ? true : undefined}
                  aria-describedby={emailError ? "av-email-error" : undefined}
                />
                {emailError && (
                  <span id="av-email-error" className="field-error">
                    {emailError}
                  </span>
                )}
              </div>

              {view !== "forgot" && (
                <div className={"field" + (passwordError ? " has-error" : "")}>
                  <div className="field-row">
                    <label htmlFor="av-pass">Contraseña</label>
                    {view === "in" && (
                      <button type="button" className="auth-link" onClick={() => goTo("forgot")}>
                        ¿Olvidaste tu contraseña?
                      </button>
                    )}
                  </div>
                  <input
                    id="av-pass"
                    name="password"
                    type="password"
                    placeholder="••••••••"
                    autoComplete={view === "up" ? "new-password" : "current-password"}
                    aria-invalid={passwordError ? true : undefined}
                    aria-describedby={passwordError || view === "up" ? "av-pass-help" : undefined}
                  />
                  {(passwordError || view === "up") && (
                    <span
                      id="av-pass-help"
                      className={passwordError ? "field-error" : "field-help"}
                    >
                      {passwordError ?? "8 caracteres o más"}
                    </span>
                  )}
                </div>
              )}

              {general && (
                <p className={"auth-notice " + general.tone} role="alert">
                  {general.text}
                </p>
              )}

              <button
                className="btn lg"
                type="submit"
                disabled={pending}
                aria-busy={pending}
                style={{ width: "100%", marginTop: 8 }}
              >
                {SUBMIT_LABEL[view][pending ? 1 : 0]}
              </button>
            </form>

            {view === "forgot" ? (
              <button
                type="button"
                className="btn ghost"
                style={{ width: "100%", marginTop: 10 }}
                onClick={() => goTo("in")}
              >
                VOLVER A INICIAR SESIÓN
              </button>
            ) : (
              <button
                type="button"
                className="btn ghost"
                style={{ width: "100%", marginTop: 10 }}
                onClick={guest}
              >
                JUGAR COMO INVITADO
              </button>
            )}

            {view !== "forgot" && (
              <>
                <div className="auth-divider">O CONTINÚA CON</div>
                <form action={signInWithProvider}>
                  <OAuthButtons />
                </form>
              </>
            )}
          </>
        )}

        <div className="auth-foot">AL ENTRAR ACEPTAS LOS TÉRMINOS DEL SALÓN ARCADE</div>
      </div>
    </div>
  );
}
