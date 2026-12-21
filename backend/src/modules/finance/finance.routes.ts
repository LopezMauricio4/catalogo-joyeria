import { Router } from 'express';
import { requireAuth, requireAdmin } from '../../middleware/auth.middleware.js';
import { FinanceService } from './finance.service.js';

const router = Router();
const service = new FinanceService();
router.use(requireAuth, requireAdmin);
router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
router.get('/', async (req, res) => {
  const cycle = Math.floor(Number(req.query.cycle)) || undefined;
  res.json(await service.overview(req.user!, cycle));
});
router.post('/balances/link', async (req, res) => { res.json({ ok: true, ...await service.linkPendingBalance(req.body, req.user!) }); });
router.post('/expenses', async (req, res) => { res.status(201).json({ ok: true, expense: await service.addExpense(req.body, req.user!) }); });
router.patch('/expenses/:id', async (req, res) => { res.json({ ok: true, expense: await service.updateExpense(String(req.params.id), req.body, req.user!) }); });
router.delete('/expenses/:id', async (req, res) => { await service.removeExpense(String(req.params.id), req.user!); res.json({ ok: true }); });
router.post('/transfers', async (req, res) => { res.status(201).json({ ok: true, transfer: await service.addTransfer(req.body, req.user!) }); });
router.delete('/transfers/:id', async (req, res) => { await service.removeTransfer(String(req.params.id), req.user!); res.json({ ok: true }); });
router.post('/cycles/close', async (req, res) => { res.json({ ok: true, ...await service.closeCycle(req.body, req.user!) }); });
export default router;
