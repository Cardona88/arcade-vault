# Juegos de Arcade Vault

Inventario de los juegos del catálogo, cruzando la tabla `games` de Supabase con el código (`lib/data.ts` y `lib/games/registry.ts`).

_Actualizado: 11/12/2026._

## Resumen

- **Juegos en la base de datos:** 9 (tabla `games`).
- **Implementados con motor real:** 5 (ROCAS, CAÍDA, BLOQUE BUSTER, SERPENTINA y CHISPA).
- **Con arena simulada (sin motor):** 4 (GLOTÓN, INVASORES, RANARIA y DUELO PIXEL).
- **Con skins (`clasico`, `neon`, `retro`):** 3 (ROCAS, BLOQUE BUSTER y SERPENTINA). CAÍDA y CHISPA aún no tienen.
- **Con controles táctiles (SPEC 13):** ROCAS, CAÍDA, BLOQUE BUSTER y SERPENTINA. CHISPA aún no tiene mando. La arena simulada no tiene mando.

## Juegos implementados (motor real en canvas)

| Juego         | id (slug)       | Motor (`GameEngine`) | Categoría | Vidas | Skins                       | Spec                                     | Partidas en BD | Mejor marca en BD |
| ------------- | --------------- | -------------------- | --------- | ----- | --------------------------- | ---------------------------------------- | -------------- | ----------------- |
| ROCAS         | `rocas`         | `asteroids`          | SHOOTER   | Sí    | clasico, neon, retro (SPEC 10) | `specs/05-juego-asteroides-rocas.md`     | 3              | 24 680            |
| CAÍDA         | `caida`         | `tetris`             | PUZZLE    | No    | —                           | `specs/07-juego-tetris-caida.md`         | 2              | 1 164             |
| BLOQUE BUSTER | `bloque-buster` | `arkanoid`           | ARCADE    | Sí    | clasico, neon, retro (SPEC 11) | `specs/08-juego-arkanoid-bloque-buster.md` | 2            | 2 080             |
| SERPENTINA    | `serpentina`    | `snake`              | ARCADE    | No    | clasico, neon, retro (SPEC 12) | `specs/09-juego-snake-serpentina.md`     | 2              | 420               |
| CHISPA        | `chispa`        | `chispa`             | ARCADE    | Sí    | —                           | `specs/14-juego-chispa-nucleo.md`        | 1              | 10                |

### ROCAS (asteroids)

- **Descripción:** nave triangular en gravedad cero; rota, propulsa y dispara para partir asteroides en fragmentos. Power-up verde de disparo triple.
- **Código:** `lib/games/asteroids/` (`constants.ts`, `entities.ts`, `engine.ts`).
- **Skins:** `clasico` (por defecto, blanco sobre negro sin glow), `neon` (paleta original del vault con glow) y `retro` (fósforo verde con scanlines y viñeta). Paletas en `PALETTES` de `constants.ts`; selector en el reproductor, guardado en `localStorage` (`av_skin_rocas`). Spec: `specs/10-skins-rocas.md`.
- **Táctil:** cruceta `◄ ► ▲` (girar y propulsar, mantenidas) y botón DISPARO (un disparo por pulsación; también empieza). Multitáctil: se pueden mantener ▲, un giro y DISPARO a la vez. Tocar el canvas empieza.
- **Referencia original:** `references/started-games/02-asteroids`.

### CAÍDA (tetris)

- **Descripción:** encaja piezas geométricas y limpia líneas; la velocidad sube cada 10 líneas.
- **Código:** `lib/games/tetris/` (`constants.ts`, `entities.ts`, `engine.ts`).
- **Táctil:** cruceta `◄ ► ▼` con autorrepetición del mando (170 ms y luego cada 50 ms), ROTAR (también empieza) y SOLTAR. Tocar el canvas empieza. El panel lateral muestra los botones del mando en táctil.
- **Referencia original:** `references/started-games/03-tetris`.

### BLOQUE BUSTER (arkanoid)

- **Descripción:** paleta y núcleo de plasma para destruir muros de bloques; cada nivel cambia la grilla.
- **Código:** `lib/games/arkanoid/` (`constants.ts`, `entities.ts`, `engine.ts`, `levels.ts`, `render.ts`, `sprites.ts`).
- **Skins:** `clasico` (por defecto, vectorial: bloques planos de arcoíris con 2 px de separación, paleta gris y pelota cuadrada, sin glow), `neon` (el spritesheet de siempre con glow cian en paleta y pelota; el bloque gris lleva `brightness(1.2)` para llegar a 3:1) y `retro` (vectorial en dos tonos de fósforo verde; los 7 tipos de bloque se distinguen por tono y patrón: sólido, rayas, puntos o contorno; scanlines y viñeta). Clave `render` de la paleta: `sprites` o `vector` (`render.ts`). Solo `neon` espera al spritesheet. Guardado en `localStorage` (`av_skin_bloque-buster`). Spec: `specs/11-skins-bloque-buster.md`.
- **Táctil:** arrastrar el dedo sobre el canvas mueve la paleta (`pointermove`, igual que el ratón), cruceta `◄ ►` mantenida y LANZAR para empezar. Tocar el canvas empieza.
- **Assets:** `public/games/arkanoid/` (`spritesheet-breakout.png`, `sounds/`).
- **Referencia original:** `references/started-games/04-arkanoid`.

### SERPENTINA (snake)

- **Descripción:** serpiente de luz que devora frutas pixeladas; cada cinco frutas sube el nivel y la velocidad.
- **Código:** `lib/games/snake/` (`constants.ts`, `entities.ts`, `engine.ts`, `sprites.ts`).
- **Skins:** `clasico` (por defecto: serpiente gris con cabeza blanca, fruta cuadrada verde de 13 px, sin glow), `neon` (la paleta original con las 22 frutas pixel-art y glow) y `retro` (fósforo verde, frutas en silueta tintada desde un atlas prerrenderizado con `source-in`, scanlines y viñeta). Clave `fruitStyle` de la paleta: `square`, `sprite` o `silhouette`. Guardado en `localStorage` (`av_skin_serpentina`). Spec: `specs/12-skins-serpentina.md`.
- **Táctil:** cruceta de 4 direcciones, deslizar sobre el canvas (≥ 24 px, eje dominante, se pueden encadenar giros sin levantar el dedo) y EMPEZAR. Tocar el canvas empieza.
- **Assets:** `public/games/snake/fruits.png`.
- **Referencia original:** ninguna (creado a partir de una descripción).

### CHISPA (chispa)

- **Descripción:** una chispa de energía cruza una autopista (filas 6–10) y un canal de plasma (filas 1–4) saltando por una cuadrícula de 16×12 hasta encender 5 nodos. 3 vidas, 30 s por cruce y APAGÓN (`Espacio` con la barra llena congela tráfico y placas 2,5 s). Cada ciclo de 5 nodos sube la velocidad.
- **Código:** `lib/games/chispa/` (`constants.ts`, `entities.ts`, `engine.ts`). Gráficos vectoriales, sin assets.
- **Extras del HUD:** `Tiempo`, `Nodos` y `Apagón`.
- **Pendiente:** skins y controles táctiles. El juego se diseñó en game-jam en 3 specs: núcleo (SPEC 14, implementada), contenido y pulido (en `specs/game-jam/chispa/`).
- **Referencia original:** ninguna (game-jam con el tema Frogger).

Todos los motores usan resolución interna 800×600 y se registran en `ENGINES` (`lib/games/registry.ts`). `asteroids`, `arkanoid` y `snake` tienen `supportsSkins: true`; `tetris` y `chispa` siguen con su paleta fija hasta tener su propia spec de skins. Los cuatro primeros declaran `touchControls` (mando virtual, SPEC 13), exportado como `TOUCH_CONTROLS` desde su `constants.ts`.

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
