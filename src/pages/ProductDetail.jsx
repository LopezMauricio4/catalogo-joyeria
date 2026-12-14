import { WhatsAppIcon } from '../components/SocialIcon';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ShieldCheck, ShoppingCart, ZoomIn } from 'lucide-react';
import { Link, useLocation, useParams } from 'react-router-dom';
import JewelryCard from '../components/JewelryCard';
import ProductImage from '../components/ProductImage';
import PhotoViewer from '../components/PhotoViewer';
import useDocumentMeta from '../hooks/useDocumentMeta';
import { formatPrice, materialNames, productReference, relatedPieces } from '../utils/catalog';
import WhatsAppAdvisorButton from "../components/WhatsAppAdvisorButton";
import { generateProductMessage, getCatalogOrigin } from '../utils/whatsappGenerator';
import { stockLimit } from '../utils/cart';
import { readProductDisclosure } from '../utils/productDisclosure';
import { categories } from '../data/mockProducts';
import { openCartDrawer } from '../utils/cartDrawer';
import { fetchProduct } from '../services/productApi';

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
  const [descriptionOpen, setDescriptionOpen] = useState(false);
  const [descriptionClamped, setDescriptionClamped] = useState(false);
  const descriptionRef = useRef(null);
  const descriptionId = useId();
  // On a computer the piece's details start open; on a phone they wait for a tap.
  const [wideScreen] = useState(() => window.matchMedia('(min-width: 768px)').matches);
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
  // "Ver más" only appears when the description is really cut (three lines on phones).
  useLayoutEffect(() => {
    const text = descriptionRef.current;
    if (!text) return;
    const measure = () => { if (!text.classList.contains('is-expanded')) setDescriptionClamped(text.scrollHeight > text.clientHeight + 1); };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(text);
    return () => observer.disconnect();
  }, [description]);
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
          <button type="button" className="product-zoom-trigger" onClick={() => setZoom(true)} aria-label={`Ampliar imagen de ${product.name}`}><ProductImage src={images[index]} alt={product.name} eager sizes="(max-width: 767px) 100vw, (max-width: 1440px) 50vw, 680px" /><span className="product-zoom-hint" aria-hidden="true"><ZoomIn size={16} /></span></button>

        </div>
        {images.length > 1 && <div className="product-gallery-thumbnails" role="group" aria-label="Imágenes de la pieza">{images.map((image, position) => <button key={image} type="button" aria-label={`Ver imagen ${position + 1} de ${images.length}`} aria-pressed={index === position} onClick={() => setSelected(position)}><ProductImage src={image} alt={`${product.name}, vista ${position + 1}`} sizes="80px" /></button>)}</div>}
        <span className="sr-only" aria-live="polite">Imagen {index + 1} de {images.length || 1}</span>
      </div>
      <div className="product-story"><h1>{product.name}</h1><div className="product-price-row"><p className="product-price">{formatPrice(product.price)}{product.price > 0 && <span> COP</span>}</p><p className="shop-eyebrow product-material-label" data-material={product.material}>{materialNames[product.material] || product.material}</p></div>
        {/* Description with its own "Ver más", then how to buy, the warranty in one line, and the rest in sections that open one by one. */}
        {meaningfulDescription && <div className="product-description-block">
          <p ref={descriptionRef} id={descriptionId} className={`product-description${descriptionOpen ? ' is-expanded' : ''}`}>{description}</p>
          {descriptionClamped && <button type="button" className="product-description-toggle" aria-expanded={descriptionOpen} aria-controls={descriptionId} onClick={() => setDescriptionOpen(value => !value)}>{descriptionOpen ? 'Ver menos' : 'Ver más'}</button>}
        </div>}
        <div className="product-purchase" ref={purchaseRef}>{purchaseActions}{quantityInCart > 0 && <Link to="/carrito" onClick={openCartDrawer} className="product-cart-feedback">{quantityInCart} en tu carrito · Ver pedido <ArrowRight size={15} /></Link>}<p>Consulta esta joya o reúne varias en tu carrito. No necesitas crear una cuenta.</p></div>
        <p className="product-warranty"><ShieldCheck size={18} aria-hidden="true" /><span><strong>Garantía</strong> {product.material === 'oro-18k' ? 'de por vida en el material.' : 'de 1 año por cambio de tonalidad.'}</span></p>
        <div className="product-sections">
          {(features.length > 0 || composition || hasMeasurements) && <details className="product-details" open={wideScreen}><summary>Detalles de la pieza</summary>
            {features.length > 0 && <ul>{features.map((feature, position) => <li key={`${feature}-${position}`}><Check size={16} aria-hidden="true" /><span>{feature}</span></li>)}</ul>}
            {(composition || hasMeasurements) && <dl className="product-disclosure">{composition && <div><dt>Composición</dt><dd>{composition}</dd></div>}{hasMeasurements && <div><dt>Medidas y tallas</dt><dd>{disclosure.measurements || 'Solicita las medidas de esta pieza antes de confirmar tu compra.'}</dd></div>}</dl>}
          </details>}
          <details className="product-details"><summary>Envío y cambios</summary>
            <div className="product-details-body">
              <p>El envío se informa por separado y se acuerda el total antes de confirmar la compra por WhatsApp.</p>
              <p><Link to="/garantias-y-cambios">Ver garantías y cambios</Link></p>
            </div>
          </details>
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
    <PhotoViewer open={zoom} images={images} index={index} onMove={move} onClose={() => setZoom(false)} alt={product.name} />
  </div>;
}

export default function ProductDetail({ catalogProducts, cart }) {
  const { id } = useParams();
  const location = useLocation();
  const [attempt, setAttempt] = useState(0);
  const [detail, setDetail] = useState(null);
  const result = detail && detail.id === id && detail.attempt === attempt ? detail : null;
  const product = result?.product;
  const candidate = location.state?.catalogReturn;
  const catalogReturn = typeof candidate === 'string' && (candidate === '/catalogo' || candidate.startsWith('/catalogo?')) ? candidate : '/catalogo';

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = setTimeout(() => controller.abort(), 15000);
    fetchProduct(id, controller.signal)
      .then(product => { if (active) setDetail({ id, attempt, product }); })
      .catch(() => { if (active) setDetail({ id, attempt, error: true }); })
      .finally(() => clearTimeout(timeout));
    return () => { active = false; clearTimeout(timeout); controller.abort(); };
  }, [id, attempt]);

  const relatedProducts = useMemo(() => {
    if (!product) return [];
    return relatedPieces(product, catalogProducts.filter(item => item.material === product.material));
  }, [product, catalogProducts]);
  useDocumentMeta({ title: product?.name ?? (result?.error ? 'No pudimos cargar esta pieza' : result ? 'Pieza no encontrada' : 'Cargando pieza'), description: product?.description, image: product?.image });
  if (!result) return <p className="p-8" role="status">Cargando producto…</p>;
  if (!product) return <div className="shop-shell catalog-empty">
    <h1>{result.error ? 'No pudimos cargar esta pieza' : 'Esta pieza ya no está en el catálogo'}</h1>
    <p>{result.error ? 'Comprueba tu conexión e inténtalo de nuevo.' : 'Descubre otras joyas o escríbenos para encontrar una alternativa.'}</p>
    {result.error && <button type="button" className="shop-button" onClick={() => setAttempt(value => value + 1)}>Reintentar</button>}
    <Link to={catalogReturn} className={result.error ? 'shop-button shop-button-secondary' : 'shop-button'}><ArrowLeft size={17} aria-hidden="true" />Volver al catálogo</Link>
  </div>;
  return <ProductView key={product.id} product={product} catalogReturn={catalogReturn} cart={cart} relatedProducts={relatedProducts} />;
}
