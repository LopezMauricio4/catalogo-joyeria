import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Plus, Pencil, Eye, EyeOff, Trash2, RefreshCw, Search, X } from 'lucide-react';
import { useToast } from '../hooks/useToast';
import { categories, materialLabels } from '../data/mockProducts';
import { fetchAdminProducts } from '../services/productApi';
import { formatPrice, normalizeText } from '../utils/catalog';
import { plural } from '../utils/adminFormat';
import ProductImage from '../components/ProductImage';
import BottomSheet from '../components/BottomSheet';
import ProductEditor from './ProductEditor';
import AdminNavigation from '../components/AdminNavigation';

export default function AdminProductsPage({ onSaveProduct, onDeleteProduct, onVisibilityChange, loadProducts = fetchAdminProducts }) {
  const { showToast } = useToast();
  const [products, setProducts] = useState([]);
  const [view, setView] = useState('products');
  const [editing, setEditing] = useState(null);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInput = useRef(null);
  const searchButton = useRef(null);
  const [material, setMaterial] = useState('');
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const actionLock = useRef(false);
  const listScroll = useRef(0);
  const previousView = useRef(view);
  useLayoutEffect(() => {
    if (view === 'editor') window.scrollTo({ top: 0, behavior: 'instant' });
    else if (previousView.current === 'editor') window.scrollTo({ top: listScroll.current, behavior: 'instant' });
    previousView.current = view;
  }, [view]);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    loadProducts(controller.signal).then(items => { if (active) setProducts(items); }).catch(error => {
      if (active) setLoadError(controller.signal.aborted ? 'La carga tardó demasiado. Intenta actualizar.' : error.message);
    }).finally(() => { clearTimeout(timeout); if (active) setLoading(false); });
    return () => { active = false; clearTimeout(timeout); controller.abort(); };
  }, [revision, loadProducts]);
  const filtered = useMemo(() => products.filter(product =>
    (filter === 'all' || product.visible === (filter === 'visible')) &&
    (!material || product.material === material) && (!category || product.category === category) &&
    normalizeText(`${product.name} ${product.description}`).includes(normalizeText(search))
  ), [products, filter, material, category, search]);
  const replaceProduct = saved => setProducts(items => items.some(item => item.id === saved.id)
    ? items.map(item => item.id === saved.id ? saved : item) : [saved, ...items]);
  const edit = product => { listScroll.current = window.scrollY; setEditing(product); setView('editor'); };
  const mutate = async operation => {
    if (actionLock.current) return;
    actionLock.current = true; setBusy(true);
    try { await operation(); }
    catch (error) { showToast(error.message || 'No se pudo guardar el cambio.', 'error'); }
    finally { actionLock.current = false; setBusy(false); }
  };
  const toggleVisibility = product => mutate(async () => {
    replaceProduct(await onVisibilityChange(product.id, !product.visible));
    showToast(product.visible ? 'Producto oculto del catálogo' : 'Producto visible en el catálogo', 'success');
  });
  const remove = () => mutate(async () => {
    await onDeleteProduct(pendingDelete.id);
    setProducts(items => items.filter(item => item.id !== pendingDelete.id));
    setPendingDelete(null);
    showToast('Producto eliminado', 'success');
  });
  if (view === 'editor') return <ProductEditor key={editing?.id || 'new'} product={editing}
    onSaveProduct={async (payload, id) => {
      replaceProduct(await onSaveProduct(payload, id));
    }} onCancel={() => setView('products')} />;
  // Counts for the chips: each one ignores its own filter, so it says what choosing it would show.
  const matches = (product, skip) => (skip === 'visibility' || filter === 'all' || product.visible === (filter === 'visible')) &&
    (!material || product.material === material) && (skip === 'category' || !category || product.category === category) &&
    normalizeText(`${product.name} ${product.description}`).includes(normalizeText(search));
  const counts = {
    category: key => products.filter(product => matches(product, 'category') && (!key || product.category === key)).length,
    visibility: key => products.filter(product => matches(product, 'visibility') && (key === 'all' || product.visible === (key === 'visible'))).length,
  };
  const reload = () => { setLoading(true); setLoadError(''); setRevision(n => n + 1); };
  return <section className="admin-page mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
    <AdminNavigation />
    <div className="admin-toolbar admin-page-heading">
      <div><h1>Productos</h1><p>Piezas del catálogo público: precio, visibilidad y fotos.</p></div>
      <div className="admin-heading-actions"><Link className="admin-text-link" to="/catalogo">Ver catálogo público</Link><button type="button" className="luxury-btn luxury-btn-primary" onClick={() => edit(null)} disabled={busy || loading}><Plus size={18} aria-hidden="true" />Agregar producto</button></div>
    </div>
    <section aria-label="Lista de productos">
      {/* Filters always in view, like the public catalogue: search, material, type of piece and visibility. */}
      {/* One row: a small magnifier that opens the search, then material and jewelry type. */}
      <div className={`admin-filter-row${searchOpen ? ' is-searching' : ''}`}>
        {searchOpen ? <div className="admin-filter-search">
          <Search size={16} aria-hidden="true" />
          <input ref={searchInput} type="search" aria-label="Buscar productos" value={search} onChange={event => setSearch(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') { setSearch(''); setSearchOpen(false); requestAnimationFrame(() => searchButton.current?.focus()); } }} placeholder="Nombre o descripción…" autoFocus />
          <button type="button" aria-label="Cerrar búsqueda" onClick={() => { setSearch(''); setSearchOpen(false); requestAnimationFrame(() => searchButton.current?.focus()); }}><X size={18} aria-hidden="true" /></button>
        </div> : <button ref={searchButton} type="button" className="admin-filter-icon" aria-label="Buscar productos" onClick={() => setSearchOpen(true)}><Search size={18} aria-hidden="true" /></button>}
        <label className="admin-filter-select"><span className="sr-only">Material</span><select value={material} onChange={event => setMaterial(event.target.value)}>{[['', 'Material'], ['oro-18k', 'Oro 18k'], ['laminado', 'Laminado']].map(([key, label]) => <option key={key || 'all'} value={key}>{label}</option>)}</select><ChevronDown size={14} aria-hidden="true" /></label>
        <label className="admin-filter-select"><span className="sr-only">Tipo de joya</span><select value={category} onChange={event => setCategory(event.target.value)}>{[{ key: '', label: 'Tipo' }, ...categories].map(item => <option key={item.key || 'all'} value={item.key}>{item.key ? `${item.label} (${counts.category(item.key)})` : item.label}</option>)}</select><ChevronDown size={14} aria-hidden="true" /></label>
      </div>
      <div className="admin-list-status">
        <p role="status">{loading ? 'Cargando productos…' : loadError ? 'Lista no disponible' : `${plural(filtered.length, 'producto', 'productos')}${filtered.length !== products.length ? ` de ${products.length}` : ''}`}</p>
        {!loading && !loadError && <div className="admin-segmented admin-visibility-segmented" role="group" aria-label="Visibilidad">
          {[['all', 'Todos'], ['visible', 'Visibles'], ['hidden', 'Ocultos']].map(([key, label]) => <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}<span className="admin-chip-count" aria-hidden="true">{counts.visibility(key)}</span></button>)}
        </div>}
        <button type="button" className="admin-icon-button" aria-label="Actualizar lista de productos" title="Actualizar lista" disabled={loading || busy} onClick={reload}><RefreshCw size={18} aria-hidden="true" /></button>
      </div>
      {loadError ? <div role="alert" className="admin-block-error"><p>No se pudo cargar la lista de productos. {loadError}</p><button type="button" className="shop-button shop-button-secondary" onClick={reload}>Reintentar</button></div>
        : loading ? <div className="admin-catalog-grid" aria-hidden="true">{Array.from({ length: 8 }, (_, index) => <div key={index} className="admin-catalog-card is-placeholder"><span className="admin-catalog-photo" /></div>)}</div>
        : filtered.length ? <ul className="admin-catalog-grid">{filtered.map(product => <li key={product.id} className={`admin-catalog-card${product.visible ? '' : ' is-hidden'}`} data-material={product.material}>
          {/* The photo opens the editor too; the name button is the one keyboard and screen readers use. */}
          <button type="button" className="admin-catalog-photo" tabIndex={-1} aria-hidden="true" disabled={busy} onClick={() => edit(product)}>
            <ProductImage src={product.image} alt="" sizes="(max-width: 767px) 48vw, (max-width: 1023px) 32vw, 300px" />
            {(!product.visible || product.featured) && <span className="admin-catalog-badges">{!product.visible && <span className="admin-status is-hidden">Oculto</span>}{product.featured && <span className="admin-status is-featured">Destacado</span>}</span>}
          </button>
          <div className="admin-catalog-info">
            <button type="button" className="admin-catalog-name" disabled={busy} onClick={() => edit(product)} aria-label={`Editar ${product.name}`}>{product.name}</button>
            <p className="admin-catalog-meta">{materialLabels[product.material] || product.material} · {categories.find(item => item.key === product.category)?.label || product.category}</p>
            <p className="admin-catalog-price">{formatPrice(product.price)}</p>
          </div>
          <div className="admin-catalog-actions">
            <button type="button" className="admin-row-button" disabled={busy} onClick={() => edit(product)} aria-label={`Editar ${product.name}`}><Pencil size={16} aria-hidden="true" /><span>Editar</span></button>
            <button type="button" className="admin-icon-button" disabled={busy} onClick={() => toggleVisibility(product)} aria-label={`${product.visible ? 'Ocultar' : 'Mostrar'} ${product.name}`} title={product.visible ? 'Ocultar del catálogo' : 'Mostrar en el catálogo'}>{product.visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}</button>
            <button type="button" className="admin-icon-button admin-delete" disabled={busy} onClick={() => setPendingDelete(product)} aria-label={`Eliminar ${product.name}`} title="Eliminar"><Trash2 size={18} aria-hidden="true" /></button>
          </div>
        </li>)}</ul>
        : <div className="admin-block-empty"><p>{products.length ? 'Ningún producto coincide con estos filtros.' : 'Todavía no hay productos.'}</p>{products.length ? <button type="button" className="admin-text-link" onClick={() => { setFilter('all'); setSearch(''); setMaterial(''); setCategory(''); }}>Quitar filtros</button> : <button type="button" className="admin-text-link" onClick={() => edit(null)}>Agregar el primero</button>}</div>}
    </section>
    <BottomSheet className="admin-bottom-sheet" closeLabel="Cerrar confirmación" dismissible={!busy} open={Boolean(pendingDelete)} onClose={() => { if (!busy) setPendingDelete(null); }} title="¿Eliminar este producto?">
      <p>“{pendingDelete?.name}” se eliminará definitivamente. Si quieres retirarlo temporalmente, usa Ocultar.</p>
      <div className="mt-6 flex flex-wrap gap-3"><button type="button" className="shop-button shop-button-secondary" disabled={busy} onClick={() => setPendingDelete(null)}>Cancelar</button><button className="shop-button admin-delete" disabled={busy} onClick={remove}>{busy ? 'Eliminando…' : 'Eliminar definitivamente'}</button></div>
    </BottomSheet>
  </section>;
}
