"use client";

import { useEffect, useImperativeHandle, useRef } from "react";
import { DEFAULT_SKIN } from "@/lib/games/skins";
import type {
  EngineCallbacks,
  EngineDefinition,
  EngineInstance,
  EngineStats,
} from "@/lib/games/types";

export interface EngineCanvasHandle {
  end: () => void;
  reset: () => void;
}

export function EngineCanvas({
  engine,
  paused,
  onStats,
  onGameOver,
  onPauseRequest,
  ref,
}: {
  engine: EngineDefinition;
  paused: boolean;
  onStats: (stats: EngineStats) => void;
  onGameOver: (finalScore: number) => void;
  onPauseRequest: () => void;
  ref?: React.Ref<EngineCanvasHandle>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<EngineInstance | null>(null);
  // Callbacks más recientes; el motor se crea una sola vez y los lee de aquí.
  const callbacksRef = useRef<EngineCallbacks>({ onStats, onGameOver, onPauseRequest });
  // Estado de pausa más reciente, para aplicarlo si el motor se recrea.
  const pausedRef = useRef(paused);

  useEffect(() => {
    callbacksRef.current = { onStats, onGameOver, onPauseRequest };
    pausedRef.current = paused;
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const game = engine.create(
      canvas,
      {
        onStats: (s) => callbacksRef.current.onStats(s),
        onGameOver: (n) => callbacksRef.current.onGameOver(n),
        onPauseRequest: () => callbacksRef.current.onPauseRequest(),
      },
      { skin: DEFAULT_SKIN },
    );
    game.setPaused(pausedRef.current);
    gameRef.current = game;
    return () => {
      game.destroy();
      gameRef.current = null;
    };
  }, [engine]);

  useEffect(() => {
    gameRef.current?.setPaused(paused);
  }, [paused]);

  useImperativeHandle(
    ref,
    () => ({
      end: () => gameRef.current?.end(),
      reset: () => gameRef.current?.reset(),
    }),
    [],
  );

  return (
    <canvas
      ref={canvasRef}
      className="game-canvas"
      width={engine.width}
      height={engine.height}
      aria-label={engine.label}
    />
  );
}
