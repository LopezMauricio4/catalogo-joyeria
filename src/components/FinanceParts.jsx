import { useEffect, useId, useRef, useState } from 'react';
import { useDraftState } from '../hooks/useDraftState';
import { ArrowLeftRight, Loader2, PackagePlus, Pencil, Receipt, Trash2 } from 'lucide-react';
import ArticleSearch from './ArticleSearch';
import FieldError from './FieldError';
import Modal from './Modal';
import { formatCop as money, isWaiting } from '../utils/adminFormat';
import { fieldProps, focusFirstError } from '../utils/fieldErrors';
import { inventoryName } from '../utils/inventoryName';

const shortDate = value => new Date(value).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const dayLabel = value => new Date(value).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
const unitNames = { unidad: 'Unidades', par: 'Pares', gramo: 'Gramos', metro: 'Metros', milimetro: 'Milímetros' };
const unitSingularNames = { unidad: 'unidad', par: 'par', gramo: 'gramo', metro: 'metro', milimetro: 'milímetro' };
const quantityFormat = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 6 });
const quantityUnit = (quantity, unit) => quantity === 1 ? unitSingularNames[unit] || unit : (unitNames[unit] || unit).toLowerCase();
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

export function PersonCard({ person, isMe, children }) {
  const rows = [
    Number(person.opening) !== 0 && ['Saldo inicial', person.opening, ''],
    ['Ventas', person.sales, '+'],
    ['Gastos', person.expenses, '−'],
    ['Reinversiones', person.reinvestments, '−'],
    Number(person.transfersIn) !== 0 && ['Recibido', person.transfersIn, '+'],
    Number(person.transfersOut) !== 0 && ['Enviado', person.transfersOut, '−'],
  ].filter(Boolean);
  return <article className={`money-person${isMe ? ' is-me' : ''}`}>
    <h3>{person.name}{isMe && <span>Tú</span>}{isWaiting(person) && <span>Por vincular</span>}</h3>
    <dl>{rows.map(([label, value, sign]) => <div key={label}><dt>{label}</dt><dd>{sign && Number(value) !== 0 ? `${sign} ` : ''}{money(value)}</dd></div>)}</dl>
    <p className={Number(person.balance) < 0 ? 'is-loss' : ''}><span>Saldo</span><strong>{money(person.balance)}</strong></p>
    {children}
  </article>;
}

export function PendingBalanceLink({ person, disabled, link, onLinked }) {
  const id = useId();
  const field = useRef(null);
  const submitting = useRef(false);
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async event => {
    event.preventDefault();
    if (disabled || submitting.current) return;
    setFailure('');
    if (!field.current.validity.valid) {
      setEmailError('Escribe el correo completo de la cuenta.');
      field.current.focus();
      return;
    }
    const recipient = email.trim();
    if (!window.confirm(`¿Vincular el saldo de ${person.name} a ${recipient}? Si la cuenta ya tiene saldo, los importes se sumarán por ciclo.`)) return;
    submitting.current = true;
    setBusy(true);
    try {
      await link({ pendingUserId: person.userId, email: recipient });
      onLinked();
    } catch (problem) {
      setFailure(problem.message || 'No se pudo vincular el saldo. Intenta nuevamente.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  return <details className="money-balance-link">
    <summary>Vincular cuenta</summary>
    <form onSubmit={submit} noValidate>
      <label className="inventory-field" htmlFor={id}>Correo de la cuenta administradora
        <input id={id} ref={field} name="email" type="email" autoComplete="off" autoCapitalize="none" spellCheck={false}
          required maxLength={254} value={email} disabled={busy || disabled} aria-invalid={emailError ? true : undefined}
          aria-describedby={emailError ? `${id}-error` : undefined}
          onChange={event => { setEmail(event.target.value); setEmailError(''); setFailure(''); }} />
        <FieldError id={`${id}-error`} message={emailError} />
      </label>
      {failure && <p role="alert" className="product-editor-error">{failure}</p>}
      <button type="submit" className="luxury-btn luxury-btn-primary" disabled={busy || disabled}>{busy ? 'Vinculando…' : 'Vincular saldo'}</button>
    </form>
  </details>;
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

function ExpenseEditForm({ expense, categories, services, onCancel, onSaved, onBusyChange }) {
  const [values, setValues] = useState({
    category: expense.category,
    description: expense.description || '',
    amount: String(expense.amount),
  });
  const { form, errors, failure, busy, submit, clear } = useMoneyForm(
    () => {
      const found = {};
      if (!categories.includes(values.category)) found.category = 'Elige el tipo de gasto.';
      if (!(parseAmount(values.amount) > 0)) found.amount = 'Escribe un monto mayor que cero.';
      return found;
    },
    () => services.updateExpense(expense.id, {
      category: values.category,
      description: values.description,
      amount: String(parseAmount(values.amount)),
    }),
    onSaved,
  );
  useEffect(() => { form.current?.querySelector('select')?.focus(); }, [form]);
  const update = event => {
    const { name, value } = event.target;
    setValues(current => ({ ...current, [name]: value }));
    clear(name);
  };
  const save = async event => {
    onBusyChange(true);
    try { await submit(event); }
    finally { onBusyChange(false); }
  };

  return <form ref={form} className="money-detail-edit" onSubmit={save} noValidate aria-labelledby="expense-edit-title">
    <h3 id="expense-edit-title">Modificar gasto</h3>
    <p>El disponible se recalculará para {expense.createdByName}.</p>
    <fieldset disabled={busy}>
      <label className="inventory-field">Tipo de gasto
        <select name="category" value={values.category} onChange={update} {...fieldProps(errors, 'category')}>
          {categories.map(category => <option key={category}>{category}</option>)}
        </select>
        <FieldError id="category-error" message={errors.category} />
      </label>
      <label className="inventory-field"><span>Descripción <span className="admin-optional">(opcional)</span></span>
        <input name="description" maxLength={200} value={values.description} onChange={update} />
      </label>
      <AmountField id="expense-edit-amount" label="Monto" value={values.amount} onChange={update} errors={errors} />
      {failure && <p role="alert" className="product-editor-error">{failure}</p>}
      <div className="money-detail-actions">
        <button type="button" className="shop-button shop-button-secondary" onClick={onCancel}>Cancelar</button>
        <button type="submit" className="luxury-btn luxury-btn-primary">{busy ? 'Guardando…' : 'Guardar cambios'}</button>
      </div>
    </fieldset>
  </form>;
}

export function ReinvestmentForm({ items, itemsLoading = false, itemsError = '', onRetry, services, onSaved }) {
  const picker = useRef(null);
  const [draft, setDraft] = useDraftState('reinvest:form', { lines: [], note: '' });
  const normalizeDraft = value => ({
    lines: Array.isArray(value.lines) ? value.lines : value.article ? [{ itemId: value.article, quantity: value.quantity || '', unitCost: value.unitCost || '' }] : [],
    note: value.note || '',
  });
  const values = normalizeDraft(draft);
  const setValues = update => setDraft(current => normalizeDraft(typeof update === 'function' ? update(normalizeDraft(current)) : update));
  const availableItems = items.filter(item => item.active && !values.lines.some(line => line.itemId === item.id));
  const quantityValue = line => String(line.quantity).trim().replace(',', '.');
  const quantityFor = line => /^\d+(\.\d{1,6})?$/.test(quantityValue(line)) ? Number(quantityValue(line)) : NaN;
  const costFor = line => parseAmount(line.unitCost);
  const lineIsValid = line => Number.isFinite(quantityFor(line)) && quantityFor(line) > 0 && costFor(line) >= 0 && line.unitCost !== '';
  const total = values.lines.length && values.lines.every(lineIsValid)
    ? values.lines.reduce((sum, line) => sum + Math.round(quantityFor(line) * costFor(line) * 100) / 100, 0)
    : NaN;
  const { form, errors, failure, busy, submit, clear } = useMoneyForm(
    () => {
      const found = {};
      if (!values.lines.length) found.article = 'Agrega al menos un artículo a la reinversión.';
      values.lines.forEach(line => {
        if (!(Number.isFinite(quantityFor(line)) && quantityFor(line) > 0)) found[`quantity-${line.itemId}`] = 'Escribe una cantidad mayor que cero y con máximo seis decimales.';
        if (!(costFor(line) >= 0) || line.unitCost === '') found[`unitCost-${line.itemId}`] = 'Escribe el costo unitario.';
      });
      return found;
    },
    requestKey => services.addInventoryPurchaseBatch({
      requestKey,
      note: values.note,
      items: values.lines.map(line => ({
        itemId: line.itemId,
        quantity: quantityValue(line),
        unitCost: String(costFor(line)),
      })),
    }),
    () => { setValues({ lines: [], note: '' }); onSaved(); },
  );
  const updateNote = event => setValues(current => ({ ...current, note: event.target.value }));
  const updateLine = (itemId, field, value) => {
    setValues(current => ({ ...current, lines: current.lines.map(line => line.itemId === itemId ? { ...line, [field]: value } : line) }));
    clear(`${field}-${itemId}`);
  };
  const choose = id => {
    const chosen = items.find(entry => entry.id === id);
    if (!chosen || values.lines.some(line => line.itemId === id)) return;
    setValues(current => ({
      ...current,
      lines: [...current.lines, { itemId: id, quantity: '', unitCost: String(Number(chosen.unitCost) || '') }],
    }));
    clear('article');
  };
  return <form ref={form} className="money-form" onSubmit={submit} noValidate aria-labelledby="reinvest-title">
    <h2 id="reinvest-title"><PackagePlus size={18} aria-hidden="true" />Registrar reinversión</h2>
    {itemsLoading && <p className="money-form-help" role="status">Cargando artículos del inventario…</p>}
    {itemsError && <div role="alert" className="money-form-load-error"><p>No se pudo cargar el inventario. {itemsError}</p><button type="button" className="shop-button shop-button-secondary" onClick={onRetry}>Volver a cargar</button></div>}
    <fieldset disabled={busy || itemsLoading || Boolean(itemsError)}>
      <div className="inventory-field"><label htmlFor="reinvest-article">Buscar y agregar artículos</label>
        <ArticleSearch ref={picker} id="reinvest-article" items={availableItems} value="" onChange={choose} allowEmpty invalid={Boolean(errors.article)} describedBy={errors.article ? 'article-error' : undefined} />
        <FieldError id="article-error" message={errors.article} />
      </div>
      {!itemsLoading && !itemsError && !items.some(item => item.active) && <p className="money-form-empty">No hay artículos activos en el inventario para registrar una reinversión.</p>}
      {values.lines.length > 0 && <div className="money-reinvestment-lines" aria-label="Artículos de esta reinversión">
        {values.lines.map(line => {
          const item = items.find(entry => entry.id === line.itemId);
          const quantityName = `quantity-${line.itemId}`;
          const costName = `unitCost-${line.itemId}`;
          return <div className="money-reinvestment-line" key={line.itemId}>
            <div className="money-reinvestment-line-heading">
              <h3>{item ? inventoryName(item) : 'Artículo no disponible'}</h3>
              <button type="button" className="money-reinvestment-remove" aria-label={`Quitar ${item ? inventoryName(item) : 'artículo'} de la reinversión`} onClick={() => {
                setValues(current => ({ ...current, lines: current.lines.filter(entry => entry.itemId !== line.itemId) }));
                clear(quantityName); clear(costName);
              }}><Trash2 size={17} aria-hidden="true" /></button>
            </div>
            <div className="money-form-pair">
              <label className="inventory-field"><span>Cantidad{item && <span className="admin-optional"> ({(unitNames[item.unit] || item.unit).toLowerCase()})</span>}</span>
                <input name={quantityName} type="text" inputMode="decimal" autoComplete="off" value={line.quantity} onChange={event => updateLine(line.itemId, 'quantity', event.target.value)} placeholder="Ej. 10" {...fieldProps(errors, quantityName)} />
                <FieldError id={`${quantityName}-error`} message={errors[quantityName]} />
              </label>
              <AmountField id={costName} name={costName} label="Costo unitario" value={line.unitCost} onChange={event => updateLine(line.itemId, 'unitCost', event.target.value)} errors={errors} placeholder="Ej. 2.500" />
            </div>
          </div>;
        })}
      </div>}
      {!itemsLoading && !itemsError && items.some(item => item.active) && availableItems.length === 0 && values.lines.length > 0 && <p className="money-form-help">Ya agregaste todos los artículos activos disponibles.</p>}
      <label className="inventory-field"><span>Nota de la reinversión <span className="admin-optional">(opcional)</span></span><input name="note" maxLength={200} value={values.note} onChange={updateNote} placeholder="Ej. Compra al proveedor del centro" /></label>
      <p className="money-form-total" aria-live="polite"><span>Total de la reinversión</span><strong>{Number.isFinite(total) ? money(total) : '—'}</strong></p>
      {failure && <p role="alert" className="product-editor-error">{failure}</p>}
      <button type="submit" className="luxury-btn luxury-btn-primary">{busy ? <><Loader2 size={16} className="animate-spin" aria-hidden="true" />Guardando…</> : 'Guardar reinversión'}</button>
    </fieldset>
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

const kinds = { expense: 'Gasto', reinvestment: 'Reinversión', transfer: 'Envío' };
const signed = entry => `${entry.kind === 'transfer' ? '' : '− '}${money(Math.abs(entry.amount))}`;

/** One line per expense or reinvestment; tapping it opens its details. */
export function Activity({ entries, canDelete, services, onDeleted, empty, categories = [] }) {
  const [open, setOpen] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  const editButton = useRef(null);
  if (!entries.length) return <div className="admin-block-empty"><p>{empty}</p></div>;
  const show = entry => { setOpen(entry); setConfirming(false); setEditing(false); setFailure(''); };
  const close = () => { if (!busy) { setOpen(null); setEditing(false); } };
  const stopEditing = () => {
    setEditing(false);
    requestAnimationFrame(() => editButton.current?.focus());
  };
  const remove = async () => {
    setBusy(true); setFailure('');
    try {
      if (open.kind === 'expense') await services.deleteExpense(open.id); else await services.deleteTransfer(open.id);
      const kind = open.kind;
      setOpen(null);
      onDeleted(kind === 'expense' ? `Gasto borrado. El importe volvió al disponible de ${open.who}.` : 'Envío borrado');
    } catch (problem) { setFailure(problem.message); }
    finally { setBusy(false); }
  };
  const deletable = open && canDelete && open.mine && open.kind !== 'reinvestment';
  const editable = deletable && open.kind === 'expense';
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
        {open.items?.length > 0 && <div className="money-reinvestment-detail">
          <h3>Artículos incluidos</h3>
          <ul>{open.items.map(item => {
            const quantity = Number(item.quantity);
            return <li key={item.id}>
              <span><strong>{item.name}</strong><small>{quantityFormat.format(quantity)} {quantityUnit(quantity, item.unit)} × {money(item.unitCost)}</small></span>
              <strong>{money(item.total)}</strong>
            </li>;
          })}</ul>
        </div>}
        {failure && !editing && <p role="alert" className="product-editor-error">{failure}</p>}
        {editing
          ? <ExpenseEditForm
            key={open.id}
            expense={open.record}
            categories={categories}
            services={services}
            onBusyChange={setBusy}
            onCancel={stopEditing}
            onSaved={() => {
              const who = open.who;
              setOpen(null);
              onDeleted(`Gasto modificado. Disponible actualizado para ${who}.`);
            }}
          />
          : deletable && (confirming
            ? <div className="money-detail-confirm">
              <p>{open.kind === 'expense'
                ? `El importe de ${money(Math.abs(open.amount))} volverá al disponible de ${open.who}. Esta acción no se puede deshacer.`
                : '¿Borrar este envío? El saldo se recalcula y no se puede deshacer.'}</p>
              <div className="money-dialog-actions">
                <button type="button" className="shop-button shop-button-secondary" disabled={busy} onClick={() => setConfirming(false)}>Conservar</button>
                <button type="button" className="shop-button money-danger-button" disabled={busy} onClick={remove}>{busy ? 'Borrando…' : 'Sí, borrar'}</button>
              </div>
            </div>
            : <div className="money-detail-actions">
              {editable && <button ref={editButton} type="button" className="shop-button shop-button-secondary" onClick={() => { setEditing(true); setFailure(''); }}>
                <Pencil size={16} aria-hidden="true" />Modificar gasto
              </button>}
              <button type="button" className="money-detail-delete" onClick={() => setConfirming(true)}><Trash2 size={16} aria-hidden="true" />Borrar {kinds[open.kind].toLowerCase()}</button>
            </div>)}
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
