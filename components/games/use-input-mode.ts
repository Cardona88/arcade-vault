"use client";

import { useSyncExternalStore } from "react";
import type { InputMode } from "@/lib/games/types";

// Misma media query que muestra el mando en CSS (SPEC 13).
const QUERY = "(pointer: coarse)";

const subscribe = (onChange: () => void) => {
  const mql = window.matchMedia(QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
};

const getSnapshot = (): InputMode => (window.matchMedia(QUERY).matches ? "touch" : "keyboard");

// En el servidor no hay puntero: se asume teclado y React corrige tras hidratar.
const getServerSnapshot = (): InputMode => "keyboard";

/** Modo de entrada actual; cambia en caliente si cambia el puntero principal. */
export function useInputMode(): InputMode {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
