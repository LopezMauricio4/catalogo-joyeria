import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ProductService } from '../modules/products/product.service.js';
import { createRequireAuth, requireAdmin } from '../middleware/auth.middleware.js';
import { prisma } from '../lib/prisma.js';

const payload = { name: 'Prueba', price: 150, material: 'oro-18k', category: 'anillos', stock: 2, image: 'https://example.com/test.jpg' };

test('catálogo crea productos sin insumos y no consulta ni expone inventario', async () => {
  let query: any;
  const service = new ProductService({ product: {
    create: async (args: any) => { query = args; return { id: 'new', stock: 0, ...args.data }; },
    findMany: async (args: any) => { query = args; return [{ id: 'old', stock: 0, components: [{ item: { unitCost: 100 } }], inventoryConfigured: true }]; },
  } } as any);
  const created = await service.crearProducto({ name: 'Joya', price: 100, material: 'laminado', category: 'manillas', image: payload.image });
  assert.equal(created.id, 'new');
  assert.equal('components' in query.data, false);
  assert.equal('stock' in created, false);
  const [listed] = await service.obtenerProductos();
  assert.equal(query.include, undefined);
  for (const field of ['stock', 'components', 'inventoryConfigured']) assert.equal(field in listed, false);
});

test('validación rechaza precio inválido y material desconocido antes de escribir', async () => {
  const service = new ProductService({ product: {} } as any);
  for (const change of [{ price: 'NaN' }, { material: 'otro' }, { image: 'javascript:alert(1)' }]) {
    await assert.rejects(service.crearProducto({ ...payload, ...change }));
  }
});

test('editar usa update, mantiene el ID y conserva todas las imágenes', async () => {
  const existing = { ...payload, visible: false, id: 'same-id', images: [payload.image, 'https://example.com/second.jpg'] };
  let updated: any;
  const service = new ProductService({ product: {
    findUnique: async () => existing,
    update: async (args: any) => { updated = args; return { ...existing, ...args.data }; },
  } } as any);
  const result = await service.actualizarProducto('same-id', { ...payload, name: 'Editado', stock: 0, featured: true });
  assert.equal(updated.where.id, 'same-id');
  assert.equal(result.name, 'Editado');
  assert.equal('stock' in result, false);
  assert.equal(result.featured, true);
  assert.equal(result.visible, false);
  assert.deepEqual(result.images, existing.images);
});

test('borrar o editar un producto inexistente devuelve 404', async () => {
  const service = new ProductService({ product: {
    findUnique: async () => null,
    delete: async () => { throw Object.assign(new Error(), { code: 'P2025' }); },
  } } as any);
  await assert.rejects(service.actualizarProducto('missing', payload), { status: 404 });
  await assert.rejects(service.eliminarProducto('missing'), { status: 404 });
});

test('permisos: sin token y token inválido 401; cliente y rol falsificado 403; admin autorizado', async () => {
  for (const scenario of [
    { token: '', user: null, expected: 401 },
    { token: 'invalid', user: null, expected: 401 },
    { token: 'client', user: { id: '1', app_metadata: {}, user_metadata: { role: 'admin' } }, expected: 403 },
    { token: 'admin', user: { id: '2', app_metadata: { role: 'admin' } }, expected: 200 },
  ]) {
    let status = 200;
    const req: any = { headers: { authorization: scenario.token ? `Bearer ${scenario.token}` : undefined } };
    const res: any = { status: (value: number) => { status = value; return res; }, json: () => res };
    const guard = createRequireAuth((() => ({ auth: { getUser: async () => ({ data: { user: scenario.user }, error: null }) } })) as any);
    await guard(req, res, (error?: any) => { if (error) throw error; requireAdmin(req, res, () => {}); });
    assert.equal(status, scenario.expected);
  }
});

test('base real: crear, leer, editar y eliminar dentro de una transacción revertida', { skip: process.env.RUN_DATABASE_TESTS !== '1' }, async () => {
  const rollback = new Error('ROLLBACK_TEST');
  try {
    await assert.rejects(prisma.$transaction(async (tx) => {
      const service = new ProductService(tx);
      const created = await service.crearProducto(payload);
      assert.ok(created.id);
      const found = await tx.product.findUnique({ where: { id: created.id } });
      assert.equal(found?.name, payload.name);
      assert.equal(created.visible, true);
      await service.cambiarVisibilidad(created.id, false);
      assert.ok(!(await service.obtenerProductos()).some(item => item.id === created.id));
      assert.ok((await service.obtenerProductosAdmin()).some(item => item.id === created.id));
      await tx.$executeRawUnsafe('SET LOCAL ROLE anon');
      const hiddenRows = await tx.$queryRawUnsafe<any[]>('SELECT id FROM public."Product" WHERE id = $1', created.id);
      assert.equal(hiddenRows.length, 0);
      await tx.$executeRawUnsafe('RESET ROLE');
      await service.cambiarVisibilidad(created.id, true);
      assert.ok((await service.obtenerProductos()).some(item => item.id === created.id));
      await service.actualizarProducto(created.id, { ...payload, name: 'Editado', price: 200, stock: 0, featured: true });
      const updated = await tx.product.findUnique({ where: { id: created.id } });
      assert.equal(updated?.price, 200);
      assert.equal(updated?.stock, found?.stock); // Catalog edits do not manage inventory.
      assert.equal(updated?.featured, true);
      await service.eliminarProducto(created.id);
      assert.equal(await tx.product.findUnique({ where: { id: created.id } }), null);
      const [security] = await tx.$queryRawUnsafe<any[]>(`SELECT relrowsecurity,
        has_table_privilege('anon', 'public."Product"', 'INSERT,UPDATE,DELETE,TRUNCATE') AS anon_write,
        has_table_privilege('authenticated', 'public."Product"', 'INSERT,UPDATE,DELETE,TRUNCATE') AS client_write
        FROM pg_class WHERE oid = 'public."Product"'::regclass`);
      assert.equal(security.relrowsecurity, true);
      assert.equal(security.anon_write, false);
      assert.equal(security.client_write, false);
      throw rollback;
    }, { timeout: 20000 }), (error) => error === rollback);
  } finally { await prisma.$disconnect(); }
});

test('visibilidad exige booleano y solo actualiza esa propiedad', async () => {
  let args: any;
  const existing = { ...payload, id: 'id', visible: true, images: [payload.image] };
  const service = new ProductService({ product: { update: async (input: any) => { args = input; return { ...existing, ...input.data }; } } } as any);
  for (const invalid of [undefined, null, 'false', 0]) await assert.rejects(service.cambiarVisibilidad('id', invalid), { status: 400 });
  assert.equal(Boolean(args), false);
  const hidden = await service.cambiarVisibilidad('id', false);
  assert.deepEqual(args.data, { visible: false });
  assert.equal(args.where.id, 'id');
  assert.equal('stock' in hidden, false);
  assert.deepEqual(hidden.images, existing.images);
  assert.equal((await service.cambiarVisibilidad('id', true)).visible, true);
});

test('lista pública filtra ocultos y lista admin incluye todos', async () => {
  const queries: any[] = [];
  const service = new ProductService({ product: { findMany: async (args: any) => { queries.push(args); return []; } } } as any);
  await service.obtenerProductos();
  await service.obtenerProductosAdmin();
  assert.deepEqual(queries[0].where, { visible: true });
  assert.equal(queries[1].where, undefined);
});

test('la ficha pública consulta solo el ID visible y devuelve 404 para una pieza oculta o inexistente', async () => {
  const publicPiece = { id: 'publica', name: 'Joya de prueba' };
  const service = new ProductService({ product: {
    findUnique: async ({ where }: { where: { id: string; visible: boolean } }) => {
      assert.equal(where.visible, true);
      return where.id === publicPiece.id ? { ...publicPiece, stock: 5, components: [{ unitCost: 100 }], inventoryConfigured: true } : null;
    },
  } } as any);

  assert.deepEqual(await service.obtenerProducto(publicPiece.id), publicPiece);
  await assert.rejects(service.obtenerProducto('oculta'), { status: 404 });
});

test('ocultar producto inexistente devuelve 404', async () => {
  const service = new ProductService({ product: { update: async () => { throw Object.assign(new Error(), { code: 'P2025' }); } } } as any);
  await assert.rejects(service.cambiarVisibilidad('missing', false), { status: 404 });
});
