"use client";

import { useEffect, useImperativeHandle, useRef } from "react";
import type { FrameSample } from "@/lib/games/frame-meter";
import type { SkinId } from "@/lib/games/skins";
import type {
  EngineCallbacks,
  EngineDefinition,
  EngineInstance,
  EngineStats,
  InputAction,
} from "@/lib/games/types";
import { useInputMode } from "@/components/games/use-input-mode";

export interface EngineCanvasHandle {
  end: () => void;
  reset: () => void;
  input: (action: InputAction, pressed: boolean) => void;
  /** Resumen del medidor de frames; null sin `?perf=1` o sin motor montado. */
  getPerf: () => FrameSample | null;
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
  const inputMode = useInputMode();
  // Callbacks más recientes; el motor se crea una sola vez y los lee de aquí.
  const callbacksRef = useRef<EngineCallbacks>({ onStats, onGameOver, onPauseRequest });
  // Estado de pausa más reciente, para aplicarlo si el motor se recrea.
  const pausedRef = useRef(paused);
  // Skin y modo de entrada más recientes, para crear el motor con ellos sin
  // recrearlo al cambiarlos.
  const skinRef = useRef(skin);
  const inputModeRef = useRef(inputMode);

  useEffect(() => {
    callbacksRef.current = { onStats, onGameOver, onPauseRequest };
    pausedRef.current = paused;
    skinRef.current = skin;
    inputModeRef.current = inputMode;
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    // `?perf=1` solo se lee en cliente, sin useSearchParams (evita otro <Suspense>).
    const perf = new URLSearchParams(window.location.search).get("perf") === "1";
    const game = engine.create(
      canvas,
      {
        onStats: (s) => callbacksRef.current.onStats(s),
        onGameOver: (n) => callbacksRef.current.onGameOver(n),
        onPauseRequest: () => callbacksRef.current.onPauseRequest(),
      },
      { skin: skinRef.current, inputMode: inputModeRef.current, perf },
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

  useEffect(() => {
    gameRef.current?.setInputMode?.(inputMode);
  }, [inputMode]);

  useImperativeHandle(
    ref,
    () => ({
      end: () => gameRef.current?.end(),
      reset: () => gameRef.current?.reset(),
      input: (action, pressed) => gameRef.current?.input?.(action, pressed),
      getPerf: () => gameRef.current?.getPerf?.() ?? null,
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
