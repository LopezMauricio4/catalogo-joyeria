import ProductImage from './ProductImage';
import { inventoryName } from '../utils/inventoryName';
import { formatCop } from '../utils/adminFormat';

const quantity = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 6 });
const unitNames = { unidad: 'und.', par: 'pares', gramo: 'g', metro: 'm', milimetro: 'mm' };
// Only states that need attention get a badge on the photo.
const statuses = { inactive: 'Inactivo', empty: 'Agotado' };

/** Inventory item as a catalog tile: photo first, then name, stock and sale price (and the unit cost too while costs are shown). Tapping opens the editor. */
export default function InventoryCard({ item, onEdit, showCost = false }) {
  const status = item.active === false ? 'inactive' : Number(item.stock) <= 0 ? 'empty' : 'available';
  const name = inventoryName(item);
  const edit = () => onEdit(item);

  return <li className={`inventory-tile is-${status}`}>
    <button type="button" className="inventory-tile-photo" tabIndex={-1} aria-hidden="true" onClick={edit}>
      <ProductImage src={item.image} alt="" sizes="(max-width: 640px) 33vw, 200px" />
      {statuses[status] && <span className={`inventory-tile-badge is-${status}`}>{statuses[status]}</span>}
    </button>
    <button type="button" className="inventory-tile-name" onClick={edit} aria-label={`Editar ${name}`}>{name}</button>
    <p className="inventory-tile-stock"><strong>{quantity.format(Number(item.stock))}</strong> {unitNames[item.unit] || item.unit}</p>
    {showCost ? <dl className="inventory-tile-prices">
      <div><dt>Venta</dt><dd>{formatCop(item.salePrice)}</dd></div>
      <div className="is-cost"><dt>Costo</dt><dd>{formatCop(item.unitCost)}</dd></div>
    </dl> : <p className="inventory-tile-price">{formatCop(item.salePrice)}</p>}
  </li>;
}
