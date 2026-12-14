# Juegos de Arcade Vault

Inventario de los juegos del catálogo, cruzando la tabla `games` de Supabase con el código (`lib/data.ts` y `lib/games/registry.ts`).

_Actualizado: 11/12/2026._

## Resumen

- **Juegos en la base de datos:** 9 (tabla `games`).
- **Implementados con motor real:** 5 (ROCAS, CAÍDA, BLOQUE BUSTER, SERPENTINA y CHISPA).
- **Con arena simulada (sin motor):** 4 (GLOTÓN, INVASORES, RANARIA y DUELO PIXEL).
- **Con skins (`clasico`, `neon`, `retro`):** 5 (todos los juegos con motor: ROCAS, CAÍDA, BLOQUE BUSTER, SERPENTINA y CHISPA).
- **Con controles táctiles (SPEC 13):** 5 (ROCAS, CAÍDA, BLOQUE BUSTER, SERPENTINA y CHISPA, esta desde la SPEC 16). La arena simulada no tiene mando.

## Juegos implementados (motor real en canvas)

| Juego         | id (slug)       | Motor (`GameEngine`) | Categoría | Vidas | Skins                       | Spec                                     | Partidas en BD | Mejor marca en BD |
| ------------- | --------------- | -------------------- | --------- | ----- | --------------------------- | ---------------------------------------- | -------------- | ----------------- |
| ROCAS         | `rocas`         | `asteroids`          | SHOOTER   | Sí    | clasico, neon, retro (SPEC 10) | `specs/05-juego-asteroides-rocas.md`     | 3              | 24 680            |
| CAÍDA         | `caida`         | `tetris`             | PUZZLE    | No    | clasico, neon, retro (SPEC 15) | `specs/07-juego-tetris-caida.md`         | 2              | 1 164             |
| BLOQUE BUSTER | `bloque-buster` | `arkanoid`           | ARCADE    | Sí    | clasico, neon, retro (SPEC 11) | `specs/08-juego-arkanoid-bloque-buster.md` | 2            | 2 080             |
| SERPENTINA    | `serpentina`    | `snake`              | ARCADE    | No    | clasico, neon, retro (SPEC 12) | `specs/09-juego-snake-serpentina.md`     | 2              | 420               |
| CHISPA        | `chispa`        | `chispa`             | ARCADE    | Sí    | clasico, neon, retro (SPEC 15) | `specs/14-juego-chispa-nucleo.md`        | 1              | 10                |

### ROCAS (asteroids)

- **Descripción:** nave triangular en gravedad cero; rota, propulsa y dispara para partir asteroides en fragmentos. Power-up verde de disparo triple.
- **Código:** `lib/games/asteroids/` (`constants.ts`, `entities.ts`, `engine.ts`).
- **Skins:** `clasico` (por defecto, blanco sobre negro sin glow), `neon` (paleta original del vault con glow) y `retro` (fósforo verde con scanlines y viñeta). Paletas en `PALETTES` de `constants.ts`; selector en el reproductor, guardado en `localStorage` (`av_skin_rocas`). Spec: `specs/10-skins-rocas.md`.
- **Táctil:** cruceta `◄ ► ▲` (girar y propulsar, mantenidas) y botón DISPARO (un disparo por pulsación; también empieza). Multitáctil: se pueden mantener ▲, un giro y DISPARO a la vez. Tocar el canvas empieza.
- **Referencia original:** `references/started-games/02-asteroids`.

### CAÍDA (tetris)

- **Descripción:** encaja piezas geométricas y limpia líneas; la velocidad sube cada 10 líneas.
- **Código:** `lib/games/tetris/` (`constants.ts`, `entities.ts`, `engine.ts`).
- **Skins:** `clasico` (por defecto: 7 colores planos y saturados más gris para la tuerca, sin franja de brillo ni glow, rejilla casi invisible y borde del pozo marcado), `neon` (la paleta original con la franja de brillo y glow en título y CTA) y `retro` (fósforo verde en dos tonos; las 8 piezas se distinguen por tono + patrón: sólido, rayas, puntos o contorno, con 8 tiles de 30×30 prerrenderizados por skin; scanlines y viñeta). Claves `pieces`, `patterns`, `grid` y `border` en la paleta. Guardado en `localStorage` (`av_skin_caida`). Spec: `specs/15-skins-chispa-caida.md`.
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
- **Skins:** `clasico` (por defecto: canal azul, carretera gris, placas marrones, vehículos rojo y azul claro, chispa amarilla plana, sin glow), `neon` (la paleta original con glow; el nodo por encender sube a `#8a8fb5` para llegar a 3:1) y `retro` (fósforo verde: los vehículos comparten tinta media y la chispa, las placas y los nodos encendidos usan el tono brillante; scanlines y viñeta). Guardado en `localStorage` (`av_skin_chispa`). Spec: `specs/15-skins-chispa-caida.md`.
- **Táctil:** cruceta de 4 direcciones (un salto de una celda por pulsación, sin autorrepetición) y botón APAGÓN (`primary`: empieza la partida en el inicio, sin lanzar el congelado, y en partida lanza el APAGÓN si la energía está al 100 %). Deslizar sobre el canvas ≥ 24 px (`SWIPE_MIN_PX`) salta una celda en el eje dominante (en empate, el vertical) en cuanto se cruza el umbral; un gesto hace como mucho un salto (hay que levantar el dedo para otro). Tocar el canvas (≤ 10 px, `TAP_MAX_PX`) empieza; en partida no hace nada. Solo dedo y lápiz, nunca ratón; un único puntero activo, descartado al pausar, en `reset()` y en `destroy()`. En modo `"touch"` el inicio muestra descripción y «TOCA LA PANTALLA PARA EMPEZAR» a 24 px y 3 filas de controles a 20 px (`◄ ▲ ► ▼`, `DESLIZA`, `APAGÓN`), sin teclas ni fila de pausa. Spec: `specs/16-movil-chispa-controles-tactiles.md`.
- **Pendiente:** el juego se diseñó en game-jam en 3 specs: núcleo (SPEC 14, implementada), contenido y pulido (en `specs/game-jam/chispa/`).
- **Referencia original:** ninguna (game-jam con el tema Frogger).

Todos los motores usan resolución interna 800×600 y se registran en `ENGINES` (`lib/games/registry.ts`). Los cinco tienen `supportsSkins: true` (CAÍDA y CHISPA desde la SPEC 15). Los cinco declaran `touchControls` (mando virtual, SPEC 13; CHISPA desde la SPEC 16), exportado como `TOUCH_CONTROLS` desde su `constants.ts`.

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
