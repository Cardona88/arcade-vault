// Skins de los motores de juego. Cada motor con `supportsSkins: true` define
// una paleta por cada SkinId y la aplica con `setSkin` sin reiniciar la partida.

export type SkinId = "clasico" | "neon" | "retro";

export const DEFAULT_SKIN: SkinId = "clasico";

export const SKINS: readonly { id: SkinId; label: string }[] = [
  { id: "clasico", label: "CLÁSICO" },
  { id: "neon", label: "NEÓN" },
  { id: "retro", label: "RETRO" },
];

export function isSkinId(value: unknown): value is SkinId {
  return SKINS.some((s) => s.id === value);
}

/** Clave de localStorage donde se guarda la skin elegida para un juego. */
export const skinStorageKey = (gameId: string): string => `av_skin_${gameId}`;
