import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Prisma } from '@prisma/client';
import { InventoryService } from '../modules/inventory/inventory.service.js';

function serviceWith(stock: number, unitCost: number) {
  const item = { id: 'a', stock: new Prisma.Decimal(stock), unitCost: new Prisma.Decimal(unitCost) };
  const saved: any = {};
  const db: any = {
    inventoryItem: { findUnique: async () => item, update: async ({ data }: any) => Object.assign(saved, data) },
    inventoryMovement: { create: async ({ data }: any) => { saved.movement = data; return data; } },
  };
  return { saved, service: new InventoryService(db, undefined, (async (operation: any) => operation(db)) as any) };
}

test('una compra a otro precio promedia el costo con las existencias', async () => {
  const { saved, service } = serviceWith(10, 2000);
  await service.addMovement('a', { type: 'PURCHASE', quantity: '30', unitCost: '3000' });
  assert.equal(saved.unitCost.toString(), '2750');
  assert.equal(saved.stock.toString(), '40');
  assert.equal(saved.movement.unitCost.toString(), '3000');
});

test('sin existencias, la compra toma su propio costo', async () => {
  const { saved, service } = serviceWith(0, 2000);
  await service.addMovement('a', { type: 'PURCHASE', quantity: '5', unitCost: '3500' });
  assert.equal(saved.unitCost.toString(), '3500');
});

test('el promedio se redondea a centavos', async () => {
  const { saved, service } = serviceWith(3, 1000);
  await service.addMovement('a', { type: 'PURCHASE', quantity: '1', unitCost: '1001' });
  assert.equal(saved.unitCost.toString(), '1000.25');
});

test('retirar existencias no cambia el costo', async () => {
  const { saved, service } = serviceWith(10, 2000);
  await service.addMovement('a', { type: 'CONSUMPTION', quantity: '4', unitCost: '9999' });
  assert.equal(saved.unitCost.toString(), '2000');
});

test('una reinversión agrupa varios artículos y actualiza sus existencias una sola vez', async () => {
  const items = new Map([
    ['a', { id: 'a', name: 'Balín 4 mm', unit: 'unidad', active: true, stock: new Prisma.Decimal(10), unitCost: new Prisma.Decimal(2000) }],
    ['b', { id: 'b', name: 'Cadena fina', unit: 'metro', active: true, stock: new Prisma.Decimal(0), unitCost: new Prisma.Decimal(1500) }],
  ]);
  const batches = new Map();
  const movements: any[] = [];
  const lines: any[] = [];
  const db: any = {
    inventoryItem: {
      findUnique: async ({ where }: any) => items.get(where.id) ?? null,
      update: async ({ where, data }: any) => Object.assign(items.get(where.id)!, data),
    },
    inventoryMovement: { create: async ({ data }: any) => { movements.push(data); return data; } },
    inventoryPurchaseBatch: {
      findUnique: async ({ where }: any) => {
        const batch = batches.get(where.requestKey);
        return batch ? { ...batch, lines: lines.filter(line => line.batchId === batch.id) } : null;
      },
      create: async ({ data }: any) => {
        const batch = { id: 'batch-1', ...data };
        batches.set(data.requestKey, batch);
        return batch;
      },
    },
    inventoryPurchaseLine: { create: async ({ data }: any) => { const line = { id: `line-${lines.length + 1}`, ...data }; lines.push(line); return line; } },
  };
  const service = new InventoryService(db, undefined, (async (operation: any) => operation(db)) as any);
  const actor = { sub: 'admin-1', name: 'Administradora' };
  const purchase = {
    requestKey: '123e4567-e89b-12d3-a456-426614174000',
    note: 'Compra del proveedor',
    items: [
      { itemId: 'a', quantity: '2.5', unitCost: '2500.50' },
      { itemId: 'b', quantity: '5', unitCost: '1600' },
    ],
  };

  const result = await service.addPurchaseBatch(purchase, actor);
  assert.equal(result.lines.length, 2);
  assert.equal(result.note, 'Compra del proveedor');
  assert.equal(items.get('a')!.stock.toString(), '12.5');
  assert.equal(items.get('a')!.unitCost.toString(), '2100.1');
  assert.equal(items.get('b')!.stock.toString(), '5');
  assert.equal(movements.length, 2);
  assert.ok(movements.every(movement => movement.purchaseBatchId === result.id));
  assert.deepEqual(lines.map(line => [line.itemName, line.position]), [['Balín 4 mm', 0], ['Cadena fina', 1]]);

  await service.addPurchaseBatch(purchase, actor);
  assert.equal(movements.length, 2);
  assert.equal(items.get('a')!.stock.toString(), '12.5');
  await assert.rejects(service.addPurchaseBatch({ ...purchase, note: 'Otro proveedor' }, actor), { status: 409 });
  assert.equal(movements.length, 2);
});

test('una reinversión no admite artículos repetidos', async () => {
  const service = new InventoryService({} as any);
  await assert.rejects(service.addPurchaseBatch({
    requestKey: '123e4567-e89b-12d3-a456-426614174000',
    items: [{ itemId: 'a', quantity: '1', unitCost: '100' }, { itemId: 'a', quantity: '2', unitCost: '100' }],
  }, { sub: 'admin-1', name: 'Administradora' }), /una sola vez/);
});
