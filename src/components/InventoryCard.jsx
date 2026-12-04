import ProductImage from './ProductImage';
import { inventoryName } from '../utils/inventoryName';
import { formatCop } from '../utils/adminFormat';

const quantity = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 6 });
const unitNames = { unidad: 'und.', par: 'pares', gramo: 'g', metro: 'm', milimetro: 'mm' };
// Only states that need attention get a badge on the photo.
const statuses = { inactive: 'Inactivo', empty: 'Agotado', low: 'Stock bajo' };

/** Inventory item as a catalog tile: photo first, then name, stock and sale price. Tapping opens the editor. */
export default function InventoryCard({ item, onEdit }) {
  const status = item.active === false ? 'inactive' : Number(item.stock) <= 0 ? 'empty' : Number(item.stock) <= Number(item.minStock) ? 'low' : 'available';
  const name = inventoryName(item);
  const edit = () => onEdit(item);

  return <li className={`inventory-tile is-${status}`}>
    <button type="button" className="inventory-tile-photo" tabIndex={-1} aria-hidden="true" onClick={edit}>
      <ProductImage src={item.image} alt="" sizes="(max-width: 640px) 33vw, 200px" />
      {statuses[status] && <span className={`inventory-tile-badge is-${status}`}>{statuses[status]}</span>}
    </button>
    <button type="button" className="inventory-tile-name" onClick={edit} aria-label={`Editar ${name}`}>{name}</button>
    <p className="inventory-tile-stock"><strong>{quantity.format(Number(item.stock))}</strong> {unitNames[item.unit] || item.unit}</p>
    <p className="inventory-tile-price">{formatCop(item.salePrice)}</p>
  </li>;
}
