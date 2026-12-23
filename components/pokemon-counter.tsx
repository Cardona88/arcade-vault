"use client";

import { useState } from "react";
import Image from "next/image";

const MAX_POKEMON = 1025;
const spriteUrl = (id: number) =>
  `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${id}.png`;

export function PokemonCounter() {
  const [count, setCount] = useState(0);
  const [failedId, setFailedId] = useState<number | null>(null);

  const atMax = count >= MAX_POKEMON;

  let screen;
  if (count === 0) {
    screen = <p className="av-counter-empty">Pulsa +1 para ver el primer Pokémon.</p>;
  } else if (failedId === count) {
    screen = <p className="av-counter-empty">No se pudo cargar la imagen del nº {count}.</p>;
  } else {
    screen = (
      <Image
        key={count}
        src={spriteUrl(count)}
        alt={`Pokémon número ${count}`}
        width={96}
        height={96}
        unoptimized
        className="av-counter-sprite"
        onError={() => setFailedId(count)}
      />
    );
  }

  return (
    <section className="av-counter">
      <div className="av-counter-screen" aria-live="polite">
        {screen}
      </div>

      <div className="av-counter-panel">
        <output className="av-counter-value" aria-label={`Contador: ${count}`}>
          {String(count).padStart(4, "0")}
        </output>
        <button
          type="button"
          className="av-counter-btn"
          onClick={() => setCount((c) => Math.min(c + 1, MAX_POKEMON))}
          disabled={atMax}
        >
          +1
        </button>
        <p className="av-counter-hint">
          {atMax
            ? `Has llegado al último Pokémon (nº ${MAX_POKEMON}).`
            : "Cada clic suma uno y muestra el Pokémon con ese número."}
        </p>
        {count > 0 && (
          <button type="button" className="av-counter-reset" onClick={() => setCount(0)}>
            Reiniciar
          </button>
        )}
      </div>
    </section>
  );
}
