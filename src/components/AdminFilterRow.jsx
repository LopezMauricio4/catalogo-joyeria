import { useRef, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';

/**
 * The admin filter row: a small magnifier that opens the search, then compact dropdowns,
 * all on one line. Each filter is { label, value, onChange, options: [[value, text]], weight }.
 */
export default function AdminFilterRow({ search, onSearch, searchLabel, placeholder, filters }) {
  const [open, setOpen] = useState(Boolean(search));
  const button = useRef(null);
  const close = () => { onSearch(''); setOpen(false); requestAnimationFrame(() => button.current?.focus()); };
  // Mobile column widths: a filter with a longer usual value can ask for more room.
  const columns = filters.map(filter => `minmax(0,${filter.weight || 1}fr)`).join(' ');

  return <div className={`admin-filter-row${open ? ' is-searching' : ''}`} style={{ '--filter-cols': columns, '--filter-count': filters.length }}>
    {open ? <div className="admin-filter-search">
      <Search size={16} aria-hidden="true" />
      <input type="search" aria-label={searchLabel} value={search} onChange={event => onSearch(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') close(); }} placeholder={placeholder} autoFocus />
      <button type="button" aria-label="Cerrar búsqueda" onClick={close}><X size={18} aria-hidden="true" /></button>
    </div> : <button ref={button} type="button" className="admin-filter-icon" aria-label={searchLabel} onClick={() => setOpen(true)}><Search size={18} aria-hidden="true" /></button>}
    {filters.map(filter => <label key={filter.label} className="admin-filter-select">
      <span className="sr-only">{filter.label}</span>
      <select value={filter.value} onChange={event => filter.onChange(event.target.value)}>{filter.options.map(([value, text]) => <option key={value || 'all'} value={value}>{text}</option>)}</select>
      <ChevronDown size={14} aria-hidden="true" />
    </label>)}
  </div>;
}
