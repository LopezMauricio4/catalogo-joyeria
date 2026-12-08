import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Loader2, Lock, PackagePlus, Receipt, Trash2 } from 'lucide-react';
import AdminNavigation from '../components/AdminNavigation';
import ArticleSearch from '../components/ArticleSearch';
import FieldError from '../components/FieldError';
import Modal from '../components/Modal';
import { useToast } from '../hooks/useToast';
import { fetchFinance, createExpense, deleteExpense, createTransfer, deleteTransfer, closeCycle } from '../services/financeApi';
import { fetchInventory, addInventoryMovement } from '../services/inventoryApi';
import { formatCop as money } from '../utils/adminFormat';
import { fieldProps, focusFirstError } from '../utils/fieldErrors';
import { inventoryName } from '../utils/inventoryName';

const defaultServices = { fetchFinance, createExpense, deleteExpense, createTransfer, deleteTransfer, closeCycle, fetchInventory, addInventoryMovement };
const shortDate = value => new Date(value).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const dayLabel = value => new Date(value).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
const quantityFormat = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 6 });
const unitNames = { unidad: 'Unidades', par: 'Pares', gramo: 'Gramos', metro: 'Metros', milimetro: 'Milímetros' };
// "15.000", "15000" and "$ 15.000,50" all read as pesos.
const parseAmount = value => {
  const clean = String(value || '').replace(/[\s$]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  return /^\d+(\.\d{1,2})?$/.test(clean) ? Number(clean) : NaN;
};

export default function MoneyPage({ services = defaultServices }) {
  const { showToast } = useToast();
  const [cycle, setCycle] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [items, setItems] = useState([]);
  const [closing, setClosing] = useState(false);
  const reload = () => { setLoading(true); setRevision(value => value + 1); };
  const showCycle = number => { setLoading(true); setCycle(number); };

  useEffect(() => {
    const controller = new AbortController();
    services.fetchFinance(cycle || undefined, controller.signal)
      .then(result => { if (!controller.signal.aborted) { setData(result); setError(''); } })
      .catch(failure => { if (!controller.signal.aborted) setError(failure.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [cycle, revision, services]);

  const open = data?.cycle.open;
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    services.fetchInventory(controller.signal).then(list => { if (!controller.signal.aborted) setItems(list); }).catch(() => {});
    return () => controller.abort();
  }, [open, revision, services]);

  const me = data?.me;
  const others = (data?.people || []).filter(person => person.userId !== me?.userId);
  const mine = data?.people.find(person => person.userId === me?.userId);
  const activity = useMemo(() => data ? [
    ...data.expenses.map(entry => ({ kind: 'expense', id: entry.id, at: entry.createdAt, who: entry.createdByName, mine: entry.createdBy === me.userId, title: entry.category, detail: entry.description, amount: -Number(entry.amount) })),
    ...data.reinvestments.map(entry => ({ kind: 'reinvestment', id: entry.id, at: entry.createdAt, who: entry.createdByName, title: entry.name, detail: `${quantityFormat.format(Number(entry.quantity))} × ${money(entry.unitCost)}${entry.note ? ` · ${entry.note}` : ''}`, amount: -Number(entry.total) })),
    ...data.transfers.map(entry => ({ kind: 'transfer', id: entry.id, at: entry.createdAt, who: entry.fromName, mine: entry.fromUserId === me.userId, title: `Envió a ${entry.toName}`, detail: entry.note, amount: Number(entry.amount) })),
  ].sort((a, b) => new Date(b.at) - new Date(a.at)) : [], [data, me]);

  const saved = message => { showToast(message, 'success'); reload(); };
  const cycleLabel = data ? `Ciclo ${data.cycle.number}` : 'Ciclo';

  return <section className="admin-page money-page mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
    <AdminNavigation />
    <div className="admin-toolbar admin-page-heading">
      <div><h1>Dinero</h1><p>{data ? `${cycleLabel} · ${data.cycle.open ? `desde el ${dayLabel(data.cycle.openedAt)}` : `del ${dayLabel(data.cycle.openedAt)} al ${dayLabel(data.cycle.closedAt)}`}` : 'Ventas, gastos y saldo de cada socio.'}</p></div>
      {data && <div className="admin-heading-actions">
        {data.cycles.length > 1 && <label className="admin-filter-select money-cycle-select"><span className="sr-only">Ver ciclo</span>
          <select value={data.cycle.number} onChange={event => showCycle(Number(event.target.value))}>{data.cycles.map(entry => <option key={entry.number} value={entry.number}>Ciclo {entry.number}{entry.closedAt ? '' : ' (actual)'}</option>)}</select>
        </label>}
        {data.cycle.open && <button type="button" className="shop-button shop-button-secondary money-close-button" onClick={() => setClosing(true)}><Lock size={16} aria-hidden="true" />Cerrar ciclo</button>}
      </div>}
    </div>
    <p role="status" className="sr-only">{loading ? 'Cargando dinero…' : error ? 'Dinero no disponible' : data ? `${cycleLabel}, disponible ${money(data.totals.available)}` : ''}</p>

    {error && !data ? <div role="alert" className="admin-block-error"><p>No se pudo cargar el dinero. {error}</p><button type="button" className="shop-button shop-button-secondary" onClick={reload}>Reintentar</button></div>
      : !data ? <div className="money-summary is-placeholder" aria-hidden="true" />
      : <>
        {error && <div role="alert" className="admin-block-error"><p>No se pudo actualizar. {error}</p><button type="button" className="shop-button shop-button-secondary" onClick={reload}>Reintentar</button></div>}
        {!data.cycle.open && <p className="money-closed-note">Ciclo cerrado{data.cycle.closedByName ? ` por ${data.cycle.closedByName}` : ''}. Solo consulta: los registros nuevos van al ciclo actual.</p>}
        <dl className="money-summary" aria-label={`Resumen del ${cycleLabel.toLowerCase()}`} aria-busy={loading}>
          {data.totals.inventory !== null && <div><dt>Inventario</dt><dd>{money(data.totals.inventory)}</dd></div>}
          <div><dt>Ventas</dt><dd>{money(data.totals.sales)}</dd></div>
          <div><dt>Costos</dt><dd>{money(data.totals.costs)}</dd></div>
          <div><dt>Gastos</dt><dd>{money(data.totals.expenses)}</dd></div>
          <div className={Number(data.totals.profit) < 0 ? 'is-loss' : ''}><dt>{Number(data.totals.profit) < 0 ? 'Pérdida' : 'Ganancia'}</dt><dd>{money(data.totals.profit)}</dd></div>
          <div><dt>Disponible</dt><dd>{money(data.totals.available)}</dd></div>
        </dl>

        <h2 className="money-section-title">Por persona</h2>
        <div className="money-people">{data.people.map(person => <PersonCard key={person.userId} person={person} isMe={person.userId === me.userId} />)}</div>

        {data.cycle.open && <div className="money-forms">
          <ExpenseForm categories={data.categories} services={services} onSaved={() => saved('Gasto registrado a tu nombre')} />
          <ReinvestmentForm items={items} services={services} onSaved={() => saved('Reinversión registrada y existencias actualizadas')} />
          <TransferForm people={others} balance={Number(mine?.balance || 0)} services={services} onSaved={() => saved('Transferencia registrada')} />
        </div>}

        <h2 className="money-section-title">Movimientos del ciclo</h2>
        <Activity entries={activity} canDelete={data.cycle.open} services={services} onDeleted={message => saved(message)} />
      </>}

    <Modal open={closing} onClose={() => setClosing(false)} title={`¿Cerrar el ${cycleLabel.toLowerCase()}?`}>
      {data && <CloseCycle data={data} services={services} onCancel={() => setClosing(false)} onClosed={result => { setClosing(false); showCycle(0); saved(`Ciclo ${result.closed} cerrado. Empieza el ciclo ${result.opened}.`); }} />}
    </Modal>
  </section>;
}

function PersonCard({ person, isMe }) {
  const rows = [
    Number(person.opening) !== 0 && ['Saldo inicial', person.opening, ''],
    ['Ventas', person.sales, '+'],
    ['Gastos', person.expenses, '−'],
    ['Reinversiones', person.reinvestments, '−'],
    Number(person.transfersIn) !== 0 && ['Recibido', person.transfersIn, '+'],
    Number(person.transfersOut) !== 0 && ['Enviado', person.transfersOut, '−'],
  ].filter(Boolean);
  return <article className={`money-person${isMe ? ' is-me' : ''}`}>
    <h3>{person.name}{isMe && <span>Tú</span>}</h3>
    <dl>{rows.map(([label, value, sign]) => <div key={label}><dt>{label}</dt><dd>{sign && Number(value) !== 0 ? `${sign} ` : ''}{money(value)}</dd></div>)}</dl>
    <p className={Number(person.balance) < 0 ? 'is-loss' : ''}><span>Saldo</span><strong>{money(person.balance)}</strong></p>
  </article>;
}

/** Shared submit flow: validate, keep the typed data on failure, a new request key after each success. */
function useMoneyForm(validate, save, onSaved) {
  const form = useRef(null);
  const key = useRef(crypto.randomUUID());
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async event => {
    event.preventDefault();
    if (busy) return;
    const found = validate();
    setErrors(found); setFailure('');
    if (Object.keys(found).length) { focusFirstError(form.current, found); return; }
    setBusy(true);
    try { await save(key.current); key.current = crypto.randomUUID(); onSaved(); return true; }
    catch (problem) { setFailure(problem.message || 'No se pudo guardar. Intenta nuevamente.'); }
    finally { setBusy(false); }
  };
  const clear = name => setErrors(current => { if (!current[name]) return current; const next = { ...current }; delete next[name]; return next; });
  return { form, errors, failure, busy, submit, clear };
}

function AmountField({ id, label, value, onChange, errors, name = 'amount', placeholder = 'Ej. 15.000' }) {
  const parsed = parseAmount(value);
  return <label className="inventory-field" htmlFor={id}>{label}
    <input id={id} name={name} type="text" inputMode="decimal" autoComplete="off" value={value} onChange={onChange} placeholder={placeholder} {...fieldProps(errors, name, `${id}-help`)} />
    <span id={`${id}-help`} className="inventory-field-help">{Number.isFinite(parsed) && parsed > 0 ? money(parsed) : 'En pesos'}</span>
    <FieldError id={`${name}-error`} message={errors[name]} />
  </label>;
}

function ExpenseForm({ categories, services, onSaved }) {
  const [values, setValues] = useState({ category: categories[0], description: '', amount: '' });
  const { form, errors, failure, busy, submit, clear } = useMoneyForm(
    () => (parseAmount(values.amount) > 0 ? {} : { amount: 'Escribe cuánto gastaste.' }),
    requestKey => services.createExpense({ requestKey, category: values.category, description: values.description, amount: String(parseAmount(values.amount)) }),
    () => { setValues(current => ({ ...current, description: '', amount: '' })); onSaved(); },
  );
  const update = event => { const { name, value } = event.target; setValues(current => ({ ...current, [name]: value })); clear(name); };
  return <form ref={form} className="money-form" onSubmit={submit} noValidate aria-labelledby="expense-title">
    <h2 id="expense-title"><Receipt size={18} aria-hidden="true" />Registrar gasto</h2>
    <fieldset disabled={busy}>
      <label className="inventory-field">Tipo de gasto<select name="category" value={values.category} onChange={update}>{categories.map(category => <option key={category}>{category}</option>)}</select></label>
      <label className="inventory-field"><span>Descripción <span className="admin-optional">(opcional)</span></span><input name="description" maxLength={200} value={values.description} onChange={update} placeholder="Ej. Domicilio al centro" /></label>
      <AmountField id="expense-amount" label="Monto" value={values.amount} onChange={update} errors={errors} />
      {failure && <p role="alert" className="product-editor-error">{failure}</p>}
      <button type="submit" className="luxury-btn luxury-btn-primary">{busy ? <><Loader2 size={16} className="animate-spin" aria-hidden="true" />Guardando…</> : 'Guardar gasto'}</button>
    </fieldset>
  </form>;
}

function ReinvestmentForm({ items, services, onSaved }) {
  const picker = useRef(null);
  const [values, setValues] = useState({ article: '', quantity: '', unitCost: '', note: '' });
  const item = items.find(entry => entry.id === values.article);
  const quantity = Number(String(values.quantity).replace(',', '.'));
  const unitCost = parseAmount(values.unitCost);
  const total = quantity > 0 && unitCost >= 0 ? quantity * unitCost : NaN;
  const { form, errors, failure, busy, submit, clear } = useMoneyForm(
    () => {
      const found = {};
      if (!item) found.article = 'Busca y elige el artículo que compraste.';
      if (!(quantity > 0)) found.quantity = 'Escribe cuántos compraste.';
      if (!(unitCost >= 0) || values.unitCost === '') found.unitCost = 'Escribe cuánto costó cada uno.';
      return found;
    },
    () => services.addInventoryMovement(item.id, { type: 'PURCHASE', quantity: String(quantity), unitCost: String(unitCost), note: values.note || 'Reinversión' }),
    () => { setValues({ article: '', quantity: '', unitCost: '', note: '' }); onSaved(); },
  );
  const update = event => { const { name, value } = event.target; setValues(current => ({ ...current, [name]: value })); clear(name); };
  const choose = id => {
    const chosen = items.find(entry => entry.id === id);
    setValues(current => ({ ...current, article: id, unitCost: chosen && current.unitCost === '' ? String(Number(chosen.unitCost) || '') : current.unitCost }));
    clear('article');
  };
  return <form ref={form} className="money-form" onSubmit={submit} noValidate aria-labelledby="reinvest-title">
    <h2 id="reinvest-title"><PackagePlus size={18} aria-hidden="true" />Registrar reinversión</h2>
    <p className="money-form-help">Compra de insumos: suma existencias al inventario y se descuenta de tu saldo.</p>
    <fieldset disabled={busy}>
      <div className="inventory-field"><label htmlFor="reinvest-article">Artículo</label>
        <ArticleSearch ref={picker} id="reinvest-article" items={items} value={values.article} onChange={choose} allowEmpty invalid={Boolean(errors.article)} describedBy={errors.article ? 'article-error' : undefined} />
        <FieldError id="article-error" message={errors.article} />
      </div>
      <div className="money-form-pair">
        <label className="inventory-field" htmlFor="reinvest-quantity">Cantidad
          <input id="reinvest-quantity" name="quantity" type="text" inputMode="decimal" autoComplete="off" value={values.quantity} onChange={update} placeholder="Ej. 10" {...fieldProps(errors, 'quantity', 'reinvest-quantity-help')} />
          <span id="reinvest-quantity-help" className="inventory-field-help">{item ? unitNames[item.unit] || item.unit : 'Cuántos compraste'}</span>
          <FieldError id="quantity-error" message={errors.quantity} />
        </label>
        <AmountField id="reinvest-cost" name="unitCost" label="Costo unitario" value={values.unitCost} onChange={update} errors={errors} placeholder="Ej. 2.500" />
      </div>
      <label className="inventory-field"><span>Nota <span className="admin-optional">(opcional)</span></span><input name="note" maxLength={200} value={values.note} onChange={update} placeholder="Ej. Proveedor del centro" /></label>
      <p className="money-form-total" aria-live="polite"><span>Total</span><strong>{Number.isFinite(total) ? money(total) : '—'}</strong></p>
      {failure && <p role="alert" className="product-editor-error">{failure}</p>}
      <button type="submit" className="luxury-btn luxury-btn-primary">{busy ? <><Loader2 size={16} className="animate-spin" aria-hidden="true" />Guardando…</> : 'Registrar compra'}</button>
    </fieldset>
    {item && <span className="sr-only">Elegido: {inventoryName(item)}</span>}
  </form>;
}

function TransferForm({ people, balance, services, onSaved }) {
  const [values, setValues] = useState({ toUserId: '', sendAmount: '', note: '' });
  const to = values.toUserId || people[0]?.userId || '';
  const { form, errors, failure, busy, submit, clear } = useMoneyForm(
    () => {
      const amount = parseAmount(values.sendAmount);
      if (!(amount > 0)) return { sendAmount: 'Escribe cuánto envías.' };
      if (amount > balance) return { sendAmount: `Tu saldo es ${money(balance)}.` };
      return {};
    },
    requestKey => services.createTransfer({ requestKey, toUserId: to, amount: String(parseAmount(values.sendAmount)), note: values.note }),
    () => { setValues(current => ({ ...current, sendAmount: '', note: '' })); onSaved(); },
  );
  const update = event => { const { name, value } = event.target; setValues(current => ({ ...current, [name]: value })); clear(name); };
  return <form ref={form} className="money-form" onSubmit={submit} noValidate aria-labelledby="transfer-title">
    <h2 id="transfer-title"><ArrowLeftRight size={18} aria-hidden="true" />Transferir dinero</h2>
    <p className="money-form-help">Tu saldo actual: <strong>{money(balance)}</strong></p>
    {people.length ? <fieldset disabled={busy}>
      <label className="inventory-field">Enviar a<select name="toUserId" value={to} onChange={update}>{people.map(person => <option key={person.userId} value={person.userId}>{person.name}</option>)}</select></label>
      <AmountField id="transfer-amount" name="sendAmount" label="Monto" value={values.sendAmount} onChange={update} errors={errors} placeholder="Ej. 200.000" />
      <label className="inventory-field"><span>Motivo <span className="admin-optional">(opcional)</span></span><input name="note" maxLength={200} value={values.note} onChange={update} placeholder="Ej. Pago de comisión" /></label>
      {failure && <p role="alert" className="product-editor-error">{failure}</p>}
      <button type="submit" className="luxury-btn luxury-btn-primary">{busy ? <><Loader2 size={16} className="animate-spin" aria-hidden="true" />Enviando…</> : 'Transferir'}</button>
    </fieldset> : <p className="money-form-empty">Cuando el otro socio entre a esta sección con su cuenta, podrás enviarle dinero.</p>}
  </form>;
}

const kinds = { expense: 'Gasto', reinvestment: 'Reinversión', transfer: 'Transferencia' };
function Activity({ entries, canDelete, services, onDeleted }) {
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  if (!entries.length) return <div className="admin-block-empty"><p>Todavía no hay gastos, reinversiones ni transferencias en este ciclo.</p></div>;
  const remove = async () => {
    setBusy(true); setFailure('');
    try {
      if (pending.kind === 'expense') await services.deleteExpense(pending.id); else await services.deleteTransfer(pending.id);
      setPending(null); onDeleted(pending.kind === 'expense' ? 'Gasto borrado' : 'Transferencia borrada');
    } catch (problem) { setFailure(problem.message); }
    finally { setBusy(false); }
  };
  return <>
    <ul className="money-activity">{entries.map(entry => <li key={`${entry.kind}-${entry.id}`} className={`is-${entry.kind}`}>
      <div className="money-activity-main">
        <p className="money-activity-kind">{kinds[entry.kind]} · {entry.who} · {shortDate(entry.at)}</p>
        <h3>{entry.title}</h3>
        {entry.detail && <p className="money-activity-detail">{entry.detail}</p>}
      </div>
      <strong className="money-activity-amount">{entry.kind === 'transfer' ? '' : '− '}{money(Math.abs(entry.amount))}</strong>
      {canDelete && entry.mine && <button type="button" className="money-activity-delete" aria-label={`Borrar ${kinds[entry.kind].toLowerCase()}: ${entry.title}`} onClick={() => { setFailure(''); setPending(entry); }}><Trash2 size={18} aria-hidden="true" /></button>}
    </li>)}</ul>
    <Modal open={Boolean(pending)} onClose={() => { if (!busy) setPending(null); }} title={pending?.kind === 'expense' ? '¿Borrar este gasto?' : '¿Borrar esta transferencia?'}>
      {pending && <div className="money-dialog">
        <p><strong>{pending.title}</strong> por {money(Math.abs(pending.amount))}. El saldo se recalcula y no se puede deshacer.</p>
        {failure && <p role="alert" className="product-editor-error">{failure}</p>}
        <div className="money-dialog-actions"><button type="button" className="shop-button shop-button-secondary" disabled={busy} onClick={() => setPending(null)}>Conservar</button><button type="button" className="shop-button money-danger-button" disabled={busy} onClick={remove}>{busy ? 'Borrando…' : 'Borrar'}</button></div>
      </div>}
    </Modal>
  </>;
}

function CloseCycle({ data, services, onCancel, onClosed }) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const confirm = async () => {
    setBusy(true); setFailure('');
    try { onClosed(await services.closeCycle(data.cycle.number)); }
    catch (problem) { setFailure(problem.message); setBusy(false); }
  };
  return <div className="money-dialog">
    <p>Ventas, gastos y reinversiones empiezan de cero en el ciclo {data.cycle.number + 1}. El saldo de cada uno pasa como saldo inicial:</p>
    <dl className="money-dialog-balances">{data.people.map(person => <div key={person.userId}><dt>{person.name}</dt><dd>{money(person.balance)}</dd></div>)}</dl>
    <p>El ciclo {data.cycle.number} queda guardado para consultarlo, pero ya no se podrá cambiar.</p>
    {failure && <p role="alert" className="product-editor-error">{failure}</p>}
    <div className="money-dialog-actions"><button type="button" className="shop-button shop-button-secondary" disabled={busy} onClick={onCancel}>Seguir en este ciclo</button><button type="button" className="shop-button money-danger-button" disabled={busy} onClick={confirm}>{busy ? 'Cerrando…' : `Cerrar ciclo ${data.cycle.number}`}</button></div>
  </div>;
}
