import { forwardRef, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import ProductImage from './ProductImage';
import { inventoryName } from '../utils/inventoryName';
import { normalizeText } from '../utils/catalog';

const materialNames = { oro: 'Oro', 'oro laminado': 'Laminado' };
const quantity = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 6 });
const words = value => normalizeText(value).split(/\s+/).filter(Boolean);
// Every typed word must appear in the name, material, category, size or SKU: "balin 5 lam" finds it.
const haystack = item => normalizeText([inventoryName(item), item.material, item.category, item.size, item.sku].filter(Boolean).join(' '));

/**
 * Inventory search for the sale form (an ARIA combobox): typing filters the active items,
 * arrow keys move, Enter picks. The chosen item's name stays in the field.
 */
const ArticleSearch = forwardRef(function ArticleSearch({ id, items, value, onChange, invalid, describedBy, limit = 8, allowEmpty = false }, ref) {
  const listId = useId();
  const selected = items.find(item => item.id === value);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const text = selected ? inventoryName(selected) : query;

  const matches = useMemo(() => {
    const terms = words(query);
    const found = items.filter(item => item.active && terms.every(term => haystack(item).includes(term)));
    // "oro" also appears in "oro laminado": an exact material match goes first, then items with stock, then by name.
    const exactMaterial = item => terms.length > 0 && normalizeText(item.material || '') === terms.join(' ');
    return found.sort((a, b) => exactMaterial(b) - exactMaterial(a) || (Number(b.stock) > 0) - (Number(a.stock) > 0) || inventoryName(a).localeCompare(inventoryName(b), 'es'));
  }, [items, query]);
  const shown = matches.slice(0, limit);

  // On phones the field can lose focus (and the list close) before the tap's click arrives,
  // so a tap is recognised on pointerup; a finger that moves is scrolling the list, not choosing.
  const tap = useRef(null);
  const closeTimer = useRef(0);
  useEffect(() => () => clearTimeout(closeTimer.current), []);
  const blur = () => { clearTimeout(closeTimer.current); closeTimer.current = setTimeout(() => { if (!tap.current) setOpen(false); }, 250); };
  const choose = item => {
    if (!item || (!allowEmpty && Number(item.stock) <= 0)) return;
    clearTimeout(closeTimer.current); onChange(item.id); setQuery(''); setOpen(false);
  };
  // Opens on a tap or on typing, never on focus alone: after Agregar the field gets focus back
  // without covering the lines just added. On phones the field moves up so the list fits above the keyboard.
  const reveal = event => {
    clearTimeout(closeTimer.current); setOpen(true);
    if (!window.matchMedia('(max-width: 767px)').matches) return;
    const field = event.currentTarget;
    setTimeout(() => field.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }), 250);
  };
  const type = next => { setQuery(next); setActive(0); setOpen(true); if (value) onChange(''); };
  const clear = () => { type(''); if (ref && typeof ref !== 'function') ref.current?.focus(); };
  const keyDown = event => {
    if (event.key === 'ArrowDown') { event.preventDefault(); setOpen(true); setActive(index => Math.min(index + 1, shown.length - 1)); }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setActive(index => Math.max(index - 1, 0)); }
    else if (event.key === 'Enter' && open && shown.length) { event.preventDefault(); choose(shown[active]); }
    else if (event.key === 'Escape' && open) { event.preventDefault(); setOpen(false); }
  };
  const expanded = open && !selected;

  return <div className="article-search">
    <div className={`article-search-field${selected ? ' has-value' : ''}`}>
      <Search size={16} aria-hidden="true" />
      <input ref={ref} id={id} name="article" type="text" role="combobox" autoComplete="off" spellCheck={false} placeholder="Escribe para buscar: balín 5 mm…"
        aria-expanded={expanded} aria-controls={listId} aria-autocomplete="list" aria-activedescendant={expanded && shown[active] ? `${listId}-${shown[active].id}` : undefined}
        aria-invalid={invalid || undefined} aria-describedby={describedBy}
        value={text} onChange={event => type(event.target.value)} onClick={reveal} onBlur={blur} onKeyDown={keyDown} />
      {text && <button type="button" className="article-search-clear" aria-label="Borrar artículo" onPointerDown={event => event.preventDefault()} onClick={clear}><X size={16} aria-hidden="true" /></button>}
    </div>
    {expanded && <ul id={listId} role="listbox" aria-label="Artículos del inventario" className="article-search-list">
      {shown.length ? shown.map((item, index) => {
        const empty = Number(item.stock) <= 0;
        const blocked = empty && !allowEmpty;
        return <li key={item.id} id={`${listId}-${item.id}`} role="option" aria-selected={index === active} aria-disabled={blocked || undefined}
          className={`${index === active ? 'is-active' : ''}${blocked ? ' is-empty' : ''}`}
          onPointerDown={event => { event.preventDefault(); tap.current = { id: item.id, x: event.clientX, y: event.clientY }; }}
          onPointerUp={event => { const start = tap.current; tap.current = null; if (start?.id === item.id && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 10) { event.preventDefault(); choose(item); } }}
          onPointerCancel={() => { tap.current = null; }} onPointerEnter={() => setActive(index)} onClick={() => choose(item)}>
          <span className="article-search-photo" aria-hidden="true"><ProductImage src={item.image} alt="" sizes="40px" /></span>
          <span className="article-search-name">{inventoryName(item)}<small>{materialNames[item.material] || item.material}</small></span>
          <span className="article-search-stock">{empty ? 'Agotado' : <><strong>{quantity.format(Number(item.stock))}</strong> disp.</>}</span>
        </li>;
      }) : <li className="article-search-none" role="presentation">Ningún artículo coincide con «{query}».</li>}
      {matches.length > shown.length && <li className="article-search-more" role="presentation">{matches.length - shown.length} más: escribe más para afinar.</li>}
    </ul>}
  </div>;
});

export default ArticleSearch;
