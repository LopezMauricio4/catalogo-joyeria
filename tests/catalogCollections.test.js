import assert from 'node:assert/strict';
import { test } from 'node:test';
import { catalogSearchParams, filterProducts, readCollectionFilters, resetCollectionFilters, orderCategoriesByProductCount, categoriesWithProducts, productReference, relatedPieces } from '../src/utils/catalog.js';

const products = [
  { id: 'gold-ring', category: 'anillos', material: 'oro-18k', name: 'Anillo', price: 100 },
  { id: 'laminated-ring', category: 'anillos', material: 'laminado', name: 'Anillo', price: 50 },
  { id: 'laminated-chain', category: 'cadenas', material: 'laminado', name: 'Cadena', price: 60 },
];

test('las categorías con más piezas aparecen primero y el orden responde al material', () => {
  const categories = [{ key:'anillos' }, { key:'cadenas' }, { key:'manillas' }];
  const items = [...products,
    { category:'manillas', material:'oro-18k' },
    { category:'manillas', material:'oro-18k' },
    { category:'manillas', material:'oro-18k' },
  ];
  const keys = material => orderCategoriesByProductCount(categories, items, material).map(category => category.key);
  assert.deepEqual(keys(''), ['manillas', 'anillos', 'cadenas']);
  assert.deepEqual(keys('oro-18k'), ['manillas', 'anillos', 'cadenas']);
  assert.deepEqual(keys('laminado'), ['anillos', 'cadenas', 'manillas']);
  assert.deepEqual(categories.map(category => category.key), ['anillos', 'cadenas', 'manillas']);
});

test('los empates conservan el orden original y las categorías vacías quedan al final', () => {
  const categories = Object.freeze([{ key:'sin-piezas' }, { key:'cadenas' }, { key:'anillos' }]);
  assert.deepEqual(orderCategoriesByProductCount(categories, products, 'laminado').map(category => category.key), ['cadenas', 'anillos', 'sin-piezas']);
  assert.deepEqual(orderCategoriesByProductCount(categories, []), categories);
});
test('el catálogo nunca mezcla materiales: sin uno válido en el enlace abre oro 18k', () => {
  for (const query of ['', 'material=', 'material=otro', 'material=toString']) {
    const filters = readCollectionFilters(new URLSearchParams(query), products);
    assert.equal(filters.material, 'oro-18k');
    assert.deepEqual(filterProducts(products, filters).map(product => product.id), ['gold-ring']);
  }
});
test('una categoría del inicio sin piezas en oro 18k abre en oro laminado', () => {
  const filters = readCollectionFilters(new URLSearchParams('categoria=cadenas'), products);
  assert.equal(filters.material, 'laminado');
  assert.deepEqual(filterProducts(products, filters).map(product => product.id), ['laminated-chain']);
  assert.equal(resetCollectionFilters(new URLSearchParams('categoria=cadenas')).toString(), '');
});
test('la búsqueda abre el material donde hay resultados, prefiriendo oro 18k', () => {
  const chain = readCollectionFilters(catalogSearchParams('Cadena'), products);
  assert.equal(chain.material, 'laminado');
  assert.deepEqual(filterProducts(products, chain).map(product => product.id), ['laminated-chain']);
  const ring = readCollectionFilters(catalogSearchParams('Anillo'), products);
  assert.equal(ring.material, 'oro-18k');
  assert.deepEqual(filterProducts(products, ring).map(product => product.id), ['gold-ring']);
  assert.equal(readCollectionFilters(catalogSearchParams('Cadena')).material, 'oro-18k');
  assert.equal(catalogSearchParams('').toString(), '');
});
test('todas las piezas y limpiar filtros conservan la colección seleccionada', () => {
  const params = new URLSearchParams('material=laminado&categoria=anillos&q=anillo&min=50');
  assert.deepEqual(filterProducts(products, readCollectionFilters(params)).map(product => product.id), ['laminated-ring']);
  params.delete('categoria');
  assert.equal(readCollectionFilters(params).material, 'laminado');
  const reset = resetCollectionFilters(params);
  assert.equal(reset.toString(), 'material=laminado');
  assert.deepEqual(filterProducts(products, readCollectionFilters(reset)).map(product => product.id), ['laminated-ring', 'laminated-chain']);
});

test('los filtros solo muestran categorías con piezas, salvo la seleccionada', () => {
  const categories = [{ key:'anillos' }, { key:'cadenas' }, { key:'pulseras' }];
  const keys = (material, selected) => categoriesWithProducts(categories, products, material, selected).map(category => category.key);
  assert.deepEqual(keys(''), ['anillos', 'cadenas']);
  assert.deepEqual(keys('oro-18k'), ['anillos']);
  assert.deepEqual(keys('oro-18k', 'pulseras'), ['anillos', 'pulseras']);
  assert.deepEqual(categoriesWithProducts(categories, []), []);
});

test('la referencia visible es corta y legible', () => {
  assert.equal(productReference('562856b7-6be8-4ea5-a8be-4bc7d2ab9686'), '562856B7');
  assert.equal(productReference(undefined), '');
});

test('las piezas relacionadas priorizan la misma categoría y excluyen la actual', () => {
  const items = [
    { id: 'a', category: 'manillas', material: 'laminado' },
    { id: 'b', category: 'topos', material: 'laminado' },
    { id: 'c', category: 'manillas', material: 'oro-18k' },
    { id: 'd', category: 'manillas', material: 'laminado' },
    { id: 'e', category: 'anillos', material: 'oro-18k' },
  ];
  assert.deepEqual(relatedPieces(items[0], items).map(item => item.id), ['d', 'c', 'b']);
});
