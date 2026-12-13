import test from 'node:test';
import assert from 'node:assert/strict';
import { FinanceService, parseExpense, parseTransfer, personTotals } from '../modules/finance/finance.service.js';

const key = '123e4567-e89b-12d3-a456-426614174000';

test('el saldo suma ventas y lo recibido, y resta gastos, compras y lo enviado', () => {
  const people = personTotals({
    members: [{ userId: 'k', name: 'Kevin' }, { userId: 'm', name: 'Mauricio' }],
    balances: [{ userId: 'm', name: 'Mauricio', opening: '100000' }],
    sales: [{ createdBy: 'k', createdByName: 'Kevin', total: '4183000' }, { createdBy: 'm', createdByName: 'Mauricio', total: '8500250' }],
    expenses: [{ createdBy: 'k', createdByName: 'Kevin', amount: '318500' }, { createdBy: 'm', createdByName: 'Mauricio', amount: '571000' }],
    purchases: [{ createdBy: 'm', quantity: '10', unitCost: '748490' }, { createdBy: null, quantity: '1', unitCost: '5' }],
    transfers: [{ fromUserId: 'k', fromName: 'Kevin', toUserId: 'm', toName: 'Mauricio', amount: '2257000' }],
  });
  const kevin = people.find(entry => entry.userId === 'k')!;
  const mauricio = people.find(entry => entry.userId === 'm')!;
  assert.equal(kevin.balance.toString(), '1607500');
  assert.equal(mauricio.reinvestments.toString(), '7484900');
  assert.equal(mauricio.balance.toString(), '2801350');
  assert.deepEqual(people.map(entry => entry.name), ['Kevin', 'Mauricio']);
});

test('una persona sin registros en el ciclo aparece con todo en cero', () => {
  const [only] = personTotals({ members: [{ userId: 'k', name: 'Kevin' }], balances: [], sales: [], expenses: [], purchases: [], transfers: [] });
  assert.equal(only.balance.toString(), '0');
});

test('valida gastos y transferencias', () => {
  assert.equal(parseExpense({ requestKey: key, category: 'Transporte', amount: '15000' }).amount.toString(), '15000');
  assert.throws(() => parseExpense({ requestKey: key, category: 'Comida', amount: 1 }), /tipo de gasto/);
  assert.throws(() => parseExpense({ requestKey: key, category: 'Otro', amount: 0 }), /mayor que cero/);
  assert.throws(() => parseExpense({ requestKey: 'x', category: 'Otro', amount: 5 }), /Identificador/);
  assert.throws(() => parseTransfer({ requestKey: key, amount: 5 }), /a quién/);
  assert.equal(parseTransfer({ requestKey: key, toUserId: 'k', amount: '200000.5', note: ' Pago ' }).note, 'Pago');
});

test('saldos iniciales: guarda cada socio y deja fuera las entradas anteriores', async () => {
  const saved: Record<string, string> = {};
  const updates: any[] = [];
  const fake = (over: any = {}) => ({
    financeMember: { upsert: async () => {}, findMany: async () => [], findUnique: async ({ where }: any) => where.userId === 'x' ? null : { userId: where.userId, name: where.userId } },
    financeCycle: { findFirst: async () => ({ id: 'c', number: over.number ?? 1, openedAt: new Date(0), closedAt: null }), update: async ({ data }: any) => { updates.push(data); } },
    cycleBalance: { findMany: async () => [], upsert: async ({ create }: any) => { saved[create.userId] = create.opening.toString(); } },
    sale: { findMany: async () => over.sales ?? [] }, expense: { findMany: async () => [] }, moneyTransfer: { findMany: async () => [] }, inventoryMovement: { findMany: async () => [] },
  });
  const service = (over?: any) => new FinanceService((async (operation: any) => operation(fake(over))) as any);
  const actor = { sub: 'a', name: 'A' };
  await service().setOpening({ balances: [{ userId: 'a', amount: '4400950' }, { userId: 'b', amount: '0' }], restart: true }, actor);
  assert.deepEqual(saved, { a: '4400950', b: '0' });
  assert.equal(updates.length, 1);
  await assert.rejects(service({ number: 2 }).setOpening({ balances: [{ userId: 'a', amount: '1' }] }, actor), (error: any) => error.status === 409);
  await assert.rejects(service({ sales: [{}] }).setOpening({ balances: [{ userId: 'a', amount: '1' }], restart: true }, actor), (error: any) => error.status === 409);
  await assert.rejects(service().setOpening({ balances: [{ userId: 'x', amount: '1' }] }, actor));
  for (const amount of ['', '-5', 'abc', null]) await assert.rejects(service().setOpening({ balances: [{ userId: 'a', amount }] }, actor));
});
