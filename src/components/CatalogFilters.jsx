import { useCallback, useId, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Funnel, Undo2 } from 'lucide-react';
import BottomSheet from './BottomSheet';
import { categories } from '../data/mockProducts';
import { filterProducts, materialNames, validatePriceRange, categoriesWithProducts, pricePresets, sortOptions } from '../utils/catalog';

const emptyDraft = { material: '', category: '', min: '', max: '', sort: 'featured' };

// A selected option carries a check mark, so its state never depends on colour alone.
const Option = ({ pressed, children, ...props }) => <button type="button" aria-pressed={pressed} {...props}>
  {pressed && <Check size={16} strokeWidth={2.25} aria-hidden="true" />}{children}
</button>;

export default function CatalogFilters({ filters, products, onApply, isLoading, error }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(emptyDraft);
  const [submitted, setSubmitted] = useState(false);
  // After Restablecer, the previous selection stays one tap away until anything else changes.
  const [undoDraft, setUndoDraft] = useState(null);
  const triggerGesture = useRef(null);
  const priceMax = useRef(null);
  const errorId = useId();
  const dialogId = useId();
  const close = useCallback(() => setOpen(false), []);
  const rangeError = validatePriceRange(draft.min, draft.max);
  const orderedCategories = categoriesWithProducts(categories, products, draft.material, draft.category);
  const count = filterProducts(products, { ...draft, search: filters.search }).length;
  const presets = useMemo(() => pricePresets(products), [products]);
  const presetCount = preset => filterProducts(products, { ...draft, min: preset.min, max: preset.max, search: filters.search }).length;
  const categoryCount = key => filterProducts(products, { ...draft, category: key, search: filters.search }).length;
  // The number is keyed so each change replays a short entrance instead of jumping.
  const applyLabel = isLoading ? 'Cargando piezas…' : error ? 'Catálogo no disponible' : rangeError ? 'Ver piezas' : count === 0 ? 'Sin resultados'
    : <>Ver <span key={count} className="filter-count-tick">{count}</span> {count === 1 ? 'pieza' : 'piezas'}</>;
  const isEmptyDraft = Object.keys(emptyDraft).every(key => draft[key] === emptyDraft[key]);
  const blocked = isLoading || Boolean(error) || (!rangeError && count === 0);
  const active = Number(Boolean(filters.material)) + Number(Boolean(filters.category)) + Number(Boolean(filters.min || filters.max));
  const begin = () => { setDraft({ ...emptyDraft, ...filters }); setSubmitted(false); setUndoDraft(null); setOpen(true); };
  const submit = event => {
    event.preventDefault();
    setSubmitted(true);
    if (rangeError) { priceMax.current.focus(); return; }
    onApply({ material: draft.material, categoria: draft.category, min: draft.min, max: draft.max, orden: draft.sort, disponible: '' });
    close();
  };
  const select = (key, value) => { setUndoDraft(null); setDraft(current => ({ ...current, [key]: value })); };

  return <>
    <button type="button" className="catalog-filter-button" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? dialogId : undefined}
      onClick={() => { if (!triggerGesture.current?.opened) begin(); triggerGesture.current = null; }}
      onPointerDown={event => {
        if (event.button !== 0 || !event.isPrimary || !window.matchMedia('(max-width: 767px)').matches) return;
        triggerGesture.current = { id: event.pointerId, y: event.clientY, opened: false };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={event => {
        const gesture = triggerGesture.current;
        if (gesture?.id !== event.pointerId || gesture.opened) return;
        if (gesture.y - event.clientY > 24) { gesture.opened = true; begin(); }
      }}
      onPointerCancel={() => { triggerGesture.current = null; }}>
      <Funnel size={18} aria-hidden="true" />Filtros{active > 0 && <span>({active})</span>}
    </button>
    <BottomSheet id={dialogId} open={open} onClose={close} title="Encuentra tu pieza" className="catalog-filter-sheet">
      <form onSubmit={submit} className="mobile-filter-form" noValidate>
        <div className="filter-sheet-body">
          <fieldset><legend>Material</legend><div className="filter-sheet-options">
            {Object.entries({ '': 'Todos', ...materialNames }).map(([value, label]) => <Option key={value} pressed={draft.material === value} onClick={() => select('material', value)}>{label}</Option>)}
          </div></fieldset>
          <fieldset><legend>Tipo de joya</legend><div className="filter-sheet-options">
            {[{ key: '', label: 'Todas las piezas' }, ...orderedCategories].map(category => {
              const pressed = draft.category === category.key;
              const matches = categoryCount(category.key);
              return <Option key={category.key} pressed={pressed} disabled={!pressed && matches === 0} onClick={() => select('category', category.key)}>{category.label}<span className="filter-option-count">{matches}</span></Option>;
            })}
          </div></fieldset>
          <fieldset><legend>Tu presupuesto · COP</legend>
            {presets.length > 0 && <div className="filter-sheet-options filter-sheet-presets">{presets.map(preset => {
              const pressed = draft.min === preset.min && draft.max === preset.max;
              const matches = presetCount(preset);
              return <Option key={preset.key} pressed={pressed} disabled={!pressed && matches === 0} onClick={() => { setUndoDraft(null); setDraft(current => pressed ? { ...current, min: '', max: '' } : { ...current, min: preset.min, max: preset.max }); }}>{preset.label}<span className="filter-option-count">{matches}</span></Option>;
            })}</div>}
            {presets.length > 0 && <p className="filter-sheet-hint">O escribe tu propio rango</p>}
            <div className="filter-sheet-prices">
            <label>Desde<input type="number" min="0" step="any" inputMode="decimal" placeholder="Sin mínimo" value={draft.min} aria-invalid={Boolean(rangeError) && submitted} aria-describedby={rangeError && submitted ? errorId : undefined} onChange={event => select('min', event.target.value)} /></label>
            <label>Hasta<input ref={priceMax} type="number" min="0" step="any" inputMode="decimal" placeholder="Sin límite" value={draft.max} aria-invalid={Boolean(rangeError) && submitted} aria-describedby={rangeError && submitted ? errorId : undefined} onChange={event => select('max', event.target.value)} /></label>
          </div>{rangeError && submitted && <p id={errorId} role="alert" className="shop-form-error">{rangeError}</p>}</fieldset>
          <fieldset><legend>Ordenar piezas</legend><div className="filter-sheet-options">
            {sortOptions.map(option => <Option key={option.value} pressed={draft.sort === option.value} onClick={() => select('sort', option.value)}>{option.label}</Option>)}
          </div></fieldset>
        </div>
        <footer className="filter-sheet-footer">
          <p role="status" aria-live="polite" className={!error && !rangeError && count > 0 ? 'sr-only' : undefined}>{isLoading ? 'Cargando piezas…' : error ? 'El catálogo no está disponible.' : rangeError ? 'Revisa el rango de precios.' : count === 0 ? 'Ninguna pieza coincide. Prueba otra opción o restablece los filtros.' : `${count} ${count === 1 ? 'pieza coincide' : 'piezas coinciden'} con tu selección.`}</p>
          <div>{undoDraft
            ? <button type="button" className="filter-sheet-reset" onClick={() => { setDraft(undoDraft); setUndoDraft(null); }}><Undo2 size={16} aria-hidden="true" />Deshacer</button>
            : <button type="button" className="filter-sheet-reset" disabled={isEmptyDraft} onClick={() => { setUndoDraft(draft); setDraft(emptyDraft); setSubmitted(false); }}>Restablecer</button>}<button type="submit" className="filter-sheet-apply" disabled={blocked}>{applyLabel}{!blocked && <ArrowRight size={18} aria-hidden="true" />}</button></div>
        </footer>
      </form>
    </BottomSheet>
  </>;
}
