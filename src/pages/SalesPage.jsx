import { useEffect, useMemo, useRef, useState } from 'react';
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

import { formatCop as money, plural } from '../utils/adminFormat';

const businessTimeZone = 'America/Bogota';
const monthFormat = new Intl.DateTimeFormat('es-CO', { timeZone: businessTimeZone, year: 'numeric', month: '2-digit' });
const currentMonth = () => {
  const parts = monthFormat.formatToParts(new Date());
  return `${parts.find(part => part.type === 'year').value}-${parts.find(part => part.type === 'month').value}`;
};
const shortDate = value => new Date(value).toLocaleString('es-CO', { timeZone: businessTimeZone, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const monthDate = key => new Date(`${key}-01T00:00:00Z`);
const monthLabelFormat = new Intl.DateTimeFormat('es-CO', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const monthName = key => monthLabelFormat.format(monthDate(key));
const monthOptions = (today, selected, first) => {
  const months = new Set([today, selected]);
  if (first) {
    for (const cursor = monthDate(today); cursor.toISOString().slice(0, 7) >= first; cursor.setUTCMonth(cursor.getUTCMonth() - 1)) {
      months.add(cursor.toISOString().slice(0, 7));
    }
  }
  return [...months].sort().reverse().map(key => [key, monthName(key).replace(/^./, letter => letter.toLocaleUpperCase('es'))]);
};
const defaultServices = { fetchSales, createSale, deleteSale, fetchInventory };

export default function SalesPage({ services = defaultServices }) {
  const { showToast } = useToast();
  const [adding, setAddingState] = useDraftState('sales:open', false);
  const setAdding = value => { setAddingState(value); if (!value) clearDrafts('sale:'); };
  const today = currentMonth();
  const [month, setMonth] = useState(today);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [load, setLoad] = useState({ key: '', data: null, error: '' });
  const [openSale, setOpenSale] = useState(null);
  const [revision, setRevision] = useState(0);
  const listStatus = useRef(null);
  const query = search.trim();
  const requestKey = JSON.stringify([month, page, query, revision]);
  const loading = load.key !== requestKey;
  const error = loading ? '' : load.error;
  const { data } = load;
  const summary = data?.summary;
  const monthLabel = monthName(month);
  const firstMonth = data?.firstMonth;
  const months = useMemo(() => monthOptions(today, month, firstMonth), [today, month, firstMonth]);
  const reload = () => setRevision(value => value + 1);
  // Permanent: what the sale took returns to inventory, and the totals recompute.
  const removeSale = async sale => {
    if (!window.confirm(`¿Eliminar la venta de ${sale.customerName} por ${money(sale.total)}? Lo vendido vuelve al inventario. Esto no se puede deshacer.`)) return false;
    try { await services.deleteSale(sale.id); setOpenSale(null); reload(); showToast('Venta eliminada', 'success'); return true; }
    catch (err) { showToast(err.message || 'No se pudo eliminar la venta.', 'error'); return false; }
  };
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      services.fetchSales(page, controller.signal, { month, query })
        .then(data => { if (!controller.signal.aborted) setLoad({ key: requestKey, data, error: '' }); })
        .catch(err => { if (!controller.signal.aborted) setLoad(current => ({ ...current, key: requestKey, error: err.message || 'Intenta nuevamente.' })); });
    }, query ? 220 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [month, page, query, requestKey, services]);
  const changeSearch = value => { if (value.trim() !== query) setPage(1); setSearch(value); };
  const changeMonth = value => { setMonth(value); setPage(1); };
  const changePage = value => { listStatus.current?.focus(); setPage(value); };
  return <section className="admin-page sales-page mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
    <AdminNavigation />
    {!adding && <div className="admin-toolbar admin-page-heading"><div><h1>Ventas</h1><p>Ventas confirmadas y materiales vendidos.</p></div><div className="admin-heading-actions"><button type="button" className="luxury-btn luxury-btn-primary" onClick={() => setAdding(true)}><Plus size={18} aria-hidden="true" />Registrar venta</button></div></div>}
    {adding ? <SaleForm services={services} onCancel={() => setAdding(false)} onSaved={() => { showToast('Venta registrada e inventario actualizado', 'success'); setAdding(false); reload(); }} /> : <>
      <AdminFilterRow search={search} onSearch={changeSearch} searchLabel="Buscar por cliente o teléfono" placeholder="Cliente o teléfono…" filters={[
        { label: 'Mes', value: month, onChange: changeMonth, options: months },
      ]} />
      {!loading && !error && summary && <dl className="sales-month" aria-label={`Resumen de ${monthLabel}`}>
        <div><dt>Ventas</dt><dd>{summary.count}</dd></div>
        <div><dt>Vendido</dt><dd>{money(summary.total)}</dd></div>
        <div className={summary.profit < 0 ? 'sale-record-loss' : ''}><dt>{summary.profit < 0 ? 'Pérdida bruta' : 'Ganancia bruta'}</dt><dd>{money(summary.profit)}</dd></div>
      </dl>}
      <p ref={listStatus} tabIndex={-1} role="status" className="sales-list-count">
        {loading ? 'Cargando ventas…' : error ? 'Ventas no disponibles' : query ? plural(data.total, 'resultado', 'resultados') : plural(data.total, 'venta', 'ventas')}
      </p>
      {error ? <div role="alert" className="admin-block-error"><p>No se pudieron cargar las ventas. {error}</p><button type="button" className="shop-button shop-button-secondary" onClick={reload}>Reintentar</button></div> : loading ? <div className="admin-product-list" aria-hidden="true">{Array.from({ length: 3 }, (_, index) => <div key={index} className="admin-product-row is-placeholder" />)}</div> : data.sales.length ? <ul className="money-activity sales-activity">{data.sales.map(sale => <li key={sale.id}>
        <button type="button" className="money-activity-row" aria-haspopup="dialog" onClick={() => setOpenSale(sale)}>
          <span className="sales-activity-who"><span className="money-activity-title">{sale.customerName}</span><span className="sales-activity-seller">{sale.createdByName}</span></span>
          <strong className="money-activity-amount">{money(sale.total)}</strong>
        </button>
      </li>)}</ul> : <div className="admin-block-empty">
        <p>{query ? `Ninguna venta de ${monthLabel} coincide con «${query}».` : data.firstMonth ? `No hay ventas en ${monthLabel}.` : 'Todavía no hay ventas registradas.'}</p>
        {query && <button type="button" className="admin-text-link" onClick={() => changeSearch('')}>Borrar búsqueda</button>}
        {!query && !data.firstMonth && <button type="button" className="admin-text-link" onClick={() => setAdding(true)}>Registrar la primera</button>}
      </div>}
      {!loading && !error && data.pages > 1 && <nav className="sales-pagination" aria-label="Páginas de ventas">
        <button type="button" className="shop-button shop-button-secondary" disabled={data.page <= 1} onClick={() => changePage(data.page - 1)}>Anterior</button>
        <span>Página {data.page} de {data.pages}</span>
        <button type="button" className="shop-button shop-button-secondary" disabled={data.page >= data.pages} onClick={() => changePage(data.page + 1)}>Siguiente</button>
      </nav>}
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
