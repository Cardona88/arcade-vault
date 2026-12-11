# Memoria de skin-designer

- Registro de skins: [palettes.md](palettes.md) — consultarlo antes de auditar y actualizarlo al terminar.

## Estado del contrato de skins (revisado 2026-12-02)

- Contrato YA en el código (SPEC 10 implementada): `skins.ts`, `EngineOptions`, `supportsSkins`, `setSkin?`, selector. ROCAS, BLOQUE BUSTER (SPEC 11) y SERPENTINA (SPEC 12) con skins; falta CAÍDA. CAÍDA sin spec.
- Estrategia sprites PNG (spec 11): `neon` = spritesheet + glow; `clasico`/`retro` vectorial; capa CRT a compartir en `lib/games/crt-layer.ts`.
- Obsoleto lo siguiente salvo la línea de ROCAS:

- (Obsoleto) Antes de SPEC 10 cada motor definía un `COLORS` fijo (y `PIECE_COLORS` en tetris) con los tokens neón del vault, y `EngineDefinition.create(canvas, callbacks)` no recibe opciones visuales.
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

## Actualización 2026-12-02 (SERPENTINA)

- El contrato de skins YA existe en el código (SPEC 10 implementada: `skins.ts`, `setSkin?`, `supportsSkins`, selector y `av_skin_<id>`). Solo ROCAS lo usa; las specs siguientes solo tocan motor + `registry.ts` + docs.
- `specs/12-skins-serpentina.md` (implementada, en main): `clasico` cuadrado vectorial, `neon` sprite + glow, `retro` silueta tintada (atlas `source-in`). `garlic` en `neon` (2.78:1 mediana) aceptada por el usuario: el glow cuenta como respaldo del contraste de sprites.
- Lección: en `clasico` cuerpo `#d0d0d0` vs fruta `#33ff66` da 1.15:1; usar `#a0a0a0` (1.95:1). Sin PIL en el entorno: el contraste de sprites PNG se mide en el navegador.
- Contraste clasico con colores planos: comprobar pares ADYACENTES por nivel (levels.ts); verde/naranja/gris/azul/violeta con luminancias similares dan <1.3; ajustar luminancia, no solo tono.
- No usar `pkill` ni `cat` sin entrada en Bash (el clasificador lo bloquea / se cuelga). PIL no está instalado: no se pueden muestrear sprites desde aquí; se miden en el navegador (getImageData). Capa CRT compartida en `lib/games/crt-layer.ts` (`createCrtLayer(W, H, palette)`); reutilizarla en specs nuevas.

## Actualización 2026-12-10 (CHISPA y CAÍDA)

- Auditoría: ROCAS, BLOQUE BUSTER y SERPENTINA con las 3 skins implementadas; CAÍDA y CHISPA sin skins (`supportsSkins: false`, `COLORS` fijo). `specs/15-skins-chispa-caida.md` (Borrador) las cubre a las dos con una sola spec; al implementarla los 5 motores tendrán skins.
- Hallazgo: `nodeOff` `#4a4f70` de CHISPA da 2.64:1 en `neon` (< 3); la spec lo sube a `#8a8fb5`, único cambio visible de `neon`. Pares de piezas de CAÍDA con luminancia casi igual (T/J 1.00) se aceptan por silueta (punto 4 de la checklist en ⚠️, pendiente de que el usuario lo confirme).
- Lección: las specs de game-jam de CHISPA (02, 03) no mencionan skins; si se implementan antes que la 15, deben usar `PALETTES`.
- Con scanlines (×0.78) y viñeta (hasta ×0.55 en esquinas), `#46d65a` cae a 3.59:1 en el borde del pozo y 2.56:1 en el extremo de la esquina: no poner elementos de juego en las esquinas.
