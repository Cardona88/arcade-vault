# Memoria de mobile-porter

- Registro de hallazgos: [audits.md](audits.md) — consultarlo antes de auditar y actualizarlo al terminar.

## Estado del contrato táctil (2026-12-10)

- SPEC 13 implementada y fusionada en `main`: `InputAction`, `InputMode`, `TouchControls`, `input?`, `setInputMode?`, `touchControls?`, `TouchPad`, `useInputMode`, pausa automática y layout táctil del reproductor.
- Juegos con `touchControls`: ROCAS, CAÍDA, BLOQUE BUSTER y SERPENTINA. La arena simulada no tiene mando.
- CHISPA (SPEC 14, rama `spec-14-juego-chispa-nucleo`) NO tiene `touchControls`: bloqueante. Spec `specs/16-movil-chispa-controles-tactiles.md` en Borrador (cruceta 4 direcciones, APAGÓN, deslizar para saltar, sin `repeat`).
- Capturas de la SPEC 13 en `.playwright-screenshots/` (4 juegos). No hay capturas móviles de CHISPA, home, biblioteca ni ficha.

## Pendiente conocido

- Revisión responsive del resto del sitio (home, biblioteca, salón, acceso, acerca de): solo revisión estática parcial; hay media queries por pantalla pero sin capturas. `.av-search input` usa 13 px (<16 px).
- Fuera de alcance de la SPEC 13: pantalla completa y bloqueo de orientación; ocultar la navegación en `/jugar`; mando personalizable; Gamepad API; PWA.
- Las specs de CHISPA 02 y 03 (`specs/game-jam/chispa/`) dejan táctil fuera: sus textos de canvas nuevos deben respetar el modo táctil.

## Decisiones del usuario

- 2026-12-09: el agente audita web móvil y juego táctil, y escribe specs en Borrador; no implementa.

## Lecciones

- Los motores nuevos suelen llegar sin táctil (la spec del juego lo excluye): auditar cada juego nuevo tras `/spec-impl-game`.
- Regla de legibilidad: tamaño interno × ancho CSS / 800; ≥ 24 px internos para ≥ 10,8 px CSS a 360 px.
