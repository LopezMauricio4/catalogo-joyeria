import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import Modal from '../components/Modal';
import AdminFilterRow from '../components/AdminFilterRow';
import AdminNavigation from '../components/AdminNavigation';
import { fetchSales, createSale, deleteSale } from '../services/salesApi';
import SaleForm from '../components/SaleForm';
import { useDraftState } from '../hooks/useDraftState';
import { clearDrafts } from '../utils/formDraft';
import { fetchInventory } from '../services/inventoryApi';
import { useToast } from '../hooks/useToast';

import { normalizeText } from '../utils/catalog';
import { formatCop as money, monthSummary, plural } from '../utils/adminFormat';

const shortDate = value => new Date(value).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const monthKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
const monthDate = key => { const [year, month] = key.split('-').map(Number); return new Date(year, month - 1, 1); };
const monthName = key => monthDate(key).toLocaleDateString('es-CO', { month: 'long', year: 'numeric' });
const digits = value => String(value || '').replace(/\D/g, '');
const defaultServices = { fetchSales, createSale, deleteSale, fetchInventory };

export default function SalesPage({ services = defaultServices }) {
  const { showToast } = useToast();
  const [adding, setAddingState] = useDraftState('sales:open', false);
  const setAdding = value => { setAddingState(value); if (!value) clearDrafts('sale:'); };
  const [data, setData] = useState({ sales: [], pages: 1, total: 0 });
  const [openSale, setOpenSale] = useState(null);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  // Permanent: what the sale took returns to inventory, and the totals recompute.
  const removeSale = async sale => {
    if (!window.confirm(`¿Eliminar la venta de ${sale.customerName} por ${money(sale.total)}? Lo vendido vuelve al inventario. Esto no se puede deshacer.`)) return false;
    try { await services.deleteSale(sale.id); setData(current => ({ ...current, sales: current.sales.filter(value => value.id !== sale.id), total: Math.max(0, current.total - 1) })); setOpenSale(null); showToast('Venta eliminada', 'success'); return true; }
    catch (err) { showToast(err.message || 'No se pudo eliminar la venta.', 'error'); return false; }
  };
  useEffect(() => {
    const controller = new AbortController();
    (async () => { const first = await services.fetchSales(1, controller.signal); const sales = [...first.sales]; for (let next = 2; next <= first.pages; next += 1) { const result = await services.fetchSales(next, controller.signal); sales.push(...result.sales); } return { ...first, sales }; })().then(result => { if (!controller.signal.aborted) { setData(result); setError(''); } }).catch(err => { if (!controller.signal.aborted) setError(err.message); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [revision, services]);
  const [month, setMonth] = useState(() => monthKey(new Date()));
  const [search, setSearch] = useState('');
  // The current month is always offered, plus every month that has sales, newest first.
  const months = useMemo(() => [...new Set([monthKey(new Date()), ...data.sales.map(sale => monthKey(new Date(sale.occurredAt)))])].sort().reverse(), [data.sales]);
  const summary = monthSummary(data.sales, monthDate(month));
  const monthLabel = monthName(month);
  const query = search.trim();
  const shown = data.sales.filter(sale => monthKey(new Date(sale.occurredAt)) === month && (!query || normalizeText(sale.customerName).includes(normalizeText(query)) || (digits(query) && digits(sale.customerPhone).includes(digits(query)))));
  return <section className="admin-page sales-page mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
    <AdminNavigation />
    {!adding && <div className="admin-toolbar admin-page-heading"><div><h1>Ventas</h1><p>Ventas confirmadas y materiales vendidos.</p></div><div className="admin-heading-actions"><button type="button" className="luxury-btn luxury-btn-primary" onClick={() => setAdding(true)}><Plus size={18} aria-hidden="true" />Registrar venta</button></div></div>}
    {adding ? <SaleForm services={services} onCancel={() => setAdding(false)} onSaved={() => { showToast('Venta registrada e inventario actualizado', 'success'); setAdding(false); setLoading(true); setRevision(n => n + 1); }} /> : <>
      <AdminFilterRow search={search} onSearch={setSearch} searchLabel="Buscar por cliente o teléfono" placeholder="Cliente o teléfono…" filters={[
        { label: 'Mes', value: month, onChange: setMonth, options: months.map(key => [key, monthName(key).replace(/^./, letter => letter.toLocaleUpperCase('es'))]) },
      ]} />
      {!loading && !error && <dl className="sales-month" aria-label={`Resumen de ${monthLabel}`}>
        <div><dt>Ventas</dt><dd>{summary.count}</dd></div>
        <div><dt>Vendido</dt><dd>{money(summary.total)}</dd></div>
        <div className={summary.profit < 0 ? 'sale-record-loss' : ''}><dt>{summary.profit < 0 ? 'Pérdida bruta' : 'Ganancia bruta'}</dt><dd>{money(summary.profit)}</dd></div>
      </dl>}
      <p role="status" className="sr-only">{loading ? 'Cargando ventas…' : error ? 'Ventas no disponibles' : `${query ? plural(shown.length, 'resultado', 'resultados') : plural(shown.length, 'venta', 'ventas')} · ${data.total} en total`}</p>
      {error ? <div role="alert" className="admin-block-error"><p>No se pudieron cargar las ventas. {error}</p><button type="button" className="shop-button shop-button-secondary" onClick={() => { setLoading(true); setRevision(n => n + 1); }}>Reintentar</button></div> : loading ? <div className="admin-product-list" aria-hidden="true">{Array.from({ length: 3 }, (_, index) => <div key={index} className="admin-product-row is-placeholder" />)}</div> : shown.length ? <ul className="money-activity sales-activity">{shown.map(sale => <li key={sale.id}>
        <button type="button" className="money-activity-row" aria-haspopup="dialog" onClick={() => setOpenSale(sale)}>
          <span className="sales-activity-who"><span className="money-activity-title">{sale.customerName}</span><span className="sales-activity-seller">{sale.createdByName}</span></span>
          <strong className="money-activity-amount">{money(sale.total)}</strong>
        </button>
      </li>)}</ul> : data.sales.length ? <div className="admin-block-empty"><p>{query ? `Ninguna venta de ${monthLabel} coincide con «${query}».` : `No hay ventas en ${monthLabel}.`}</p>{query && <button type="button" className="admin-text-link" onClick={() => setSearch('')}>Borrar búsqueda</button>}</div> : <div className="admin-block-empty"><p>Todavía no hay ventas registradas.</p><button type="button" className="admin-text-link" onClick={() => setAdding(true)}>Registrar la primera</button></div>}
    </>}
    <SaleDetail sale={openSale} onClose={() => setOpenSale(null)} onDelete={removeSale} />
  </section>;
}

/** Small window with one sale: who keeps it, when, the pieces and the margin. */
function SaleDetail({ sale, onClose, onDelete }) {
  const [busy, setBusy] = useState(false);
  const profit = sale ? Number(sale.total) - Number(sale.totalCost) : 0;
  return <Modal open={Boolean(sale)} onClose={onClose} title="Venta" className="money-detail-dialog">
    {sale && <div className="money-detail">
      <p className="money-detail-title">{sale.customerName}</p>
      <p className="money-detail-amount">{money(sale.total)}</p>
      <dl>
        <div><dt>Vendió</dt><dd>{sale.createdByName}</dd></div>
        <div><dt>Fecha</dt><dd>{shortDate(sale.occurredAt)}</dd></div>
        {sale.customerPhone && <div><dt>Teléfono</dt><dd>{sale.customerPhone}</dd></div>}
        {sale.lines.map(line => <div key={line.id}><dt>{line.name}</dt><dd>{Number(line.quantity)} × {money(line.unitCost)}</dd></div>)}
        <div><dt>Costo</dt><dd>{money(sale.totalCost)}</dd></div>
        <div className={profit < 0 ? 'is-loss' : ''}><dt>{profit < 0 ? 'Pérdida' : 'Ganancia'}</dt><dd>{money(Math.abs(profit))}</dd></div>
        {sale.note && <div><dt>Nota</dt><dd>{sale.note}</dd></div>}
      </dl>
      {onDelete && <button type="button" className="admin-danger-link" disabled={busy} onClick={async () => { setBusy(true); await onDelete(sale); setBusy(false); }}><Trash2 size={16} aria-hidden="true" />{busy ? 'Eliminando…' : 'Eliminar venta'}</button>}
    </div>}
  </Modal>;
}
