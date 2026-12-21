import { useEffect, useMemo, useState } from 'react';
import { Lock } from 'lucide-react';
import AdminNavigation from '../components/AdminNavigation';
import Modal from '../components/Modal';
import { Activity, ClosedNote, CloseCycle, ExpenseForm, FinanceHeading, ReinvestmentForm } from '../components/FinanceParts';
import { useFinanceData } from '../hooks/useFinanceData';
import { useToast } from '../hooks/useToast';
import { fetchFinance, createExpense, updateExpense, deleteExpense, deleteTransfer, closeCycle } from '../services/financeApi';
import { fetchInventory, addInventoryPurchaseBatch } from '../services/inventoryApi';
import { formatCop as money } from '../utils/adminFormat';

const defaultServices = { fetchFinance, createExpense, updateExpense, deleteExpense, deleteTransfer, closeCycle, fetchInventory, addInventoryPurchaseBatch };

/** Finanzas: the cycle's totals, expenses and reinvestments. Balances and transfers live in Control. */
export default function MoneyPage({ services = defaultServices }) {
  const { showToast } = useToast();
  const { data, error, loading, revision, reload, showCycle } = useFinanceData(services);
  const [inventory, setInventory] = useState({ revision: null, items: [], error: '' });
  const [closing, setClosing] = useState(false);

  const open = data?.cycle.open;
  const items = inventory.items;
  const itemsLoading = Boolean(open && inventory.revision !== revision);
  const itemsError = inventory.revision === revision ? inventory.error : '';
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    services.fetchInventory(controller.signal)
      .then(list => { if (!controller.signal.aborted) setInventory({ revision, items: list, error: '' }); })
      .catch(problem => { if (!controller.signal.aborted) setInventory(current => ({ revision, items: current.items, error: problem.message || 'No se pudo cargar el inventario.' })); });
    return () => controller.abort();
  }, [open, revision, services]);

  const me = data?.me;
  const activity = useMemo(() => data ? [
    ...data.expenses.map(entry => ({ kind: 'expense', id: entry.id, at: entry.createdAt, who: entry.createdByName, mine: entry.createdBy === me.userId, title: entry.category, rows: [['Descripción', entry.description]], record: entry, amount: -Number(entry.amount) })),
    ...data.reinvestments.map(entry => ({ kind: 'reinvestment', id: entry.id, at: entry.createdAt, who: entry.createdByName, title: entry.items.length === 1 ? entry.name : `Compra de ${entry.items.length} artículos`, rows: entry.note ? [['Nota', entry.note]] : [], items: entry.items, amount: -Number(entry.total) })),
  ].sort((a, b) => new Date(b.at) - new Date(a.at)) : [], [data, me]);

  const saved = message => { showToast(message, 'success'); reload(); };
  const cycleLabel = data ? `Ciclo ${data.cycle.number}` : 'Ciclo';
  const expenses = activity.filter(entry => entry.kind === 'expense');
  const reinvestments = activity.filter(entry => entry.kind === 'reinvestment');

  return <section className="admin-page money-page mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
    <AdminNavigation />
    <FinanceHeading title="Finanzas" data={data} fallback="Ventas, costos y gastos del ciclo." onCycle={showCycle}>
      {data?.cycle.open && <button type="button" className="finance-corner-button" aria-label={`Cerrar ${cycleLabel.toLowerCase()}`} title="Cerrar ciclo" onClick={() => setClosing(true)}><Lock size={17} aria-hidden="true" /></button>}
    </FinanceHeading>
    <p role="status" className="sr-only">{loading ? 'Cargando finanzas…' : error ? 'Finanzas no disponibles' : data ? `${cycleLabel}, disponible ${money(data.totals.available)}` : ''}</p>

    {error && !data ? <div role="alert" className="admin-block-error"><p>No se pudieron cargar las finanzas. {error}</p><button type="button" className="shop-button shop-button-secondary" onClick={reload}>Reintentar</button></div>
      : !data ? <div className="money-summary is-placeholder" aria-hidden="true" />
      : <>
        {error && <div role="alert" className="admin-block-error"><p>No se pudo actualizar. {error}</p><button type="button" className="shop-button shop-button-secondary" onClick={reload}>Reintentar</button></div>}
        <ClosedNote cycle={data.cycle} />
        <dl className="money-summary" aria-label={`Resumen del ${cycleLabel.toLowerCase()}`} aria-busy={loading}>
          {data.totals.inventory !== null && <div><dt>Inventario</dt><dd>{money(data.totals.inventory)}</dd></div>}
          <div><dt>Ventas</dt><dd>{money(data.totals.sales)}</dd></div>
          <div><dt>Costos</dt><dd>{money(data.totals.costs)}</dd></div>
          <div><dt>Gastos</dt><dd>{money(data.totals.expenses)}</dd></div>
          <div className={Number(data.totals.profit) < 0 ? 'is-loss' : ''}><dt>{Number(data.totals.profit) < 0 ? 'Pérdida' : 'Ganancia'}</dt><dd>{money(data.totals.profit)}</dd></div>
          <div><dt>Disponible</dt><dd>{money(data.totals.available)}</dd></div>
        </dl>

        {data.cycle.open && <div className="money-forms">
          <ExpenseForm categories={data.categories} services={services} onSaved={() => saved('Gasto registrado a tu nombre')} />
          <ReinvestmentForm items={items} itemsLoading={itemsLoading} itemsError={itemsError} onRetry={reload} services={services} onSaved={() => saved('Reinversión registrada y existencias actualizadas')} />
        </div>}

        <section className="money-activity-section" aria-labelledby="money-expenses-title">
          <h2 className="money-section-title" id="money-expenses-title">Gastos</h2>
          <Activity entries={expenses} canDelete={data.cycle.open} services={services} onDeleted={saved} empty="Todavía no hay gastos en este ciclo." categories={data.categories} />
        </section>
        <section className="money-activity-section" aria-labelledby="money-reinvestments-title">
          <h2 className="money-section-title" id="money-reinvestments-title">Reinversiones</h2>
          <Activity entries={reinvestments} canDelete={false} services={services} onDeleted={saved} empty="Todavía no hay reinversiones en este ciclo." />
        </section>
      </>}

    <Modal open={closing} onClose={() => setClosing(false)} title={`¿Cerrar el ${cycleLabel.toLowerCase()}?`}>
      {data && <CloseCycle data={data} services={services} onCancel={() => setClosing(false)} onClosed={result => { setClosing(false); showCycle(0); saved(`Ciclo ${result.closed} cerrado. Empieza el ciclo ${result.opened}.`); }} />}
    </Modal>
  </section>;
}
