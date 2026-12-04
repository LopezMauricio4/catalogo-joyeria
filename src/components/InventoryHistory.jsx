import { useEffect, useState } from 'react';
import { fetchInventoryMovements } from '../services/inventoryApi';

const quantity = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 6 });
const units = { unidad: 'unid.', par: 'pares', gramo: 'g', metro: 'm', milimetro: 'mm' };
const types = { PURCHASE: 'Compra / entrada', RETURN: 'Devolución', CONSUMPTION: 'Uso de insumos', ADJUSTMENT: 'Corrección', SALE: 'Venta' };
const dateLabel = value => new Date(value).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });

/** Stock history of one inventory item: what came in, what went out and what was left. */
export default function InventoryHistory({ item, load = fetchInventoryMovements }) {
  const [state, setState] = useState({ loading: true, error: '', movements: [] });
  const [revision, setRevision] = useState(0);
  const unit = units[item.unit] || item.unit;
  // Reloads whenever the stock changes (a movement was just saved).
  useEffect(() => {
    const controller = new AbortController();
    load(item.id, controller.signal)
      .then(movements => { if (!controller.signal.aborted) setState({ loading: false, error: '', movements }); })
      .catch(error => { if (!controller.signal.aborted) setState({ loading: false, error: error.message, movements: [] }); });
    return () => controller.abort();
  }, [item.id, item.stock, revision, load]);
  const retry = () => { setState({ loading: true, error: '', movements: [] }); setRevision(value => value + 1); };

  if (state.loading) return <p role="status" className="inventory-history-status">Cargando historial…</p>;
  if (state.error) return <div role="alert" className="admin-block-error"><p>No se pudo cargar el historial. {state.error}</p><button type="button" className="shop-button shop-button-secondary" onClick={retry}>Reintentar</button></div>;
  if (!state.movements.length) return <p className="inventory-history-status">Este artículo todavía no tiene movimientos.</p>;
  return <ol className="inventory-history" aria-label={`Movimientos de ${item.name}`}>
    {state.movements.map(movement => {
      const incoming = movement.quantity >= 0;
      return <li key={movement.id} className="inventory-history-row">
        <div className="inventory-history-what">
          <strong>{movement.note === 'Stock inicial' ? 'Stock inicial' : types[movement.type] || movement.type}</strong>
          <span>{dateLabel(movement.createdAt)}</span>
          {movement.note && movement.note !== 'Stock inicial' && <p>{movement.note}</p>}
        </div>
        <dl className="inventory-history-figures">
          <div><dt>Cantidad</dt><dd className={incoming ? 'is-in' : 'is-out'}>{incoming ? '+' : '−'}{quantity.format(Math.abs(movement.quantity))} {unit}</dd></div>
          <div><dt>Quedaron</dt><dd>{quantity.format(movement.resultingStock)} {unit}</dd></div>
        </dl>
      </li>;
    })}
  </ol>;
}
