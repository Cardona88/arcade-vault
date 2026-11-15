# SPEC 03 — Página "Acerca de" en `/acerca-de` con formulario de contacto por Resend

> **Estado:** Aprobado
> **Depende de:** SPEC 01, SPEC 02
> **Fecha:** 2026-11-15
> **Objetivo:** Implementar la pantalla "Acerca de" de `references/templates/home-about/about.jsx` en `/acerca-de` y enviar el formulario de contacto por correo con Resend mediante una Server Action.

---

## Por qué existe esta spec

La SPEC 02 dejó fuera la pantalla "Acerca de" y su enlace en el navbar. Esta spec la añade tal como está en el template y convierte el formulario, que en el prototipo solo muestra un éxito falso, en un envío real de correo.

Esta spec reemplaza dos afirmaciones de la SPEC 02: "el navbar no tiene enlace Acerca de" y "no hay ninguna ruta `/acerca-de`". El resto de la SPEC 02 sigue vigente.

El template no define ningún estado de error de envío. Esta spec añade uno, con el estilo de la terminal del template, porque un envío real puede fallar.

---

## Alcance

**Dentro:**

- Nueva ruta `app/acerca-de/page.tsx` con las tres partes del template: hero "ACERCA DE ARCADE VAULT" (misión y tres destacados con icono), banda divisoria con píxeles parpadeantes y sección "CONTÁCTANOS" (intro con tres indicadores y formulario).
- Textos, clases CSS, iconos SVG pixel (`HEART`, `BROWSER`, `PLANT`) y animaciones idénticos a `about.jsx`.
- Formulario con campos NOMBRE, CORREO ELECTRÓNICO y MENSAJE, botón "▶  ENVIAR MENSAJE", animación `shake` si falta algún campo o el correo no es válido, y terminal de éxito con "ENVIAR OTRO MENSAJE".
- Server Action `sendContactMessage` en `app/acerca-de/actions.ts` que valida en servidor y envía el correo con el SDK `resend`.
- Estado de error de envío en la terminal: línea `[ERROR]` y botón "REINTENTAR". Los datos del formulario se conservan.
- Campo honeypot oculto. Si llega relleno, la acción responde éxito sin enviar nada.
- Navbar: enlace "Acerca de" (`/acerca-de`) tras "Salón de la Fama", en la barra y en el panel móvil.
- Estilos del bloque `ABOUT PAGE` (líneas 1071–1150 de `references/templates/home-about/styles.css`) portados a `app/globals.css`. Solo se copia lo que falte.
- Variables de entorno `RESEND_API_KEY`, `CONTACT_TO_EMAIL` y `CONTACT_FROM_EMAIL`, documentadas en `.env.example`.
- Animación de entrada por scroll con el `reveal` ya existente.

**Fuera de alcance (para otras specs):**

- Dominio propio verificado en Resend. Se usa `onboarding@resend.dev` hasta que exista.
- Correo de confirmación al visitante.
- Rate limit por IP, CAPTCHA o cola de reintentos.
- Guardar los mensajes en una base de datos.
- Tests automatizados, SEO más allá de `metadata` básica, internacionalización.
- Plantilla HTML del correo. Se envía texto plano.

---

## Modelo de datos

Estructuras nuevas, sin persistencia.

```ts
// app/acerca-de/actions.ts
export type ContactState =
  | { status: "idle" }
  | { status: "sent"; name: string }
  | { status: "invalid" }      // faltan campos o el correo no es válido
  | { status: "error" };       // Resend falló o falta configuración

export async function sendContactMessage(
  prev: ContactState,
  formData: FormData,
): Promise<ContactState>;
```

Campos de `FormData`:

| Campo | Regla en servidor |
| --- | --- |
| `name` | `trim()`, obligatorio, máximo 80 caracteres |
| `email` | `trim()`, obligatorio, formato de correo, máximo 120 caracteres |
| `msg` | `trim()`, obligatorio, máximo 2000 caracteres |
| `website` | Honeypot. Debe llegar vacío |

Variables de entorno:

```
RESEND_API_KEY=re_xxx
CONTACT_TO_EMAIL=correo-dueno-de-la-cuenta@ejemplo.com
CONTACT_FROM_EMAIL=Arcade Vault <onboarding@resend.dev>
```

Correo enviado:

- `from`: `CONTACT_FROM_EMAIL`. `to`: `CONTACT_TO_EMAIL`. `replyTo`: el correo del visitante.
- `subject`: `[Arcade Vault] Mensaje de {name}`.
- `text`: nombre, correo y mensaje, cada uno en su línea.

Estructura de archivos:

```
app/
  acerca-de/
    page.tsx                # NUEVO: servidor, metadata y composición
    actions.ts              # NUEVO: Server Action
  globals.css               # CAMBIA: añade bloque ABOUT PAGE
components/
  about/
    about-hero.tsx          # NUEVO: servidor, hero y destacados
    highlight-icon.tsx      # NUEVO: servidor, 3 SVG
    about-divider.tsx       # NUEVO: servidor
    contact-section.tsx     # NUEVO: servidor, intro + <ContactForm />
    contact-form.tsx        # NUEVO: cliente, formulario y terminal
  nav.tsx                   # CAMBIA: enlace "Acerca de"
.env.example                # NUEVO
package.json                # CAMBIA: dependencia resend
```

Convenciones:

- `contact-form.tsx` es el único archivo con `"use client"` dentro de `components/about/`. Usa `useActionState` con `sendContactMessage`.
- El `shake` se activa 400 ms cuando el estado pasa a `invalid`.
- La terminal de éxito muestra `GRACIAS, {NOMBRE EN MAYÚSCULAS}.` con el nombre que devuelve el estado.
- `"ENVIAR OTRO MENSAJE"` vuelve al formulario vacío.
- La terminal de error muestra `[ERROR] No se pudo enviar el mensaje. Inténtalo de nuevo.` y "REINTENTAR", que vuelve al formulario con los datos escritos.
- El honeypot es un `<input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true">` oculto con CSS fuera de pantalla.
- La clave de Resend se lee solo en `actions.ts`. Nunca lleva prefijo `NEXT_PUBLIC_`.
- Los enlaces del navbar usan `next/link`. "Acerca de" está activo si `pathname.startsWith("/acerca-de")`.

---

## Plan de implementación

Antes del paso 1, leer en `node_modules/next/dist/docs/` las guías de Server Actions, formularios y `useActionState`, y de variables de entorno (ver `CLAUDE.md`). Aplicar el skill `/frontend-design` en la revisión visual.

1. Instalar `resend` y crear `.env.example` con las tres variables. Verificación: `npm run build` pasa y `.env.example` no contiene claves reales.
2. Portar a `app/globals.css` el bloque `ABOUT PAGE` del template, sin duplicar `.reveal`, `.fade-in`, `@keyframes blink` ni nada ya existente. Verificación: `npm run build` pasa y las demás pantallas no cambian.
3. Crear `components/about/highlight-icon.tsx`, `about-hero.tsx` y `about-divider.tsx`, y `app/acerca-de/page.tsx` con `metadata` básica, envueltos en `reveal` donde lo hace el template. Verificación: `/acerca-de` muestra hero, tres destacados y divisor.
4. Crear `components/about/contact-section.tsx` y `contact-form.tsx` con el formulario y la terminal de éxito, usando una acción temporal que devuelve `sent` sin enviar nada. Verificación: campos vacíos hacen `shake`, un envío válido muestra la terminal y "ENVIAR OTRO MENSAJE" la cierra.
5. Implementar `sendContactMessage` en `app/acerca-de/actions.ts`: validación, honeypot, envío con Resend y estados `invalid` y `error`. Añadir la terminal de error. Verificación: con `.env.local` válido llega el correo al destino con `replyTo` correcto. Con `RESEND_API_KEY` inválida aparece `[ERROR]`.
6. Añadir "Acerca de" al navbar en la barra y en el panel móvil, con estado activo. Verificación: el enlace lleva a `/acerca-de` y se marca activo allí.
7. Revisión final: `npm run lint`, `npx tsc --noEmit` y `npm run build` sin errores. Comparar a mano con `references/templates/home-about/arcade-vault-standalone.html` a escritorio y a ancho móvil.

---

## Criterios de aceptación

- [ ] `npm run lint`, `npx tsc --noEmit` y `npm run build` terminan sin errores.
- [ ] `/acerca-de` responde 200 y muestra el título "ACERCA DE ARCADE VAULT" y la misión del template.
- [ ] Hay exactamente tres destacados con los textos "HECHO CON ❤️ PARA JUGADORES", "JUEGOS EN HTML — CORREN EN CUALQUIER NAVEGADOR" y "PROYECTO EN CONSTANTE CRECIMIENTO".
- [ ] Hay 24 píxeles en la banda divisoria y la banda no es accesible para lectores de pantalla (`aria-hidden="true"`).
- [ ] La sección "CONTÁCTANOS" muestra tres indicadores: "RESPUESTA EN 24-48H", "SUGERENCIAS BIENVENIDAS" y "SIN SPAM, JAMÁS".
- [ ] Enviar con cualquier campo vacío o con un correo sin formato válido no envía correo y activa la animación `shake`.
- [ ] Un envío válido con credenciales correctas entrega un correo en `CONTACT_TO_EMAIL` con remitente `CONTACT_FROM_EMAIL`, asunto `[Arcade Vault] Mensaje de {name}`, `replyTo` igual al correo del visitante y el mensaje completo en el cuerpo.
- [ ] Tras el envío válido aparece la terminal "VAULT-OS // TERMINAL" con `GRACIAS, {NOMBRE EN MAYÚSCULAS}.`. "ENVIAR OTRO MENSAJE" muestra el formulario vacío.
- [ ] Con `RESEND_API_KEY` inválida o ausente aparece la línea `[ERROR]` y "REINTENTAR" vuelve al formulario con los datos conservados.
- [ ] La acción rechaza en servidor un nombre de más de 80 caracteres, un correo de más de 120 y un mensaje de más de 2000, aunque el cliente los envíe.
- [ ] Con el campo `website` relleno la acción responde `sent` y no se llama a Resend.
- [ ] `RESEND_API_KEY` no aparece en el bundle del cliente ni en ninguna variable con prefijo `NEXT_PUBLIC_`.
- [ ] `.env.local` sigue ignorado por git y `.env.example` está versionado sin claves reales.
- [ ] El navbar muestra "Inicio", "Biblioteca", "Salón de la Fama", "Acerca de" y el botón de sesión. "Acerca de" está activo solo en `/acerca-de`, en barra y en panel móvil.
- [ ] La consola del navegador no muestra errores ni avisos de hidratación en `/acerca-de`.
- [ ] A ancho móvil el grid de contacto y los destacados pasan a una columna y la página no tiene scroll horizontal.
- [ ] Solo `components/about/contact-form.tsx` lleva `"use client"` dentro de `components/about/`.
- [ ] Ninguna pantalla importa React por CDN ni usa `window.*` como almacén global.

---

## Decisiones tomadas y descartadas

- **Sí:** ruta `/acerca-de`. Coincide con `/biblioteca`, `/salon` y `/acceso`.
- **No:** `/about`. Rompe la convención de rutas en español.
- **Sí:** Server Action. La clave no sale del servidor, no hay endpoint público que mantener y encaja con App Router.
- **No:** Route Handler `POST /api/contacto`. Más código y más superficie pública sin un segundo cliente que lo justifique.
- **Sí:** remitente `onboarding@resend.dev` y destino en variable. Funciona hoy sin dominio. Pasar a dominio propio es cambiar `CONTACT_FROM_EMAIL`.
- **Sí:** `replyTo` con el correo del visitante. Permite responder desde el buzón sin exponer el correo como remitente.
- **Sí:** validación en servidor además del `shake` del cliente. El cliente no es confiable.
- **Sí:** estado de error con estilo terminal. El template no lo tiene, pero un envío real puede fallar y el visitante no puede quedarse sin respuesta.
- **Sí:** honeypot. Frena bots simples sin fricción para personas.
- **No:** rate limit en memoria. Se reinicia en cada despliegue serverless y protege poco sin almacenamiento externo.
- **No:** CAPTCHA. Añade fricción y una dependencia externa para un riesgo todavía bajo.
- **No:** correo de confirmación al visitante. Duplica el envío y con `onboarding@resend.dev` Resend solo entrega al dueño de la cuenta.
- **Sí:** texto plano en el correo. Una plantilla HTML no aporta al equipo que lo recibe.
- **Sí:** reutilizar `reveal.tsx` de la SPEC 02 y dejar el estado del formulario como único componente cliente nuevo.
- **No:** copiar `useEffect` + `IntersectionObserver` del template dentro de la página. Convertiría toda la página en Client Component.

---

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Con `onboarding@resend.dev` Resend solo entrega al correo dueño de la cuenta | `CONTACT_TO_EMAIL` debe ser ese correo. Si es otro, Resend rechaza y el visitante ve `[ERROR]`. Documentarlo en `.env.example`. |
| Falta `RESEND_API_KEY` en el entorno | La acción devuelve `error` sin lanzar excepción y registra el motivo en el log del servidor. |
| Duplicar clases CSS existentes (`.reveal`, `.fade-in`, `@keyframes blink`) | Comparar el bloque `ABOUT PAGE` con `globals.css` antes de pegar y añadir solo lo que falte. |
| Contenido invisible si `reveal` no se activa | Se reutiliza `reveal.tsx`, que añade `in` de inmediato con `prefers-reduced-motion` o sin `IntersectionObserver`. |
| Mensajes con saltos de línea o HTML en el cuerpo | Se envía como `text`, nunca como `html`, así que no se interpreta marcado. |
| Pruebas manuales gastan cuota o llegan a un buzón real | Probar con la clave de pruebas de Resend o con el buzón del propio dueño de la cuenta. |

---

## Qué **no** está en esta spec

- Dominio propio verificado en Resend.
- Correo de confirmación al visitante.
- Rate limit, CAPTCHA o cola de reintentos.
- Guardar mensajes en base de datos o panel para leerlos.
- Plantilla HTML del correo.
- Tests automatizados, SEO avanzado, internacionalización.

Cada uno, si se aborda, va en su propia spec.
