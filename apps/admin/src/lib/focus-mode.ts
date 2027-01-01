/**
 * Rutas de edición que se abren a pantalla completa: sin barra lateral y con el
 * editor ocupando todo el ancho, para escribir con comodidad.
 */
const FOCUS_ROUTES = new Set(['/posts/new', '/posts/[id]', '/about']);

export function isFocusRoute(routeId: string | null): boolean {
  return routeId !== null && FOCUS_ROUTES.has(routeId);
}
