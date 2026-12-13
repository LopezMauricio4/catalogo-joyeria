import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Prisma } from '@prisma/client';
import { InventoryService } from '../modules/inventory/inventory.service.js';
import { SalesService } from '../modules/sales/sales.service.js';

// Fake transactions record what each delete does, without a database.
const fakeTransact = (tx: any) => (async (operation: any) => operation(tx)) as any;

test('borrar artículo: elimina movimientos, componentes y el artículo', async () => {
  const calls: string[] = [];
  const tx = {
    inventoryItem: { findUnique: async () => ({ id: 'i1', _count: { saleLines: 0 } }), delete: async () => { calls.push('item'); } },
    inventoryMovement: { deleteMany: async () => { calls.push('movements'); } },
    productComponent: { deleteMany: async () => { calls.push('components'); } },
  };
  const service = new InventoryService(undefined, undefined, fakeTransact(tx));
  assert.deepEqual(await service.remove('i1'), { id: 'i1' });
  assert.deepEqual(calls, ['movements', 'components', 'item']);
});

test('borrar artículo: rechaza si está en una venta o no existe', async () => {
  const withSale = new InventoryService(undefined, undefined, fakeTransact({ inventoryItem: { findUnique: async () => ({ id: 'i1', _count: { saleLines: 2 } }) } }));
  await assert.rejects(withSale.remove('i1'), (error: any) => error.status === 409);
  const missing = new InventoryService(undefined, undefined, fakeTransact({ inventoryItem: { findUnique: async () => null } }));
  await assert.rejects(missing.remove('x'), (error: any) => error.status === 404);
});

test('borrar venta: devuelve al inventario lo vendido y elimina la venta', async () => {
  const stock: Record<string, Prisma.Decimal> = { a: new Prisma.Decimal(20), b: new Prisma.Decimal('1.5') };
  const calls: string[] = [];
  const tx = {
    sale: { findUnique: async () => ({ id: 's1', movements: [{ itemId: 'b', quantity: new Prisma.Decimal('-0.5') }, { itemId: 'a', quantity: new Prisma.Decimal(-3) }] }), delete: async () => { calls.push('sale'); } },
    inventoryItem: { findUniqueOrThrow: async ({ where }: any) => ({ id: where.id, stock: stock[where.id] }), update: async ({ where, data }: any) => { stock[where.id] = data.stock; } },
    inventoryMovement: { deleteMany: async () => { calls.push('movements'); } },
    saleLine: { deleteMany: async () => { calls.push('lines'); } },
  };
  await new SalesService(fakeTransact(tx)).remove('s1');
  assert.equal(stock.a.toString(), '23');
  assert.equal(stock.b.toString(), '2');
  assert.deepEqual(calls, ['movements', 'lines', 'sale']);
  await assert.rejects(new SalesService(fakeTransact({ sale: { findUnique: async () => null } })).remove('x'), (error: any) => error.status === 404);
});

test('ajuste: suma o resta existencias sin cambiar el costo ni contar como compra', async () => {
  let stock = new Prisma.Decimal(10);
  const created: any[] = [];
  const updates: any[] = [];
  const tx = {
    inventoryItem: { findUnique: async () => ({ id: 'i1', stock, unitCost: new Prisma.Decimal(500) }), update: async ({ data }: any) => { stock = data.stock; updates.push(data); return data; } },
    inventoryMovement: { create: async ({ data }: any) => { created.push(data); return data; } },
  };
  const service = new InventoryService(undefined, undefined, fakeTransact(tx));
  await service.addMovement('i1', { type: 'ADJUSTMENT', quantity: '4', direction: 'in' });
  assert.equal(stock.toString(), '14');
  await service.addMovement('i1', { type: 'ADJUSTMENT', quantity: '6', direction: 'out' });
  assert.equal(stock.toString(), '8');
  await service.addMovement('i1', { type: 'ADJUSTMENT', quantity: '1' });
  assert.equal(stock.toString(), '7');
  assert.ok(created.every(row => row.type === 'ADJUSTMENT'));
  assert.ok(updates.every(row => row.unitCost.toString() === '500'));
  await assert.rejects(service.addMovement('i1', { type: 'ADJUSTMENT', quantity: '8', direction: 'out' }));
});
