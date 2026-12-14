import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatCop, plural } from '../src/utils/adminFormat.js';

const clean = value => value.replace(/\s/g, ' ');
test('los pesos se muestran sin decimales salvo que existan', () => {
  assert.equal(clean(formatCop(1250)), '$ 1.250');
  assert.equal(clean(formatCop(125000.25)), '$ 125.000,25');
  assert.equal(clean(formatCop(0)), '$ 0');
  assert.equal(clean(formatCop(180000.5)), '$ 180.000,50');
});
test('el plural concuerda con la cantidad', () => {
  assert.equal(plural(1, 'producto', 'productos'), '1 producto');
  assert.equal(plural(0, 'producto', 'productos'), '0 productos');
});
