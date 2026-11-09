# CLAUDE.md

Este archivo proporciona orientación a Claude Code (claude.ai/code) al trabajar con el código de este repositorio.

## Proyecto

Arcade Vault: plataforma de juegos en línea donde los usuarios juegan y compiten por la mayor puntuación. El proyecto sigue desarrollo guiado por especificaciones (skills `/spec` y `/spec-impl`, instaladas con `npx skills@latest add Klerith/fernando-skills`). Ver `README.md`.

Actualmente es un scaffold nuevo de `create-next-app`: solo existen `app/layout.tsx`, `app/page.tsx` y `app/globals.css`. Todavía no hay tests, backend ni capa de datos.

## Comandos

- `npm run dev` — servidor de desarrollo (http://localhost:3000)
- `npm run build` — build de producción
- `npm run start` — sirve el build de producción
- `npm run lint` — ESLint (configuración flat en `eslint.config.mjs`)
- Verificación de tipos: `npx tsc --noEmit`

No hay ningún test runner configurado.


## skills
Usa siempre /frontend-design para diseñar la interfaz de usuario.




## Stack y convenciones

- Next.js 16.4.5 (App Router, directorio `app/`), React 19.3, TypeScript en modo strict, Tailwind CSS v4 (`@import "tailwindcss"` en `app/globals.css`, tokens de tema mediante `@theme inline`).
- **Next.js tiene cambios incompatibles respecto a lo que suele conocerse por entrenamiento.** Antes de escribir código, lee la guía relevante en `node_modules/next/dist/docs/` (`01-app`, `03-architecture`, etc.). Presta atención a los avisos de deprecación. `AGENTS.md` repite esto y `next dev` lo vuelve a añadir.
- Alias de rutas: `@/*` apunta a la raíz del repositorio.
- El layout usa el tipo global `LayoutProps<"/">` (sin importar) en lugar de tipos de props escritos a mano.
- Fuentes: Geist y Geist Mono mediante `next/font/google`, expuestas como variables CSS `--font-geist-sans` y `--font-geist-mono`.
- El modo oscuro se controla con `prefers-color-scheme` mediante las variables `--background` y `--foreground` en `globals.css`.
- La documentación del proyecto y el README están escritos en español.
