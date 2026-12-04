import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Plus, RefreshCw, Search } from 'lucide-react';
import AdminNavigation from '../components/AdminNavigation';
import { fetchSales, createSale } from '../services/salesApi';
import SaleForm from '../components/SaleForm';
import { fetchInventory } from '../services/inventoryApi';
import { useToast } from '../hooks/useToast';

import { normalizeText } from '../utils/catalog';
import { formatCop as money, monthSummary, plural } from '../utils/adminFormat';

const dateLabel = value => new Date(value).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });
const shortDate = value => new Date(value).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const monthKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
const monthDate = key => { const [year, month] = key.split('-').map(Number); return new Date(year, month - 1, 1); };
const monthName = key => monthDate(key).toLocaleDateString('es-CO', { month: 'long', year: 'numeric' });
const digits = value => String(value || '').replace(/\D/g, '');
const defaultServices = { fetchSales, createSale, fetchInventory };

export default function SalesPage({ services = defaultServices }) {
  const { showToast } = useToast();
  const [adding, setAdding] = useState(false);
  const [data, setData] = useState({ sales: [], pages: 1, total: 0 });
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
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
    <div className="admin-toolbar admin-page-heading"><div><h1>Ventas</h1><p>Ventas confirmadas y materiales vendidos.</p></div>{!adding && <div className="admin-heading-actions"><button type="button" className="luxury-btn luxury-btn-primary" onClick={() => setAdding(true)}><Plus size={18} aria-hidden="true" />Registrar venta</button></div>}</div>
    {adding ? <SaleForm services={services} onCancel={() => setAdding(false)} onSaved={() => { showToast('Venta registrada e inventario actualizado', 'success'); setAdding(false); setLoading(true); setRevision(n => n + 1); }} /> : <>
      <div className="admin-product-toolbar sales-toolbar">
        <label className="admin-product-search"><span className="sr-only">Buscar por cliente o teléfono</span><div className="admin-search"><Search size={16} aria-hidden="true" /><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Cliente o teléfono…" /></div></label>
        <label className="sales-month-select"><span className="sr-only">Mes</span><select value={month} onChange={event => setMonth(event.target.value)}>{months.map(key => <option key={key} value={key}>{monthName(key).replace(/^./, letter => letter.toLocaleUpperCase('es'))}</option>)}</select><ChevronDown size={16} aria-hidden="true" /></label>
      </div>
      {!loading && !error && <dl className="sales-month" aria-label={`Resumen de ${monthLabel}`}>
        <div><dt>Ventas</dt><dd>{summary.count}</dd></div>
        <div><dt>Vendido</dt><dd>{money(summary.total)}</dd></div>
        <div className={summary.profit < 0 ? 'sale-record-loss' : ''}><dt>{summary.profit < 0 ? 'Pérdida bruta' : 'Ganancia bruta'}</dt><dd>{money(summary.profit)}</dd></div>
      </dl>}
      <div className="admin-list-status"><p role="status">{loading ? 'Cargando ventas…' : error ? 'Ventas no disponibles' : `${query ? plural(shown.length, 'resultado', 'resultados') : plural(shown.length, 'venta', 'ventas')} · ${data.total} en total`}</p><button type="button" className="admin-icon-button" aria-label="Actualizar lista de ventas" title="Actualizar lista" disabled={loading} onClick={() => { setLoading(true); setRevision(n => n + 1); }}><RefreshCw size={18} aria-hidden="true" /></button></div>
      {error ? <div role="alert" className="admin-block-error"><p>No se pudieron cargar las ventas. {error}</p><button type="button" className="shop-button shop-button-secondary" onClick={() => { setLoading(true); setRevision(n => n + 1); }}>Reintentar</button></div> : loading ? <div className="admin-product-list" aria-hidden="true">{Array.from({ length: 3 }, (_, index) => <div key={index} className="admin-product-row is-placeholder" />)}</div> : shown.length ? <div className="sales-list">{shown.map(sale => { const profit = Number(sale.total) - Number(sale.totalCost); return <article className="sale-record" key={sale.id}>
        <div className="sale-record-heading"><div><h2>{sale.customerName}</h2><p>{shortDate(sale.occurredAt)}</p>{sale.customerPhone && <p className="admin-data-number">{sale.customerPhone}</p>}</div><div className="sale-record-total"><strong>{money(sale.total)}</strong><span className={profit < 0 ? 'is-loss' : ''}>{profit < 0 ? 'Pérdida' : 'Ganancia'} {money(Math.abs(profit))}</span></div></div>
        <details className="sale-record-details">
          <summary><span>Detalle de venta <small>{sale.lines.length} {sale.lines.length === 1 ? 'artículo' : 'artículos'}</small></span><ChevronDown size={16} aria-hidden="true" /></summary>
          <div className="sale-record-articles">{sale.lines.map(line => <div className="sale-record-article" key={line.id}>
            <h3>{line.name}</h3>
            <dl><div><dt>Cantidad</dt><dd>{Number(line.quantity)}</dd></div><div><dt>Costo unitario</dt><dd>{money(line.unitCost)}</dd></div><div><dt>Costo total</dt><dd>{money(line.totalCost)}</dd></div></dl>
          </div>)}</div>
          {sale.note && <div className="sale-record-note"><span>Nota</span><p>{sale.note}</p></div>}
          <dl className="sale-record-registration"><div><dt>Costo total</dt><dd>{money(sale.totalCost)}</dd></div><div><dt>Registrada por</dt><dd>{sale.createdByName}</dd></div><div><dt>Fecha de registro</dt><dd>{dateLabel(sale.createdAt)}</dd></div><div><dt>Referencia</dt><dd>{sale.id}</dd></div></dl>
        </details>
      </article>; })}</div> : data.sales.length ? <div className="admin-block-empty"><p>{query ? `Ninguna venta de ${monthLabel} coincide con «${query}».` : `No hay ventas en ${monthLabel}.`}</p>{query && <button type="button" className="admin-text-link" onClick={() => setSearch('')}>Borrar búsqueda</button>}</div> : <div className="admin-block-empty"><p>Todavía no hay ventas registradas.</p><button type="button" className="admin-text-link" onClick={() => setAdding(true)}>Registrar la primera</button></div>}
    </>}
  </section>;
}
