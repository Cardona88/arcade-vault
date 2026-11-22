// Lectura del ranking real desde Supabase. Solo se usa en el servidor.

import { connection } from "next/server";
import type { ScoreRow } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";

export type LeaderboardResult =
  | { ok: true; rows: ScoreRow[] } // rows puede estar vacío
  | { ok: false };

// "DD/MM/AAAA" a partir de un timestamp ISO.
function formatDate(iso: string): string {
  const d = new Date(iso);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getFullYear()}`;
}

export async function getLeaderboard(gameId: string, limit = 10): Promise<LeaderboardResult> {
  // Datos por petición. Fuera del try: durante el prerender esta promesa queda
  // pendiente a propósito y no debe tratarse como un error.
  await connection();

  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("leaderboard")
      .select("player_name, score, created_at")
      .eq("game_id", gameId)
      .order("score", { ascending: false })
      .order("created_at", { ascending: true })
      .limit(limit);

    if (error) {
      console.error("[leaderboard] Supabase devolvió un error:", error.message);
      return { ok: false };
    }

    const rows: ScoreRow[] = (data ?? []).map((row, i) => ({
      rank: i + 1,
      name: row.player_name ?? "",
      score: row.score ?? 0,
      date: row.created_at ? formatDate(row.created_at) : "",
    }));

    return { ok: true, rows };
  } catch (err) {
    console.error("[leaderboard] No se pudo leer el ranking:", err);
    return { ok: false };
  }
}
