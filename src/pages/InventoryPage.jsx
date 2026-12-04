import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, RefreshCw, Search } from 'lucide-react';
import { useToast } from '../hooks/useToast';
import { addInventoryMovement, createInventoryItem, fetchInventory, updateInventoryItem } from '../services/inventoryApi';
import ProductImage from '../components/ProductImage';
import InventoryCard from '../components/InventoryCard';
import InventoryMovementForm from '../components/InventoryMovementForm';
import AdminFormSections from '../components/AdminFormSections';
import AdminNavigation from '../components/AdminNavigation';
import InventoryHistory from '../components/InventoryHistory';
import { inventoryName } from '../utils/inventoryName';
import { normalizeText } from '../utils/catalog';
import { formatCop, plural } from '../utils/adminFormat';

const unitNames = { unidad: 'unidades', par: 'pares', gramo: 'g', metro: 'm', milimetro: 'mm' };
const stockFormat = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 6 });
const needsReview = item => item.active !== false && Number(item.stock) <= Number(item.minStock);

const categories = ['balines', 'herrajes', 'pasantes', 'cadenas', 'pulseras', 'dijes', 'candongas', 'topos', 'otros'];
const materials = ['oro', 'oro laminado'];
const materialLabels = { oro: 'Oro', 'oro laminado': 'Oro laminado' };
const categoryLabel = value => value ? value.charAt(0).toLocaleUpperCase('es') + value.slice(1) : value;
const emptyForm = { name: '', category: 'balines', material: 'oro laminado', size: '', lengthCm: '', thicknessMm: '', weightGrams: '', unit: 'unidad', stock: '0', minStock: '0', active: true, unitCost: '0', salePrice: '0' };

function ItemForm({ item, onSaved, onCancel, onMovement }) {
  const { showToast } = useToast();
  const [form, setForm] = useState(item ? { ...emptyForm, ...item } : emptyForm);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const isBalin = form.category === 'balines' && form.material === 'oro laminado';
  const isTopo = form.category === 'topos' && form.material === 'oro laminado';
  const isLong = ['cadenas', 'pulseras'].includes(form.category);
  const update = event => {
    const { name, value, type, checked } = event.target;
    setForm(current => {
      const next = { ...current, [name]: type === 'checkbox' ? checked : value };
      if (name === 'category' || name === 'material') {
        if (next.category !== current.category) { next.size = ''; next.lengthCm = ''; next.thicknessMm = ''; }
        if (next.material !== current.material) { next.size = ''; next.weightGrams = ''; }
      }
      return next;
    });
  };
  const submit = async event => {
    event.preventDefault(); setBusy(true);
    try {
      const data = new FormData();
      ['name', 'category', 'material', 'size', 'lengthCm', 'thicknessMm', 'weightGrams', 'unit', ...(!item ? ['stock'] : []), 'minStock', 'active', 'unitCost', 'salePrice'].forEach(key => data.append(key, form[key] ?? ''));
      if (file) data.append('imagenes', file);
      const saved = item ? await updateInventoryItem(item.id, data) : await createInventoryItem(data);
      showToast(item ? 'Artículo actualizado' : 'Artículo creado', 'success'); onSaved(saved);
    } catch (error) { showToast(error.message, 'error'); } finally { setBusy(false); }
  };
  return <><form className="inventory-form admin-form-compact" onSubmit={submit}>
    <div className="inventory-form-header"><div><h2>{item ? item.name : 'Agregar insumo'}</h2></div></div>
    <AdminFormSections labels={["Datos y variantes", "Existencias y precios", "Foto"]}>
    <div className="inventory-form-section"><div className="inventory-fields inventory-fields-three">
      <label className="inventory-field"><span>Nombre <b>*</b></span><input required name="name" value={form.name} onChange={update} placeholder="Balín" /></label>
      <label className="inventory-field"><span>Categoría</span><select name="category" value={form.category} onChange={update}>{categories.map(value => <option key={value} value={value}>{categoryLabel(value)}</option>)}</select></label>
      <label className="inventory-field"><span>Material</span><select name="material" value={form.material} onChange={update}>{materials.map(value => <option key={value} value={value}>{materialLabels[value]}</option>)}</select></label>
            {isBalin ? <label className="inventory-field"><span>Tamaño (mm) *</span><select required name="size" value={String(form.size ?? '').replace(/^#\s*/, '').replace(/\s*mm$/i, '')} onChange={update}><option value="">Seleccionar</option>{[3, 4, 5, 6, 7, 8].map(size => <option key={size} value={size}>{size} mm</option>)}</select></label>
        : isTopo ? <label className="inventory-field"><span>Tamaño *</span><select required name="size" value={String(form.size ?? '').toLowerCase()} onChange={update}><option value="">Seleccionar</option>{['pequeño', 'mediano', 'grande'].map(size => <option key={size} value={size}>{size}</option>)}</select></label>
        : !isLong && <label className="inventory-field"><span>Tamaño o referencia</span><input name="size" value={form.size ?? ''} onChange={update} /></label>}
      {isLong && <><label className="inventory-field"><span>Longitud (cm)</span><input type="number" min="0.001" step="0.001" name="lengthCm" value={form.lengthCm ?? ''} onChange={update} /></label><label className="inventory-field"><span>Grosor (mm)</span><input type="number" min="0.001" step="0.001" name="thicknessMm" value={form.thicknessMm ?? ''} onChange={update} /></label></>}
      {form.material === 'oro' && <label className="inventory-field"><span>Peso (g, opcional)</span><input type="number" min="0.001" step="0.001" name="weightGrams" value={form.weightGrams ?? ''} onChange={update} /></label>}
    </div></div>
    <div className="inventory-form-section">
    {item && <div className="inventory-stock-line">
      <p><span>Existencias actuales</span><strong>{stockFormat.format(Number(item.stock))} {unitNames[item.unit] || item.unit}</strong></p>
      <div><button type="button" className="shop-button shop-button-secondary" disabled={busy} onClick={() => onMovement(item, 'PURCHASE')}><ArrowUp size={16} aria-hidden="true" />Agregar</button><button type="button" className="shop-button shop-button-secondary" disabled={busy} onClick={() => onMovement(item, 'CONSUMPTION')}><ArrowDown size={16} aria-hidden="true" />Retirar</button></div>
    </div>}
    <div className="inventory-fields inventory-fields-three">
      {!item && <label className="inventory-field"><span>Stock inicial</span><input type="number" min="0" step="0.001" inputMode="decimal" name="stock" value={form.stock} onChange={update} /></label>}
      <label className="inventory-field"><span>Stock mínimo <small>{form.unit}</small></span><input type="number" min="0" step="0.001" inputMode="decimal" name="minStock" value={form.minStock} onChange={update} aria-describedby="inventory-min-help" /><em id="inventory-min-help" className="inventory-field-help">Al llegar a esta cantidad se marca «Stock bajo». Con 0 solo avisa cuando se agota.</em></label>
      <label className="inventory-field"><span>Costo unitario <small>COP</small></span><input type="number" min="0" step="0.01" name="unitCost" value={form.unitCost} onChange={update} /></label>
      <label className="inventory-field"><span>Precio de venta <small>COP</small></span><input type="number" min="0" step="0.01" name="salePrice" value={form.salePrice} onChange={update} /></label>
    </div>
    <label className="inventory-active-toggle"><input type="checkbox" name="active" checked={form.active !== false} onChange={update} aria-describedby="inventory-active-help" /><span><strong>Artículo activo</strong><em id="inventory-active-help">{form.active !== false ? 'Aparece al registrar ventas y en las alertas de stock.' : 'Inactivo: no aparece al registrar ventas ni en las alertas. Sus datos e historial se conservan.'}</em></span></label>
    </div>
    <div className="inventory-form-section"><label className="inventory-field"><span>Fotografía</span><input className="inventory-file" type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={event => setFile(event.target.files?.[0] || null)} /></label>{item?.image && !file && <ProductImage src={item.image} alt={item.name} className="inventory-current-image" />}</div>
    </AdminFormSections>
    <div className="inventory-form-actions"><button className="luxury-btn luxury-btn-primary" disabled={busy}>{busy ? 'Guardando…' : item ? 'Guardar cambios' : 'Crear artículo'}</button><button type="button" className="shop-button shop-button-secondary" disabled={busy} onClick={onCancel}>Cancelar</button></div>
  </form>
  {item && <section className="inventory-form admin-form-compact inventory-history-card" aria-labelledby="inventory-history-title"><h3 id="inventory-history-title" className="admin-form-section-title">Historial de movimientos</h3><InventoryHistory item={item} /></section>}
  </>;
}

export default function InventoryPage() {
  const { showToast } = useToast();
  const [items, setItems] = useState([]);
  const [editing, setEditing] = useState(undefined);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [material, setMaterial] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [status, setStatus] = useState('all');
  const [revision, setRevision] = useState(0);
  const [movement, setMovement] = useState({ item: null, type: 'PURCHASE', quantity: '', note: '' });
  const controllerRef = useRef(null);
  useEffect(() => { controllerRef.current?.abort(); const controller = new AbortController(); controllerRef.current = controller; fetchInventory(controller.signal).then(data => { if (!controller.signal.aborted) { setItems(data); setLoadError(''); } }).catch(error => { if (error.name !== 'AbortError' && !controller.signal.aborted) setLoadError(error.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); }); return () => controller.abort(); }, [revision]);
  // Each chip counts what choosing it would show, keeping the other filters.
  const matches = (item, skip) => (skip === 'status' || status === 'all' || (status === 'review' ? needsReview(item) : item.active === false)) &&
    (skip === 'category' || !category || item.category === category) && (!material || item.material === material) &&
    normalizeText(inventoryName(item)).includes(normalizeText(search));
  const filtered = useMemo(() => items.filter(item => matches(item)), [items, search, category, material, status]); // eslint-disable-line react-hooks/exhaustive-deps
  const counts = {
    category: key => items.filter(item => matches(item, 'category') && (!key || item.category === key)).length,
    status: key => items.filter(item => matches(item, 'status') && (key === 'all' || (key === 'review' ? needsReview(item) : item.active === false))).length,
  };
  // Value of what is in stock, from the active items the filters leave on screen.
  const value = filtered.filter(item => item.active !== false).reduce((sum, item) => ({
    cost: sum.cost + Math.round(Number(item.stock) * Number(item.unitCost) * 100),
    sale: sum.sale + Math.round(Number(item.stock) * Number(item.salePrice) * 100),
  }), { cost: 0, sale: 0 });
  const filteredView = filtered.length !== items.length;
  const saved = item => { setItems(current => current.some(value => value.id === item.id) ? current.map(value => value.id === item.id ? item : value) : [item, ...current]); setEditing(undefined); };
  const openMovement = (item, type) => setMovement({ item, type, quantity: '', note: '' });
  const submitMovement = async data => { const item = await addInventoryMovement(movement.item.id, data); setItems(current => current.map(value => value.id === item.id ? item : value)); setEditing(current => current?.id === item.id ? item : current); setMovement({ item: null }); showToast('Existencias actualizadas', 'success'); };
  return <section className="admin-page mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
    <AdminNavigation />
    <div className="admin-toolbar admin-page-heading"><div><h1>Inventario</h1><p>Insumos, variantes, costos y movimientos de stock.</p></div>{editing === undefined && <div className="admin-heading-actions"><button type="button" className="luxury-btn luxury-btn-primary" onClick={() => setEditing(null)}><Plus size={18} aria-hidden="true" />Agregar artículo</button></div>}</div>
    {editing !== undefined ? <ItemForm item={editing} onMovement={openMovement} onSaved={saved} onCancel={() => setEditing(undefined)} /> : <>
      <div className="admin-product-toolbar">
        <label className="admin-product-search"><span className="sr-only">Buscar insumos</span><div className="admin-search"><Search size={16} aria-hidden="true" /><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Buscar insumo…" /></div></label>
        <div className="admin-segmented admin-material-segmented" role="group" aria-label="Material">
          {[['', 'Todos'], ...materials.map(value => [value, materialLabels[value]])].map(([key, label]) => <button key={key || 'all'} type="button" aria-pressed={material === key} onClick={() => setMaterial(key)}>{label}</button>)}
        </div>
      </div>
      <div className="admin-chip-row" role="group" aria-label="Categoría">
        {['', ...categories].map(key => <button key={key || 'all'} type="button" aria-pressed={category === key} onClick={() => setCategory(key)}>{key ? categoryLabel(key) : 'Todas'}<span className="admin-chip-count" aria-hidden="true">{counts.category(key)}</span></button>)}
      </div>
      {!loading && !loadError && items.length > 0 && <dl className="sales-month inventory-summary is-two" aria-label="Valor del inventario">
        <div><dt>Valor a costo{filteredView && <small> · según filtros</small>}</dt><dd>{formatCop(value.cost / 100)}</dd></div>
        <div><dt>Valor a precio de venta{filteredView && <small> · según filtros</small>}</dt><dd>{formatCop(value.sale / 100)}</dd></div>
      </dl>}
      <div className="admin-list-status">
        <p role="status">{loading ? 'Cargando inventario…' : loadError ? 'Inventario no disponible' : `${plural(filtered.length, 'artículo', 'artículos')}${filtered.length !== items.length ? ` de ${items.length}` : ''}`}</p>
        {!loading && !loadError && <div className="admin-segmented admin-visibility-segmented" role="group" aria-label="Estado">
          {[['all', 'Todos'], ['review', 'Por reponer'], ['inactive', 'Inactivos']].map(([key, label]) => { const count = counts.status(key); return <button key={key} type="button" className={key === 'review' && count > 0 ? 'is-alert' : ''} aria-pressed={status === key} onClick={() => setStatus(key)}>{label}<span className="admin-chip-count" aria-hidden="true">{count}</span></button>; })}
        </div>}
        <button type="button" className="admin-icon-button" aria-label="Actualizar inventario" title="Actualizar inventario" disabled={loading} onClick={() => { setLoading(true); setRevision(value => value + 1); }}><RefreshCw size={18} aria-hidden="true" /></button>
      </div>
      {loadError ? <div role="alert" className="admin-block-error"><p>No se pudo cargar el inventario. {loadError}</p><button type="button" className="shop-button shop-button-secondary" onClick={() => { setLoading(true); setRevision(value => value + 1); }}>Reintentar</button></div>
        : loading ? <div className="admin-product-list" aria-hidden="true">{Array.from({ length: 4 }, (_, index) => <div key={index} className="admin-product-row is-placeholder" />)}</div>
        : filtered.length ? <div className="inventory-stock-grid">{filtered.map(item => <InventoryCard key={item.id} item={item} onEdit={setEditing} />)}</div>
        : <div className="admin-block-empty"><p>{items.length ? 'Ningún artículo coincide con estos filtros.' : 'Todavía no hay artículos en el inventario.'}</p>{items.length ? <button type="button" className="admin-text-link" onClick={() => { setSearch(''); setCategory(''); setMaterial(''); setStatus('all'); }}>Quitar filtros</button> : <button type="button" className="admin-text-link" onClick={() => setEditing(null)}>Agregar el primero</button>}</div>}
    </>}
    {movement.item && <InventoryMovementForm key={movement.item.id} item={movement.item} initialType={movement.type} onSave={submitMovement} onClose={() => setMovement({ item: null })} />}
  </section>;
}
