"use server";

import { GAMES } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

export type SubmitScoreState =
  | { status: "saved" }
  | { status: "invalid" } // juego desconocido, score o nombre fuera de rango
  | { status: "error" }; // Supabase falló o falta configuración

const MAX_SCORE = 10_000_000;
const NAME_RE = /^[A-Z0-9_]{1,10}$/;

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
    score > MAX_SCORE ||
    !NAME_RE.test(name)
  ) {
    return { status: "invalid" };
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase
      .from("scores")
      .insert({ game_id: gameId, player_name: name, score });
    if (error) {
      console.error("[scores] Supabase rechazó el insert:", error.message);
      return { status: "error" };
    }
  } catch (err) {
    console.error("[scores] No se pudo guardar la puntuación:", err);
    return { status: "error" };
  }

  return { status: "saved" };
}
