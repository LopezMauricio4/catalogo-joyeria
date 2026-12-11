import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, Eye, EyeOff, ImagePlus, Plus, Trash2, X } from 'lucide-react';
import AdminFilterRow from '../components/AdminFilterRow';
import { useToast } from '../hooks/useToast';
import { addInventoryMovement, createInventoryItem, deleteInventoryItem, fetchInventory, updateInventoryItem } from '../services/inventoryApi';
import ProductImage from '../components/ProductImage';
import InventoryTable from '../components/InventoryTable';
import InventoryMovementForm from '../components/InventoryMovementForm';
import { useDraftState } from '../hooks/useDraftState';
import { clearDrafts } from '../utils/formDraft';
import AdminFormSections from '../components/AdminFormSections';
import AdminNavigation from '../components/AdminNavigation';
import FieldError from '../components/FieldError';
import { fieldProps, focusFirstError } from '../utils/fieldErrors';
import InventoryHistory from '../components/InventoryHistory';
import { inventoryName } from '../utils/inventoryName';
import { normalizeText } from '../utils/catalog';
import { formatCop, plural } from '../utils/adminFormat';

const unitNames = { unidad: 'unidades', par: 'pares', gramo: 'g', metro: 'm', milimetro: 'mm' };
const stockFormat = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 6 });
const needsReview = item => item.active !== false && Number(item.stock) <= 0;

const categories = ['balines', 'herrajes', 'pasantes', 'cadenas', 'pulseras', 'dijes', 'candongas', 'topos', 'otros'];
const materials = ['oro', 'oro laminado'];
const materialLabels = { oro: 'Oro', 'oro laminado': 'Oro laminado' };
const categoryLabel = value => value ? value.charAt(0).toLocaleUpperCase('es') + value.slice(1) : value;
const emptyForm = { name: '', category: 'balines', material: 'oro laminado', size: '', lengthCm: '', thicknessMm: '', weightGrams: '', unit: 'unidad', stock: '0', active: true, unitCost: '0', salePrice: '0' };

// Campos numéricos del insumo: [nombre, mensaje si no es un número válido, exige mayor que cero].
const numberRules = [
  ['lengthCm', 'La longitud debe ser mayor que cero.', true], ['thicknessMm', 'El grosor debe ser mayor que cero.', true],
  ['weightGrams', 'El peso debe ser mayor que cero.', true], ['stock', 'Las existencias no pueden ser negativas.'],
  ['unitCost', 'El costo no puede ser negativo.'], ['salePrice', 'El precio no puede ser negativo.'],
];

function ItemForm({ item, onSaved, onCancel, onMovement, onDeleted }) {
  const { showToast } = useToast();
  const [initialForm] = useState(() => item ? { ...emptyForm, ...item } : emptyForm);
  const [form, setForm] = useDraftState(`inventory:item:${item?.id || 'new'}`, initialForm);
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const lock = useRef(false);
  const formRef = useRef(null);
  const fileRef = useRef(null);
  const isBalin = form.category === 'balines' && form.material === 'oro laminado';
  const isTopo = form.category === 'topos' && form.material === 'oro laminado';
  const isLong = ['cadenas', 'pulseras'].includes(form.category);
  const unitName = unitNames[form.unit] || form.unit;
  const dirty = Boolean(file) || JSON.stringify(form) !== JSON.stringify(initialForm);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : ''), [file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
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
    setErrors(current => (current[name] ? { ...current, [name]: '' } : current));
  };
  const validate = () => {
    const next = {};
    if (!String(form.name ?? '').trim()) next.name = 'Escribe el nombre del insumo.';
    if ((isBalin || isTopo) && !String(form.size ?? '').trim()) next.size = 'Elige el tamaño.';
    numberRules.forEach(([name, message, positive]) => {
      const raw = form[name];
      if (raw === '' || raw === null || raw === undefined) {
        if (['stock', 'unitCost', 'salePrice'].includes(name) && (name !== 'stock' || !item)) next[name] = 'Escribe una cantidad (puede ser 0).';
        return;
      }
      const value = Number(raw);
      if (!Number.isFinite(value) || (positive ? value <= 0 : value < 0)) next[name] = message;
    });
    if (item) delete next.stock;
    return next;
  };
  const confirmDiscard = () => !dirty || window.confirm('¿Descartar los cambios del insumo? Se perderá lo que escribiste.');
  const cancel = () => { if (busy) return; if (confirmDiscard()) onCancel(); };
  // Permanent: asks first, names the article, and keeps the page if the server refuses (e.g. used in a sale).
  const remove = async () => {
    if (lock.current || !window.confirm(`¿Eliminar «${inventoryName(item)}» del inventario? Se borran también sus movimientos. Esto no se puede deshacer.`)) return;
    lock.current = true; setBusy(true); setFormError('');
    try { await deleteInventoryItem(item.id); showToast('Artículo eliminado', 'success'); onDeleted(item); }
    catch (error) { setFormError(error.message || 'No se pudo eliminar el artículo.'); showToast(error.message, 'error'); }
    finally { lock.current = false; setBusy(false); }
  };
  const submit = async event => {
    event.preventDefault(); if (lock.current) return;
    setFormError('');
    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) { focusFirstError(formRef.current, nextErrors); return; }
    lock.current = true; setBusy(true);
    try {
      const data = new FormData();
      ['name', 'category', 'material', 'size', 'lengthCm', 'thicknessMm', 'weightGrams', 'unit', ...(!item ? ['stock'] : []), 'active', 'unitCost', 'salePrice'].forEach(key => data.append(key, form[key] ?? ''));
      if (file) data.append('imagenes', file);
      const saved = item ? await updateInventoryItem(item.id, data) : await createInventoryItem(data);
      showToast(item ? 'Artículo actualizado' : 'Artículo creado', 'success'); onSaved(saved);
    } catch (error) { setFormError(error.message || 'No se pudo guardar el artículo. Intenta nuevamente.'); showToast(error.message, 'error'); }
    finally { lock.current = false; setBusy(false); }
  };
  const numberField = (name, label, { help, ...props } = {}, helpId) => <label className="inventory-field"><span>{label}</span><input type="number" inputMode="decimal" min="0" name={name} value={form[name] ?? ''} onChange={update} {...props} {...fieldProps(errors, name, helpId)} />{help}<FieldError id={`${name}-error`} message={errors[name]} /></label>;
  const content = <>
  <form ref={formRef} className="inventory-form admin-form-compact" onSubmit={submit} noValidate>
    <fieldset disabled={busy} className="inventory-form-fields">
    <AdminFormSections labels={["Foto", "Datos y variantes", "Existencias y precios"]}>
    <div className="inventory-form-section"><div className="photo-strip">
      {(preview || item?.image) && <div className="photo-strip-tile">
        {preview ? <img src={preview} alt="Foto nueva seleccionada" /> : <ProductImage src={item.image} alt={item.name} />}
        {preview && <button type="button" className="editor-image-remove" aria-label="Quitar foto nueva" onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = ''; }}><X size={16} aria-hidden="true" /></button>}
      </div>}
      <label className={`photo-add${preview || item?.image ? '' : ' is-empty'}`}>
        <ImagePlus size={24} aria-hidden="true" /><span>{preview || item?.image ? 'Cambiar foto' : 'Agregar foto'}</span>
        <input ref={fileRef} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={event => setFile(event.target.files?.[0] || null)} />
      </label>
    </div></div>
    <div className="inventory-form-section"><div className="inventory-fields inventory-fields-three">
      <label className="inventory-field"><span>Nombre</span><input required name="name" value={form.name} onChange={update} maxLength={150} autoComplete="off" placeholder="Ej. Balín" {...fieldProps(errors, 'name')} /><FieldError id="name-error" message={errors.name} /></label>
      <label className="inventory-field"><span>Categoría</span><select name="category" value={form.category} onChange={update}>{categories.map(value => <option key={value} value={value}>{categoryLabel(value)}</option>)}</select></label>
      <label className="inventory-field"><span>Material</span><select name="material" value={form.material} onChange={update}>{materials.map(value => <option key={value} value={value}>{materialLabels[value]}</option>)}</select></label>
            {isBalin ? <label className="inventory-field"><span>Tamaño (mm)</span><select required name="size" value={String(form.size ?? '').replace(/^#\s*/, '').replace(/\s*mm$/i, '')} onChange={update} {...fieldProps(errors, 'size')}><option value="">Seleccionar</option>{[3, 4, 5, 6, 7, 8].map(size => <option key={size} value={size}>{size} mm</option>)}</select><FieldError id="size-error" message={errors.size} /></label>
        : isTopo ? <label className="inventory-field"><span>Tamaño</span><select required name="size" value={String(form.size ?? '').toLowerCase()} onChange={update} {...fieldProps(errors, 'size')}><option value="">Seleccionar</option>{['pequeño', 'mediano', 'grande'].map(size => <option key={size} value={size}>{size}</option>)}</select><FieldError id="size-error" message={errors.size} /></label>
        : !isLong && <label className="inventory-field"><span>Tamaño o referencia <span className="admin-optional">(opcional)</span></span><input name="size" value={form.size ?? ''} onChange={update} autoComplete="off" /></label>}
      {isLong && <>{numberField('lengthCm', <>Longitud (cm) <span className="admin-optional">(opcional)</span></>, { min: '0.001', step: '0.001' })}{numberField('thicknessMm', <>Grosor (mm) <span className="admin-optional">(opcional)</span></>, { min: '0.001', step: '0.001' })}</>}
      {form.material === 'oro' && numberField('weightGrams', <>Peso (g) <span className="admin-optional">(opcional)</span></>, { min: '0.001', step: '0.001' })}
    </div></div>
    <div className="inventory-form-section">
    {item && <div className="inventory-stock-line">
      <p><span>Existencias actuales</span><strong>{stockFormat.format(Number(item.stock))} {unitNames[item.unit] || item.unit}</strong></p>
      <div><button type="button" className="shop-button shop-button-secondary" disabled={busy} onClick={() => onMovement(item, 'PURCHASE')}><ArrowUp size={16} aria-hidden="true" />Agregar</button><button type="button" className="shop-button shop-button-secondary" disabled={busy} onClick={() => onMovement(item, 'CONSUMPTION')}><ArrowDown size={16} aria-hidden="true" />Retirar</button></div>
    </div>}
    <div className="inventory-fields inventory-fields-three">
      {!item && numberField('stock', <>Stock inicial <small>{unitName}</small></>, { step: '0.001' })}
      {numberField('unitCost', <>Costo unitario <small>COP</small></>, { step: '0.01' })}
      {numberField('salePrice', <>Precio de venta <small>COP</small></>, { step: '0.01' })}
    </div>
    <label className="inventory-active-toggle"><input type="checkbox" name="active" checked={form.active !== false} onChange={update} /><span><strong>Artículo activo</strong></span></label>
    </div>
    </AdminFormSections>
    </fieldset>
    {formError && <p role="alert" className="product-editor-error mt-4">{formError}</p>}
    <div className="inventory-form-actions"><button type="submit" className="luxury-btn luxury-btn-primary" disabled={busy}>{busy ? 'Guardando…' : item ? 'Guardar cambios' : 'Crear artículo'}</button><button type="button" className="shop-button shop-button-secondary" disabled={busy} onClick={cancel}>Cancelar</button></div>
    {item && <div className="inventory-delete"><button type="button" className="admin-danger-link" disabled={busy} onClick={remove}><Trash2 size={16} aria-hidden="true" />Eliminar artículo</button></div>}
  </form>
  {item && <section className="inventory-form admin-form-compact inventory-history-card" aria-labelledby="inventory-history-title"><h3 id="inventory-history-title" className="admin-form-section-title">Historial de movimientos</h3><InventoryHistory item={item} /></section>}
  </>;
  // Its own page, like "Agregar producto", for a new article and for editing one.
  return <div className="inventory-new-page">
    <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between"><h1 className="inventory-new-title">{item ? 'Editar artículo' : 'Agregar artículo'}</h1>
      <button type="button" disabled={busy} onClick={cancel} className="admin-text-link"><ArrowLeft className="h-4 w-4" aria-hidden="true" />Volver al inventario</button></div>
    {content}
  </div>;
}

export default function InventoryPage() {
  const { showToast } = useToast();
  const [items, setItems] = useState([]);
  // undefined = list, null = new article, an item = editing it; kept while moving between sections.
  const [open, setOpen] = useDraftState('inventory:open', null);
  const editing = open ? open.item : undefined;
  const setEditing = value => { if (!open) listScroll.current = window.scrollY; setOpen(previous => {
    const next = typeof value === 'function' ? value(previous ? previous.item : undefined) : value;
    return next === undefined ? null : { item: next };
  }); };
  const listScroll = useRef(0);
  const formOpen = editing !== undefined;
  useEffect(() => { window.scrollTo(0, formOpen ? 0 : listScroll.current); }, [formOpen]);
  const closeForm = () => { setOpen(null); clearDrafts('inventory:item:'); };
  // The eye in the corner swaps each tile's sale price for its unit cost; remembered on this device.
  const [showCost, setShowCost] = useState(() => { try { return localStorage.getItem('alpez:inventory:showCost') === '1'; } catch { return false; } });
  const toggleCost = () => setShowCost(current => { const next = !current; try { localStorage.setItem('alpez:inventory:showCost', next ? '1' : '0'); } catch { /* private mode */ } return next; });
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
  const removed = item => { setItems(current => current.filter(value => value.id !== item.id)); closeForm(); };
  const saved = item => { setItems(current => current.some(value => value.id === item.id) ? current.map(value => value.id === item.id ? item : value) : [item, ...current]); closeForm(); };
  const openMovement = (item, type) => setMovement({ item, type, quantity: '', note: '' });
  const submitMovement = async data => { const item = await addInventoryMovement(movement.item.id, data); setItems(current => current.map(value => value.id === item.id ? item : value)); setEditing(current => current?.id === item.id ? item : current); setMovement({ item: null }); showToast('Existencias actualizadas', 'success'); };
  return <section className="admin-page mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
    <AdminNavigation />
    {editing !== undefined ? <ItemForm key={editing?.id || 'new'} item={editing} onMovement={openMovement} onSaved={saved} onCancel={closeForm} onDeleted={removed} /> : <>
    <div className="admin-toolbar admin-page-heading inventory-heading"><div><h1>Inventario</h1><p>Insumos, variantes, costos y movimientos de stock.</p></div>
    <button type="button" className={`inventory-cost-toggle${showCost ? ' is-on' : ''}`} aria-pressed={showCost} aria-label={showCost ? 'Ocultar el costo de los artículos' : 'Ver también el costo de los artículos'} title={showCost ? 'Ocultar costo' : 'Ver costo'} onClick={toggleCost}>{showCost ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}</button><div className="admin-heading-actions"><button type="button" className="luxury-btn luxury-btn-primary" onClick={() => setEditing(null)}><Plus size={18} aria-hidden="true" />Agregar artículo</button></div></div>
    <>
      <AdminFilterRow search={search} onSearch={setSearch} searchLabel="Buscar insumos" placeholder="Nombre del insumo…" filters={[
        { label: 'Material', value: material, onChange: setMaterial, weight: 1.15, options: [['', 'Material'], ['oro', 'Oro'], ['oro laminado', 'Laminado']] },
        { label: 'Categoría', value: category, onChange: setCategory, weight: 0.85, options: [['', 'Tipo'], ...categories.map(key => [key, `${categoryLabel(key)} (${counts.category(key)})`])] },
        { label: 'Estado', value: status, onChange: setStatus, weight: 1.05, options: [['all', 'Estado'], ['review', `Agotados (${counts.status('review')})`], ['inactive', `Inactivos (${counts.status('inactive')})`]] },
      ]} />
      {!loading && !loadError && items.length > 0 && <dl className="sales-month inventory-summary is-two" aria-label="Valor del inventario">
        <div><dt>Valor a costo{filteredView && <small> · según filtros</small>}</dt><dd>{formatCop(value.cost / 100)}</dd></div>
        <div><dt>Valor a precio de venta{filteredView && <small> · según filtros</small>}</dt><dd>{formatCop(value.sale / 100)}</dd></div>
      </dl>}
      <p role="status" className="sr-only">{loading ? 'Cargando inventario…' : loadError ? 'Inventario no disponible' : `${plural(filtered.length, 'artículo', 'artículos')}${filtered.length !== items.length ? ` de ${items.length}` : ''}`}</p>
      {loadError ? <div role="alert" className="admin-block-error"><p>No se pudo cargar el inventario. {loadError}</p><button type="button" className="shop-button shop-button-secondary" onClick={() => { setLoading(true); setRevision(value => value + 1); }}>Reintentar</button></div>
        : loading ? <div className="stock-table-loading" aria-hidden="true">{Array.from({ length: 6 }, (_, index) => <div key={index}><span /><span /></div>)}</div>
        : filtered.length ? <InventoryTable items={filtered} categories={categories} categoryLabel={categoryLabel} onEdit={setEditing} showCost={showCost} />
        : <div className="admin-block-empty"><p>{items.length ? 'Ningún artículo coincide con estos filtros.' : 'Todavía no hay artículos en el inventario.'}</p>{items.length ? <button type="button" className="admin-text-link" onClick={() => { setSearch(''); setCategory(''); setMaterial(''); setStatus('all'); }}>Quitar filtros</button> : <button type="button" className="admin-text-link" onClick={() => setEditing(null)}>Agregar el primero</button>}</div>}
    </>
    </>}
    {movement.item && <InventoryMovementForm key={movement.item.id} item={movement.item} initialType={movement.type} onSave={submitMovement} onClose={() => setMovement({ item: null })} />}
  </section>;
}
