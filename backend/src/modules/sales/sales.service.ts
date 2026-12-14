import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { stockTransaction } from '../../lib/transactions.js';
import { componentInclude } from '../products/availability.js';
import { inventorySaleName, presentSaleLine } from '../inventory/inventory-name.js';

export class SaleError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
const decimal = (value: unknown, places: number, positive = false) => {
  if (typeof value !== 'string' && typeof value !== 'number') throw new SaleError('Revisa las cantidades y precios.');
  let parsed: Prisma.Decimal;
  try { parsed = new Prisma.Decimal(value); } catch { throw new SaleError('Cantidad o precio no válido.'); }
  if (!parsed.isFinite() || parsed.lt(positive ? 0.000001 : 0) || parsed.gt(1000000000) || !parsed.equals(parsed.toDecimalPlaces(places))) throw new SaleError(`Usa valores válidos con máximo ${places} decimales.`);
  return parsed;
};
const text = (value: unknown, max: number) => typeof value === 'string' ? value.trim().slice(0, max) : '';
export function parseSale(input: any) {
  const total = input?.total === undefined ? undefined : decimal(input.total, 2);
  const customerName = text(input?.customerName, 150);
  const customerPhone = text(input?.customerPhone, 40);
  const requestKey = text(input?.requestKey, 100);
  const occurredAt = new Date(input?.occurredAt);
  if (!customerName || !/^[+\d\s()-]{6,40}$/.test(customerPhone)) throw new SaleError('Completa el nombre y un teléfono válido del cliente.');
  if (!/^[\da-f-]{36}$/i.test(requestKey)) throw new SaleError('Identificador de registro no válido.');
  if (!Number.isFinite(occurredAt.getTime()) || occurredAt.getTime() > Date.now() + 300000) throw new SaleError('Selecciona una fecha válida que no esté en el futuro.');
  if (!Array.isArray(input.lines) || input.lines.length < 1 || input.lines.length > 50) throw new SaleError('Agrega entre 1 y 50 artículos a la venta.');
  const lines = input.lines.map((line: any) => {
    if (!['product', 'inventory'].includes(line?.kind) || typeof line.id !== 'string' || !line.id) throw new SaleError('Selecciona un producto o artículo del inventario.');
    const quantity = decimal(line.quantity, 6, true);
    if (line.kind === 'product' && !quantity.isInteger()) throw new SaleError('La cantidad de productos debe ser entera.');
    if (total !== undefined && line.kind !== 'inventory') throw new SaleError('La venta por valor total solo admite insumos del inventario.');
    return { kind: line.kind as 'product' | 'inventory', id: line.id, quantity, unitPrice: total === undefined ? decimal(line.unitPrice, 2) : new Prisma.Decimal(0) };
  });
  return { customerName, customerPhone, requestKey, occurredAt, note: text(input.note, 1000) || null, lines, ...(total === undefined ? {} : { total }) };
}

// Distribute the amount collected using the inventory sale-price weights.
// Cumulative rounding preserves the exact total, including fractional quantities.
export function allocateSaleTotal(records: Prisma.SaleLineCreateWithoutSaleInput[], total: Prisma.Decimal) {
  let weights = records.map(line => new Prisma.Decimal(String(line.total)));
  let weightTotal = weights.reduce((sum, weight) => sum.add(weight), new Prisma.Decimal(0));
  if (weightTotal.isZero()) {
    weights = records.map(() => new Prisma.Decimal(1));
    weightTotal = new Prisma.Decimal(records.length);
  }
  let cumulative = new Prisma.Decimal(0), allocated = new Prisma.Decimal(0);
  records.forEach((line, index) => {
    cumulative = cumulative.add(weights[index]);
    const throughLine = total.mul(cumulative).div(weightTotal).toDecimalPlaces(2);
    const subtotal = throughLine.sub(allocated);
    line.total = subtotal;
    line.unitPrice = subtotal.div(new Prisma.Decimal(String(line.quantity))).toDecimalPlaces(2);
    allocated = throughLine;
  });
}

const pageSize = 30;
const newestFirst: Prisma.SaleOrderByWithRelationInput[] = [{ occurredAt: 'desc' }, { id: 'desc' }];
const saleDetails = {
  lines: { include: { item: { select: { name: true, category: true, size: true, lengthCm: true, thicknessMm: true } } } },
} satisfies Prisma.SaleInclude;
const presentSale = (sale: Prisma.SaleGetPayload<{ include: typeof saleDetails }>) => ({ ...sale, lines: sale.lines.map(presentSaleLine) });

type MonthlySales = {
  count: number;
  total: Prisma.Decimal;
  profit: Prisma.Decimal;
  matched: number;
  pages: number;
  page: number;
  firstMonth: string | null;
  ids: string[];
};

export class SalesService {
  constructor(private transact: typeof stockTransaction = stockTransaction) {}
  async list(page = 1) {
    const [sales, total] = await prisma.$transaction([
      prisma.sale.findMany({ orderBy: newestFirst, skip: (page - 1) * pageSize, take: pageSize, include: saleDetails }),
      prisma.sale.count(),
    ]);
    return { sales: sales.map(presentSale), total, page, pages: Math.max(1, Math.ceil(total / pageSize)) };
  }

  async listMonth(month: unknown, page: number, query: string) {
    if (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month.startsWith('0000')) {
      throw new SaleError('Elige un mes válido.');
    }
    const firstDay = `${month}-01`;
    const name = query.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const phone = query.replace(/\D/g, '');
    const matches = name ? Prisma.sql`(
      strpos(lower(regexp_replace(normalize("customerName", NFD), ${'[\u0300-\u036f]'}, '', 'g')), ${name}) > 0
      OR (${phone} <> '' AND strpos(regexp_replace("customerPhone", '[^0-9]', '', 'g'), ${phone}) > 0)
    )` : Prisma.sql`TRUE`;

    return prisma.$transaction(async tx => {
      // occurredAt is stored as a UTC timestamp. The business month starts at midnight in Colombia.
      const [monthData] = await tx.$queryRaw<MonthlySales[]>`
        WITH month_sales AS (
          SELECT id, "occurredAt", total, "totalCost", ${matches} AS matches
          FROM "Sale"
          WHERE "occurredAt" >= ((${firstDay}::date::timestamp AT TIME ZONE 'America/Bogota') AT TIME ZONE 'UTC')
            AND "occurredAt" < (((${firstDay}::date + INTERVAL '1 month') AT TIME ZONE 'America/Bogota') AT TIME ZONE 'UTC')
        ), totals AS (
          SELECT count(*)::int AS count, coalesce(sum(total), 0) AS total,
            coalesce(sum(total - "totalCost"), 0) AS profit, (count(*) FILTER (WHERE matches))::int AS matched
          FROM month_sales
        ), pagination AS (
          SELECT *, greatest(1, (matched + ${pageSize}::int - 1) / ${pageSize}::int) AS pages FROM totals
        ), current_page AS (
          SELECT *, least(${page}::int, pages) AS page FROM pagination
        )
        SELECT current_page.*,
          (SELECT to_char(("occurredAt" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Bogota', 'YYYY-MM')
            FROM "Sale" ORDER BY "occurredAt" LIMIT 1) AS "firstMonth",
          ARRAY(SELECT id FROM month_sales WHERE matches ORDER BY "occurredAt" DESC, id DESC
            LIMIT ${pageSize} OFFSET ((current_page.page - 1) * ${pageSize})) AS ids
        FROM current_page
      `;
      const { ids, count, total, profit, matched, page: currentPage, pages, firstMonth } = monthData;
      const sales = ids.length ? await tx.sale.findMany({ where: { id: { in: ids } }, orderBy: newestFirst, include: saleDetails }) : [];
      return { sales: sales.map(presentSale), summary: { count, total, profit }, total: matched, page: currentPage, pages, firstMonth };
    }, { isolationLevel: 'RepeatableRead' });
  }

  // Permanent delete of a sale outside closed finance cycles. Its stock returns to inventory.
  async remove(id: string) {
    return this.transact(async tx => {
      const sale = await tx.sale.findUnique({ where: { id }, include: { movements: true } });
      if (!sale) throw new SaleError('Venta no encontrada.', 404);
      // The finance cycle uses the registration date. Read it in the same transaction as the delete.
      const cycle = await tx.financeCycle.findFirst({
        where: { openedAt: { lte: sale.createdAt }, closedAt: { gt: sale.createdAt } },
        select: { number: true },
      });
      if (cycle) throw new SaleError(`No se puede eliminar esta venta porque pertenece al ciclo financiero cerrado ${cycle.number}.`, 409);

      for (const movement of [...sale.movements].sort((a, b) => a.itemId.localeCompare(b.itemId))) {
        const item = await tx.inventoryItem.findUniqueOrThrow({ where: { id: movement.itemId } });
        await tx.inventoryItem.update({ where: { id: item.id }, data: { stock: item.stock.sub(movement.quantity) } });
      }
      await tx.inventoryMovement.deleteMany({ where: { saleId: id } });
      await tx.saleLine.deleteMany({ where: { saleId: id } });
      await tx.sale.delete({ where: { id } });
      return { id };
    });
  }

  async create(input: unknown, actor: { sub: string; name: string }) {
    const parsed = parseSale(input);
    const requestHash = createHash('sha256').update(JSON.stringify({ ...parsed, actor: actor.sub })).digest('hex');
    const replay = (sale: any) => {
      if (sale.createdBy !== actor.sub || sale.requestHash !== requestHash) throw new SaleError('Este registro ya se usó con otros datos. Actualiza la lista de ventas antes de continuar.', 409);
      return sale;
    };
    try {
      return await this.transact(async tx => {
        const existing = await tx.sale.findUnique({ where: { requestKey: parsed.requestKey }, include: { lines: true } });
        if (existing) return replay(existing);
        const requirements = new Map<string, Prisma.Decimal>();
        const records: Prisma.SaleLineCreateWithoutSaleInput[] = [];
        const need = (id: string, qty: Prisma.Decimal) => requirements.set(id, (requirements.get(id) || new Prisma.Decimal(0)).add(qty));
        for (const line of parsed.lines) {
          let name: string, unit: string, sku: string | null = null;
          let unitCost = new Prisma.Decimal(0);
          let unitPrice = line.unitPrice;
          if (line.kind === 'product') {
            const product = await tx.product.findUnique({ where: { id: line.id }, include: componentInclude });
            if (!product || !product.components.length) throw new SaleError('El producto no existe o no tiene materiales asignados.');
            name = product.name; unit = 'unidad';
            for (const part of product.components) {
              if (!part.item.active) throw new SaleError(`El insumo ${part.item.name} está inactivo.`);
              need(part.itemId, part.quantity.mul(line.quantity));
              unitCost = unitCost.add(part.quantity.mul(part.item.unitCost));
            }
          } else {
            const item = await tx.inventoryItem.findUnique({ where: { id: line.id } });
            if (!item || !item.active) throw new SaleError('El artículo del inventario no está disponible.');
            unit = item.category === 'balines' ? 'unidad' : item.unit;
            if (['unidad', 'par'].includes(unit) && !line.quantity.isInteger()) throw new SaleError('Las unidades y los pares se venden en cantidades enteras.');
            name = inventorySaleName(item); sku = item.sku; unitCost = item.unitCost;
            if (parsed.total !== undefined) unitPrice = item.salePrice;
            need(item.id, line.quantity);
          }
          unitCost = unitCost.toDecimalPlaces(6);
          records.push({ name, unit, sku, quantity: line.quantity, unitPrice, unitCost,
            total: unitPrice.mul(line.quantity).toDecimalPlaces(2), totalCost: unitCost.mul(line.quantity).toDecimalPlaces(2),
            ...(line.kind === 'product' ? { product: { connect: { id: line.id } } } : { item: { connect: { id: line.id } } }) });
        }
        if (parsed.total !== undefined) allocateSaleTotal(records, parsed.total);
        const total = records.reduce((sum, line) => sum.add(new Prisma.Decimal(String(line.total))), new Prisma.Decimal(0));
        const totalCost = records.reduce((sum, line) => sum.add(new Prisma.Decimal(String(line.totalCost))), new Prisma.Decimal(0));
        const sale = await tx.sale.create({ data: { requestKey: parsed.requestKey, requestHash,
          customerName: parsed.customerName, customerPhone: parsed.customerPhone, occurredAt: parsed.occurredAt,
          note: parsed.note, createdBy: actor.sub, createdByName: actor.name, total, totalCost, lines: { create: records } }, include: { lines: true } });
        // Aggregate shared materials before checking availability; all changes roll back on failure.
        for (const [itemId, quantity] of [...requirements].sort(([a], [b]) => a.localeCompare(b))) {
          const item = await tx.inventoryItem.findUniqueOrThrow({ where: { id: itemId } });
          if (!item.active || item.stock.lt(quantity)) throw new SaleError(`Stock insuficiente de ${item.name}: necesitas ${quantity.toString()} y hay ${item.stock.toString()}.`, 409);
          const resultingStock = item.stock.sub(quantity);
          await tx.inventoryItem.update({ where: { id: itemId }, data: { stock: resultingStock } });
          await tx.inventoryMovement.create({ data: { itemId, saleId: sale.id, type: 'SALE', quantity: quantity.neg(),
            previousStock: item.stock, resultingStock, unitCost: item.unitCost, createdBy: actor.sub, note: `Venta ${sale.id}` } });
        }
        return sale;
      });
    } catch (error: any) {
      if (error.code === 'P2002') {
        const sale = await prisma.sale.findUnique({ where: { requestKey: parsed.requestKey }, include: { lines: true } });
        if (sale) return replay(sale);
      }
      throw error;
    }
  }
}
