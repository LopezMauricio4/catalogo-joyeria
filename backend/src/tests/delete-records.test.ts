import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { InventoryService } from '../modules/inventory/inventory.service.js';
import { SalesService } from '../modules/sales/sales.service.js';

// Fake transactions record what each delete does, without a database.
const fakeTransact = (tx: any) => (async (operation: any) => operation(tx)) as any;
after(async () => { await prisma.$disconnect(); });

test('borrar artículo: elimina movimientos, componentes y el artículo', async () => {
  const calls: string[] = [];
  const tx = {
    inventoryItem: { findUnique: async () => ({ id: 'i1', _count: { saleLines: 0 } }), delete: async () => { calls.push('item'); } },
    $queryRaw: async () => [],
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

test('borrar artículo: informa el ciclo cerrado y conserva los registros de la compra', async () => {
  const service = new InventoryService(undefined, undefined, fakeTransact({
    inventoryItem: { findUnique: async () => ({ id: 'i1', _count: { saleLines: 0 } }) },
    $queryRaw: async () => [{ number: 2 }],
  }));
  await assert.rejects(service.remove('i1'), { status: 409, message: /compras en el ciclo financiero cerrado 2/ });
});

test('borrar venta: devuelve al inventario lo vendido y elimina la venta', async () => {
  const stock: Record<string, Prisma.Decimal> = { a: new Prisma.Decimal(20), b: new Prisma.Decimal('1.5') };
  const calls: string[] = [];
  const tx = {
    sale: { findUnique: async () => ({ id: 's1', createdAt: new Date('2026-12-13T12:00:00Z'), movements: [{ itemId: 'b', quantity: new Prisma.Decimal('-0.5') }, { itemId: 'a', quantity: new Prisma.Decimal(-3) }] }), delete: async () => { calls.push('sale'); } },
    financeCycle: { findFirst: async () => null },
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

test('borrar venta: informa el ciclo cerrado antes de devolver existencias', async () => {
  const createdAt = new Date('2026-12-13T11:00:00Z');
  const service = new SalesService(fakeTransact({
    sale: { findUnique: async () => ({ id: 's1', createdAt, movements: [{ itemId: 'i1', quantity: new Prisma.Decimal(-1) }] }) },
    financeCycle: { findFirst: async ({ where }: { where: Prisma.FinanceCycleWhereInput }) => {
      assert.deepEqual(where, { openedAt: { lte: createdAt }, closedAt: { gt: createdAt } });
      return { number: 2 };
    } },
  }));
  await assert.rejects(service.remove('s1'), { status: 409, message: /venta porque pertenece al ciclo financiero cerrado 2/ });
});

test('base real: eliminar respeta el intervalo del ciclo cerrado por fecha de registro', { skip: process.env.RUN_DATABASE_TESTS !== '1' }, async () => {
  const rollback = new Error('rollback');
  await assert.rejects(prisma.$transaction(async tx => {
    const first = await tx.financeCycle.findFirst({ orderBy: { openedAt: 'asc' } });
    const last = await tx.financeCycle.findFirst({ orderBy: { number: 'desc' } });
    const closedAt = new Date((first?.openedAt.getTime() ?? Date.UTC(2001, 0, 2)) - 1000);
    const openedAt = new Date(closedAt.getTime() - 86400_000);
    await tx.financeCycle.create({ data: { number: (last?.number ?? 0) + 1, openedAt, closedAt } });

    const createSale = (createdAt: Date, occurredAt: Date) => tx.sale.create({ data: {
      requestKey: randomUUID(), requestHash: 'test', customerName: 'Cliente de prueba', customerPhone: '3000000000',
      createdAt, occurredAt, createdBy: 'test-admin', createdByName: 'Prueba', total: 100, totalCost: 50,
    } });
    const closedSale = await createSale(openedAt, new Date(openedAt.getTime() - 1));
    const laterSale = await createSale(closedAt, openedAt);
    const createItem = (type: 'PURCHASE' | 'ADJUSTMENT') => tx.inventoryItem.create({ data: {
      sku: randomUUID(), name: 'Insumo de prueba', category: 'otros', stock: 2,
      movements: { create: [
        { type, createdAt: openedAt, quantity: 1, previousStock: 0, resultingStock: 1 },
        { type: 'PURCHASE', createdAt: closedAt, quantity: 1, previousStock: 1, resultingStock: 2 },
      ] },
    } });
    const closedPurchaseItem = await createItem('PURCHASE');
    const laterPurchaseItem = await createItem('ADJUSTMENT');
    const transact: typeof import('../lib/transactions.js').stockTransaction = operation => operation(tx);
    const sales = new SalesService(transact);
    const inventory = new InventoryService(tx, undefined, transact);

    await assert.rejects(sales.remove(closedSale.id), { status: 409 });
    await assert.rejects(inventory.remove(closedPurchaseItem.id), { status: 409 });
    assert.ok(await tx.sale.findUnique({ where: { id: closedSale.id } }));
    assert.equal(await tx.inventoryMovement.count({ where: { itemId: closedPurchaseItem.id } }), 2);

    await sales.remove(laterSale.id);
    await inventory.remove(laterPurchaseItem.id);
    assert.equal(await tx.sale.findUnique({ where: { id: laterSale.id } }), null);
    assert.equal(await tx.inventoryItem.findUnique({ where: { id: laterPurchaseItem.id } }), null);
    throw rollback;
  }), error => error === rollback);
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
