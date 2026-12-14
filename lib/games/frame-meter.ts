// Medidor de frames compartido por los motores (SPEC 17).
//
// Solo se crea con `?perf=1` (EngineOptions.perf). Guarda los últimos `size`
// frames en dos Float64Array creados en la construcción: no asigna memoria por
// frame. `snapshot()` sí copia la ventana para calcular el p95, pero se llama
// desde el overlay cada 500 ms, nunca dentro del bucle.

/** Resumen de la ventana de frames medida. */
export interface FrameSample {
  fps: number; // frames por segundo según los intervalos entre rAF
  avgMs: number; // media de update+draw en ms
  p95Ms: number; // percentil 95 de update+draw en ms
  maxMs: number; // peor update+draw de la ventana
  longFrames: number; // intervalos entre rAF > 16,7 ms en la ventana
}

export interface FrameMeter {
  frame: (ts: number) => void; // al inicio de cada callback de rAF (intervalo)
  begin: () => void; // antes de update()
  end: () => void; // después de draw()
  snapshot: () => FrameSample;
  reset: () => void; // al pausar, reanudar y en reset()
}

const LONG_FRAME_MS = 16.7;

/** Ventana deslizante de `size` frames sobre Float64Array: sin asignaciones por frame. */
export function createFrameMeter(size = 120): FrameMeter {
  const intervals = new Float64Array(size); // ms entre callbacks de rAF
  const work = new Float64Array(size); // ms de update+draw
  const sorted = new Float64Array(size); // copia de trabajo para el p95 en snapshot()
  let intervalCount = 0;
  let intervalIndex = 0;
  let workCount = 0;
  let workIndex = 0;
  let lastTs = -1;
  let beganAt = -1;

  return {
    frame(ts) {
      if (lastTs >= 0) {
        intervals[intervalIndex] = ts - lastTs;
        intervalIndex = (intervalIndex + 1) % size;
        if (intervalCount < size) intervalCount++;
      }
      lastTs = ts;
    },

    begin() {
      beganAt = performance.now();
    },

    end() {
      if (beganAt < 0) return;
      work[workIndex] = performance.now() - beganAt;
      workIndex = (workIndex + 1) % size;
      if (workCount < size) workCount++;
      beganAt = -1;
    },

    snapshot() {
      let intervalSum = 0;
      let longFrames = 0;
      for (let i = 0; i < intervalCount; i++) {
        intervalSum += intervals[i];
        if (intervals[i] > LONG_FRAME_MS) longFrames++;
      }
      let workSum = 0;
      let maxMs = 0;
      for (let i = 0; i < workCount; i++) {
        workSum += work[i];
        if (work[i] > maxMs) maxMs = work[i];
        sorted[i] = work[i];
      }
      let p95Ms = 0;
      if (workCount > 0) {
        const view = sorted.subarray(0, workCount);
        view.sort();
        p95Ms = view[Math.min(workCount - 1, Math.floor(workCount * 0.95))];
      }
      return {
        fps: intervalCount > 0 && intervalSum > 0 ? 1000 / (intervalSum / intervalCount) : 0,
        avgMs: workCount > 0 ? workSum / workCount : 0,
        p95Ms,
        maxMs,
        longFrames,
      };
    },

    reset() {
      intervalCount = 0;
      intervalIndex = 0;
      workCount = 0;
      workIndex = 0;
      lastTs = -1;
      beganAt = -1;
    },
  };
}
