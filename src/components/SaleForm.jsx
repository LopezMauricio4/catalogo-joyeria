import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, X } from 'lucide-react';

const materialNames = { oro: 'Oro', 'oro laminado': 'Oro laminado' };
const unitLabel = (quantity, unit) => ({ unidad: quantity === 1 ? 'unidad' : 'unidades', par: quantity === 1 ? 'par' : 'pares', gramo: 'g', metro: 'm', milimetro: 'mm' }[unit] || unit || '');
import { useDraftState } from '../hooks/useDraftState';
import { inventoryName } from '../utils/inventoryName';
import { formatCop as money } from '../utils/adminFormat';
import FieldError from './FieldError';
import ArticleSearch from './ArticleSearch';
import { fieldProps, focusFirstError } from '../utils/fieldErrors';
const localNow = () => { const date = new Date(); return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const cents = value => Math.round((Number(value) + Number.EPSILON) * 100);

export default function SaleForm({ onSaved, onCancel, services }) {
  const [inventory, setInventory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const requestKey = useRef(crypto.randomUUID());
  const [form, setForm] = useDraftState('sale:form', { customerName: '', customerPhone: '', occurredAt: localNow(), note: '', total: '' });
  const [draft, setDraft] = useDraftState('sale:pick', { id: '', quantity: '1' });
  const [lines, setLines] = useDraftState('sale:lines', []);
  const picker = useRef(null);
  useEffect(() => {
    const controller = new AbortController();
    services.fetchInventory(controller.signal).then(items => {
      if (!controller.signal.aborted) { setInventory(items); setLoadError(''); setLoading(false); }
    }).catch(err => { if (!controller.signal.aborted) { setLoadError(err.message); setLoading(false); } });
    return () => controller.abort();
  }, [revision, services]);
  const selected = inventory.find(item => item.id === draft.id);
  const [errors, setErrors] = useState({});
  const formRef = useRef(null);
  const clearError = (...names) => setErrors(current => names.some(name => current[name]) ? { ...current, ...Object.fromEntries(names.map(name => [name, ''])) } : current);
  const fieldError = (name, message) => { setErrors(current => ({ ...current, [name]: message })); formRef.current?.elements.namedItem(name)?.focus(); };
  const add = () => {
    const qty = Number(draft.quantity);
    const previous = lines.find(line => line.id === draft.id);
    const combined = Math.round((qty + Number(previous?.quantity || 0)) * 1e6) / 1e6;
    if (!selected?.active) { fieldError('article', 'Elige un artículo del inventario.'); return; }
    if (!Number.isFinite(qty) || qty <= 0 || Math.abs(qty * 1e6 - Math.round(qty * 1e6)) > 0.00001) { fieldError('quantity', 'Indica una cantidad mayor que cero.'); return; }
    if ((selected.category === 'balines' || ['unidad', 'par'].includes(selected.unit)) && !Number.isInteger(qty)) { fieldError('quantity', 'Indica una cantidad entera.'); return; }
    if (combined > Number(selected.stock)) { fieldError('quantity', previous ? `Solo hay ${selected.stock} disponibles; ya agregaste ${previous.quantity}.` : `Solo hay ${selected.stock} disponibles de ${selected.name}.`); return; }
    if (!previous && lines.length >= 50) { fieldError('article', 'Puedes registrar hasta 50 artículos distintos.'); return; }
    setLines(current => previous ? current.map(line => line.id === draft.id ? { ...line, quantity: combined } : line) : [...current, { id: draft.id, quantity: qty }]);
    setDraft({ id: '', quantity: '1' }); clearError('article', 'quantity'); picker.current?.focus();
  };
  const rows = lines.map(line => ({ ...line, item: inventory.find(item => item.id === line.id) }));
  const costCents = rows.reduce((sum, row) => sum + cents(Number(row.item?.unitCost || 0) * row.quantity), 0);
  const validTotal = form.total !== '' && Number.isFinite(Number(form.total)) && Number(form.total) >= 0;
  const profit = validTotal ? (cents(form.total) - costCents) / 100 : null;
  const submit = async event => {
    event.preventDefault(); if (lock.current) return;
    setError('');
    const next = {};
    if (!form.customerName.trim()) next.customerName = 'Escribe el nombre del cliente.';
    if (!form.customerPhone.trim()) next.customerPhone = 'Escribe el teléfono del cliente.';
    if (!form.occurredAt) next.occurredAt = 'Indica la fecha y hora de la venta.';
    else if (form.occurredAt > localNow()) next.occurredAt = 'La fecha no puede ser posterior a hoy.';
    if (draft.id) next.article = 'Pulsa Agregar para sumar este artículo a la venta.';
    else if (!lines.length) next.article = 'Agrega al menos un artículo.';
    if (!validTotal) next.total = form.total === '' ? 'Indica el valor total de la venta.' : 'El valor total no puede ser negativo.';
    setErrors(next);
    if (Object.keys(next).length) { focusFirstError(formRef.current, next); return; }
    lock.current = true; setBusy(true);
    try {
      const data = await services.createSale({ ...form, occurredAt: new Date(form.occurredAt).toISOString(), requestKey: requestKey.current,
        lines: lines.map(line => ({ ...line, kind: 'inventory' })) });
      onSaved(data.sale);
    } catch (err) { setError(err.message); }
    finally { lock.current = false; setBusy(false); }
  };
  const update = event => { setForm(current => ({ ...current, [event.target.name]: event.target.value })); clearError(event.target.name); };
  const dirty = lines.length > 0 || Boolean(draft.id) || Boolean(form.customerName || form.customerPhone || form.note || form.total);
  const cancel = () => { if (!dirty || window.confirm('¿Descartar esta venta? Se perderán los datos escritos.')) onCancel(); };
  // Its own page, like "Agregar producto" and "Agregar artículo".
  return <div className="inventory-new-page">
  <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between"><h1 className="inventory-new-title">Registrar venta</h1>
    <button type="button" disabled={busy} onClick={cancel} className="admin-text-link"><ArrowLeft className="h-4 w-4" aria-hidden="true" />Volver a ventas</button></div>
  <form ref={formRef} className="inventory-form sales-form admin-form-compact" onSubmit={submit} noValidate>
    <fieldset disabled={busy || loading || Boolean(loadError)} className="sale-form-body">
      <section className="sale-form-section" aria-labelledby="sale-customer">
        <h3 id="sale-customer">Cliente</h3>
        <div className="inventory-fields inventory-fields-three">
          <label className="inventory-field">Nombre del cliente<input required name="customerName" autoComplete="off" maxLength={150} value={form.customerName} onChange={update} {...fieldProps(errors, 'customerName')} /><FieldError id="customerName-error" message={errors.customerName} /></label>
          <label className="inventory-field">Teléfono del cliente<input required name="customerPhone" type="tel" inputMode="tel" autoComplete="off" maxLength={40} value={form.customerPhone} onChange={update} {...fieldProps(errors, 'customerPhone')} /><FieldError id="customerPhone-error" message={errors.customerPhone} /></label>
          <label className="inventory-field">Fecha y hora<input required name="occurredAt" type="datetime-local" max={localNow()} value={form.occurredAt} onChange={update} {...fieldProps(errors, 'occurredAt')} /><FieldError id="occurredAt-error" message={errors.occurredAt} /></label>
        </div>
      </section>
      <section className="sale-form-section" aria-labelledby="sale-articles">
        <h3 id="sale-articles">Artículos</h3>
        <div className="sale-article-picker">
          <div className="inventory-field"><label htmlFor="sale-article">Artículo</label><ArticleSearch ref={picker} id="sale-article" items={inventory} value={draft.id} invalid={Boolean(errors.article)} describedBy={errors.article ? 'article-error' : undefined} onChange={id => { setDraft({ id, quantity: '1' }); clearError('article', 'quantity'); if (id) setTimeout(() => { const field = formRef.current?.elements.namedItem('quantity'); field?.focus(); field?.select(); }, 0); }} /></div>
          <label className="inventory-field">Cantidad<input name="quantity" type="number" inputMode="decimal" min={(selected?.category === 'balines' || ['unidad', 'par'].includes(selected?.unit)) ? '1' : '0.000001'} step={(selected?.category === 'balines' || ['unidad', 'par'].includes(selected?.unit)) ? '1' : '0.000001'} value={draft.quantity} onChange={e => { setDraft({ ...draft, quantity: e.target.value }); clearError('quantity'); }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} {...fieldProps(errors, 'quantity')} /></label>
          <button type="button" className="shop-button shop-button-secondary" onClick={add}>Agregar</button>
        </div>
        <FieldError id="article-error" message={errors.article} />
        <FieldError id="quantity-error" message={errors.quantity} />
        {rows.length > 0 ? <table className="sale-lines-table">
          <caption className="sr-only">Artículos de la venta</caption>
          <thead><tr><th scope="col">Artículo</th><th scope="col">Cant.</th><th scope="col">Costo</th><th scope="col">Venta</th><th scope="col"><span className="sr-only">Quitar</span></th></tr></thead>
          <tbody>{rows.map(row => <tr key={row.id}>
            <th scope="row"><strong>{row.item && inventoryName(row.item)}</strong><span>{materialNames[row.item?.material] || row.item?.material}</span></th>
            <td>{row.quantity}{['unidad', 'par'].includes(row.item?.unit) ? '' : ` ${unitLabel(row.quantity, row.item?.unit)}`}</td>
            <td>{money(cents(Number(row.item?.unitCost || 0) * row.quantity) / 100)}</td>
            <td>{money(cents(Number(row.item?.salePrice || 0) * row.quantity) / 100)}</td>
            <td><button type="button" className="sale-line-remove" aria-label={`Quitar ${row.item ? inventoryName(row.item) : 'artículo'}`} onClick={() => setLines(current => current.filter(line => line.id !== row.id))}><X size={18} aria-hidden="true" /></button></td>
          </tr>)}</tbody>
          {rows.length > 1 && <tfoot><tr><th scope="row">Total</th><td>{rows.reduce((sum, row) => sum + row.quantity, 0)}</td><td>{money(rows.reduce((sum, row) => sum + cents(Number(row.item?.unitCost || 0) * row.quantity), 0) / 100)}</td><td>{money(rows.reduce((sum, row) => sum + cents(Number(row.item?.salePrice || 0) * row.quantity), 0) / 100)}</td><td /></tr></tfoot>}
        </table> : null}
      </section>
      <section className="sale-form-section" aria-labelledby="sale-total">
        <h3 id="sale-total">Total y nota</h3>
        <div className="sale-price-summary">
          <label className="inventory-field">Valor total de la venta (COP)<input required name="total" type="number" inputMode="decimal" min="0" max="1000000000" step="0.01" value={form.total} onChange={update} placeholder="Ej. 180000" {...fieldProps(errors, 'total')} /><FieldError id="total-error" message={errors.total} /></label>
          <div className="materials-totals" aria-live="polite"><div><span>Costo total de artículos</span><strong>{money(costCents / 100)}</strong></div><div className={profit !== null && profit < 0 ? 'sale-loss' : ''}><span>{profit !== null && profit < 0 ? 'Pérdida bruta' : 'Ganancia bruta'}</span><strong>{profit === null ? '—' : money(profit)}</strong></div></div>
        </div>
        <label className="inventory-field"><span>Nota <span className="admin-optional">(opcional)</span></span><textarea rows="2" name="note" maxLength={1000} value={form.note} onChange={update} /></label>
      </section>
    </fieldset>
    {loading && <p role="status" className="sale-form-hint">Cargando artículos del inventario…</p>}
    {loadError && <div role="alert" className="admin-block-error"><p>No se pudieron cargar los artículos. {loadError}</p><button type="button" className="shop-button shop-button-secondary" onClick={() => { setLoading(true); setRevision(n => n + 1); }}>Reintentar</button></div>}
    {error && <p role="alert" className="product-editor-error mt-4">{error}</p>}
    <div className="inventory-form-actions sale-form-actions">
      <button className="luxury-btn luxury-btn-primary" type="submit" disabled={busy || loading || Boolean(loadError)}>{busy ? 'Registrando…' : 'Registrar venta'}</button>
      <button type="button" className="shop-button shop-button-secondary" disabled={busy} onClick={cancel}>Cancelar</button>
    </div>
  </form>
  </div>;
}
