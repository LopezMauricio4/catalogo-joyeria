import { useRef, useState } from 'react';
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
  const parsed = parseAmount(value);
  return <label className="inventory-field" htmlFor={id}>{label}
    <input id={id} name={name} type="text" inputMode="decimal" autoComplete="off" value={value} onChange={onChange} placeholder={placeholder} {...fieldProps(errors, name, `${id}-help`)} />
    <span id={`${id}-help`} className="inventory-field-help">{Number.isFinite(parsed) && parsed > 0 ? money(parsed) : 'En pesos'}</span>
    <FieldError id={`${name}-error`} message={errors[name]} />
  </label>;
}

export function ExpenseForm({ categories, services, onSaved }) {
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

export function ReinvestmentForm({ items, services, onSaved }) {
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

export function TransferForm({ people, balance, services, onSaved }) {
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

const kinds = { expense: 'Gasto', reinvestment: 'Reinversión', transfer: 'Envío' };
export function Activity({ entries, canDelete, services, onDeleted, empty }) {
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  if (!entries.length) return <div className="admin-block-empty"><p>{empty}</p></div>;
  const remove = async () => {
    setBusy(true); setFailure('');
    try {
      if (pending.kind === 'expense') await services.deleteExpense(pending.id); else await services.deleteTransfer(pending.id);
      setPending(null); onDeleted(pending.kind === 'expense' ? 'Gasto borrado' : 'Envío borrado');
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
    <Modal open={Boolean(pending)} onClose={() => { if (!busy) setPending(null); }} title={pending?.kind === 'expense' ? '¿Borrar este gasto?' : '¿Borrar este envío?'}>
      {pending && <div className="money-dialog">
        <p><strong>{pending.title}</strong> por {money(Math.abs(pending.amount))}. El saldo se recalcula y no se puede deshacer.</p>
        {failure && <p role="alert" className="product-editor-error">{failure}</p>}
        <div className="money-dialog-actions"><button type="button" className="shop-button shop-button-secondary" disabled={busy} onClick={() => setPending(null)}>Conservar</button><button type="button" className="shop-button money-danger-button" disabled={busy} onClick={remove}>{busy ? 'Borrando…' : 'Borrar'}</button></div>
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
