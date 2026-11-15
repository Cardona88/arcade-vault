import type { Metadata } from "next";
import { Hero } from "@/components/home/hero";
import { FeaturesSection } from "@/components/home/features-section";
import { GamesPreview } from "@/components/home/games-preview";
import { StatsSection } from "@/components/home/stats-section";
import { ActivitySection } from "@/components/home/activity-section";
import { PricingSection } from "@/components/home/pricing-section";
import { FinalCta } from "@/components/home/final-cta";

export const metadata: Metadata = {
  title: "Arcade Vault — El arcade clásico está de vuelta",
  description: "Juega los mejores clásicos en tu navegador. Sin descargas, sin costo.",
};

export default function Home() {
  return (
    <div className="home fade-in">
      <Hero />
      <FeaturesSection />
      <GamesPreview />
      <StatsSection />
      <ActivitySection />
      <PricingSection />
      <FinalCta />
    </div>
  );
}
