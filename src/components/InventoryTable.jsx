import { useId, useState, useSyncExternalStore } from 'react';
import { ArrowDown, ArrowUp, ChevronDown } from 'lucide-react';
import ProductImage from './ProductImage';
import Modal from './Modal';
import { inventoryName } from '../utils/inventoryName';
import { formatCop } from '../utils/adminFormat';

const quantity = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 6 });
const unitShort = { par: 'pares', gramo: 'g', metro: 'm', milimetro: 'mm' };
const materialNames = { oro: 'Oro 18k', 'oro laminado': 'Oro laminado' };
const collapsedKey = 'alpez:inventory:collapsed';
const wideQuery = '(min-width: 1024px)';
const subscribeWide = callback => { const query = window.matchMedia(wideQuery); query.addEventListener('change', callback); return () => query.removeEventListener('change', callback); };
const isWide = () => window.matchMedia(wideQuery).matches;
const readCollapsed = () => { try { return new Set(JSON.parse(localStorage.getItem(collapsedKey) || '[]')); } catch { return new Set(); } };

const columns = [
  { key: 'name', label: 'Artículo' },
  { key: 'stock', label: 'Exist.', numeric: true },
  { key: 'price', label: 'Venta', numeric: true },
];
const sorters = {
  name: (a, b) => inventoryName(a).localeCompare(inventoryName(b), 'es', { numeric: true }),
  stock: (a, b) => Number(a.stock) - Number(b.stock),
  price: (a, b) => Number(a.salePrice) - Number(b.salePrice),
  cost: (a, b) => Number(a.unitCost) - Number(b.unitCost),
};

/**
 * Inventory as one table: a small photo per row, grouped by type (each group can fold),
 * sortable by column. Tapping a row opens the article. With showCost a "Costo" column appears
 * (on phones the cost goes under the sale price instead, so names keep their room).
 */
export default function InventoryTable({ items, categories, categoryLabel, onEdit, showCost = false }) {
  const id = useId();
  const [sort, setSort] = useState({ key: 'name', dir: 1 });
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [photo, setPhoto] = useState(null);
  const shown = showCost ? [...columns.slice(0, 2), { key: 'cost', label: 'Costo', numeric: true }, columns[2]] : columns;
  const toggleGroup = key => setCollapsed(current => {
    const next = new Set(current);
    if (next.has(key)) next.delete(key); else next.add(key);
    try { localStorage.setItem(collapsedKey, JSON.stringify([...next])); } catch { /* private mode */ }
    return next;
  });
  // Names A→Z and stock lowest first (what to restock); money columns highest first.
  const sortBy = key => setSort(current => current.key === key ? { key, dir: -current.dir } : { key, dir: ['name', 'stock'].includes(key) ? 1 : -1 });
  const order = (a, b) => sorters[sort.key](a, b) * sort.dir || sorters.name(a, b);
  const known = new Set(categories);
  const groups = [...categories, 'otros'].filter((key, index, list) => list.indexOf(key) === index)
    .map(key => ({ key, rows: items.filter(item => (known.has(item.category) ? item.category : 'otros') === key).sort(order) }))
    .filter(group => group.rows.length);
  // On a computer the list splits into two side-by-side tables of about the same height, keeping its order.
  // A long group (or the only one) is cut in the middle and continues at the top of the second column.
  const wide = useSyncExternalStore(subscribeWide, isWide, () => false);
  const height = group => 1 + (collapsed.has(group.key) ? 0 : group.rows.length);
  const total = groups.reduce((sum, group) => sum + height(group), 0);
  const halves = [[], []];
  let filled = 0;
  for (const group of groups) {
    const left = Math.ceil(total / 2) - filled;
    if (!wide || total < 4 || left <= 0) halves[wide && total >= 4 ? 1 : 0].push(group);
    else if (height(group) <= left) halves[0].push(group);
    else if (left <= 1 || collapsed.has(group.key)) halves[1].push(group);
    else {
      halves[0].push({ ...group, rows: group.rows.slice(0, left - 1), all: group.rows });
      halves[1].push({ ...group, rows: group.rows.slice(left - 1), all: group.rows, continued: true });
    }
    filled += Math.min(height(group), Math.max(left, 0));
  }
  if (!halves[1].length) halves.pop();

  return <>
    <div className={`stock-table-columns${halves.length > 1 ? ' is-split' : ''}`}>{halves.map((half, index) => renderTable(half, index))}</div>
    {/* The thumbnail opens the photo large; it closes with the X, Escape or a tap outside. */}
    <Modal open={Boolean(photo)} onClose={() => setPhoto(null)} title={photo ? inventoryName(photo) : 'Foto del artículo'} className="stock-photo-dialog">
      {photo && <ProductImage src={photo.image} alt={inventoryName(photo)} className="stock-photo-large" sizes="(max-width: 640px) 92vw, 640px" />}
    </Modal>
  </>;

  function renderTable(tableGroups, index) {
  return <table key={index} className={`stock-table${showCost ? ' has-cost' : ''}`}>
    <caption className="sr-only">{index ? 'Inventario, segunda columna.' : 'Inventario agrupado por tipo. Toca un artículo para editarlo.'}</caption>
    <thead><tr>
      <th scope="col" className="stock-table-photo"><span className="sr-only">Foto</span></th>
      {shown.map(column => <th key={column.key} scope="col" className={`${column.numeric ? 'is-numeric' : ''}${column.key === 'cost' ? ' stock-table-cost-col' : ''}`} aria-sort={sort.key === column.key ? (sort.dir > 0 ? 'ascending' : 'descending') : undefined}>
        <button type="button" className={`stock-table-sort${sort.key === column.key ? ' is-active' : ''}`} onClick={() => sortBy(column.key)} aria-label={`Ordenar por ${column.label === 'Exist.' ? 'existencias' : column.label.toLowerCase()}`}>
          {column.label}{showCost && column.key === 'price' && <span className="stock-table-cost-inline" aria-hidden="true"> / Costo</span>}{sort.key === column.key && (sort.dir > 0 ? <ArrowUp size={14} aria-hidden="true" /> : <ArrowDown size={14} aria-hidden="true" />)}
        </button>
      </th>)}
    </tr></thead>
    {tableGroups.map(group => {
      const open = !collapsed.has(group.key);
      const groupId = `${id}-${group.key}${group.continued ? '-2' : ''}`;
      const groupRows = group.all || group.rows;
      const value = groupRows.filter(item => item.active !== false).reduce((sum, item) => sum + Math.round(Number(item.stock) * Number(item.salePrice) * 100), 0);
      return <tbody key={group.key} id={groupId} className={open ? '' : 'is-collapsed'}>
        <tr className="stock-table-group"><th scope="rowgroup" colSpan={shown.length + 1}>
          <button type="button" aria-expanded={open} aria-controls={groupId} onClick={() => toggleGroup(group.key)}>
            <ChevronDown size={18} aria-hidden="true" className="stock-table-chevron" />
            <span className="stock-table-group-name">{categoryLabel(group.key)}{group.continued && <small> (continuación)</small>}</span>
            <span className="stock-table-group-meta">{groupRows.length} · {formatCop(value / 100)}</span>
          </button>
        </th></tr>
        {open && group.rows.map(item => {
          const name = inventoryName(item);
          const empty = Number(item.stock) <= 0;
          const inactive = item.active === false;
          const unit = unitShort[item.unit];
          // The whole row opens the article; the name's button keeps it reachable by keyboard (its click bubbles here).
          return <tr key={item.id} onClick={() => onEdit(item)} className={`stock-table-row${empty ? ' is-empty' : ''}${inactive ? ' is-inactive' : ''}`}>
            <td className="stock-table-photo">{item.image ? <button type="button" className="stock-table-thumb" aria-label={`Ver foto de ${name}`} onClick={event => { event.stopPropagation(); setPhoto(item); }}><ProductImage src={item.image} alt="" sizes="44px" /></button> : <span className="stock-table-thumb"><ProductImage src={item.image} alt="" sizes="44px" /></span>}</td>
            <th scope="row" className="stock-table-name">
              <button type="button" aria-label={`Editar ${name}`}>
                <strong>{name}</strong>
                <span>{materialNames[item.material] || item.material}{inactive ? ' · Inactivo' : empty ? ' · Agotado' : ''}</span>
              </button>
            </th>
            <td className="is-numeric stock-table-stock">{quantity.format(Number(item.stock))}{unit && <small> {unit}</small>}</td>
            {showCost && <td className="is-numeric stock-table-cost stock-table-cost-col">{formatCop(item.unitCost)}</td>}
            <td className="is-numeric stock-table-price">{formatCop(item.salePrice)}{showCost && <small className="stock-table-cost-inline">{formatCop(item.unitCost)}</small>}</td>
          </tr>;
        })}
      </tbody>;
    })}
  </table>;
  }
}
