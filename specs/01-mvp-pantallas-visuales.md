# SPEC 01 — MVP visual: todas las pantallas del template en Next.js

> **Estado:** Implementado
> **Depende de:** ninguna
> **Fecha:** 2026-11-10
> **Objetivo:** Portar a Next.js (App Router, TypeScript, Tailwind v4) las cinco pantallas de `references/templates/` (biblioteca, detalle, reproductor, acceso y salón de la fama) como UI visual con datos mock, sin implementar ningún juego.

---

## Por qué existe esta spec

El template de `references/templates/` es un prototipo en React 18 por CDN, con estado + `location.hash` como router y variables globales en `window`. Hay que convertirlo en una app real de Next.js sin cambiar el aspecto. Los estilos ya están portados a `app/globals.css` y las fuentes ya están en `app/layout.tsx`. Esta spec solo cubre componentes, rutas y datos mock.

---

## Alcance

**Dentro:**

- Cinco rutas del App Router que replican las pantallas del template: biblioteca, detalle de juego, reproductor, acceso (iniciar sesión / crear cuenta) y salón de la fama.
- Navbar y footer compartidos en `app/layout.tsx`, incluyendo el panel móvil (hamburguesa).
- Datos mock tipados en `lib/data.ts` (`GAMES`, `CATS`, `seededScores`), portados de `data.jsx`.
- Sesión falsa con `localStorage` (`av_user`) expuesta mediante un contexto cliente.
- Reproductor con la simulación del template: HUD, pausa, botón FIN, modal de fin de juego y guardado de puntuación en `localStorage` (`av_scores`). La arena es decorativa y la puntuación sube de forma aleatoria.
- Filtro por texto y por categoría en la biblioteca, estado vacío incluido.
- Estilos existentes en `app/globals.css` reutilizados tal cual. Solo se añaden clases si falta alguna que el template use.

**Fuera de alcance (para otras specs):**

- Cualquier juego real (lógica, canvas, input de teclado o táctil).
- Backend, base de datos, autenticación real, OAuth con Google/GitHub (los botones son decorativos).
- Leer `av_scores` para mostrar las puntuaciones guardadas en el detalle o en el salón. Se guardan, pero no se muestran.
- Tests automatizados (no hay test runner en el proyecto).
- Internacionalización. Todo el texto queda en español como en el template.
- Página 404 personalizada, SEO más allá de `metadata` básica, PWA.

---

## Modelo de datos

Archivo nuevo `lib/data.ts`. Tipos y valores portados de `data.jsx`.

```ts
export type GameCategory = "ARCADE" | "PUZZLE" | "SHOOTER" | "VERSUS";
export type GameColor = "cyan" | "magenta" | "yellow" | "green";

export interface Game {
  id: string;          // slug usado en la URL, ej. "bloque-buster"
  title: string;
  short: string;
  long: string;
  cat: GameCategory;
  cover: string;       // clase CSS existente, ej. "cover-bricks"
  color: GameColor;
  best: number;
  plays: string;       // texto ya formateado, ej. "12.4K"
}

export interface ScoreRow {
  rank: number;
  name: string;
  score: number;
  date: string;        // "DD/MM/2026"
}

export interface SessionUser {
  name: string;        // mayúsculas, máx. 10 caracteres
}

export interface SavedScore {
  game: string;        // Game.id
  score: number;
  name: string;
  at: number;          // Date.now()
}

export const GAMES: Game[];                    // 8 juegos, mismos datos que el template
export const CATS: ("TODOS" | GameCategory)[]; // ["TODOS", "ARCADE", "PUZZLE", "SHOOTER", "VERSUS"]
export function seededScores(seed: number, count?: number): ScoreRow[];
```

Estructura de rutas y archivos:

```
app/
  layout.tsx                      # añade <Providers>, <Nav>, <footer>
  page.tsx                        # biblioteca (/)
  juegos/[id]/page.tsx            # detalle
  juegos/[id]/jugar/page.tsx      # reproductor
  acceso/page.tsx                 # login / registro
  salon/page.tsx                  # salón de la fama
components/
  nav.tsx                         # cliente
  session-provider.tsx            # cliente: contexto de usuario + saveScore
  game-card.tsx                   # cliente (tilt con mouse)
  library.tsx                     # cliente (filtros)
  game-detail.tsx                 # servidor
  game-player.tsx                 # cliente
  auth-form.tsx                   # cliente
  hall-of-fame.tsx                # cliente (tabs)
lib/
  data.ts
```

Convenciones:

- Claves de `localStorage`: `av_user` (objeto `SessionUser` o ausente) y `av_scores` (arreglo de `SavedScore`). Mismas claves que el template.
- `seededScores` es determinista: la misma semilla da las mismas filas. Semillas iguales a las del template (`id.length * 17 + 3` en detalle, `id.length * 23 + 7` en salón).
- Los números se formatean con `toLocaleString("es-ES")`.
- Todo acceso a `localStorage` va dentro de `try/catch` y solo después del montaje en cliente (sin romper la hidratación).

---

## Plan de implementación

Antes del paso 1, leer en `node_modules/next/dist/docs/` las guías de routing dinámico, `params` como Promise y Client Components (ver `CLAUDE.md`).

1. Crear `lib/data.ts` con los tipos, `GAMES`, `CATS` y `seededScores` portados. Verificación: `npx tsc --noEmit` pasa.
2. Crear `components/session-provider.tsx` (contexto con `user`, `login`, `signOut`, `saveScore`) y envolver `children` en `app/layout.tsx`. Verificación: la app sigue cargando `/`.
3. Crear `components/nav.tsx` con enlaces `next/link`, estado activo por `usePathname`, contador de créditos, botón de sesión y panel móvil. Añadir `<Nav>` y el footer a `app/layout.tsx`. Verificación: navbar visible en `/`, hamburguesa abre y cierra el panel a ancho móvil.
4. Crear `components/game-card.tsx` y `components/library.tsx` con búsqueda, chips de categoría y estado vacío. Reemplazar el contenido de `app/page.tsx`. Verificación: 8 tarjetas, filtros funcionan, tarjeta lleva a `/juegos/[id]`.
5. Crear `app/juegos/[id]/page.tsx` y `components/game-detail.tsx`. Usar `generateStaticParams` y `notFound()` si el id no existe. Verificación: `/juegos/caida` muestra datos y ranking; `/juegos/xyz` da 404.
6. Crear `components/hall-of-fame.tsx` y `app/salon/page.tsx` con tabs por juego, podio, tabla y fila "tu mejor marca" solo con sesión. Verificación: cambiar de tab cambia las filas.
7. Crear `components/auth-form.tsx` y `app/acceso/page.tsx` con pestañas, campo de correo solo en "crear cuenta", entrar, entrar como invitado y botones sociales decorativos. Verificación: entrar guarda `av_user`, navbar muestra el nombre y redirige a `/`.
8. Crear `components/game-player.tsx` y `app/juegos/[id]/jugar/page.tsx` con HUD, pausa, FIN, modal de fin de juego, reiniciar y guardado en `av_scores`. Verificación: la puntuación sube, pausa la detiene, FIN abre el modal, guardar escribe en `localStorage`.
9. Revisión final: `npm run lint`, `npx tsc --noEmit` y `npm run build` sin errores. Comparar a mano cada ruta con `references/templates/Arcade Vault.html`.

---

## Criterios de aceptación

- [ ] `npm run lint`, `npx tsc --noEmit` y `npm run build` terminan sin errores.
- [ ] Existen las rutas `/`, `/juegos/[id]`, `/juegos/[id]/jugar`, `/acceso` y `/salon`, y todas responden 200 con un id válido.
- [ ] `/juegos/no-existe` y `/juegos/no-existe/jugar` devuelven 404.
- [ ] La consola del navegador no muestra errores ni avisos de hidratación en ninguna ruta.
- [ ] La biblioteca muestra 8 tarjetas. Escribir "caida" en el buscador deja 1 tarjeta.
- [ ] El chip "PUZZLE" deja 1 tarjeta, "ARCADE" deja 4, "SHOOTER" deja 2, "VERSUS" deja 1 y "TODOS" deja 8.
- [ ] Una búsqueda sin coincidencias muestra el texto "NO HAY RESULTADOS".
- [ ] Hacer clic en una tarjeta o en su botón JUGAR navega a `/juegos/[id]` del juego.
- [ ] El detalle muestra título, descripción larga, tres estadísticas y 10 filas de ranking, con las tres primeras con estilo de podio.
- [ ] "JUGAR AHORA" navega a `/juegos/[id]/jugar` y "VOLVER AL VAULT" navega a `/`.
- [ ] En el reproductor la puntuación aumenta sola. Al pulsar PAUSA se detiene y aparece el texto "EN PAUSA". REANUDAR la reanuda.
- [ ] Pulsar FIN abre el modal "FIN DEL JUEGO" con la puntuación final.
- [ ] Guardar en el modal añade un objeto con `game`, `score`, `name` y `at` a `localStorage["av_scores"]` y muestra "PUNTUACIÓN GUARDADA".
- [ ] "JUGAR DE NUEVO" reinicia puntuación, vidas y nivel y cierra el modal.
- [ ] En `/acceso`, la pestaña "CREAR CUENTA" muestra el campo de correo y "INICIAR SESIÓN" no.
- [ ] Enviar el formulario guarda `localStorage["av_user"]` con el nombre en mayúsculas (máx. 10 caracteres), redirige a `/` y la navbar muestra ese nombre.
- [ ] "JUGAR COMO INVITADO" redirige a `/` sin `av_user` y la navbar muestra "Iniciar Sesión".
- [ ] Recargar la página con sesión iniciada mantiene el nombre en la navbar.
- [ ] Pulsar el nombre en la navbar cierra la sesión y borra `av_user`.
- [ ] En `/salon` cada chip de juego cambia el podio y la tabla de 12 filas. La fila "TU MEJOR MARCA" aparece solo con sesión.
- [ ] La navbar marca "Biblioteca" como activa en `/`, `/juegos/*` y `/juegos/*/jugar`, y "Salón de la Fama" como activa en `/salon`.
- [ ] A ancho menor que el breakpoint móvil de `globals.css` se oculta el menú de enlaces, aparece la hamburguesa y el panel lateral se abre y se cierra con el fondo.
- [ ] Ninguna pantalla importa React por CDN ni usa `window.*` como almacén global.

---

## Decisiones tomadas y descartadas

- **Sí:** rutas reales del App Router. URLs compartibles, `next/link`, páginas de detalle como Server Components con `generateStaticParams`.
- **No:** una sola página cliente con `location.hash` como el template. Va contra el modelo de Next.js y pierde SSR y 404 reales.
- **Sí:** sesión falsa en `localStorage` con las claves del template (`av_user`, `av_scores`). Es solo visual y evita backend.
- **No:** cookies y Server Actions. Es más realista pero excede "solo la parte visual".
- **Sí:** `lib/data.ts` tipado. Es fácil de reemplazar por una base de datos en una spec futura.
- **Sí:** simulación fiel del reproductor (puntuación aleatoria con `setInterval`, arena decorativa). Mantiene el HUD y el modal verificables sin juego.
- **No:** implementar juegos reales. Cada juego merece su propia spec.
- **Sí:** reutilizar `app/globals.css` tal cual. Los estilos ya están portados y aprobados visualmente.
- **No:** mostrar puntuaciones guardadas en detalle o salón. Se guardan, pero leerlas es otra spec.
- **Sí:** aceptar cualquier usuario y contraseña en el acceso, como el template. No hay validación.

---

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Error de hidratación al leer `localStorage` en el primer render | Leer `av_user` solo en un `useEffect` tras el montaje. Renderizar primero el estado "sin sesión". |
| Next.js 16 cambió APIs (`params` como Promise, tipos globales `PageProps`) | Leer `node_modules/next/dist/docs/` antes del paso 1 y usar los tipos globales como hace `layout.tsx`. |
| Faltan clases CSS usadas por el template en `globals.css` | Comparar con `references/templates/styles.css` en el paso de revisión y añadir solo las faltantes. |
| `localStorage` bloqueado (modo privado) | Todo acceso va en `try/catch`. La app sigue funcionando sin persistir. |
| El valor aleatorio del reproductor rompe la hidratación | `game-player.tsx` es cliente y el azar se genera solo dentro del `setInterval`, nunca en el render. |

---

## Qué **no** está en esta spec

- Ningún juego real ni controles de teclado o táctiles.
- Backend, base de datos, autenticación o OAuth real.
- Lectura de `av_scores` para mostrar puntuaciones guardadas.
- Tests automatizados.
- Internacionalización, 404 personalizado, SEO avanzado.

Cada uno, si se aborda, va en su propia spec.
