import { stockTransaction } from '../../lib/transactions.js';
import { createHash, randomUUID } from 'node:crypto';
import { InventoryMovementType, Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';
import { subirMultiplesACloudinary } from '../../cloudinary.js';
import type { ArchivoConBuffer, InventoryItemDTO, InventoryMovementDTO } from './inventory.types.js';

export class InventoryError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

const categories = ['balines', 'herrajes', 'pasantes', 'cadenas', 'pulseras', 'dijes', 'candongas', 'topos', 'otros'];
const materials = ['oro', 'oro laminado'];
const units = ['unidad', 'par', 'gramo', 'metro', 'milimetro'];
const movementTypes = Object.values(InventoryMovementType);

const parseNumber = (value: unknown, label: string, minimum = 0) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < minimum) throw new InventoryError(`${label} debe ser un número válido.`);
  return parsed;
};

function parsePurchaseBatch(input: unknown) {
  if (!input || typeof input !== 'object') throw new InventoryError('La reinversión no es válida.');
  const data = input as Record<string, unknown>;
  const requestKey = typeof data.requestKey === 'string' ? data.requestKey.trim() : '';
  if (!/^[\da-f-]{36}$/i.test(requestKey)) throw new InventoryError('Identificador de registro no válido.');
  if (!Array.isArray(data.items) || data.items.length === 0) throw new InventoryError('Agrega al menos un artículo a la reinversión.');

  const seen = new Set<string>();
  const lines = data.items.map((value, position) => {
    if (!value || typeof value !== 'object') throw new InventoryError('Uno de los artículos no es válido.');
    const line = value as Record<string, unknown>;
    const itemId = typeof line.itemId === 'string' ? line.itemId.trim() : '';
    if (!itemId) throw new InventoryError('Elige un artículo del inventario.');
    if (seen.has(itemId)) throw new InventoryError('Cada artículo debe aparecer una sola vez en la reinversión.');
    seen.add(itemId);

    const decimal = (raw: unknown, label: string, scale: number, allowZero: boolean) => {
      if (typeof raw !== 'string' && typeof raw !== 'number') throw new InventoryError(`${label} debe ser un número válido.`);
      let parsed: Prisma.Decimal;
      try { parsed = new Prisma.Decimal(raw); } catch { throw new InventoryError(`${label} debe ser un número válido.`); }
      const maximum = new Prisma.Decimal(scale === 6 ? '999999999999.999999' : '9999999999999999.99');
      if (!parsed.isFinite() || (allowZero ? parsed.lt(0) : !parsed.isPositive()) || parsed.gt(maximum) || !parsed.equals(parsed.toDecimalPlaces(scale))) {
        throw new InventoryError(`${label} debe ser ${allowZero ? 'mayor o igual que cero' : 'mayor que cero'}, admitir máximo ${scale} decimales y no superar el límite del inventario.`);
      }
      return parsed;
    };

    return {
      itemId,
      quantity: decimal(line.quantity, 'La cantidad', 6, false),
      unitCost: decimal(line.unitCost, 'El costo unitario', 2, true),
      position,
    };
  });
  const note = typeof data.note === 'string' ? data.note.trim().slice(0, 200) || null : null;
  const canonicalItems = [...lines].sort((a, b) => a.itemId.localeCompare(b.itemId)).map(line => ({
    itemId: line.itemId,
    quantity: line.quantity.toFixed(6),
    unitCost: line.unitCost.toFixed(2),
  }));
  const requestHash = createHash('sha256').update(JSON.stringify({ note, items: canonicalItems })).digest('hex');
  return { requestKey, requestHash, note, lines };
}

const imageUrl = (value: string) => {
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error();
  } catch { throw new InventoryError('La imagen debe ser una URL HTTP o HTTPS válida.'); }
};

const parseItem = (input: InventoryItemDTO) => {
  const sku = String(input.sku ?? '').trim().toUpperCase() || `INS-${randomUUID().toUpperCase()}`;
  const name = String(input.name ?? '').trim();
  const category = String(input.category ?? '').trim().toLowerCase();
  const material = String(input.material ?? '').trim();
  let size = String(input.size ?? '').trim();
  const unit = category === 'balines' ? 'unidad' : String(input.unit ?? 'unidad').trim().toLowerCase();
  if (!name) throw new InventoryError('El nombre es obligatorio.');
  if (!categories.includes(category)) throw new InventoryError('Categoría de inventario no válida.');
  if (!materials.includes(material)) throw new InventoryError('Material no válido. Selecciona oro u oro laminado.');
  if (!units.includes(unit)) throw new InventoryError('Unidad de medida no válida.');
  if (material === 'oro laminado' && category === 'balines') {
    const diameter = size.replace(/^#\s*/, '').replace(/\s*mm$/i, '');
    if (!['3', '4', '5', '6', '7', '8'].includes(diameter)) throw new InventoryError('El tamaño del balín debe ser de 3 a 8 mm.');
    size = `${diameter} mm`;
  }
  if (material === 'oro laminado' && category === 'topos') {
    size = size.toLowerCase();
    if (!['pequeño', 'mediano', 'grande'].includes(size)) throw new InventoryError('Selecciona pequeño, mediano o grande para los topos.');
  }
  const optionalMeasure = (value: unknown, label: string) => {
    if (value == null || String(value).trim() === '') return null;
    const number = parseNumber(value, label, 0.001);
    if (number >= 1e9 || Math.abs(number * 1000 - Math.round(number * 1000)) > 0.00001) throw new InventoryError(`${label} admite hasta tres decimales.`);
    return number;
  };
  const elongated = ['cadenas', 'pulseras'].includes(category);
  const lengthCm = elongated ? optionalMeasure(input.lengthCm, 'La longitud') : null;
  const thicknessMm = elongated ? optionalMeasure(input.thicknessMm, 'El grosor') : null;
  const weightGrams = material === 'oro' ? optionalMeasure(input.weightGrams, 'El peso') : null;
  const stock = parseNumber(input.stock ?? 0, 'El stock');
  const minStock = parseNumber(input.minStock ?? 0, 'El stock mínimo');
  const unitCost = parseNumber(input.unitCost ?? 0, 'El costo unitario');
  const salePrice = parseNumber(input.salePrice ?? 0, 'El precio de venta');
  if (input.active !== undefined && ![true, false, 'true', 'false'].includes(input.active)) throw new InventoryError('Estado no válido.');
  return {
    sku, name, category, material: material || null, size: size || null, lengthCm, thicknessMm, weightGrams,
    description: String(input.description ?? '').trim() || null, unit, stock, minStock, unitCost, salePrice,
    active: input.active === undefined || input.active === true || input.active === 'true',
  };
};

export class InventoryService {
  constructor(private db: Pick<typeof prisma, 'inventoryItem' | 'inventoryMovement' | 'inventoryPurchaseBatch' | 'inventoryPurchaseLine'> = prisma,
    private uploadImages = subirMultiplesACloudinary,
    private transact: typeof stockTransaction = stockTransaction) {}

  private async images(input: InventoryItemDTO, files: ArchivoConBuffer[], existing?: { image: string | null; images: string[] }) {
    const direct = input.image?.trim();
    if (direct) imageUrl(direct);
    if (!files.length && existing && (!direct || direct === existing.image)) return existing.images.length ? existing.images : (existing.image ? [existing.image] : []);
    if (!files.length && !direct && !existing) return [];
    const uploaded = files.length ? await this.uploadImages(files) : [];
    return [...new Set([...uploaded, ...(direct ? [direct] : [])])];
  }

  async list() {
    return this.db.inventoryItem.findMany({ orderBy: { createdAt: 'desc' } });
  }

  async create(input: InventoryItemDTO, files: ArchivoConBuffer[] = [], createdBy?: string) {
    const data = parseItem(input);
    const images = await this.images(input, files);
    try {
      return await this.db.inventoryItem.create({ data: { ...data, images, image: images[0] ?? null, movements: { create: { type: 'ADJUSTMENT', quantity: data.stock, previousStock: 0, resultingStock: data.stock, unitCost: data.unitCost, note: 'Stock inicial', createdBy } } } });
    } catch (error: any) {
      if (error.code === 'P2002') throw new InventoryError('El SKU ya existe.', 409);
      throw error;
    }
  }

  async update(id: string, input: InventoryItemDTO, files: ArchivoConBuffer[] = []) {
    const existing = await this.db.inventoryItem.findUnique({ where: { id } });
    if (!existing) throw new InventoryError('Artículo de inventario no encontrado.', 404);
    const data = parseItem({ ...input,
      sku: existing.sku,
      minStock: input.minStock === undefined ? existing.minStock.toString() : input.minStock,
      active: input.active === undefined ? existing.active : input.active,
      description: input.description === undefined ? existing.description ?? '' : input.description,
      lengthCm: input.lengthCm === undefined ? existing.lengthCm?.toString() : input.lengthCm,
      thicknessMm: input.thicknessMm === undefined ? existing.thicknessMm?.toString() : input.thicknessMm,
      weightGrams: input.weightGrams === undefined ? existing.weightGrams?.toString() : input.weightGrams,
    });
    const images = await this.images(input, files, existing);
    const { stock: _stock, ...details } = data;
    try {
      return await this.transact(tx => tx.inventoryItem.update({ where: { id }, data: { ...details, images, image: images[0] ?? null } }));
    } catch (error: any) {
      if (error.code === 'P2002') throw new InventoryError('El SKU ya existe.', 409);
      throw error;
    }
  }

  async addMovement(id: string, input: InventoryMovementDTO, createdBy?: string) {
    const type = String(input.type ?? '').toUpperCase() as InventoryMovementType;
    if (!movementTypes.includes(type)) throw new InventoryError('Tipo de movimiento no válido.');
    const quantity = parseNumber(input.quantity, 'La cantidad', 0.000001);
    if (type === 'SALE') throw new InventoryError('Registra las ventas desde la sección Ventas.');
    return this.transact(async transaction => {
      const item = await transaction.inventoryItem.findUnique({ where: { id } });
      if (!item) throw new InventoryError('Artículo de inventario no encontrado.', 404);
      // An adjustment goes either way; unlike a purchase, it never counts as money spent.
      const adding = ['PURCHASE', 'RETURN'].includes(type) || (type === 'ADJUSTMENT' && input.direction === 'in');
      const signedQuantity = new Prisma.Decimal(quantity).mul(adding ? 1 : -1);
      const resultingStock = item.stock.add(signedQuantity);
      if (resultingStock.isNegative()) throw new InventoryError('El movimiento no puede dejar el stock en negativo.');
      const unitCost = input.unitCost === undefined || input.unitCost === '' ? item.unitCost : new Prisma.Decimal(parseNumber(input.unitCost, 'El costo unitario'));
      const movement = await transaction.inventoryMovement.create({ data: { itemId: id, type, quantity: signedQuantity, previousStock: item.stock, resultingStock, unitCost, note: String(input.note ?? '').trim() || null, createdBy } });
      // A purchase at a different price averages with what is already in stock, weighted by quantity.
      const averageCost = type === 'PURCHASE' && item.stock.gt(0)
        ? item.stock.mul(item.unitCost).add(signedQuantity.mul(unitCost)).div(resultingStock).toDecimalPlaces(2)
        : unitCost;
      const updated = await transaction.inventoryItem.update({ where: { id }, data: { stock: resultingStock, unitCost: type === 'PURCHASE' ? averageCost : item.unitCost } });
      return { item: updated, movement };
    });
  }

  async addPurchaseBatch(input: unknown, actor: { sub: string; name: string }) {
    const parsed = parsePurchaseBatch(input);
    return this.transact(async transaction => {
      const existing = await transaction.inventoryPurchaseBatch.findUnique({
        where: { requestKey: parsed.requestKey },
        include: { lines: { orderBy: { position: 'asc' } } },
      });
      if (existing) {
        if (existing.createdBy !== actor.sub || existing.requestHash !== parsed.requestHash) {
          throw new InventoryError('Este registro ya se usó con otros datos. Actualiza la página.', 409);
        }
        return existing;
      }

      const createdAt = new Date();
      const batch = await transaction.inventoryPurchaseBatch.create({
        data: {
          requestKey: parsed.requestKey,
          requestHash: parsed.requestHash,
          note: parsed.note,
          createdBy: actor.sub,
          createdByName: actor.name,
          createdAt,
        },
      });
      const savedLines = [];
      for (const line of [...parsed.lines].sort((a, b) => a.itemId.localeCompare(b.itemId))) {
        const item = await transaction.inventoryItem.findUnique({ where: { id: line.itemId } });
        if (!item) throw new InventoryError('Uno de los artículos ya no existe. Actualiza el inventario.', 404);
        if (!item.active) throw new InventoryError(`${item.name} está inactivo. Actualiza el inventario antes de registrar la reinversión.`, 409);

        const resultingStock = item.stock.add(line.quantity);
        const averageCost = item.stock.gt(0)
          ? item.stock.mul(item.unitCost).add(line.quantity.mul(line.unitCost)).div(resultingStock).toDecimalPlaces(2)
          : line.unitCost;
        await transaction.inventoryMovement.create({
          data: {
            itemId: item.id,
            type: 'PURCHASE',
            quantity: line.quantity,
            previousStock: item.stock,
            resultingStock,
            unitCost: line.unitCost,
            note: parsed.note || 'Reinversión',
            createdBy: actor.sub,
            createdAt,
            purchaseBatchId: batch.id,
          },
        });
        savedLines.push(await transaction.inventoryPurchaseLine.create({
          data: {
            batchId: batch.id,
            itemId: item.id,
            itemName: item.name,
            unit: item.unit,
            quantity: line.quantity,
            unitCost: line.unitCost,
            position: line.position,
          },
        }));
        await transaction.inventoryItem.update({
          where: { id: item.id },
          data: { stock: resultingStock, unitCost: averageCost },
        });
      }
      return { ...batch, lines: savedLines };
    });
  }

  // Keep stock history when it contributes to a closed finance cycle or a registered sale.
  async remove(id: string) {
    return this.transact(async transaction => {
      const item = await transaction.inventoryItem.findUnique({ where: { id }, select: { id: true, _count: { select: { saleLines: true } } } });
      if (!item) throw new InventoryError('Artículo de inventario no encontrado.', 404);
      if (item._count.saleLines) throw new InventoryError('Este artículo está asociado a ventas registradas. Puedes desactivarlo para conservar su historial.', 409);

      const [cycle] = await transaction.$queryRaw<{ number: number }[]>`
        SELECT cycle."number"
        FROM "InventoryMovement" AS movement
        JOIN "FinanceCycle" AS cycle
          ON movement."createdAt" >= cycle."openedAt"
          AND movement."createdAt" < cycle."closedAt"
        WHERE movement."itemId" = ${id} AND movement."type" = 'PURCHASE'
        ORDER BY cycle."number" DESC
        LIMIT 1
      `;
      if (cycle) throw new InventoryError(`No se puede eliminar este artículo porque tiene compras en el ciclo financiero cerrado ${cycle.number}. Puedes desactivarlo para conservar su historial.`, 409);

      await transaction.inventoryMovement.deleteMany({ where: { itemId: id } });
      await transaction.productComponent.deleteMany({ where: { itemId: id } });
      await transaction.inventoryItem.delete({ where: { id } });
      return { id };
    });
  }

  async movements(id: string) {
    const item = await this.db.inventoryItem.findUnique({ where: { id }, select: { id: true } });
    if (!item) throw new InventoryError('Artículo de inventario no encontrado.', 404);
    return this.db.inventoryMovement.findMany({ where: { itemId: id }, orderBy: { createdAt: 'desc' } });
  }
}
