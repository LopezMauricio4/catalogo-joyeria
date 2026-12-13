import { useRef, useState } from 'react';
import { useDraftState } from '../hooks/useDraftState';
import { ArrowLeftRight, Loader2, PackagePlus, Receipt, Trash2 } from 'lucide-react';
import ArticleSearch from './ArticleSearch';
import FieldError from './FieldError';
import Modal from './Modal';
import { formatCop as money } from '../utils/adminFormat';
import { fieldProps, focusFirstError } from '../utils/fieldErrors';
import { inventoryName } from '../utils/inventoryName';

const shortDate = value => new Date(value).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const dayLabel = value => new Date(value).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
const unitNames = { unidad: 'Unidades', par: 'Pares', gramo: 'Gramos', metro: 'Metros', milimetro: 'Milímetros' };
// "15.000", "15000" and "$ 15.000,50" all read as pesos.
const parseAmount = value => {
  const clean = String(value || '').replace(/[\s$]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  return /^\d+(\.\d{1,2})?$/.test(clean) ? Number(clean) : NaN;
};

/** The small heading shared by Finanzas and Control: title, cycle line, cycle picker and an optional corner action. */
export function FinanceHeading({ title, data, fallback, onCycle, children }) {
  const range = data && (data.cycle.open ? `desde el ${dayLabel(data.cycle.openedAt)}` : `del ${dayLabel(data.cycle.openedAt)} al ${dayLabel(data.cycle.closedAt)}`);
  return <div className="finance-heading">
    <div className="finance-heading-text"><h1>{title}</h1><p>{data ? `Ciclo ${data.cycle.number} · ${range}` : fallback}</p></div>
    {data && <div className="finance-heading-actions">
      {data.cycles.length > 1 && <label className="admin-filter-select money-cycle-select"><span className="sr-only">Ver ciclo</span>
        <select value={data.cycle.number} onChange={event => onCycle(Number(event.target.value))}>{data.cycles.map(entry => <option key={entry.number} value={entry.number}>Ciclo {entry.number}{entry.closedAt ? '' : ' (actual)'}</option>)}</select>
      </label>}
      {children}
    </div>}
  </div>;
}

export function ClosedNote({ cycle }) {
  return cycle.open ? null : <p className="money-closed-note">Ciclo cerrado{cycle.closedByName ? ` por ${cycle.closedByName}` : ''}. Solo consulta: los registros nuevos van al ciclo actual.</p>;
}

export function PersonCard({ person, isMe }) {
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
  return <label className="inventory-field" htmlFor={id}>{label}
    <input id={id} name={name} type="text" inputMode="decimal" autoComplete="off" value={value} onChange={onChange} placeholder={placeholder} {...fieldProps(errors, name)} />
    <FieldError id={`${name}-error`} message={errors[name]} />
  </label>;
}

export function ExpenseForm({ categories, services, onSaved }) {
  const [values, setValues] = useDraftState('expense:form', { category: categories[0], description: '', amount: '' });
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

export function ReinvestmentForm({ items, services, onSaved }) {
  const picker = useRef(null);
  const [values, setValues] = useDraftState('reinvest:form', { article: '', quantity: '', unitCost: '', note: '' });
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
    <fieldset disabled={busy}>
      <div className="inventory-field"><label htmlFor="reinvest-article">Artículo</label>
        <ArticleSearch ref={picker} id="reinvest-article" items={items} value={values.article} onChange={choose} allowEmpty invalid={Boolean(errors.article)} describedBy={errors.article ? 'article-error' : undefined} />
        <FieldError id="article-error" message={errors.article} />
      </div>
      <div className="money-form-pair">
        <label className="inventory-field" htmlFor="reinvest-quantity"><span>Cantidad{item && <span className="admin-optional"> ({(unitNames[item.unit] || item.unit).toLowerCase()})</span>}</span>
          <input id="reinvest-quantity" name="quantity" type="text" inputMode="decimal" autoComplete="off" value={values.quantity} onChange={update} placeholder="Ej. 10" {...fieldProps(errors, 'quantity')} />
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

export function TransferForm({ people, balance, services, onSaved }) {
  const [values, setValues] = useDraftState('transfer:form', { toUserId: '', sendAmount: '', note: '' });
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

/** Starting money of each partner; only in the first cycle. */
export function OpeningForm({ data, services, onCancel, onSaved }) {
  const [values, setValues] = useState(() => Object.fromEntries(data.people.map(person => [person.userId, Number(person.opening) ? String(Number(person.opening)).replace('.', ',') : ''])));
  const purchases = Number(data.totals.reinvestments);
  // Stock loaded before starting looks like a purchase; it can be left out while nothing else was recorded.
  const canRestart = purchases > 0 && !Number(data.totals.sales) && !data.expenses.length && !data.transfers.length;
  const [restart, setRestart] = useState(true);
  const { form, errors, failure, busy, submit, clear } = useMoneyForm(
    () => Object.fromEntries(data.people.filter(person => !(parseAmount(values[person.userId]) >= 0)).map(person => [person.userId, 'Escribe cuánto dinero tiene. Si no tiene, pon 0.'])),
    () => services.saveOpening({ balances: data.people.map(person => ({ userId: person.userId, amount: String(parseAmount(values[person.userId])) })), restart: canRestart && restart }),
    onSaved,
  );
  const balance = person => (parseAmount(values[person.userId]) || 0) + Number(person.balance) - Number(person.opening) + (canRestart && restart ? Number(person.reinvestments) : 0);
  const update = event => { const { name, value } = event.target; setValues(current => ({ ...current, [name]: value })); clear(name); };
  return <form ref={form} className="money-dialog money-opening" onSubmit={submit} noValidate>
    <p>Escribe el dinero con el que empieza cada uno.</p>
    {data.people.map(person => <AmountField key={person.userId} id={`opening-${person.userId}`} name={person.userId} label={person.name} value={values[person.userId]} onChange={update} errors={errors} placeholder="Ej. 1.500.000" />)}
    {canRestart && <label className="money-opening-restart"><input type="checkbox" checked={restart} onChange={event => setRestart(event.target.checked)} /><span>No descontar los {money(purchases)} de piezas agregadas hasta ahora: ya las tenía.</span></label>}
    <dl className="money-dialog-balances" aria-live="polite">{data.people.map(person => <div key={person.userId}><dt>Saldo de {person.name}</dt><dd>{money(balance(person))}</dd></div>)}<div className="is-total"><dt>Disponible</dt><dd>{money(data.people.reduce((sum, person) => sum + balance(person), 0))}</dd></div></dl>
    {failure && <p role="alert" className="product-editor-error">{failure}</p>}
    <div className="money-dialog-actions"><button type="button" className="shop-button shop-button-secondary" disabled={busy} onClick={onCancel}>Cancelar</button><button type="submit" className="luxury-btn luxury-btn-primary" disabled={busy}>{busy ? 'Guardando…' : 'Guardar saldos'}</button></div>
  </form>;
}

const kinds = { expense: 'Gasto', reinvestment: 'Reinversión', transfer: 'Envío' };
const signed = entry => `${entry.kind === 'transfer' ? '' : '− '}${money(Math.abs(entry.amount))}`;

/** One line per movement (name and amount); tapping it opens a small detail window. */
export function Activity({ entries, canDelete, services, onDeleted, empty }) {
  const [open, setOpen] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  if (!entries.length) return <div className="admin-block-empty"><p>{empty}</p></div>;
  const show = entry => { setOpen(entry); setConfirming(false); setFailure(''); };
  const close = () => { if (!busy) setOpen(null); };
  const remove = async () => {
    setBusy(true); setFailure('');
    try {
      if (open.kind === 'expense') await services.deleteExpense(open.id); else await services.deleteTransfer(open.id);
      const kind = open.kind;
      setOpen(null); onDeleted(kind === 'expense' ? 'Gasto borrado' : 'Envío borrado');
    } catch (problem) { setFailure(problem.message); }
    finally { setBusy(false); }
  };
  const deletable = open && canDelete && open.mine && open.kind !== 'reinvestment';
  return <>
    <ul className="money-activity">{entries.map(entry => <li key={`${entry.kind}-${entry.id}`} className={`is-${entry.kind}`}>
      <button type="button" className="money-activity-row" aria-haspopup="dialog" onClick={() => show(entry)}>
        <span className="money-activity-title">{entry.title}</span>
        <strong className="money-activity-amount">{signed(entry)}</strong>
      </button>
    </li>)}</ul>
    <Modal open={Boolean(open)} onClose={close} title={open ? kinds[open.kind] : ''} className="money-detail-dialog">
      {open && <div className="money-detail">
        <p className="money-detail-title">{open.title}</p>
        <p className={`money-detail-amount is-${open.kind}`}>{signed(open)}</p>
        <dl>
          <div><dt>Registró</dt><dd>{open.who}</dd></div>
          <div><dt>Fecha</dt><dd>{shortDate(open.at)}</dd></div>
          {(open.rows || []).filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
        {failure && <p role="alert" className="product-editor-error">{failure}</p>}
        {deletable && (confirming
          ? <div className="money-detail-confirm"><p>¿Borrar? El saldo se recalcula y no se puede deshacer.</p>
            <div className="money-dialog-actions"><button type="button" className="shop-button shop-button-secondary" disabled={busy} onClick={() => setConfirming(false)}>Conservar</button><button type="button" className="shop-button money-danger-button" disabled={busy} onClick={remove}>{busy ? 'Borrando…' : 'Sí, borrar'}</button></div></div>
          : <button type="button" className="money-detail-delete" onClick={() => setConfirming(true)}><Trash2 size={16} aria-hidden="true" />Borrar {kinds[open.kind].toLowerCase()}</button>)}
      </div>}
    </Modal>
  </>;
}

export function CloseCycle({ data, services, onCancel, onClosed }) {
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
