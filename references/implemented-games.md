# Juegos de Arcade Vault

Inventario de los juegos del catálogo, cruzando la tabla `games` de Supabase con el código (`lib/data.ts` y `lib/games/registry.ts`).

_Actualizado: 24/11/2026._

## Resumen

- **Juegos en la base de datos:** 8 (tabla `games`).
- **Implementados con motor real:** 4 (ROCAS, CAÍDA, BLOQUE BUSTER y SERPENTINA).
- **Con arena simulada (sin motor):** 4 (GLOTÓN, INVASORES, RANARIA y DUELO PIXEL).

## Juegos implementados (motor real en canvas)

| Juego         | id (slug)       | Motor (`GameEngine`) | Categoría | Vidas | Spec                                     | Partidas en BD | Mejor marca en BD |
| ------------- | --------------- | -------------------- | --------- | ----- | ---------------------------------------- | -------------- | ----------------- |
| ROCAS         | `rocas`         | `asteroids`          | SHOOTER   | Sí    | `specs/05-juego-asteroides-rocas.md`     | 3              | 24 680            |
| CAÍDA         | `caida`         | `tetris`             | PUZZLE    | No    | `specs/07-juego-tetris-caida.md`         | 2              | 1 164             |
| BLOQUE BUSTER | `bloque-buster` | `arkanoid`           | ARCADE    | Sí    | `specs/08-juego-arkanoid-bloque-buster.md` | 2            | 2 080             |
| SERPENTINA    | `serpentina`    | `snake`              | ARCADE    | No    | `specs/09-juego-snake-serpentina.md`     | 2              | 420               |

### ROCAS (asteroids)

- **Descripción:** nave triangular en gravedad cero; rota, propulsa y dispara para partir asteroides en fragmentos. Power-up verde de disparo triple.
- **Código:** `lib/games/asteroids/` (`constants.ts`, `entities.ts`, `engine.ts`).
- **Referencia original:** `references/started-games/02-asteroids`.

### CAÍDA (tetris)

- **Descripción:** encaja piezas geométricas y limpia líneas; la velocidad sube cada 10 líneas.
- **Código:** `lib/games/tetris/` (`constants.ts`, `entities.ts`, `engine.ts`).
- **Referencia original:** `references/started-games/03-tetris`.

### BLOQUE BUSTER (arkanoid)

- **Descripción:** paleta y núcleo de plasma para destruir muros de bloques; cada nivel cambia la grilla.
- **Código:** `lib/games/arkanoid/` (`constants.ts`, `entities.ts`, `engine.ts`, `levels.ts`, `sprites.ts`).
- **Assets:** `public/games/arkanoid/` (`spritesheet-breakout.png`, `sounds/`).
- **Referencia original:** `references/started-games/04-arkanoid`.

### SERPENTINA (snake)

- **Descripción:** serpiente de luz que devora frutas pixeladas; cada cinco frutas sube el nivel y la velocidad.
- **Código:** `lib/games/snake/` (`constants.ts`, `entities.ts`, `engine.ts`, `sprites.ts`).
- **Assets:** `public/games/snake/fruits.png`.
- **Referencia original:** ninguna (creado a partir de una descripción).

Todos los motores usan resolución interna 800×600 y se registran en `ENGINES` (`lib/games/registry.ts`).

## Juegos pendientes (arena simulada)

Existen en la tabla `games` y en el catálogo, pero todavía no tienen motor (`engine` ausente) ni puntuaciones guardadas.

| Juego       | id (slug)     | Categoría | Descripción corta                            |
| ----------- | ------------- | --------- | -------------------------------------------- |
| GLOTÓN      | `gloton`      | ARCADE    | Devora puntos y escapa de los fantasmas.     |
| INVASORES   | `invasores`   | SHOOTER   | Defiende el planeta de filas alienígenas.    |
| RANARIA     | `ranaria`     | ARCADE    | Cruza la autopista de pixeles.               |
| DUELO PIXEL | `duelo-pixel` | VERSUS    | Dos paletas. Una pelota. Reflejos máximos.   |

## Notas

- Las columnas "Partidas en BD" y "Mejor marca en BD" son datos reales de la tabla `scores` al 24/11/2026. Los valores `best` y `plays` de `lib/data.ts` son datos de muestra para la interfaz.
- Para añadir un juego nuevo, usa `/new-game` y después `/spec-impl`.
