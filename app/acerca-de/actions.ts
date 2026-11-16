"use server";

import { Resend } from "resend";

export type ContactState =
  | { status: "idle" }
  | { status: "sent"; name: string }
  | { status: "invalid" } // faltan campos o el correo no es válido
  | { status: "error" }; // Resend falló o falta configuración

const MAX_NAME = 80;
const MAX_EMAIL = 120;
const MAX_MSG = 2000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function field(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function sendContactMessage(
  _prev: ContactState,
  formData: FormData,
): Promise<ContactState> {
  const name = field(formData, "name");
  const email = field(formData, "email");
  const msg = field(formData, "msg");

  // Honeypot: una persona no ve este campo. Si llega relleno, fingimos éxito sin enviar.
  if (field(formData, "website") !== "") {
    return { status: "sent", name };
  }

  if (
    !name ||
    !email ||
    !msg ||
    name.length > MAX_NAME ||
    email.length > MAX_EMAIL ||
    msg.length > MAX_MSG ||
    !EMAIL_RE.test(email)
  ) {
    return { status: "invalid" };
  }

  // La clave solo se lee aquí, en el servidor. Nunca lleva prefijo NEXT_PUBLIC_.
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.CONTACT_TO_EMAIL;
  const from = process.env.CONTACT_FROM_EMAIL;
  if (!apiKey || !to || !from) {
    console.error(
      "[contacto] Falta configuración: RESEND_API_KEY, CONTACT_TO_EMAIL o CONTACT_FROM_EMAIL.",
    );
    return { status: "error" };
  }

  try {
    const resend = new Resend(apiKey);
    const { error } = await resend.emails.send({
      from,
      to,
      replyTo: email,
      subject: `[Arcade Vault] Mensaje de ${name}`,
      text: `Nombre: ${name}\nCorreo: ${email}\nMensaje:\n${msg}`,
    });
    if (error) {
      console.error("[contacto] Resend rechazó el envío:", error.name, error.message);
      return { status: "error" };
    }
  } catch (err) {
    console.error("[contacto] Error al llamar a Resend:", err);
    return { status: "error" };
  }

  return { status: "sent", name };
}
