// The last catalogue view the visitor saw (material, type, search), so "Seguir descubriendo"
// takes them back there instead of to the top of a fresh catalogue. Kept for the browser tab only.
const key = 'alpez:last-catalog';

export function rememberCatalog(url) {
  try { sessionStorage.setItem(key, url); } catch { /* private mode: fall back to /catalogo */ }
}

export function lastCatalog() {
  try {
    const url = sessionStorage.getItem(key);
    return url === '/catalogo' || url?.startsWith('/catalogo?') ? url : '/catalogo';
  } catch { return '/catalogo'; }
}
