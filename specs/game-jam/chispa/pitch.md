# CHISPA

`chispa` · ARCADE · Cruza la autopista y el canal de plasma para devolver la energía a los nodos de la ciudad.

## Cómo interpreta el tema

Tema: "Cruza la carretera y el río sin convertirte en papilla."

Eres una **chispa** de energía huida de la central. Para recargar los 5 nodos del borde superior de la ciudad debes cruzar una autopista de 5 carriles (coches que te aplastan) y un canal de plasma de 4 carriles (solo se pasa saltando sobre placas flotantes; caer al canal te disuelve). El giro propio es el **APAGÓN**: una barra de energía que se carga al avanzar y que, con `Espacio`, congela todo el tráfico y las placas durante 2,5 s. Decides cuándo gastarlo.

Interpretaciones descartadas: (1) mensajero en moto que esquiva tráfico en scroll vertical infinito (no cumple "río"); (2) cruce por turnos en tablero (pierde tensión arcade).

## Mecánica

- Saltas de celda en celda (50 px) por una cuadrícula de 16×12: 4 carriles de canal arriba, mediana, 5 carriles de carretera, zona de salida abajo.
- En la carretera te mata el contacto con un vehículo. En el canal debes estar sobre una placa: te arrastra con ella y morir por salirte de pantalla o caer entre placas.
- Cada cruce tiene un temporizador. Llena los 5 nodos para subir de nivel (el tráfico acelera).

**Controles:** `←` `↑` `→` `↓` o `W` `A` `S` `D` para saltar, `Espacio` para empezar y para el APAGÓN, `P`/`Escape` pausa, `M` silencio (SPEC GJ-02).

**Puntuación:** 10 por cada fila nueva alcanzada en el cruce, 100 por nodo más 10 por segundo restante, 500 × nivel al completar los 5 nodos. En SPEC GJ-03 una racha de saltos rápidos multiplica hasta ×4.

**Fin de partida:** se pierden las 3 vidas (aplastado, disuelto o sin tiempo) o el jugador pulsa FIN.

## Hoja de ruta

1. **GJ-01 Núcleo:** motor completo y jugable (carretera, canal, nodos, vidas, tiempo, APAGÓN, niveles por velocidad), entrada nueva `chispa` en el catálogo, migración, modal y leaderboard.
2. **GJ-02 Contenido:** 6 circuitos con patrones propios de carriles, sprites vectoriales precocinados, sonido sintetizado con WebAudio, banner de circuito y textos del catálogo.
3. **GJ-03 Pulido:** baterías, placas inestables, racha, vida extra, efectos en canvas (estela, partículas, avisos) y ajuste fino de constantes.

## Por qué encaja en el vault

- Neón sobre negro: chispa amarilla, canal cian, nodos verdes, tráfico magenta. Sin recreación de ningún juego concreto: protagonista, ambientación, distribución de carriles y mecánica de APAGÓN son propios.
- Hueco ARCADE con partidas cortas y puntuación competitiva.
- No reutiliza assets de `references/` (solo hay frutas de SERPENTINA, que no encajan). Todo es vectorial y sintetizado, sin `assets.md`.
- Se parece a la idea registrada RANARIA (`ranaria`, sugerida, slug en arena simulada). Se crea entrada nueva para no heredar el nombre ni el protagonista de rana. Ver decisiones pendientes.

## Puntuación (criterios del `game-planner`)

| Criterio                | Nota      |
| ----------------------- | --------- |
| Estética                | 5         |
| Canvas y controles      | 5         |
| Competitividad          | 4         |
| Partida                 | 4         |
| Contrato                | 5         |
| Variedad en el catálogo | 3         |
| Esfuerzo (5 = poco)     | 4         |
| Reutilización           | 2         |
| **Total**               | **32/40** |

## Riesgos principales

- Equilibrar velocidades, huecos y tiempo para que sea difícil pero justo.
- Hitboxes del canal: la tolerancia de la placa decide si se siente justo.
- El APAGÓN podría trivializar el juego si carga demasiado rápido.
- Solapa temáticamente con RANARIA en el catálogo.

## Decisiones pendientes para el usuario

- **Entrada nueva `chispa` frente a reusar `ranaria`.** Reusar exigiría renombrar título y migrar `public.games` (el título RANARIA evoca la rana). Recomendado: crear `chispa` y, si se aprueba, retirar `ranaria` del catálogo en otra spec.
- `Espacio` sirve para empezar y para el APAGÓN. Alternativa: tecla `X` para el APAGÓN.
- Sin assets de `references/`: sprites vectoriales y sonido por WebAudio.
- Colisión de nodo ya encendido: el salto se ignora (no mata).
- Vidas: 3, con vida extra cada 10.000 puntos (SPEC GJ-03).
