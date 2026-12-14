import test from 'node:test';
import assert from 'node:assert/strict';
import { Prisma } from '@prisma/client';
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
