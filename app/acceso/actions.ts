"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AuthActionState =
  | { status: "idle" }
  | { status: "ok" } // signIn / updatePassword
  | { status: "check_email" } // signUp / requestPasswordReset
  | { status: "invalid"; field: "email" | "password" | "alias"; message: string }
  | { status: "alias_taken" }
  | { status: "bad_credentials" } // email o contraseña incorrectos
  | { status: "email_not_confirmed" }
  | { status: "error" }; // Supabase falló o falta configuración

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALIAS_RE = /^[A-Z0-9_]{1,10}$/;
const MIN_PASSWORD = 8;
const MAX_PASSWORD = 72; // límite de bcrypt en Supabase Auth
const MAX_EMAIL = 254;

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function readEmail(formData: FormData): string | null {
  const email = text(formData, "email").trim().toLowerCase();
  return email.length <= MAX_EMAIL && EMAIL_RE.test(email) ? email : null;
}

function checkPassword(password: string): AuthActionState | null {
  if (password.length < MIN_PASSWORD) {
    return {
      status: "invalid",
      field: "password",
      message: `LA CONTRASEÑA NECESITA ${MIN_PASSWORD} CARACTERES O MÁS`,
    };
  }
  if (password.length > MAX_PASSWORD) {
    return {
      status: "invalid",
      field: "password",
      message: `LA CONTRASEÑA ADMITE ${MAX_PASSWORD} CARACTERES COMO MÁXIMO`,
    };
  }
  return null;
}

const INVALID_EMAIL: AuthActionState = {
  status: "invalid",
  field: "email",
  message: "ESCRIBE UN CORREO VÁLIDO",
};

async function aliasExists(alias: string): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id")
    .eq("alias", alias)
    .maybeSingle();
  if (error) throw error;
  return data !== null;
}

export async function signIn(_prev: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const email = readEmail(formData);
  if (!email) return INVALID_EMAIL;
  const password = text(formData, "password");
  if (!password) {
    return { status: "invalid", field: "password", message: "ESCRIBE TU CONTRASEÑA" };
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      if (error.code === "invalid_credentials") return { status: "bad_credentials" };
      if (error.code === "email_not_confirmed") return { status: "email_not_confirmed" };
      console.error("[auth] signIn falló:", error.code, error.message);
      return { status: "error" };
    }
  } catch (err) {
    console.error("[auth] signIn lanzó una excepción:", err);
    return { status: "error" };
  }

  return { status: "ok" };
}

export async function signUp(_prev: AuthActionState, formData: FormData): Promise<AuthActionState> {
  const alias = text(formData, "alias").trim().toUpperCase();
  if (!ALIAS_RE.test(alias)) {
    return {
      status: "invalid",
      field: "alias",
      message: "ALIAS: 1-10 CARACTERES, SOLO LETRAS, NÚMEROS Y _",
    };
  }
  const email = readEmail(formData);
  if (!email) return INVALID_EMAIL;
  const password = text(formData, "password");
  const passwordError = checkPassword(password);
  if (passwordError) return passwordError;

  try {
    // Comprobación previa para dar un error claro. El índice único de
    // profiles cubre la carrera entre dos registros simultáneos.
    if (await aliasExists(alias)) return { status: "alias_taken" };

    const supabase = await createClient();
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { alias } },
    });
    if (error) {
      if (error.code === "weak_password") {
        return { status: "invalid", field: "password", message: "CONTRASEÑA DEMASIADO DÉBIL" };
      }
      // Si el trigger falla, Supabase responde «Database error saving new user».
      if (await aliasExists(alias)) return { status: "alias_taken" };
      console.error("[auth] signUp falló:", error.code, error.message);
      return { status: "error" };
    }
  } catch (err) {
    console.error("[auth] signUp lanzó una excepción:", err);
    return { status: "error" };
  }

  // Con «Confirm email» activo no se inicia sesión hasta confirmar el correo.
  return { status: "check_email" };
}

export async function signOut(): Promise<void> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signOut();
    if (error) console.error("[auth] signOut falló:", error.code, error.message);
  } catch (err) {
    console.error("[auth] signOut lanzó una excepción:", err);
  }
}

export async function requestPasswordReset(
  _prev: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = readEmail(formData);
  if (!email) return INVALID_EMAIL;

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email);
    if (error) console.error("[auth] requestPasswordReset falló:", error.code, error.message);
  } catch (err) {
    console.error("[auth] requestPasswordReset lanzó una excepción:", err);
  }

  // Siempre la misma respuesta, exista o no la cuenta: evita enumerar emails.
  return { status: "check_email" };
}

export async function updatePassword(
  _prev: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const password = text(formData, "password");
  const passwordError = checkPassword(password);
  if (passwordError) return passwordError;
  if (text(formData, "confirm") !== password) {
    return { status: "invalid", field: "password", message: "LAS CONTRASEÑAS NO COINCIDEN" };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { status: "error" };

    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      if (error.code === "same_password") {
        return {
          status: "invalid",
          field: "password",
          message: "LA NUEVA CONTRASEÑA DEBE SER DISTINTA",
        };
      }
      if (error.code === "weak_password") {
        return { status: "invalid", field: "password", message: "CONTRASEÑA DEMASIADO DÉBIL" };
      }
      console.error("[auth] updatePassword falló:", error.code, error.message);
      return { status: "error" };
    }
  } catch (err) {
    console.error("[auth] updatePassword lanzó una excepción:", err);
    return { status: "error" };
  }

  return { status: "ok" };
}

const OAUTH_PROVIDERS = ["google", "github"] as const;
type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];

function isOAuthProvider(value: unknown): value is OAuthProvider {
  return OAUTH_PROVIDERS.includes(value as OAuthProvider);
}

/** Origen del sitio para la URL de vuelta de OAuth. */
async function siteOrigin(): Promise<string> {
  const h = await headers();
  const origin = h.get("origin");
  if (origin) return origin;
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/**
 * Inicia el acceso con Google o GitHub. Con el cliente de servidor, el
 * code_verifier de PKCE queda en una cookie que /auth/callback usa después.
 */
export async function signInWithProvider(formData: FormData): Promise<void> {
  const provider = formData.get("provider");
  if (!isOAuthProvider(provider)) redirect("/acceso?error=oauth");

  let url: string | null = null;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${await siteOrigin()}/auth/callback` },
    });
    if (error) console.error("[auth] signInWithOAuth falló:", error.code, error.message);
    url = data.url;
  } catch (err) {
    console.error("[auth] signInWithOAuth lanzó una excepción:", err);
  }

  // redirect() lanza una excepción propia: fuera del try.
  redirect(url ?? "/acceso?error=oauth");
}
