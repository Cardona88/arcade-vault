# Memoria de skin-designer

- Registro de skins: [palettes.md](palettes.md) — consultarlo antes de auditar y actualizarlo al terminar.

## Estado del contrato de skins (revisado 2026-12-02)

- No existe todavía: cada motor define un `COLORS` fijo (y `PIECE_COLORS` en tetris) con los tokens neón del vault, y `EngineDefinition.create(canvas, callbacks)` no recibe opciones visuales.
- Spec 10 (`specs/10-skins-rocas.md`, Borrador, 2026-12-02) crea la infraestructura y las skins de ROCAS; los otros 3 motores siguen sin skins (`supportsSkins: false`, `setSkin?` opcional como transición).
- (Origen) La primera spec de skins debe crear la infraestructura (`lib/games/skins.ts`, `PALETTES`, `setSkin`, selector en el reproductor) y las tres skins de los 4 juegos con motor.

## Decisiones del usuario (2026-11-30)

- Skins obligatorias por juego: `clasico` (por defecto), `neon` y `retro`. Todas deben verse bien en el tema oscuro.
- `clasico` = look sobrio del género original (trazos blancos, colores planos, sin glow). La paleta neón actual pasa a ser la skin `neon`.
- `retro` = paleta limitada tipo CRT/8 bits.
- El jugador elige la skin con un selector en el reproductor (`/juegos/[id]/jugar`), recordado por juego en `localStorage` (`av_skin_<gameId>`); por defecto `clasico`.
- El agente audita y escribe specs en Borrador; no implementa.

## Lecciones

- La hoja de contraste de `clasico`: gris sobre blanco/verde da pares con <1.3:1; bajar el gris a `#a0a0a0` para separar asteroide y power-up.
- `retro` con scanlines (×0.78) exige texto >= `#46d65a`; el tono oscuro `#2e9a40` (3.70:1) no sirve para texto.
- Specs de juego existentes están numeradas 01-09; las de game-jam viven en `specs/game-jam/` sin ocupar número (la 10 era libre).
