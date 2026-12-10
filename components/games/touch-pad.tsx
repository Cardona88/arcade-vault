"use client";

import { useCallback, useEffect, useRef } from "react";
import type { DpadDirection, InputAction, TouchControls } from "@/lib/games/types";

// Autorrepetición al mantener (imita la repetición de teclado del sistema).
const REPEAT_DELAY_MS = 170;
const REPEAT_INTERVAL_MS = 50;
const VIBRATE_MS = 10;

const ARROWS: Record<DpadDirection, string> = { up: "▲", down: "▼", left: "◀", right: "▶" };
const DIR_LABELS: Record<DpadDirection, string> = {
  up: "Arriba",
  down: "Abajo",
  left: "Izquierda",
  right: "Derecha",
};
// Orden de pintado de la cruceta (celdas de una rejilla 3×3).
const DIRECTIONS: DpadDirection[] = ["up", "left", "right", "down"];

interface Held {
  pointerId: number;
  el: HTMLElement;
  delay: number;
  interval: number;
}

const vibrate = () => {
  try {
    if ("vibrate" in navigator) navigator.vibrate(VIBRATE_MS);
  } catch {
    // Sin soporte (iOS) o bloqueado: no pasa nada.
  }
};

const titleCase = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

/** Mando virtual: cruceta y botones de acción declarados por el motor (SPEC 13).
 *  Solo se ve con (pointer: coarse); no conoce ningún juego concreto. */
export function TouchPad({
  controls,
  onInput,
  disabled,
}: {
  controls: TouchControls;
  onInput: (action: InputAction, pressed: boolean) => void;
  disabled: boolean;
}) {
  const onInputRef = useRef(onInput);
  const disabledRef = useRef(disabled);
  const repeatRef = useRef(controls.repeat ?? []);
  const heldRef = useRef(new Map<InputAction, Held>());

  useEffect(() => {
    onInputRef.current = onInput;
    disabledRef.current = disabled;
    repeatRef.current = controls.repeat ?? [];
  });

  // Solo usan refs: son estables entre renders.
  const release = useCallback((action: InputAction) => {
    const h = heldRef.current.get(action);
    if (!h) return;
    window.clearTimeout(h.delay);
    window.clearInterval(h.interval);
    delete h.el.dataset.pressed;
    heldRef.current.delete(action);
    onInputRef.current(action, false);
  }, []);

  const releaseAll = useCallback(() => {
    for (const action of [...heldRef.current.keys()]) release(action);
  }, [release]);

  // Al pausar, terminar, ocultar la pestaña o desmontar no queda nada mantenido.
  useEffect(() => {
    if (disabled) releaseAll();
  }, [disabled, releaseAll]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) releaseAll();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      releaseAll();
    };
  }, [releaseAll]);

  const press = (action: InputAction, e: React.PointerEvent<HTMLElement>) => {
    e.preventDefault(); // sin foco ni ratón emulado
    if (disabledRef.current || heldRef.current.has(action)) return;
    const el = e.currentTarget;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // Puntero ya liberado: se trata como pulsación corta.
    }
    el.dataset.pressed = "true";
    const held: Held = { pointerId: e.pointerId, el, delay: 0, interval: 0 };
    heldRef.current.set(action, held);
    onInputRef.current(action, true);
    vibrate();
    if (repeatRef.current.includes(action)) {
      held.delay = window.setTimeout(() => {
        held.interval = window.setInterval(
          () => onInputRef.current(action, true),
          REPEAT_INTERVAL_MS,
        );
      }, REPEAT_DELAY_MS);
    }
  };

  const releaseFrom = (action: InputAction, e: React.PointerEvent<HTMLElement>) => {
    if (heldRef.current.get(action)?.pointerId === e.pointerId) release(action);
  };

  const handlers = (action: InputAction) => ({
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => press(action, e),
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => releaseFrom(action, e),
    onPointerCancel: (e: React.PointerEvent<HTMLElement>) => releaseFrom(action, e),
    onLostPointerCapture: (e: React.PointerEvent<HTMLElement>) => releaseFrom(action, e),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  const cls = disabled ? "touch-pad is-disabled" : "touch-pad";

  return (
    <div className={cls}>
      <div className="touch-dpad" role="group" aria-label="Cruceta">
        <span className="touch-dpad-hub" aria-hidden="true" />
        {DIRECTIONS.map((dir) =>
          controls.dpad.includes(dir) ? (
            <button
              key={dir}
              type="button"
              tabIndex={-1}
              className={`touch-dir touch-dir-${dir}`}
              aria-label={DIR_LABELS[dir]}
              aria-disabled={disabled}
              {...handlers(dir)}
            >
              <span aria-hidden="true">{ARROWS[dir]}</span>
            </button>
          ) : (
            // Brazo sin función en este juego: la placa conserva su forma de cruz.
            <span key={dir} className={`touch-dir touch-dir-${dir} is-blank`} aria-hidden="true" />
          ),
        )}
      </div>
      <div
        className={`touch-actions count-${controls.buttons.length}`}
        role="group"
        aria-label="Botones de acción"
      >
        {controls.buttons.map((b) => (
          <button
            key={b.action}
            type="button"
            tabIndex={-1}
            className={`touch-btn touch-btn-${b.action}`}
            aria-label={titleCase(b.label)}
            aria-disabled={disabled}
            {...handlers(b.action)}
          >
            <span className="touch-cap" aria-hidden="true" />
            <span className="touch-label" aria-hidden="true">
              {b.label}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
