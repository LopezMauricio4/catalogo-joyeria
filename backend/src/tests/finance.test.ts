import test from 'node:test';
import assert from 'node:assert/strict';
import { FinanceService, parseExpense, parseOpening, parseTransfer, pendingFor, personTotals } from '../modules/finance/finance.service.js';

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

test('saldo inicial en espera: se guarda una sola vez y pasa al socio cuando entra', async () => {
  const rows: any[] = [{ cycleId: 'c', userId: 'm', name: 'Mauricio lopez', opening: '4400950' }];
  const members: any[] = [{ userId: 'm', name: 'Mauricio lopez' }];
  const db = (number = 1) => ({
    financeMember: { upsert: async ({ create }: any) => { if (!members.some(row => row.userId === create.userId)) members.push(create); }, findMany: async () => members },
    financeCycle: { findFirst: async () => ({ id: 'c', number, openedAt: new Date(0), closedAt: null }) },
    cycleBalance: {
      findMany: async ({ where }: any) => rows.filter(row => !where.userId || row.userId.startsWith(where.userId.startsWith)),
      count: async ({ where }: any) => rows.filter(row => row.userId === where.userId).length,
      create: async ({ data }: any) => { rows.push(data); },
      updateMany: async ({ where, data }: any) => { rows.filter(row => row.userId === where.userId).forEach(row => Object.assign(row, data)); },
    },
  });
  const service = (number?: number) => new FinanceService((async (operation: any) => operation(db(number))) as any);
  const join = (actor: any) => (service() as any).join(actor, db());
  const me = { sub: 'm', name: 'Mauricio lopez' };
  await assert.rejects(service(2).setOpening({ name: 'Kevin', amount: '1592500' }, me), (error: any) => error.status === 409);
  await service().setOpening({ name: 'Kevin', amount: '1592500' }, me);
  assert.equal(rows[1].userId, 'pending:kevin');
  for (const name of ['Kevin', 'KÉVIN', 'Mauricio']) await assert.rejects(service().setOpening({ name, amount: '1' }, me), (error: any) => error.status === 409);
  await join({ sub: 'z', name: 'Otra persona' });
  await join(me);
  assert.equal(rows[1].userId, 'pending:kevin');
  await join({ sub: 'k', name: 'Kevin Alirio' });
  assert.deepEqual([rows[1].userId, rows[1].name, rows[1].opening.toString()], ['k', 'Kevin Alirio', '1592500']);
  await assert.rejects(service().setOpening({ name: 'Kevin', amount: '1' }, me), (error: any) => error.status === 409);
  assert.equal(pendingFor('kevin.almario@correo.test', [{ userId: 'pending:kevin' }])?.userId, 'pending:kevin');
  for (const amount of ['', '0', '-5', 'abc', null]) assert.throws(() => parseOpening({ name: 'Ana', amount }));
});
