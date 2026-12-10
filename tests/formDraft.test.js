import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

const store = new Map();
globalThis.sessionStorage = {
  get length() { return store.size; },
  key: index => [...store.keys()][index] ?? null,
  getItem: key => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => { store.set(key, String(value)); },
  removeItem: key => { store.delete(key); },
};
const { clearDrafts, DRAFT_TTL_MS, readDraft, writeDraft } = await import('../src/utils/formDraft.js');

beforeEach(() => store.clear());

test('un borrador guardado se recupera igual', () => {
  writeDraft('product:new:form', { name: 'Anillo', price: '250000' });
  assert.deepEqual(readDraft('product:new:form'), { name: 'Anillo', price: '250000' });
});

test('un borrador viejo vence y se borra', () => {
  writeDraft('sale:form', { customerName: 'Ana' });
  assert.equal(readDraft('sale:form', Date.now() + DRAFT_TTL_MS + 1), null);
  assert.equal(store.size, 0);
});

test('limpiar por prefijo solo borra ese formulario', () => {
  writeDraft('inventory:item:new', { name: 'Balín' });
  writeDraft('inventory:item:a1', { name: 'Topo' });
  writeDraft('expense:form', { amount: '5000' });
  clearDrafts('inventory:item:');
  assert.equal(readDraft('inventory:item:new'), null);
  assert.deepEqual(readDraft('expense:form'), { amount: '5000' });
  clearDrafts();
  assert.equal(store.size, 0);
});
