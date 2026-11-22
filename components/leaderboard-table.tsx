// Ranking real de un juego: podio + tabla (Salón de la Fama) o lista compacta
// (ficha del juego). Server Component: lee Supabase en el servidor y debe ir
// dentro de <Suspense fallback={<LeaderboardLoading />}>.

import Link from "next/link";
import type { ScoreRow } from "@/lib/data";
import { getLeaderboard } from "@/lib/leaderboard";

const fmt = (n: number) => n.toLocaleString("es-ES");
const rank = (n: number) => String(n).padStart(2, "0");
const topClass = (i: number) => (i === 0 ? " top1" : i === 1 ? " top2" : i === 2 ? " top3" : "");

type Variant = "hall" | "compact";

export async function LeaderboardTable({
  gameId,
  variant = "hall",
}: {
  gameId: string;
  variant?: Variant;
}) {
  const result = await getLeaderboard(gameId);

  if (!result.ok) {
    return (
      <div className={"lb-state error " + variant} role="alert">
        <div className="lb-state-title">NO SE PUDO CARGAR EL RANKING</div>
      </div>
    );
  }

  if (result.rows.length === 0) {
    return (
      <div className={"lb-state empty " + variant}>
        <div className="lb-state-title">AÚN NO HAY PUNTUACIONES. ¡SÉ EL PRIMERO!</div>
        <Link href={`/juegos/${gameId}/jugar`} className="btn yellow">
          JUGAR
        </Link>
      </div>
    );
  }

  return variant === "compact" ? (
    <CompactList rows={result.rows} />
  ) : (
    <>
      <Podium rows={result.rows} />
      <HallTable rows={result.rows} />
    </>
  );
}

export function LeaderboardLoading({ variant = "hall" }: { variant?: Variant }) {
  return (
    <div className={"lb-state loading " + variant} aria-busy="true">
      <div className="lb-state-title">CARGANDO RANKING...</div>
    </div>
  );
}

function PodiumSlot({ row, place }: { row?: ScoreRow; place: 1 | 2 | 3 }) {
  // Hueco vacío para que cada puesto conserve su columna.
  if (!row) return <div aria-hidden="true" />;
  const cls = place === 1 ? "gold" : place === 2 ? "silver" : "bronze";
  return (
    <div className={"podium-slot " + cls}>
      {place === 1 && (
        <div
          className="pixel"
          style={{ fontSize: 9, color: "var(--gold)", letterSpacing: "0.18em" }}
        >
          CAMPEÓN
        </div>
      )}
      <div className="rank-num" style={place === 1 ? { fontSize: 36, marginTop: 4 } : undefined}>
        {rank(place)}
      </div>
      <div className="name">{row.name}</div>
      <div className="score" style={place === 1 ? { fontSize: 20 } : undefined}>
        {fmt(row.score)}
      </div>
      <div className="date">{row.date}</div>
    </div>
  );
}

function Podium({ rows }: { rows: ScoreRow[] }) {
  return (
    <div className="podium">
      <PodiumSlot row={rows[1]} place={2} />
      <PodiumSlot row={rows[0]} place={1} />
      <PodiumSlot row={rows[2]} place={3} />
    </div>
  );
}

function HallTable({ rows }: { rows: ScoreRow[] }) {
  return (
    <div className="hall-table">
      <div className="th">
        <div>RANGO</div>
        <div>JUGADOR</div>
        <div>PUNTUACIÓN</div>
        <div>FECHA</div>
      </div>
      {rows.map((r, i) => (
        <div key={r.name} className={"tr" + topClass(i)} style={{ animationDelay: `${i * 50}ms` }}>
          <div className="rk">#{rank(r.rank)}</div>
          <div className="pl">{r.name}</div>
          <div className="sc">{fmt(r.score)}</div>
          <div className="dt">{r.date}</div>
        </div>
      ))}
    </div>
  );
}

function CompactList({ rows }: { rows: ScoreRow[] }) {
  return (
    <>
      {rows.map((r, i) => (
        <div key={r.name} className={"lb-row" + topClass(i)}>
          <div className="rk">#{rank(r.rank)}</div>
          <div className="pl">
            {r.name}
            <div style={{ fontSize: 10, color: "var(--ink-faint)", letterSpacing: "0.1em" }}>
              {r.date}
            </div>
          </div>
          <div className="sc">{fmt(r.score)}</div>
        </div>
      ))}
    </>
  );
}
