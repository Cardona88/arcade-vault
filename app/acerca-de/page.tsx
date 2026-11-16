import type { Metadata } from "next";
import { AboutHero } from "@/components/about/about-hero";
import { AboutDivider } from "@/components/about/about-divider";
import { ContactSection } from "@/components/about/contact-section";

export const metadata: Metadata = {
  title: "Acerca de — Arcade Vault",
  description:
    "Conoce la misión de Arcade Vault y escríbenos con sugerencias, propuestas de juegos o un saludo.",
};

export default function AboutPage() {
  return (
    <div className="about fade-in">
      <AboutHero />
      <AboutDivider />
      <ContactSection />
    </div>
  );
}
