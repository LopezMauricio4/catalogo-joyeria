import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import CartContents from '../components/CartContents';
import useDocumentMeta from '../hooks/useDocumentMeta';
import { lastCatalog } from '../utils/lastCatalog';

/** /carrito as a full page (shared links, a direct visit); elsewhere the cart opens as a side panel. */
export default function Cart(props) {
  useDocumentMeta({ title: 'Tu carrito', description: 'Reúne tus joyas favoritas y coordina tu pedido por WhatsApp.' });
  return <div className="cart-page shop-shell">
    <Link to={lastCatalog()} className="product-back"><ArrowLeft size={17} />Seguir descubriendo</Link>
    <header className="cart-heading"><h1>Tu carrito</h1><p>Las joyas que te gustan, juntas en un solo pedido.</p></header>
    <CartContents {...props} />
  </div>;
}
