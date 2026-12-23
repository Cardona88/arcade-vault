import type { Metadata } from "next";
import { PokemonCounter } from "@/components/pokemon-counter";

export const metadata: Metadata = {
  title: "Contador Pokémon — Arcade Vault",
  description: "Cada clic suma uno al contador y muestra el Pokémon con ese número.",
};

export default function CounterPage() {
  return (
    <div className="av-counter-page fade-in">
      <h1 className="av-counter-title">Contador Pokémon</h1>
      <PokemonCounter />
    </div>
  );
}
