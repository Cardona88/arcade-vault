"use client";

import { useEffect, useImperativeHandle, useRef } from "react";
import type { SkinId } from "@/lib/games/skins";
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
  skin,
  onStats,
  onGameOver,
  onPauseRequest,
  ref,
}: {
  engine: EngineDefinition;
  paused: boolean;
  skin: SkinId;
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
  // Skin más reciente, para crear el motor con ella sin recrearlo al cambiarla.
  const skinRef = useRef(skin);

  useEffect(() => {
    callbacksRef.current = { onStats, onGameOver, onPauseRequest };
    pausedRef.current = paused;
    skinRef.current = skin;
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
      { skin: skinRef.current, inputMode: "keyboard" },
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

  useEffect(() => {
    gameRef.current?.setSkin?.(skin);
  }, [skin]);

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
