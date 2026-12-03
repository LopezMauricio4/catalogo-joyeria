import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pricePresets, filterProducts } from '../src/utils/catalog.js';

const priced = prices => prices.map((price, index) => ({ id: String(index), price, material: 'oro-18k', category: 'anillos' }));

test('los rangos de precio se cortan en los tercios del catálogo, redondeados', () => {
  const presets = pricePresets(priced([15000, 70000, 90000, 93400, 120000, 270000, 287000, 420000, 480000]));
  assert.deepEqual(presets.map(({ min, max }) => [min, max]), [['', '92999'], ['93000', '289999'], ['290000', '']]);
  assert.match(presets[0].label, /^Menos de \$\s?93\.000$/);
  assert.match(presets[2].label, /^Desde \$\s?290\.000$/);
});

test('cada pieza cae en un solo rango y ningún rango queda vacío', () => {
  const products = priced([15000, 70000, 90000, 93000, 93400, 120000, 270000, 287000, 290000, 420000, 480000]);
  const counts = pricePresets(products).map(preset => filterProducts(products, { min: preset.min, max: preset.max }).length);
  assert.ok(counts.every(count => count > 0), String(counts));
  assert.equal(counts.reduce((sum, count) => sum + count, 0), products.length);
});

test('sin suficientes precios distintos no se ofrecen rangos', () => {
  assert.deepEqual(pricePresets(priced([50000, 0, 70000])), []);
  assert.deepEqual(pricePresets(priced([90000, 90000, 90000, 90000])), []);
  assert.deepEqual(pricePresets([]), []);
});
