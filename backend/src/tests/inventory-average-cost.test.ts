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
