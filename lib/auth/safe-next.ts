// Destino tras un enlace de auth (SPEC 18). Solo rutas relativas del propio
// sitio: «/x» sí; «//evil.com», «/\evil.com» o «https://…» no (evita la
// redirección abierta).

export function safeNext(next: string | null): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) {
    return "/";
  }
  return next;
}
