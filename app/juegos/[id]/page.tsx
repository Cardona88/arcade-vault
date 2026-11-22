import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { GameDetail } from "@/components/game-detail";
import { LeaderboardLoading, LeaderboardTable } from "@/components/leaderboard-table";
import { GAMES } from "@/lib/data";

export function generateStaticParams() {
  return GAMES.map((g) => ({ id: g.id }));
}

export async function generateMetadata(
  props: PageProps<"/juegos/[id]">,
): Promise<Metadata> {
  const { id } = await props.params;
  const game = GAMES.find((g) => g.id === id);
  return { title: game ? `${game.title} · Arcade Vault` : "Arcade Vault" };
}

// params es dato de URL: se lee dentro de <Suspense> para no bloquear el App Shell.
async function GameContent({ params }: { params: PageProps<"/juegos/[id]">["params"] }) {
  const { id } = await params;
  const game = GAMES.find((g) => g.id === id);
  if (!game) notFound();
  return (
    <GameDetail
      game={game}
      ranking={
        <Suspense fallback={<LeaderboardLoading variant="compact" />}>
          <LeaderboardTable gameId={game.id} variant="compact" />
        </Suspense>
      }
    />
  );
}

export default function GamePage(props: PageProps<"/juegos/[id]">) {
  return (
    <Suspense fallback={null}>
      <GameContent params={props.params} />
    </Suspense>
  );
}
