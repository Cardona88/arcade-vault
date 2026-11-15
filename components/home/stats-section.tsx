import { Reveal } from "@/components/home/reveal";
import { STATS } from "@/lib/home-data";

export function StatsSection() {
  return (
    <Reveal className="home-stats">
      <div className="stats-inner">
        {STATS.map((st, i) => (
          <div key={st.n} className="stat-block" style={{ transitionDelay: i * 90 + "ms" }}>
            <div className="stat-n neon-yellow">{st.n}</div>
            <div className="stat-u pixel">{st.unit}</div>
            <div className="stat-s">{st.sub}</div>
          </div>
        ))}
      </div>
    </Reveal>
  );
}
