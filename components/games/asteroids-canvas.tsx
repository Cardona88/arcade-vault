"use client";

import { useEffect, useImperativeHandle, useRef } from "react";
import {
  createAsteroidsGame,
  type AsteroidsCallbacks,
  type AsteroidsGame,
  type AsteroidsStats,
} from "@/lib/games/asteroids/engine";
import { H, W } from "@/lib/games/asteroids/constants";

export interface AsteroidsCanvasHandle {
  end: () => void;
  reset: () => void;
}

export function AsteroidsCanvas({
  paused,
  onStats,
  onGameOver,
  onPauseRequest,
  ref,
}: {
  paused: boolean;
  onStats: (stats: AsteroidsStats) => void;
  onGameOver: (finalScore: number) => void;
  onPauseRequest: () => void;
  ref?: React.Ref<AsteroidsCanvasHandle>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<AsteroidsGame | null>(null);
  // Callbacks más recientes; el motor se crea una sola vez y los lee de aquí.
  const callbacksRef = useRef<AsteroidsCallbacks>({ onStats, onGameOver, onPauseRequest });

  useEffect(() => {
    callbacksRef.current = { onStats, onGameOver, onPauseRequest };
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const game = createAsteroidsGame(canvas, {
      onStats: (s) => callbacksRef.current.onStats(s),
      onGameOver: (n) => callbacksRef.current.onGameOver(n),
      onPauseRequest: () => callbacksRef.current.onPauseRequest(),
    });
    gameRef.current = game;
    return () => {
      game.destroy();
      gameRef.current = null;
    };
  }, []);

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
      width={W}
      height={H}
      aria-label="Juego ROCAS: usa las flechas para moverte y Espacio para disparar"
    />
  );
}
