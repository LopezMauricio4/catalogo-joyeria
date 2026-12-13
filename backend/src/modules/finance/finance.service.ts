import { Prisma } from '@prisma/client';
import { prisma } from '../../lib/prisma.js';

export class FinanceError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

type Actor = { sub: string; name: string };
type Db = Prisma.TransactionClient;
const zero = () => new Prisma.Decimal(0);
const D = (value: Prisma.Decimal.Value | null | undefined) => new Prisma.Decimal(value ?? 0);

const pesos = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
export const expenseCategories = ['Transporte', 'Cajas y bolsas', 'Publicidad', 'Envíos', 'Herramientas', 'Otro'] as const;

const text = (value: unknown, max: number) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const amount = (value: unknown) => {
  if (typeof value !== 'string' && typeof value !== 'number') throw new FinanceError('Escribe un monto válido.');
  let parsed: Prisma.Decimal;
  try { parsed = new Prisma.Decimal(value); } catch { throw new FinanceError('Escribe un monto válido.'); }
  if (!parsed.isFinite() || parsed.lte(0) || parsed.gt(1000000000) || !parsed.equals(parsed.toDecimalPlaces(2))) throw new FinanceError('El monto debe ser mayor que cero, con máximo dos decimales.');
  return parsed;
};
const requestKey = (value: unknown) => {
  const key = text(value, 100);
  if (!/^[\da-f-]{36}$/i.test(key)) throw new FinanceError('Identificador de registro no válido.');
  return key;
};

export function parseExpense(input: any) {
  const category = text(input?.category, 60);
  if (!(expenseCategories as readonly string[]).includes(category)) throw new FinanceError('Elige el tipo de gasto.');
  return { requestKey: requestKey(input?.requestKey), category, description: text(input?.description, 200) || null, amount: amount(input?.amount) };
}

export function parseTransfer(input: any) {
  const toUserId = text(input?.toUserId, 100);
  if (!toUserId) throw new FinanceError('Elige a quién le envías el dinero.');
  return { requestKey: requestKey(input?.requestKey), toUserId, amount: amount(input?.amount), note: text(input?.note, 200) || null };
}

/** Starting money of each partner; zero is valid. `restart` leaves earlier stock entries out of the cycle. */
export function parseOpening(input: any) {
  const rows = Array.isArray(input?.balances) ? input.balances : [];
  if (!rows.length || rows.length > 20) throw new FinanceError('Escribe el saldo de cada socio.');
  const balances = rows.map((row: any) => {
    const userId = text(row?.userId, 100);
    if (!userId) throw new FinanceError('Socio no válido.');
    return { userId, opening: Number(row?.amount) === 0 && String(row?.amount ?? '').trim() !== '' ? zero() : amount(row?.amount) };
  }) as { userId: string; opening: Prisma.Decimal }[];
  if (new Set(balances.map(row => row.userId)).size !== balances.length) throw new FinanceError('Hay un socio repetido.');
  return { balances, restart: input?.restart === true };
}

export type PersonTotals = { userId: string; name: string; opening: Prisma.Decimal; sales: Prisma.Decimal; expenses: Prisma.Decimal; reinvestments: Prisma.Decimal; transfersIn: Prisma.Decimal; transfersOut: Prisma.Decimal; balance: Prisma.Decimal };

/**
 * Each partner's money in one cycle: what they had at the start, plus what they sold,
 * minus their expenses and inventory purchases, plus what they received, minus what they sent.
 */
export function personTotals(records: {
  members: { userId: string; name: string }[];
  balances: { userId: string; name: string; opening: Prisma.Decimal.Value }[];
  sales: { createdBy: string; createdByName: string; total: Prisma.Decimal.Value }[];
  expenses: { createdBy: string; createdByName: string; amount: Prisma.Decimal.Value }[];
  purchases: { createdBy: string | null; quantity: Prisma.Decimal.Value; unitCost: Prisma.Decimal.Value | null }[];
  transfers: { fromUserId: string; fromName: string; toUserId: string; toName: string; amount: Prisma.Decimal.Value }[];
}): PersonTotals[] {
  const people = new Map<string, PersonTotals>();
  const person = (userId: string, name?: string) => {
    let entry = people.get(userId);
    if (!entry) { entry = { userId, name: name || 'Otro administrador', opening: zero(), sales: zero(), expenses: zero(), reinvestments: zero(), transfersIn: zero(), transfersOut: zero(), balance: zero() }; people.set(userId, entry); }
    else if (name && entry.name === 'Otro administrador') entry.name = name;
    return entry;
  };
  records.members.forEach(member => person(member.userId, member.name));
  records.balances.forEach(row => { person(row.userId, row.name).opening = D(row.opening); });
  records.sales.forEach(sale => { const entry = person(sale.createdBy, sale.createdByName); entry.sales = entry.sales.add(D(sale.total)); });
  records.expenses.forEach(expense => { const entry = person(expense.createdBy, expense.createdByName); entry.expenses = entry.expenses.add(D(expense.amount)); });
  records.purchases.forEach(row => {
    if (!row.createdBy) return;
    const entry = person(row.createdBy);
    entry.reinvestments = entry.reinvestments.add(D(row.quantity).abs().mul(D(row.unitCost)).toDecimalPlaces(2));
  });
  records.transfers.forEach(transfer => {
    const from = person(transfer.fromUserId, transfer.fromName); from.transfersOut = from.transfersOut.add(D(transfer.amount));
    const to = person(transfer.toUserId, transfer.toName); to.transfersIn = to.transfersIn.add(D(transfer.amount));
  });
  return [...people.values()].map(entry => ({ ...entry, balance: entry.opening.add(entry.sales).sub(entry.expenses).sub(entry.reinvestments).add(entry.transfersIn).sub(entry.transfersOut) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

async function serializable<T>(operation: (tx: Db) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try { return await prisma.$transaction(operation, { isolationLevel: 'Serializable', timeout: 20000 }); }
    catch (error: any) {
      if (error.code === 'P2034' && attempt < 3) continue;
      if (error.code === 'P2034') throw new FinanceError('Los datos cambiaron mientras guardabas. Intenta nuevamente.', 409);
      throw error;
    }
  }
}

export class FinanceService {
  constructor(private transact: typeof serializable = serializable) {}

  /** The open cycle; the very first time, cycle 1 starts now with every balance at zero. */
  private async openCycle(db: Db = prisma) {
    const open = await db.financeCycle.findFirst({ where: { closedAt: null } });
    if (open) return open;
    const last = await db.financeCycle.findFirst({ orderBy: { number: 'desc' } });
    try { return await db.financeCycle.create({ data: { number: (last?.number ?? 0) + 1 } }); }
    catch (error: any) {
      // Another request opened it at the same moment.
      if (error.code === 'P2002') { const again = await db.financeCycle.findFirst({ where: { closedAt: null } }); if (again) return again; }
      throw error;
    }
  }

  private async join(actor: Actor, db: Db = prisma) {
    await db.financeMember.upsert({ where: { userId: actor.sub }, create: { userId: actor.sub, name: actor.name }, update: { name: actor.name } });
  }

  private async cycleRecords(cycle: { id: string; openedAt: Date; closedAt: Date | null }, db: Db) {
    const createdAt = { gte: cycle.openedAt, ...(cycle.closedAt ? { lt: cycle.closedAt } : {}) };
    const [members, balances, sales, expenses, purchases, transfers] = await Promise.all([
      db.financeMember.findMany({ select: { userId: true, name: true } }),
      db.cycleBalance.findMany({ where: { cycleId: cycle.id } }),
      db.sale.findMany({ where: { createdAt }, select: { createdBy: true, createdByName: true, total: true, totalCost: true } }),
      db.expense.findMany({ where: { cycleId: cycle.id }, orderBy: { createdAt: 'desc' } }),
      db.inventoryMovement.findMany({ where: { type: 'PURCHASE', createdAt }, orderBy: { createdAt: 'desc' }, select: { id: true, createdBy: true, createdAt: true, quantity: true, unitCost: true, note: true, item: { select: { name: true, unit: true } } } }),
      db.moneyTransfer.findMany({ where: { cycleId: cycle.id }, orderBy: { createdAt: 'desc' } }),
    ]);
    return { members, balances, sales, expenses, purchases, transfers };
  }

  async overview(actor: Actor, cycleNumber?: number) {
    await this.join(actor);
    const open = await this.openCycle();
    const cycle = cycleNumber && cycleNumber !== open.number ? await prisma.financeCycle.findUnique({ where: { number: cycleNumber } }) : open;
    if (!cycle) throw new FinanceError('Ese ciclo no existe.', 404);
    const records = await this.cycleRecords(cycle, prisma);
    const people = personTotals(records);
    const names = new Map(people.map(entry => [entry.userId, entry.name]));
    const sum = (values: Prisma.Decimal.Value[]) => values.reduce<Prisma.Decimal>((total, value) => total.add(D(value)), zero());
    const sales = sum(records.sales.map(sale => sale.total));
    const costs = sum(records.sales.map(sale => sale.totalCost));
    const expenses = sum(records.expenses.map(expense => expense.amount));
    const reinvestments = sum(people.map(entry => entry.reinvestments));
    let inventory: Prisma.Decimal | null = null;
    if (!cycle.closedAt) {
      const items = await prisma.inventoryItem.findMany({ where: { active: true }, select: { stock: true, unitCost: true } });
      inventory = sum(items.map(item => D(item.stock).mul(D(item.unitCost)).toDecimalPlaces(2)));
    }
    const cycles = await prisma.financeCycle.findMany({ orderBy: { number: 'desc' }, select: { number: true, openedAt: true, closedAt: true } });
    return {
      me: { userId: actor.sub, name: actor.name },
      cycle: { number: cycle.number, openedAt: cycle.openedAt, closedAt: cycle.closedAt, closedByName: cycle.closedByName, open: !cycle.closedAt },
      cycles,
      categories: expenseCategories,
      totals: { inventory, sales, costs, expenses, reinvestments, profit: sales.sub(costs).sub(expenses), available: sum(people.map(entry => entry.balance)) },
      people,
      expenses: records.expenses,
      transfers: records.transfers,
      reinvestments: records.purchases.map(row => ({ id: row.id, createdAt: row.createdAt, createdBy: row.createdBy, createdByName: (row.createdBy && names.get(row.createdBy)) || 'Otro administrador', name: row.item.name, unit: row.item.unit, quantity: D(row.quantity).abs(), unitCost: D(row.unitCost), total: D(row.quantity).abs().mul(D(row.unitCost)).toDecimalPlaces(2), note: row.note })),
    };
  }

  async addExpense(input: unknown, actor: Actor) {
    const parsed = parseExpense(input);
    return serializable(async tx => {
      const existing = await tx.expense.findUnique({ where: { requestKey: parsed.requestKey } });
      if (existing) {
        if (existing.createdBy !== actor.sub) throw new FinanceError('Este registro ya se usó. Actualiza la página.', 409);
        return existing;
      }
      await this.join(actor, tx);
      const cycle = await this.openCycle(tx);
      return tx.expense.create({ data: { ...parsed, cycleId: cycle.id, createdBy: actor.sub, createdByName: actor.name } });
    });
  }

  async removeExpense(id: string, actor: Actor) {
    return serializable(async tx => {
      const expense = await tx.expense.findUnique({ where: { id }, include: { cycle: true } });
      if (!expense) throw new FinanceError('Ese gasto ya no existe.', 404);
      if (expense.createdBy !== actor.sub) throw new FinanceError('Solo quien registró el gasto puede borrarlo.', 403);
      if (expense.cycle.closedAt) throw new FinanceError('No se puede borrar un gasto de un ciclo cerrado.', 409);
      await tx.expense.delete({ where: { id } });
    });
  }

  async addTransfer(input: unknown, actor: Actor) {
    const parsed = parseTransfer(input);
    if (parsed.toUserId === actor.sub) throw new FinanceError('Elige a otra persona.');
    return serializable(async tx => {
      const existing = await tx.moneyTransfer.findUnique({ where: { requestKey: parsed.requestKey } });
      if (existing) {
        if (existing.fromUserId !== actor.sub) throw new FinanceError('Este registro ya se usó. Actualiza la página.', 409);
        return existing;
      }
      await this.join(actor, tx);
      const receiver = await tx.financeMember.findUnique({ where: { userId: parsed.toUserId } });
      if (!receiver) throw new FinanceError('Esa persona no está en la sección de dinero.');
      const cycle = await this.openCycle(tx);
      const mine = personTotals(await this.cycleRecords(cycle, tx)).find(entry => entry.userId === actor.sub);
      const balance = mine?.balance ?? zero();
      if (parsed.amount.gt(balance)) throw new FinanceError(`No puedes enviar más de tu saldo (${pesos.format(Number(balance))}).`, 409);
      return tx.moneyTransfer.create({ data: { requestKey: parsed.requestKey, cycleId: cycle.id, fromUserId: actor.sub, fromName: actor.name, toUserId: receiver.userId, toName: receiver.name, amount: parsed.amount, note: parsed.note } });
    });
  }

  async removeTransfer(id: string, actor: Actor) {
    return serializable(async tx => {
      const transfer = await tx.moneyTransfer.findUnique({ where: { id }, include: { cycle: true } });
      if (!transfer) throw new FinanceError('Esa transferencia ya no existe.', 404);
      if (transfer.fromUserId !== actor.sub) throw new FinanceError('Solo quien envió el dinero puede borrar la transferencia.', 403);
      if (transfer.cycle.closedAt) throw new FinanceError('No se puede borrar una transferencia de un ciclo cerrado.', 409);
      await tx.moneyTransfer.delete({ where: { id } });
    });
  }

  /**
   * Sets the money each partner starts with. Only in the first cycle: later ones carry it over on closing.
   * With `restart`, the cycle begins now, so stock entries made while loading the inventory stop counting as purchases.
   */
  async setOpening(input: unknown, actor: Actor) {
    const parsed = parseOpening(input);
    return this.transact(async tx => {
      await this.join(actor, tx);
      const cycle = await this.openCycle(tx);
      if (cycle.number !== 1) throw new FinanceError('Los saldos iniciales solo se ponen en el primer ciclo.', 409);
      if (parsed.restart) {
        const records = await this.cycleRecords(cycle, tx);
        if (records.sales.length || records.expenses.length || records.transfers.length) throw new FinanceError('Ya hay ventas, gastos o envíos en este ciclo; no se puede empezar de nuevo.', 409);
        await tx.financeCycle.update({ where: { id: cycle.id }, data: { openedAt: new Date() } });
      }
      for (const row of parsed.balances) {
        const member = await tx.financeMember.findUnique({ where: { userId: row.userId } });
        if (!member) throw new FinanceError('Esa persona no está en la sección de dinero.');
        await tx.cycleBalance.upsert({ where: { cycleId_userId: { cycleId: cycle.id, userId: row.userId } }, create: { cycleId: cycle.id, userId: row.userId, name: member.name, opening: row.opening }, update: { opening: row.opening } });
      }
    });
  }

  /** Closes the open cycle: each balance becomes the next cycle's starting balance. */
  async closeCycle(input: any, actor: Actor) {
    const expected = Number(input?.cycle);
    return serializable(async tx => {
      const cycle = await this.openCycle(tx);
      if (cycle.number !== expected) throw new FinanceError('El ciclo ya se cerró. Actualiza la página.', 409);
      const closedAt = new Date();
      const people = personTotals(await this.cycleRecords({ ...cycle, closedAt }, tx));
      await tx.financeCycle.update({ where: { id: cycle.id }, data: { closedAt, closedBy: actor.sub, closedByName: actor.name } });
      for (const entry of people) {
        await tx.cycleBalance.upsert({ where: { cycleId_userId: { cycleId: cycle.id, userId: entry.userId } }, create: { cycleId: cycle.id, userId: entry.userId, name: entry.name, opening: entry.opening, closing: entry.balance }, update: { closing: entry.balance } });
      }
      const next = await tx.financeCycle.create({ data: { number: cycle.number + 1, openedAt: closedAt } });
      await tx.cycleBalance.createMany({ data: people.map(entry => ({ cycleId: next.id, userId: entry.userId, name: entry.name, opening: entry.balance })) });
      return { closed: cycle.number, opened: next.number };
    });
  }
}
