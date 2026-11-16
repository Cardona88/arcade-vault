import { Reveal } from "@/components/home/reveal";

const PIXELS = Array.from({ length: 24 }, (_, i) => i);

// Banda decorativa: 24 píxeles parpadeantes entre dos barras. Oculta a lectores de pantalla.
export function AboutDivider() {
  return (
    <Reveal>
      <div className="about-divider" aria-hidden="true">
        <div className="div-bar"></div>
        <div className="div-pixels">
          {PIXELS.map((i) => (
            <span key={i} style={{ animationDelay: i * 80 + "ms" }}></span>
          ))}
        </div>
        <div className="div-bar"></div>
      </div>
    </Reveal>
  );
}
