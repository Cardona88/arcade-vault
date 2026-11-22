import type { Metadata } from "next";
import { Suspense } from "react";
import { HallOfFame, HallTabs } from "@/components/hall-of-fame";
import { LeaderboardLoading, LeaderboardTable } from "@/components/leaderboard-table";
import { GAMES } from "@/lib/data";

export const metadata: Metadata = {
  title: "Salón de la Fama · Arcade Vault",
};

// Sin parámetro o con un id desconocido se usa el primer juego.
function resolveGameId(value: string | string[] | undefined): string {
  const id = Array.isArray(value) ? value[0] : value;
  return GAMES.some((g) => g.id === id) ? id! : GAMES[0].id;
}

async function SalonContent({
  searchParams,
}: {
  searchParams: PageProps<"/salon">["searchParams"];
}) {
  const gameId = resolveGameId((await searchParams).juego);
  return (
    <>
      <HallTabs activeId={gameId} />
      {/* key: al cambiar de pestaña se vuelve a mostrar el fallback. */}
      <Suspense key={gameId} fallback={<LeaderboardLoading />}>
        <LeaderboardTable gameId={gameId} />
      </Suspense>
    </>
  );
}

export default function SalonPage(props: PageProps<"/salon">) {
  return (
    <HallOfFame>
      <Suspense
        fallback={
          <>
            <HallTabs activeId={null} />
            <LeaderboardLoading />
          </>
        }
      >
        <SalonContent searchParams={props.searchParams} />
      </Suspense>
    </HallOfFame>
  );
}
