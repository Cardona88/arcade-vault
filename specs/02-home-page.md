# SPEC 02 — Home page (landing) en `/` y biblioteca en `/biblioteca`

> **Estado:** Implementado
> **Depende de:** SPEC 01
> **Fecha:** 2026-11-15
> **Objetivo:** Implementar la landing de `references/templates/home-about/home.jsx` como página de inicio en `/` y mover la biblioteca a `/biblioteca`.

---

## Por qué existe esta spec

La SPEC 01 dejó la biblioteca en `/`. El template `references/templates/home-about/` añade una landing (hero, ventajas, juegos, stats, actividad, precios y CTA final) que debe ocupar `/`. Eso obliga a mover la biblioteca y a actualizar los enlaces que apuntaban a `/`. La pantalla "Acerca de" del mismo template queda fuera y irá en otra spec.

Esta spec reemplaza lo que la SPEC 01 dice sobre la ruta `/` (biblioteca) y sobre el navbar (sin "Inicio"). El resto de la SPEC 01 sigue vigente.

---

## Alcance

**Dentro:**

- Nueva home en `app/page.tsx` con las seis secciones del template: hero con siluetas flotantes, "¿POR QUÉ ARCADE VAULT?", "JUEGOS DISPONIBLES AHORA", stats, "ACTIVIDAD EN VIVO", "PRECIOS" (con FAQ) y CTA final.
- Biblioteca movida a `app/biblioteca/page.tsx` sin cambios de comportamiento.
- Navbar: nuevo enlace "Inicio" (`/`) en la barra y en el panel móvil. "Biblioteca" apunta a `/biblioteca`. El logo sigue llevando a `/`.
- Actualizar todos los enlaces a la biblioteca que hoy apuntan a `/`: botón "VOLVER AL VAULT" del detalle, enlace del reproductor y "VOLVER A LA BIBLIOTECA" del salón.
- Datos mock tipados en `lib/home-data.ts`. Los 6 mini juegos salen de `GAMES.slice(0, 6)`.
- Animación de entrada por scroll (`reveal`) mediante un único componente cliente pequeño. El resto de la home son Server Components.
- Estilos de la home, "actividad" y "precios" portados desde `references/templates/home-about/styles.css` a `app/globals.css`. Solo se copian los bloques que faltan.
- Iconos SVG pixel (`FeatureIcon`) y siluetas portados tal cual como componentes.

**Fuera de alcance (para otras specs):**

- Pantalla "Acerca de" (`about.jsx`) y su enlace en el navbar.
- Datos reales de actividad, ranking o contadores. Todo es texto fijo, aunque la home diga "12+ JUEGOS" y existan 8.
- Mostrar puntuaciones de `av_scores` en la home.
- Cambiar el botón "CREAR CUENTA" según haya sesión. Se muestra siempre.
- Tests automatizados, SEO más allá de `metadata` básica, internacionalización.
- Variantes de tema (`Theme variants`) y estilos `GAMEPAD` del `styles.css`.

---

## Modelo de datos

Archivo nuevo `lib/home-data.ts`. Valores portados de `home.jsx`.

```ts
import type { GameColor } from "@/lib/data";

export type FeatureIconKind = "GAMEPAD" | "FREE" | "TROPHY" | "ROCKET";

export interface Feature {
  icon: FeatureIconKind;
  title: string;
  desc: string;
  color: GameColor;
}

export interface Stat {
  n: string;   // "12+"
  unit: string;
  sub: string;
}

export interface RecentScore {
  player: string;
  game: string;
  score: number;
  when: string;        // "hace 2 min"
  color: GameColor;
}

export interface TopPlayer {
  rank: number;
  player: string;
  score: number;
}

export interface FaqItem {
  q: string;
  a: string;
}

export const FEATURES: Feature[];          // 4
export const STATS: Stat[];                // 3
export const RECENT_SCORES: RecentScore[]; // 7
export const TOP_PLAYERS: TopPlayer[];     // 5
export const PRICE_PERKS: string[];        // 6
export const FAQ: FaqItem[];               // 3
```

Estructura de rutas y archivos:

```
app/
  page.tsx                  # CAMBIA: home (servidor)
  biblioteca/page.tsx       # NUEVO: <Library />
  globals.css               # CAMBIA: añade bloques HOME, ACTIVITY y PRICING
components/
  home/
    hero.tsx                # servidor
    silhouettes.tsx         # servidor (8 SVG decorativos)
    feature-icon.tsx        # servidor
    features-section.tsx    # servidor
    games-preview.tsx       # servidor (mini tarjetas con next/link)
    stats-section.tsx       # servidor
    activity-section.tsx    # servidor
    pricing-section.tsx     # servidor
    final-cta.tsx           # servidor
    reveal.tsx              # cliente: IntersectionObserver, añade clase "in"
  nav.tsx                   # CAMBIA
  game-detail.tsx           # CAMBIA: enlace a /biblioteca
  game-player.tsx           # CAMBIA: enlace a /biblioteca
  hall-of-fame.tsx          # CAMBIA: enlace a /biblioteca
lib/
  home-data.ts              # NUEVO
```

Convenciones:

- Los números se formatean con `toLocaleString("es-ES")`, como en el template.
- Los botones del template pasan a `next/link` con la clase `btn`. Rutas: "EXPLORAR JUEGOS" y "VER TODOS LOS JUEGOS" → `/biblioteca`; "CREAR CUENTA" y "EMPEZAR GRATIS" → `/acceso`; "VER SALÓN" → `/salon`; "INSERTAR MONEDA" → `/biblioteca`; cada mini tarjeta → `/juegos/[id]`.
- `reveal.tsx` envuelve cada sección con clase `reveal`. Añade `in` al entrar en pantalla (umbral 0.12). Si `prefers-reduced-motion` está activo, añade `in` de inmediato.
- Sin `localStorage` ni estado de sesión en la home.

---

## Plan de implementación

Antes del paso 1, leer en `node_modules/next/dist/docs/` las guías de Server y Client Components y de `next/link` (ver `CLAUDE.md`). Aplicar el skill `/frontend-design` en la revisión visual.

1. Mover la biblioteca: crear `app/biblioteca/page.tsx` con `<Library />`. Dejar `app/page.tsx` con un marcador temporal. Verificación: `/biblioteca` muestra las 8 tarjetas.
2. Actualizar navbar y enlaces: añadir "Inicio" en la barra y en el panel móvil, apuntar "Biblioteca" a `/biblioteca`, ajustar el estado activo y cambiar los enlaces de `game-detail.tsx`, `game-player.tsx` y `hall-of-fame.tsx`. Verificación: `npx tsc --noEmit` pasa y cada enlace lleva a `/biblioteca`.
3. Portar a `app/globals.css` los bloques `HOME PAGE` (líneas 930–1070), `ACTIVITY` y `PRICING` de `references/templates/home-about/styles.css`. No copiar `ABOUT PAGE`. Verificación: `npm run build` pasa y no cambia el aspecto de las otras pantallas.
4. Crear `lib/home-data.ts` con tipos y datos. Verificación: `npx tsc --noEmit` pasa.
5. Crear `components/home/reveal.tsx`, `silhouettes.tsx`, `feature-icon.tsx` y `hero.tsx`. Mostrar el hero en `app/page.tsx`. Verificación: el hero se ve con título, siluetas, dos CTA e indicador "DESLIZA".
6. Crear `features-section.tsx` y `games-preview.tsx` y añadirlas a la home. Verificación: 4 tarjetas de ventajas y 6 mini tarjetas que navegan al detalle.
7. Crear `stats-section.tsx`, `activity-section.tsx`, `pricing-section.tsx` y `final-cta.tsx` y añadirlas a la home. Exportar `metadata` básica. Verificación: las secciones aparecen en el orden del template y los CTA navegan.
8. Revisión final: `npm run lint`, `npx tsc --noEmit` y `npm run build` sin errores. Comparar a mano la home con `references/templates/home-about/arcade-vault-standalone.html` a escritorio y a ancho móvil.

---

## Criterios de aceptación

- [ ] `npm run lint`, `npx tsc --noEmit` y `npm run build` terminan sin errores.
- [ ] `/` responde 200 y muestra el hero con el texto "EL ARCADE", "CLÁSICO ESTÁ" y "DE VUELTA".
- [ ] `/biblioteca` responde 200 y se comporta igual que la antigua `/`: 8 tarjetas, filtros y estado "NO HAY RESULTADOS".
- [ ] La consola del navegador no muestra errores ni avisos de hidratación en `/` ni en `/biblioteca`.
- [ ] El navbar muestra cuatro elementos: "Inicio", "Biblioteca", "Salón de la Fama" y el botón de sesión. No hay enlace "Acerca de".
- [ ] "Inicio" está activo solo en `/`. "Biblioteca" está activo en `/biblioteca`, `/juegos/*` y `/juegos/*/jugar`. "Salón de la Fama" está activo en `/salon`.
- [ ] El logo del navbar lleva a `/`.
- [ ] "VOLVER AL VAULT" del detalle, el enlace de salida del reproductor y "VOLVER A LA BIBLIOTECA" del salón llevan a `/biblioteca`.
- [ ] "EXPLORAR JUEGOS", "VER TODOS LOS JUEGOS" e "INSERTAR MONEDA" llevan a `/biblioteca`.
- [ ] "CREAR CUENTA" y "EMPEZAR GRATIS" llevan a `/acceso`. "VER SALÓN →" lleva a `/salon`.
- [ ] La sección de juegos muestra exactamente 6 mini tarjetas, las seis primeras de `GAMES`, y cada una lleva a `/juegos/[id]`.
- [ ] La sección de ventajas muestra 4 tarjetas, stats muestra 3 bloques, "ÚLTIMAS PUNTUACIONES" muestra 7 filas, "TOP JUGADORES · HOY" muestra 5 filas, el plan muestra 6 ventajas y el FAQ muestra 3 preguntas.
- [ ] Las puntuaciones se muestran con separador de miles en español (ej. `+184.220`).
- [ ] Las secciones con clase `reveal` aparecen con animación al hacer scroll. Con `prefers-reduced-motion: reduce` aparecen sin animar.
- [ ] A ancho móvil se oculta el menú de enlaces, aparece la hamburguesa y el panel incluye "Inicio". La home no tiene scroll horizontal.
- [ ] Solo `components/home/reveal.tsx` lleva `"use client"` dentro de `components/home/`.
- [ ] Los estilos de `ABOUT PAGE` no están en `app/globals.css` y no hay ninguna ruta `/acerca-de`.
- [ ] Ninguna pantalla importa React por CDN ni usa `window.*` como almacén global.

---

## Decisiones tomadas y descartadas

- **Sí:** biblioteca en `/biblioteca`. Coincide con el nombre del template y libera `/` para la landing.
- **No:** `/juegos` como biblioteca. Confunde con `/juegos/[id]`, que tiene otro propósito.
- **Sí:** solo la home en esta spec, con "Inicio" en el navbar. "Acerca de" queda para otra spec y no se enlaza hasta que exista.
- **No:** enlace "Acerca de" que lleve a un 404. Deja un enlace roto visible.
- **Sí:** datos mock en `lib/home-data.ts` tipado. Separa datos y marcado y es fácil de sustituir por datos reales.
- **No:** constantes dentro de cada componente. Mezcla datos y presentación.
- **Sí:** secciones como Server Components y un único componente cliente `reveal.tsx`. Envía menos JavaScript y mantiene el HTML renderizado en servidor.
- **No:** toda la home como Client Component. Es más simple pero no aporta nada que justifique el coste.
- **Sí:** `next/link` en lugar de `onClick` + `navigate`. Da URLs reales y prefetch.
- **Sí:** el acceso (`/acceso`) sigue redirigiendo a `/`, que ahora es la home. Es el comportamiento de la SPEC 01 y no se reabre.
- **Sí:** el botón "CREAR CUENTA" se muestra siempre, como en el template, aunque haya sesión.
- **Sí:** respetar `prefers-reduced-motion` en `reveal`. El template no lo hace, pero es barato y evita contenido oculto.
- **Sí:** copiar solo los bloques CSS de home, actividad y precios. El resto de `globals.css` ya está aprobado.

---

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Contenido invisible si falla el observer (la clase `reveal` parte en opacidad 0) | `reveal.tsx` añade `in` de inmediato con `prefers-reduced-motion` o si `IntersectionObserver` no existe. |
| Dejar enlaces a `/` que debían ir a la biblioteca | Buscar `href="/"` y `push("/")` en `components/` y `app/` en el paso 2 y revisar cada uno. |
| CSS de home choca con clases existentes (`.btn`, `.section-title`, `.kicker`) | Comparar los bloques copiados con `globals.css` antes de pegar. Solo añadir lo que falte. |
| La SPEC 01 queda parcialmente desactualizada (`/` como biblioteca) | Esta spec lo declara en "Por qué existe". No se edita la SPEC 01 porque está implementada. |
| Siluetas flotantes causan scroll horizontal en móvil | Verificar en ancho móvil. Mantener el `overflow` del contenedor del template. |

---

## Qué **no** está en esta spec

- La pantalla "Acerca de" ni su enlace.
- Datos reales de actividad, ranking o estadísticas.
- Mostrar puntuaciones guardadas (`av_scores`) en la home.
- Cambios de contenido de la home según la sesión.
- Tests automatizados, SEO avanzado, internacionalización.
- Variantes de tema y estilos `GAMEPAD`.

Cada uno, si se aborda, va en su propia spec.
