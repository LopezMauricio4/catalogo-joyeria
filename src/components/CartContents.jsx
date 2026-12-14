import { WhatsAppIcon } from './SocialIcon';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Minus, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import ProductImage from './ProductImage';
import Modal from './Modal';
import { cartSubtotal, resolveCart } from '../utils/cart';
import { formatPrice, materialNames } from '../utils/catalog';
import WhatsAppAdvisorButton from './WhatsAppAdvisorButton';
import { generateCartMessage, getCatalogOrigin } from '../utils/whatsappGenerator';
import { lastCatalog } from '../utils/lastCatalog';

const availabilityNote = 'La disponibilidad se confirma por WhatsApp.';

/**
 * The cart itself: pieces, quantities, subtotal and the WhatsApp step.
 * variant="page" is the /carrito page; variant="drawer" is the side panel over the catalogue,
 * with the pieces scrolling and the total and button fixed at the bottom.
 */
export default function CartContents({ cart, products, isLoading, error, refreshProducts, variant = 'page', onContinue }) {
  const drawer = variant === 'drawer';
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState('');
  const [ready, setReady] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const rows = resolveCart(cart.items, products);
  const signature = JSON.stringify({ items: cart.items, products });
  const valid = rows.length > 0 && rows.every(row => !row.issue) && !isLoading && !error;
  const verified = ready === signature && valid;
  const subtotal = cartSubtotal(rows);
  const verify = async () => {
    setChecking(true); setNotice(''); setReady('');
    try {
      const fresh = await refreshProducts();
      const checked = resolveCart(cart.items, fresh);
      if (checked.some(row => row.issue)) setNotice('El catálogo cambió. Revisa las piezas señaladas antes de continuar.');
      else {
        setReady(JSON.stringify({ items: cart.items, products: fresh }));
        setNotice('Precios actualizados. Revisa el subtotal y abre WhatsApp para coordinar tu pedido.');
      }
    } catch { setNotice('No pudimos actualizar los precios. Comprueba tu conexión e inténtalo de nuevo.'); }
    finally { setChecking(false); }
  };

  const explore = drawer
    ? <button type="button" className="shop-button" onClick={onContinue}>Explorar las piezas</button>
    : <Link to={lastCatalog()} className="shop-button">Explorar las piezas</Link>;
  if (!cart.items.length) return <section className={`catalog-empty${drawer ? ' cart-drawer-empty' : ''}`}><ShoppingCart size={34} strokeWidth={1} /><h2>Tu próxima joya te espera</h2><p>Agrega tus piezas favoritas al carrito. {availabilityNote}</p>{explore}</section>;
  if (isLoading) return <p role="status" className={drawer ? 'cart-drawer-message' : undefined}>Cargando tus piezas…</p>;
  if (error) return <p role="alert" className={drawer ? 'cart-drawer-message' : undefined}>No podemos mostrar las piezas en este momento. Usa «Reintentar» arriba. Tu selección está guardada.</p>;

  const items = <section aria-label="Piezas del carrito" className="cart-items">
    {rows.map(({ id, quantity, product, limit, issue }) => <article key={id} className="cart-item">
      {product ? <Link to={`/producto/${encodeURIComponent(id)}`} className="cart-photo"><ProductImage src={product.image} alt={product.name} sizes={drawer ? '72px' : '112px'} /></Link> : <div className="cart-photo"><ProductImage alt="Pieza no disponible" /></div>}
      <div className="cart-item-info"><p className="shop-eyebrow">{product ? materialNames[product.material] || product.material : 'No disponible'}</p><h2>{product ? <Link to={`/producto/${encodeURIComponent(id)}`}>{product.name}</Link> : 'Pieza retirada del catálogo'}</h2>
        {product && <p>{formatPrice(product.price)} <small>{product.price > 0 ? 'COP / unidad' : ''}</small></p>}
        {issue && <p className="shop-form-error" role="alert">{issue}</p>}
        <div className="cart-item-actions"><div className="cart-quantity" role="group" aria-label={`Cantidad de ${product?.name || 'pieza'}`}>
          <button type="button" disabled={checking || quantity <= 1 || limit === 0} aria-label={`Reducir cantidad de ${product?.name || 'pieza'}`} onClick={() => cart.setQuantity(id, Math.min(quantity - 1, limit))}><Minus size={16} /></button><span aria-live="polite">{quantity}</span>
          <button type="button" disabled={checking || quantity >= limit} aria-label={`Aumentar cantidad de ${product?.name || 'pieza'}`} onClick={() => cart.setQuantity(id, quantity + 1)}><Plus size={16} /></button>
        </div><button type="button" className="cart-remove" disabled={checking} onClick={() => cart.remove(id)} aria-label={`Quitar ${product?.name || 'pieza'} del carrito`}><Trash2 size={16} />Quitar</button></div>
        {product?.price > 0 && !drawer && <p className="cart-line-total">{formatPrice(product.price * quantity)} COP</p>}
      </div>
    </article>)}
    <button type="button" className="shop-text-link" disabled={checking} onClick={() => setConfirmClear(true)}>Vaciar carrito</button>
  </section>;
  const subtotalRow = <div className="cart-subtotal"><span>Subtotal estimado</span><strong>{subtotal > 0 ? formatPrice(subtotal) : 'Por confirmar'}</strong></div>;
  const availability = <p className="cart-availability">{availabilityNote}</p>;
  const pendingPrice = rows.some(row => row.product && !(row.product.price > 0)) && <p>Hay piezas con precio por confirmar que no se incluyen en el subtotal.</p>;
  const terms = <p>Los precios de las piezas incluyen los impuestos aplicables. El envío se cotiza por separado; confirmamos el total, pago y entrega por WhatsApp antes de cerrar la compra. Agregar piezas no las reserva.</p>;
  const privacy = <p><Link to="/politica-de-datos" className="underline">Política de Tratamiento de Datos Personales</Link></p>;
  const action = verified ? <WhatsAppAdvisorButton message={generateCartMessage(rows, getCatalogOrigin(window.location.origin))} className="shop-button"><WhatsAppIcon size={19} />Abrir WhatsApp con mi pedido</WhatsAppAdvisorButton>
    : <button className="shop-button" type="button" disabled={checking} onClick={verify}><WhatsAppIcon size={19} />{checking ? 'Actualizando precios…' : 'Continuar por WhatsApp'}</button>;
  const status = notice && <p role="status" className="cart-notice">{notice}</p>;
  const clearDialog = <Modal open={confirmClear} onClose={() => setConfirmClear(false)} title="¿Vaciar tu carrito?"><p>Se quitarán todas las piezas de tu selección.</p><div className="product-purchase-actions"><button className="shop-button shop-button-light" onClick={() => setConfirmClear(false)}>Conservar piezas</button><button className="shop-button" onClick={() => { cart.clear(); setConfirmClear(false); }}>Vaciar carrito</button></div></Modal>;

  if (drawer) return <>
    <div className="cart-drawer-body">{items}<div className="cart-drawer-terms">{pendingPrice}{terms}{privacy}<p>Tu carrito se conserva en este navegador.</p></div></div>
    <footer className="filter-sheet-footer cart-drawer-footer">{subtotalRow}{availability}{status}{action}<button type="button" className="cart-drawer-continue" onClick={onContinue}>Seguir descubriendo</button></footer>
    {clearDialog}
  </>;
  return <><div className="cart-layout">{items}<aside className="cart-summary"><h2>Tu pedido</h2><p>{cart.count} {cart.count === 1 ? 'joya seleccionada' : 'joyas seleccionadas'}</p>{subtotalRow}
    {availability}{pendingPrice}{terms}{privacy}{action}{status}
    <p className="cart-note">Tu carrito se conserva en este navegador. El pedido se envía cuando lo confirmas en WhatsApp.</p>
  </aside></div>{clearDialog}</>;
}
