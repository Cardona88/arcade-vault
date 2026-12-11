---
name: spec-impl-game
description: Implementa una spec de juego Aprobada con el mismo flujo de /spec-impl (rama spec-NN-slug, paso a paso con pausas) y, al terminar el último paso, lanza en secuencia el subagente skin-designer y después el subagente mobile-porter.
disable-model-invocation: true
argument-hint: <NN-spec>
allowed-tools: Read, Glob, Grep, Edit, Write, AskUserQuestion, Agent, Bash(git status:*), Bash(git branch:*), Bash(git checkout:*), Bash(git log:*), Bash(git diff:*), Bash(git stash:*), Bash(cat:*), Bash(ls:*)
---

# /spec-impl-game — Implementar una spec de juego y revisar skins y móvil

Este comando es `/spec-impl` más una fase final. Las fases 1–4 son **exactamente** las de `/spec-impl`: no las reinterpretes ni las acortes. La fase 5 solo se ejecuta cuando la implementación ha terminado.

Responde siempre en español.

## Fases 1–4 — Instrucciones de /spec-impl

Sigue al pie de la letra las instrucciones de `/spec-impl` que aparecen a continuación. El argumento recibido es `$ARGUMENTS`: úsalo donde esas instrucciones hablen de `$ARGUMENTS`.

Se mantienen todas sus reglas: bloqueo si la spec no está Aprobada, comprobación del working tree, rama `spec-NN-slug`, resumen de la spec, confirmación antes del paso 1, pausa tras cada paso y **ningún commit automático**.

<spec-impl>
!`sed '1,/^---$/d' .claude/skills/spec-impl/SKILL.md 2>/dev/null || echo "ERROR: no se encuentra .claude/skills/spec-impl/SKILL.md. Instala las skills con: npx skills@latest add Klerith/fernando-skills"`
</spec-impl>

Si el bloque anterior muestra un error, detente y díselo al usuario. No improvises el flujo de `/spec-impl`.

---

## Fase 5 — Revisión de skins y de móvil

**Condición:** ejecuta esta fase solo si en la fase 4 se implementaron **todos** los pasos del plan. Si el flujo se detuvo en las fases 1–3 (spec no encontrada, spec no Aprobada, working tree con cambios sin resolver, etc.) o el usuario interrumpió la implementación, **no lances ningún agente**.

Al terminar el último paso, muestra el mensaje de cierre de `/spec-impl` y continúa directamente con esta fase, sin esperar confirmación.

Reúne antes este contexto para los agentes:

- Ruta de la spec implementada (`specs/NN-slug.md`) y rama activa.
- Juego afectado: `id` en `lib/data.ts`, valor de `GameEngine`, carpeta `lib/games/<juego>/` y assets en `public/games/<juego>/`, si existen.
- Lista de archivos creados o modificados en la rama (`git diff --name-only main...HEAD` más `git status --short`).

### 5.1 — skin-designer (primero)

Lanza la herramienta `Agent` con `subagent_type: "skin-designer"`, en primer plano. En el prompt incluye el contexto anterior y pide:

- Auditar que el juego implementado (y el resto de juegos con motor, si procede) tenga las skins `clasico`, `neon` y `retro`, con buen contraste sobre el tema oscuro.
- Si falta algo, escribir la spec en Borrador (`specs/NN-skins-…`) según sus instrucciones.
- Devolver un informe breve: resultado de la auditoría y ruta de la spec creada, si la hay.

**Espera a que termine.** Resume su informe al usuario.

### 5.2 — mobile-porter (después)

Solo cuando skin-designer haya terminado, lanza `Agent` con `subagent_type: "mobile-porter"`, en primer plano. En el prompt incluye el mismo contexto, más:

- El resumen del informe de skin-designer y la ruta de la spec que haya creado (para que la numeración `NN` de una spec nueva no choque).
- La petición de auditar la web móvil y la experiencia táctil del juego implementado según el contrato de la SPEC 13 y, si falta algo, escribir la spec en Borrador (`specs/NN-movil-…`) según sus instrucciones.
- Que devuelva un informe breve: resultado de la auditoría y ruta de la spec creada, si la hay.

Resume su informe al usuario.

**Nunca lances los dos agentes en paralelo:** son dos llamadas a `Agent` en mensajes distintos, la segunda después del resultado de la primera. Si skin-designer falla, informa del error y pregunta al usuario si lanzar igualmente mobile-porter.

### 5.3 — Cierre

Muestra al usuario:

```
✅ Implementación y revisiones terminadas.

Spec implementada: specs/NN-slug.md   (rama spec-NN-slug)
skin-designer:     [resultado breve] [spec creada o "sin spec nueva"]
mobile-porter:     [resultado breve] [spec creada o "sin spec nueva"]

Siguiente paso:
  1. Verifica los criterios de aceptación de la spec uno a uno.
  2. Si todos pasan, marca la spec como "Implementado" y haz el commit final.
  3. Revisa las specs en Borrador que hayan creado los agentes (quedan sin commitear).
  4. Fusiona la rama a main cuando lo decidas.
```

No hagas commits ni merges: eso lo decide y lo pide el usuario.
