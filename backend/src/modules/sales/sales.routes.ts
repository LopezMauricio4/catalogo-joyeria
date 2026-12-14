import { Router } from 'express';
import { requireAuth, requireAdmin } from '../../middleware/auth.middleware.js';
import { SalesService } from './sales.service.js';

const router = Router();
const service = new SalesService();
const pageNumber = (value: unknown) => Math.max(1, Math.min(100000, Math.floor(Number(value) || 1)));
router.use(requireAuth, requireAdmin);
router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
router.get('/', async (req, res) => {
  res.json(await service.list(pageNumber(req.query.page)));
});
// Customer names and phone numbers stay out of the request URL.
router.post('/monthly', async (req, res) => {
  const { month, page, query } = req.body ?? {};
  res.json(await service.listMonth(month, pageNumber(page), typeof query === 'string' ? query : ''));
});
router.post('/', async (req, res) => {
  res.status(201).json({ ok: true, sale: await service.create(req.body, req.user!) });
});
router.delete('/:id', async (req, res) => {
  res.json({ ok: true, ...await service.remove(String(req.params.id)) });
});
export default router;
