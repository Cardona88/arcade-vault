# Memoria de skin-designer

- Registro de skins: [palettes.md](palettes.md) — consultarlo antes de auditar y actualizarlo al terminar.

## Estado del contrato de skins (revisado 2026-11-30)

- No existe todavía: cada motor define un `COLORS` fijo (y `PIECE_COLORS` en tetris) con los tokens neón del vault, y `EngineDefinition.create(canvas, callbacks)` no recibe opciones visuales.
- La primera spec de skins debe crear la infraestructura (`lib/games/skins.ts`, `PALETTES`, `setSkin`, selector en el reproductor) y las tres skins de los 4 juegos con motor.

## Decisiones del usuario (2026-11-30)

- Skins obligatorias por juego: `clasico` (por defecto), `neon` y `retro`. Todas deben verse bien en el tema oscuro.
- `clasico` = look sobrio del género original (trazos blancos, colores planos, sin glow). La paleta neón actual pasa a ser la skin `neon`.
- `retro` = paleta limitada tipo CRT/8 bits.
- El jugador elige la skin con un selector en el reproductor (`/juegos/[id]/jugar`), recordado por juego en `localStorage` (`av_skin_<gameId>`); por defecto `clasico`.
- El agente audita y escribe specs en Borrador; no implementa.

## Lecciones

- (Ninguna todavía.)
