import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import BottomSheet from './BottomSheet';
import CartContents from './CartContents';
import { OPEN_CART_EVENT } from '../utils/cartDrawer';

/** The cart as a glass panel from the right: the catalogue stays put behind it. */
export default function CartDrawer({ cart, ...props }) {
  const [open, setOpen] = useState(false);
  const { key } = useLocation();
  const [openedAt, setOpenedAt] = useState(key);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN_CART_EVENT, show);
    return () => window.removeEventListener(OPEN_CART_EVENT, show);
  }, []);
  // Following a link inside (a piece, the privacy policy) closes the panel.
  if (open && openedAt !== key) setOpen(false);
  if (!open && openedAt !== key) setOpenedAt(key);
  const close = () => setOpen(false);
  return <BottomSheet open={open} onClose={close} title="Tu carrito" closeLabel="Cerrar carrito" className="cart-drawer" side="right" returnFocusSelector=".cart-nav-link">
    <CartContents cart={cart} {...props} variant="drawer" onContinue={close} />
  </BottomSheet>;
}
