import test from 'node:test';
import assert from 'node:assert/strict';
import { parseExpense, parseTransfer, personTotals } from '../modules/finance/finance.service.js';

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
