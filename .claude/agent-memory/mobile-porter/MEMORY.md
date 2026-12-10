# Memoria de mobile-porter

- Registro de hallazgos: [audits.md](audits.md) — consultarlo antes de auditar y actualizarlo al terminar.

## Estado del contrato táctil (2026-12-09)

- SPEC 13 implementada y fusionada en `main`: `InputAction`, `InputMode`, `TouchControls`, `input?`, `setInputMode?`, `touchControls?`, `TouchPad`, `useInputMode`, pausa automática y layout táctil del reproductor.
- Juegos con `touchControls`: ROCAS, CAÍDA, BLOQUE BUSTER y SERPENTINA. La arena simulada no tiene mando.
- Capturas de la SPEC 13 en `.playwright-screenshots/` (`movil-<juego>-vertical-inicio.png`, `-vertical-partida.png`, `-horizontal-partida.png`, `escritorio-rocas-sin-cambios.png`).

## Pendiente conocido (fuera de alcance de la SPEC 13)

- Revisión responsive del resto del sitio (home, biblioteca, salón, acceso, acerca de): sin auditar todavía.
- Pantalla completa y bloqueo de orientación; ocultar la navegación en `/jugar`; mando personalizable; Gamepad API; PWA.

## Decisiones del usuario

- 2026-12-09: el agente audita web móvil y juego táctil, y escribe specs en Borrador; no implementa.

## Lecciones

- (Ninguna todavía.)
