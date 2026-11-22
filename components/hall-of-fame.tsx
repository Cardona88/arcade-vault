// Salón de la Fama: cabecera, pestañas por juego y marco de la página.
// Sin estado: la pestaña activa llega desde ?juego= y cada pestaña es un enlace.

import type { ReactNode } from "react";
import Link from "next/link";
import { GAMES } from "@/lib/data";

export function HallOfFame({ children }: { children: ReactNode }) {
  return (
    <div className="av-hall fade-in">
      <div className="hall-head">
        <h1>SALÓN DE LA FAMA</h1>
        <p className="pixel" style={{ fontSize: 10 }}>
          LOS NOMBRES QUE NUNCA SE BORRAN DE LA PANTALLA
        </p>
      </div>

      {children}

      <div style={{ textAlign: "center", marginTop: 32 }}>
        <Link href="/biblioteca" className="btn lg">
          VOLVER A LA BIBLIOTECA
        </Link>
      </div>
    </div>
  );
}

export function HallTabs({ activeId }: { activeId: string | null }) {
  return (
    <nav className="hall-tabs" aria-label="Juegos">
      {GAMES.map((g) => (
        <Link
          key={g.id}
          href={`/salon?juego=${g.id}`}
          className={"chip" + (activeId === g.id ? " active" : "")}
          aria-current={activeId === g.id ? "page" : undefined}
          scroll={false}
        >
          {g.title}
        </Link>
      ))}
    </nav>
  );
}
