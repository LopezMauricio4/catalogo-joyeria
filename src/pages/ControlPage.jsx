import { useMemo, useRef } from 'react';
import AdminNavigation from '../components/AdminNavigation';
import { Activity, ClosedNote, FinanceHeading, PendingBalanceLink, PersonCard, TransferForm } from '../components/FinanceParts';
import { useFinanceData } from '../hooks/useFinanceData';
import { useToast } from '../hooks/useToast';
import { fetchFinance, createTransfer, deleteTransfer, linkPendingBalance } from '../services/financeApi';
import { formatCop as money, isWaiting } from '../utils/adminFormat';

const defaultServices = { fetchFinance, createTransfer, deleteTransfer, linkPendingBalance };

/** Control: what each partner holds, sending money between them and the history of those sends. */
export default function ControlPage({ services = defaultServices }) {
  const { showToast } = useToast();
  const { data, error, loading, reload, showCycle } = useFinanceData(services);
  const page = useRef(null);
  const me = data?.me;
  const others = (data?.people || []).filter(person => person.userId !== me?.userId && !isWaiting(person));
  const mine = data?.people.find(person => person.userId === me?.userId);
  const sends = useMemo(() => data ? data.transfers
    .map(entry => ({ kind: 'transfer', id: entry.id, at: entry.createdAt, who: entry.fromName, mine: entry.fromUserId === me.userId, title: `${entry.fromName} → ${entry.toName}`, rows: [['Motivo', entry.note]], amount: Number(entry.amount) }))
    .sort((a, b) => new Date(b.at) - new Date(a.at)) : [], [data, me]);
  const saved = message => { showToast(message, 'success'); reload(); };

  return <section ref={page} tabIndex={-1} className="admin-page money-page control-page mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
    <AdminNavigation />
    <FinanceHeading title="Control" data={data} fallback="Saldo de cada socio y envíos de dinero." onCycle={showCycle} />
    <p role="status" className="sr-only">{loading ? 'Cargando saldos…' : error ? 'Saldos no disponibles' : data ? `Tu saldo: ${money(mine?.balance || 0)}` : ''}</p>

    {error && !data ? <div role="alert" className="admin-block-error"><p>No se pudieron cargar los saldos. {error}</p><button type="button" className="shop-button shop-button-secondary" onClick={reload}>Reintentar</button></div>
      : !data ? <div className="money-people is-placeholder" aria-hidden="true" />
      : <>
        {error && <div role="alert" className="admin-block-error"><p>No se pudo actualizar. {error}</p><button type="button" className="shop-button shop-button-secondary" onClick={reload}>Reintentar</button></div>}
        <ClosedNote cycle={data.cycle} />
        <div className="control-layout">
          <div className="money-people" aria-busy={loading}>{data.people.map(person => <PersonCard key={person.userId} person={person} isMe={person.userId === me.userId}>
            {data.cycle.open && isWaiting(person) && <PendingBalanceLink person={person} disabled={loading} link={services.linkPendingBalance} onLinked={() => {
              page.current?.focus({ preventScroll: true });
              saved('Saldo vinculado');
            }} />}
          </PersonCard>)}</div>
          {data.cycle.open && <TransferForm people={others} balance={Number(mine?.balance || 0)} services={services} onSaved={() => saved('Envío registrado')} />}
        </div>

        <h2 className="money-section-title">Historial de envíos</h2>
        <Activity entries={sends} canDelete={data.cycle.open} services={services} onDeleted={saved} empty="Todavía no hay envíos de dinero en este ciclo." />
      </>}
  </section>;
}
