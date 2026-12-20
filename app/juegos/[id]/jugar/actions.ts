"use server";

import { GAMES } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

export type SubmitScoreState =
  | { status: "saved" }
  | { status: "invalid" } // juego desconocido, score o nombre fuera de rango
  | { status: "name_taken" } // invitado con un alias registrado
  | { status: "error" }; // Supabase falló o falta configuración

const MAX_SCORE = 10_000_000;
const NAME_RE = /^[A-Z0-9_]{1,10}$/;

/**
 * Guarda una puntuación. Con sesión, el alias y el user_id salen del servidor
 * (getUser + profiles) y se ignora `name`. Sin sesión, `name` es libre salvo
 * que sea el alias de un usuario registrado. RLS aplica las mismas reglas.
 */
export async function submitScore(input: {
  gameId: string;
  name: string;
  score: number;
}): Promise<SubmitScoreState> {
  // La entrada llega del cliente: no confiar en sus tipos.
  const gameId = typeof input?.gameId === "string" ? input.gameId : "";
  const name = typeof input?.name === "string" ? input.name.trim() : "";
  const score = input?.score;

  if (
    !GAMES.some((g) => g.id === gameId) ||
    typeof score !== "number" ||
    !Number.isInteger(score) ||
    score < 0 ||
    score > MAX_SCORE
  ) {
    return { status: "invalid" };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("alias")
        .eq("id", user.id)
        .maybeSingle();
      if (profileError || !profile) {
        console.error("[scores] Usuario sin perfil legible:", profileError?.message ?? user.id);
        return { status: "error" };
      }
      const { error } = await supabase
        .from("scores")
        .insert({ game_id: gameId, player_name: profile.alias, score, user_id: user.id });
      if (error) {
        console.error("[scores] Supabase rechazó el insert (registrado):", error.message);
        return { status: "error" };
      }
      return { status: "saved" };
    }

    if (!NAME_RE.test(name)) return { status: "invalid" };

    const { data: owner, error: ownerError } = await supabase
      .from("profiles")
      .select("id")
      .eq("alias", name)
      .maybeSingle();
    if (ownerError) {
      console.error("[scores] No se pudo comprobar el alias:", ownerError.message);
      return { status: "error" };
    }
    if (owner) return { status: "name_taken" };

    const { error } = await supabase
      .from("scores")
      .insert({ game_id: gameId, player_name: name, score });
    if (error) {
      console.error("[scores] Supabase rechazó el insert (invitado):", error.message);
      return { status: "error" };
    }
  } catch (err) {
    console.error("[scores] No se pudo guardar la puntuación:", err);
    return { status: "error" };
  }

  return { status: "saved" };
}
