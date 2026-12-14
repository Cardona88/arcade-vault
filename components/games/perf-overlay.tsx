"use client";

import { useEffect, useRef, useState } from "react";
import type { FrameSample } from "@/lib/games/frame-meter";

// Un solo formateador: toLocaleString con opciones crea uno nuevo en cada llamada.
const MS = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 });
const ms = (n: number) => MS.format(n);

/** Línea de rendimiento del motor (SPEC 17). Solo se monta con `?perf=1`. */
export function PerfOverlay({ read }: { read: () => FrameSample | null }) {
  const [sample, setSample] = useState<FrameSample | null>(null);
  // Función más reciente; el intervalo se crea una sola vez.
  const readRef = useRef(read);

  useEffect(() => {
    readRef.current = read;
  });

  useEffect(() => {
    const t = setInterval(() => setSample(readRef.current()), 500);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="av-perf" aria-hidden="true">
      {sample
        ? `FPS ${Math.round(sample.fps)} · ${ms(sample.avgMs)} ms · p95 ${ms(sample.p95Ms)} · máx ${ms(sample.maxMs)} · >16,7: ${sample.longFrames}`
        : "PERF: sin datos"}
    </div>
  );
}
