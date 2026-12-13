import { useMemo, useState } from 'react';
import AdminNavigation from '../components/AdminNavigation';
import { Activity, ClosedNote, FinanceHeading, OpeningForm, PersonCard, TransferForm } from '../components/FinanceParts';
import Modal from '../components/Modal';
import { useFinanceData } from '../hooks/useFinanceData';
import { useToast } from '../hooks/useToast';
import { fetchFinance, createTransfer, deleteTransfer, saveOpening } from '../services/financeApi';
import { formatCop as money } from '../utils/adminFormat';

const defaultServices = { fetchFinance, createTransfer, deleteTransfer, saveOpening };

/** Control: what each partner holds, sending money between them and the history of those sends. */
export default function ControlPage({ services = defaultServices }) {
  const { showToast } = useToast();
  const { data, error, loading, reload, showCycle } = useFinanceData(services);
  const [opening, setOpening] = useState(false);
  const me = data?.me;
  const others = (data?.people || []).filter(person => person.userId !== me?.userId);
  const mine = data?.people.find(person => person.userId === me?.userId);
  const sends = useMemo(() => data ? data.transfers
    .map(entry => ({ kind: 'transfer', id: entry.id, at: entry.createdAt, who: entry.fromName, mine: entry.fromUserId === me.userId, title: `${entry.fromName} → ${entry.toName}`, rows: [['Motivo', entry.note]], amount: Number(entry.amount) }))
    .sort((a, b) => new Date(b.at) - new Date(a.at)) : [], [data, me]);
  const saved = message => { showToast(message, 'success'); reload(); };

  return <section className="admin-page money-page control-page mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
    <AdminNavigation />
    <FinanceHeading title="Control" data={data} fallback="Saldo de cada socio y envíos de dinero." onCycle={showCycle}>
      {data?.cycle.open && data.cycle.number === 1 && <button type="button" className="shop-button shop-button-secondary" onClick={() => setOpening(true)}>Saldos iniciales</button>}
    </FinanceHeading>
    <p role="status" className="sr-only">{loading ? 'Cargando saldos…' : error ? 'Saldos no disponibles' : data ? `Tu saldo: ${money(mine?.balance || 0)}` : ''}</p>

    {error && !data ? <div role="alert" className="admin-block-error"><p>No se pudieron cargar los saldos. {error}</p><button type="button" className="shop-button shop-button-secondary" onClick={reload}>Reintentar</button></div>
      : !data ? <div className="money-people is-placeholder" aria-hidden="true" />
      : <>
        {error && <div role="alert" className="admin-block-error"><p>No se pudo actualizar. {error}</p><button type="button" className="shop-button shop-button-secondary" onClick={reload}>Reintentar</button></div>}
        <ClosedNote cycle={data.cycle} />
        <div className="control-layout">
          <div className="money-people" aria-busy={loading}>{data.people.map(person => <PersonCard key={person.userId} person={person} isMe={person.userId === me.userId} />)}</div>
          {data.cycle.open && <TransferForm people={others} balance={Number(mine?.balance || 0)} services={services} onSaved={() => saved('Envío registrado')} />}
        </div>

        <h2 className="money-section-title">Historial de envíos</h2>
        <Activity entries={sends} canDelete={data.cycle.open} services={services} onDeleted={saved} empty="Todavía no hay envíos de dinero en este ciclo." />
      </>}
    <Modal open={opening} onClose={() => setOpening(false)} title="Saldos iniciales" className="money-opening-dialog">
      {opening && data && <OpeningForm data={data} services={services} onCancel={() => setOpening(false)} onSaved={() => { setOpening(false); saved('Saldos guardados'); }} />}
    </Modal>
  </section>;
}
