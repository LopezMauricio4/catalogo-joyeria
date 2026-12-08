// Any "Ver carrito" link opens the side cart over the page instead of leaving it, so the
// catalogue stays exactly where the visitor was. A click meant for a new tab keeps the link.
export const OPEN_CART_EVENT = 'alpez:open-cart';

export function openCartDrawer(event) {
  if (window.location.pathname === '/carrito') return;
  if (event && (event.defaultPrevented || event.button > 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return;
  event?.preventDefault();
  window.dispatchEvent(new Event(OPEN_CART_EVENT));
}
