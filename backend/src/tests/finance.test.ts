import test from 'node:test';
import assert from 'node:assert/strict';
import { Prisma } from '@prisma/client';
import { FinanceService, parseExpense, parseExpenseUpdate, parseTransfer, personTotals } from '../modules/finance/finance.service.js';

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

test('una reinversión agrupada descuenta cada artículo incluido una sola vez', () => {
  const [person] = personTotals({
    members: [{ userId: 'm', name: 'Mauricio' }],
    balances: [{ userId: 'm', name: 'Mauricio', opening: '10000' }],
    sales: [],
    expenses: [],
    purchases: [],
    purchaseBatches: [{
      createdBy: 'm',
      createdByName: 'Mauricio',
      lines: [{ quantity: '2', unitCost: '1250' }, { quantity: '3', unitCost: '500' }],
    }],
    transfers: [],
  });
  assert.equal(person.reinvestments.toString(), '4000');
  assert.equal(person.balance.toString(), '6000');
});

test('valida gastos y transferencias', () => {
  assert.equal(parseExpense({ requestKey: key, category: 'Transporte', amount: '15000' }).amount.toString(), '15000');
  assert.equal(parseExpenseUpdate({ category: 'Envíos', description: 'Sobre', amount: '15000' }).amount.toString(), '15000');
  assert.throws(() => parseExpense({ requestKey: key, category: 'Comida', amount: 1 }), /tipo de gasto/);
  assert.throws(() => parseExpense({ requestKey: key, category: 'Otro', amount: 0 }), /mayor que cero/);
  assert.throws(() => parseExpense({ requestKey: 'x', category: 'Otro', amount: 5 }), /Identificador/);
  assert.throws(() => parseTransfer({ requestKey: key, amount: 5 }), /a quién/);
  assert.equal(parseTransfer({ requestKey: key, toUserId: 'k', amount: '200000.5', note: ' Pago ' }).note, 'Pago');
});

test('editar un gasto conserva al autor y actualiza el saldo de esa persona', async () => {
  const original = {
    id: 'expense-1',
    cycleId: 'cycle-1',
    createdBy: 'mauro',
    createdByName: 'Mauro',
    category: 'Transporte',
    description: 'Taxi',
    amount: new Prisma.Decimal('15000'),
    cycle: { closedAt: null },
  };
  let updatedData: Record<string, unknown> | undefined;
  const db = {
    expense: {
      findUnique: async () => original,
      update: async ({ data }: { data: Record<string, unknown> }) => {
        updatedData = data;
        return { ...original, ...data };
      },
    },
  };
  const service = new FinanceService(operation => operation(db as unknown as Prisma.TransactionClient));
  const updated = await service.updateExpense('expense-1', { category: 'Envíos', description: 'Paquete', amount: '8000' }, { sub: 'mauro', name: 'Mauro' });

  assert.deepEqual(Object.keys(updatedData!).sort(), ['amount', 'category', 'description']);
  assert.equal(updated.createdBy, 'mauro');
  assert.equal(updated.createdByName, 'Mauro');
  assert.equal(updated.amount.toString(), '8000');
  const [mauro] = personTotals({
    members: [{ userId: 'mauro', name: 'Mauro' }],
    balances: [{ userId: 'mauro', name: 'Mauro', opening: '100000' }],
    sales: [],
    expenses: [{ createdBy: updated.createdBy, createdByName: updated.createdByName, amount: updated.amount }],
    purchases: [],
    transfers: [],
  });
  assert.equal(mauro.balance.toString(), '92000');
});

test('editar un gasto impide modificar registros ajenos, inexistentes o de ciclos cerrados', async () => {
  const input = { category: 'Transporte', description: 'Taxi', amount: '8000' };
  const serviceFor = (expense: unknown) => {
    let updated = false;
    const db = {
      expense: {
        findUnique: async () => expense,
        update: async () => { updated = true; },
      },
    };
    return {
      service: new FinanceService(operation => operation(db as unknown as Prisma.TransactionClient)),
      wasUpdated: () => updated,
    };
  };
  const expense = { createdBy: 'mauro', cycle: { closedAt: null } };

  const foreign = serviceFor(expense);
  await assert.rejects(foreign.service.updateExpense('expense-1', input, { sub: 'otro', name: 'Otro' }), { status: 403 });
  assert.equal(foreign.wasUpdated(), false);

  const closed = serviceFor({ ...expense, cycle: { closedAt: new Date() } });
  await assert.rejects(closed.service.updateExpense('expense-1', input, { sub: 'mauro', name: 'Mauro' }), { status: 409 });
  assert.equal(closed.wasUpdated(), false);

  const missing = serviceFor(null);
  await assert.rejects(missing.service.updateExpense('missing', input, { sub: 'mauro', name: 'Mauro' }), { status: 404 });
  assert.equal(missing.wasUpdated(), false);
});

test('borrar un gasto devuelve el importe al saldo disponible de quien lo registró', async () => {
  const expense = {
    id: 'expense-1',
    createdBy: 'mauro',
    createdByName: 'Mauro',
    amount: new Prisma.Decimal('25000'),
    cycle: { closedAt: null },
  };
  const expenses = [{ createdBy: expense.createdBy, createdByName: expense.createdByName, amount: expense.amount }];
  const db = {
    expense: {
      findUnique: async () => expense,
      delete: async () => { expenses.splice(0, 1); },
    },
  };
  const service = new FinanceService(operation => operation(db as unknown as Prisma.TransactionClient));
  const totals = () => personTotals({
    members: [{ userId: 'mauro', name: 'Mauro' }, { userId: 'lina', name: 'Lina' }],
    balances: [{ userId: 'mauro', name: 'Mauro', opening: '100000' }, { userId: 'lina', name: 'Lina', opening: '50000' }],
    sales: [],
    expenses,
    purchases: [],
    transfers: [],
  });
  assert.equal(totals().find(person => person.userId === 'mauro')!.balance.toString(), '75000');
  await service.removeExpense('expense-1', { sub: 'mauro', name: 'Mauro' });
  assert.equal(totals().find(person => person.userId === 'mauro')!.balance.toString(), '100000');
  assert.equal(totals().find(person => person.userId === 'lina')!.balance.toString(), '50000');
});

test('entrar a Finanzas registra el UUID de la sesión sin consultar ni reclamar saldos pendientes', async () => {
  const member = { userId: key, name: 'Kevin' };
  const db = {
    financeMember: { upsert: async (args: unknown) => {
      assert.deepEqual(args, { where: { userId: key }, create: member, update: { name: member.name } });
    } },
  };
  await (new FinanceService() as any).join({ sub: key, name: 'Kevin', email: 'kevin@ejemplo.test' }, db);
});

test('vincular reidentifica el saldo por UUID, conserva centavos y consolida una cuenta con saldo previo', async () => {
  const pendingUserId = 'pending:socio';
  const balances = [
    { cycleId: 'cerrado', userId: pendingUserId, name: 'Socio', opening: new Prisma.Decimal('100.25'), closing: new Prisma.Decimal('100.25') },
    { cycleId: 'cerrado', userId: key, name: 'Socio', opening: new Prisma.Decimal('0.50'), closing: new Prisma.Decimal('20.50') },
    { cycleId: 'actual', userId: pendingUserId, name: 'Socio', opening: new Prisma.Decimal('100.25'), closing: null },
  ];
  const db = {
    $queryRaw: async (_sql: TemplateStringsArray, email: string) => {
      assert.equal(email, 'socio@ejemplo.test');
      return [{ userId: key }];
    },
    cycleBalance: {
      findMany: async ({ where }: { where: { userId: string } }) => balances.filter(row => row.userId === where.userId),
      update: async ({ where, data }: { where: Prisma.CycleBalanceWhereUniqueInput; data: Partial<typeof balances[number]> }) => {
        const id = where.cycleId_userId!;
        const row = balances.find(row => row.cycleId === id.cycleId && row.userId === id.userId);
        assert.ok(row);
        Object.assign(row, data);
      },
      delete: async ({ where }: { where: Prisma.CycleBalanceWhereUniqueInput }) => {
        const id = where.cycleId_userId!;
        const index = balances.findIndex(row => row.cycleId === id.cycleId && row.userId === id.userId);
        assert.notEqual(index, -1);
        balances.splice(index, 1);
      },
    },
    financeMember: { upsert: async () => {} },
  };
  const service = new FinanceService(operation => operation(db as unknown as Prisma.TransactionClient));
  const actor = { sub: 'test-admin', name: 'Prueba' };
  const payload = { pendingUserId, email: ' Socio@ejemplo.test ' };
  assert.deepEqual(await service.linkPendingBalance(payload, actor), { userId: key, cycles: 2 });
  assert.deepEqual(balances.map(row => [row.cycleId, row.userId, row.opening.toFixed(2), row.closing?.toFixed(2) ?? null]), [
    ['cerrado', key, '100.75', '120.75'], ['actual', key, '100.25', null],
  ]);
  await assert.rejects(service.linkPendingBalance(payload, actor), { status: 409 });
  assert.equal(balances.length, 2);
});

test('vincular rechaza saldos ajenos al flujo y correos sin una cuenta válida única', async () => {
  const actor = { sub: 'test-admin', name: 'Prueba' };
  const pendingUserId = 'pending:socio';
  const payload = { pendingUserId, email: 'socio@ejemplo.test' };
  for (const accounts of [[], [{ userId: key }, { userId: 'otra-cuenta' }]]) {
    const db = { cycleBalance: { findMany: async () => [{ userId: pendingUserId }] }, $queryRaw: async () => accounts };
    const service = new FinanceService(operation => operation(db as unknown as Prisma.TransactionClient));
    await assert.rejects(service.linkPendingBalance(payload, actor), { status: 422 });
  }
  const noTransaction = new FinanceService(async () => { throw new Error('La transacción no debe iniciarse'); });
  await assert.rejects(noTransaction.linkPendingBalance({ ...payload, email: 'socio' }, actor), { status: 400 });
  await assert.rejects(noTransaction.linkPendingBalance({ ...payload, pendingUserId: key }, actor), { status: 400 });
});
