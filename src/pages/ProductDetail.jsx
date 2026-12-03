import { WhatsAppIcon } from '../components/SocialIcon';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronLeft, ChevronRight, ShieldCheck, ShoppingCart, ZoomIn } from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import JewelryCard from '../components/JewelryCard';
import ProductImage from '../components/ProductImage';
import Modal from '../components/Modal';
import useDocumentMeta from '../hooks/useDocumentMeta';
import { formatPrice, materialNames, productReference, relatedPieces } from '../utils/catalog';
import WhatsAppAdvisorButton from "../components/WhatsAppAdvisorButton";
import { generateProductMessage, getCatalogOrigin } from '../utils/whatsappGenerator';
import { stockLimit } from '../utils/cart';
import { readProductDisclosure } from '../utils/productDisclosure';
import { categories } from '../data/mockProducts';
import '../styles/catalog-material-theme.css';

function ProductView({ product, catalogReturn, cart, relatedProducts = [] }) {
  const disclosure = readProductDisclosure(product.features);
  const hasMeasurements = ['cadenas', 'pulseras'].includes(product.category);
  const materialName = materialNames[product.material] || product.material;
  const sameAsMaterial = value => value.trim().toLocaleLowerCase('es') === String(materialName).toLocaleLowerCase('es');
  // The material label next to the price already names the material: the list and the
  // "Material" row only appear when they add something (a composition, real details).
  const features = (product.features || []).filter(feature => !feature.startsWith('Medidas: ') && !feature.startsWith('Composición: ') && !sameAsMaterial(feature));
  const composition = disclosure.composition && !sameAsMaterial(disclosure.composition) ? disclosure.composition : '';
  const [selected, setSelected] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [detailsExpanded, setDetailsExpanded] = useState(false);
  const detailsId = useId();
  const descriptionId = useId();
  const extraDetailsId = useId();
  const purchaseRef = useRef(null);
  const [showMobilePurchase, setShowMobilePurchase] = useState(false);
  const touch = useRef(null);
  const images = [...new Set([product.image, ...(product.images || [])].filter(Boolean))];
  const index = Math.min(selected, Math.max(0, images.length - 1));

  const whatsappMessage = generateProductMessage(product, getCatalogOrigin(window.location.origin));
  const move = direction => setSelected(current => (current + direction + images.length) % images.length);
  const label = 'Consultar por WhatsApp';
  const category = categories.find(item => item.key === product.category);
  const categoryUrl = `/catalogo?${new URLSearchParams({ material: product.material, categoria: product.category })}`;
  const description = product.description?.trim();
  const meaningfulDescription = description && description.toLocaleLowerCase('es') !== (materialNames[product.material] || '').toLocaleLowerCase('es');
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setShowMobilePurchase(!entry.isIntersecting));
    if (purchaseRef.current) observer.observe(purchaseRef.current);
    return () => observer.disconnect();
  }, []);
  const quantityInCart = cart.items.find(item => item.id === String(product.id))?.quantity || 0;
  const atLimit = quantityInCart >= stockLimit(product);
  const purchaseActions = <div className="product-purchase-actions"><WhatsAppAdvisorButton message={whatsappMessage} className="shop-button"><WhatsAppIcon size={19} />{label}</WhatsAppAdvisorButton>{<button type="button" className="shop-button shop-button-secondary" disabled={atLimit} onClick={() => cart.add(product)}><ShoppingCart size={19} />{atLimit ? 'Ya en tu carrito' : 'Agregar al carrito'}</button>}</div>;
  return <div className="product-page shop-shell" data-material={product.material}>
    <nav className="product-breadcrumb" aria-label="Ruta de navegación"><Link to={catalogReturn}>Catálogo</Link><span aria-hidden="true">/</span><Link to={categoryUrl}>{category?.label || 'Piezas'}</Link><span aria-hidden="true">/</span><span aria-current="page">{product.name}</span></nav>
    <section className="product-layout" aria-label={product.name}>
      <div className={`product-gallery${images.length > 1 ? ' has-thumbnails' : ''}`}>
        <div className="product-main-photo" onTouchStart={event => { touch.current = { x: event.touches[0].clientX, y: event.touches[0].clientY }; }} onTouchEnd={event => {
          if (!touch.current || images.length < 2) return;
          const dx = event.changedTouches[0].clientX - touch.current.x;
          const dy = event.changedTouches[0].clientY - touch.current.y;
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) move(dx < 0 ? 1 : -1);
          touch.current = null;
        }}>
          <button type="button" className="product-zoom-trigger" onClick={() => setZoom(true)} aria-label={`Ampliar imagen de ${product.name}`}><ProductImage src={images[index]} alt={product.name} eager sizes="(max-width: 767px) 100vw, (max-width: 1440px) 50vw, 680px" /><span className="product-zoom-hint" aria-hidden="true"><ZoomIn size={20} /></span></button>

        </div>
        {images.length > 1 && <div className="product-gallery-thumbnails" role="group" aria-label="Imágenes de la pieza">{images.map((image, position) => <button key={image} type="button" aria-label={`Ver imagen ${position + 1} de ${images.length}`} aria-pressed={index === position} onClick={() => setSelected(position)}><ProductImage src={image} alt={`${product.name}, vista ${position + 1}`} sizes="80px" /></button>)}</div>}
        <span className="sr-only" aria-live="polite">Imagen {index + 1} de {images.length || 1}</span>
      </div>
      <div className={`product-story${detailsExpanded ? ' is-details-expanded' : ''}`}><h1>{product.name}</h1><div className="product-price-row"><p className="product-price">{formatPrice(product.price)}{product.price > 0 && <span> COP</span>}</p><p className="shop-eyebrow product-material-label" data-material={product.material}>{materialNames[product.material] || product.material}</p></div>
        {/* What the piece is and how to buy it come first; warranty, shipping and details follow. */}
        {meaningfulDescription && <div id={descriptionId} className="product-description-block"><p className="product-description">{description}</p></div>}
        <div className="product-purchase" ref={purchaseRef}>{purchaseActions}{quantityInCart > 0 && <Link to="/carrito" className="product-cart-feedback">{quantityInCart} en tu carrito · Ver pedido <ArrowRight size={15} /></Link>}<p>Consulta esta joya o reúne varias en tu carrito.</p><span>No necesitas crear una cuenta.</span></div>
        <div id={detailsId} className="product-information">
        <section className="product-warranty" aria-label="Garantía de la prenda">
          <h2><ShieldCheck size={16} aria-hidden="true" />Garantía</h2>
          <p>{product.material === 'oro-18k' ? 'Garantía de por vida en el material.' : 'Garantía de 1 año por cambio de tonalidad.'}</p>
        </section>
        {(composition || hasMeasurements) && <dl className="product-disclosure">{composition && <div><dt>Composición</dt><dd>{composition}</dd></div>}{hasMeasurements && <div><dt>Medidas y tallas</dt><dd>{disclosure.measurements || 'Solicita las medidas de esta pieza antes de confirmar tu compra.'}</dd></div>}</dl>}
        <p className="product-legal-note">El envío se informa por separado y se acuerda el total antes de confirmar la compra por WhatsApp.</p>
        </div>
        <div className="product-detail-links">
        <p className="product-legal-links product-warranty-link"><span>Conoce más en</span> <Link to="/garantias-y-cambios">Garantías y cambios</Link></p>
        <button type="button" className="product-description-toggle" aria-expanded={detailsExpanded} aria-controls={[meaningfulDescription && descriptionId, detailsId, extraDetailsId].filter(Boolean).join(' ')} onClick={() => setDetailsExpanded(value => !value)}>{detailsExpanded ? 'Ver menos' : 'Ver más detalles'}</button>
        </div>
        <div id={extraDetailsId} className="product-extra-details">
        {features.length > 0 && <details className="product-details" open><summary>Detalles que la hacen especial</summary><ul>{features.map((feature, position) => <li key={`${feature}-${position}`}><Check size={16} /><span>{feature}</span></li>)}</ul></details>}
        <details className="product-details"><summary>¿Cómo comprar tu joya?</summary><ol><li>Elige «Consultar por WhatsApp» para consultar esta pieza o agrega varias al carrito.</li><li>Confirmamos contigo disponibilidad, medidas y opciones de entrega.</li><li>Acordamos los detalles de pago y envío directamente contigo.</li></ol></details>
        <p className="product-reference">Referencia: {productReference(product.id)}</p>
        </div>
      </div>
    </section>
    {showMobilePurchase && !zoom && <aside className="product-quick-purchase" aria-label="Consultar esta joya"><div><span>{product.name}</span><strong>{formatPrice(product.price)}{product.price > 0 && <small> COP</small>}</strong></div><WhatsAppAdvisorButton message={whatsappMessage} className="shop-button"><WhatsAppIcon size={17} />Consultar</WhatsAppAdvisorButton></aside>}
    {relatedProducts.length > 0 && (
      <section className="product-related" aria-label="También te puede interesar">
        <div className="product-related-heading">
          <h2>También te puede interesar</h2>
          <Link to={`/catalogo?material=${encodeURIComponent(product.material)}`} className="shop-text-link">Ver todo</Link>
        </div>
        <div className="shop-product-grid">
          {relatedProducts.map(related => <JewelryCard key={related.id} product={related} />)}
        </div>
      </section>
    )}
    <Modal open={zoom} onClose={() => setZoom(false)} title={product.name} className="product-zoom-dialog"><ProductImage src={images[index]} alt={`${product.name}, imagen ampliada`} eager />{images.length > 1 && <div className="product-zoom-navigation"><button type="button" className="shop-icon-button" onClick={() => move(-1)} aria-label="Imagen ampliada anterior"><ChevronLeft /></button><span aria-live="polite">{index + 1} / {images.length}</span><button type="button" className="shop-icon-button" onClick={() => move(1)} aria-label="Imagen ampliada siguiente"><ChevronRight /></button></div>}</Modal>
  </div>;
}

export default function ProductDetail({ products, error = '', cart }) {
  const { id } = useParams();
  const location = useLocation();
  const product = products.find(item => String(item.id) === id);
  const candidate = location.state?.catalogReturn;
  const catalogReturn = typeof candidate === 'string' && (candidate === '/catalogo' || candidate.startsWith('/catalogo?')) ? candidate : '/catalogo';
  const relatedProducts = useMemo(() => {
    if (!product) return [];
    // Suggestions stay in the piece's own material, like the catalogue.
    return relatedPieces(product, products.filter(item => item.material === product.material));
  }, [product, products]);
  useDocumentMeta({ title: product?.name, description: product?.description, image: product?.image });
  if (!product) return <div className="shop-shell catalog-empty"><h1>{error ? 'No pudimos cargar esta pieza' : 'Esta pieza ya no está en el catálogo'}</h1><p>{error ? 'Usa el botón de reintentar para volver a cargar el catálogo.' : 'Descubre otras joyas o escríbenos para encontrar una alternativa.'}</p><Link to={catalogReturn} className="shop-button"><ArrowLeft size={17} />Volver al catálogo</Link></div>;
  return <ProductView key={product.id} product={product} catalogReturn={catalogReturn} cart={cart} relatedProducts={relatedProducts} />;
}
