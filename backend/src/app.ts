import 'dotenv/config';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import productRoutes from './modules/products/product.routes.js';
import inventoryRoutes from './modules/inventory/inventory.routes.js';
import salesRoutes from './modules/sales/sales.routes.js';
import financeRoutes from './modules/finance/finance.routes.js';
import { prisma } from './lib/prisma.js';
import { MulterError } from 'multer';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createProductPreview } from './modules/products/product-preview.js';

const app = express();

app.use(
  cors({
    origin: (process.env.FRONTEND_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173').split(',').map(value => value.trim()),
    credentials: true,
  }),
);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.get('/sitemap.xml', async (_req, res) => {
  const products = await prisma.product.findMany({
    where: { visible: true },
    select: { id: true },
    orderBy: { id: 'asc' },
  });
  const origin = 'https://www.alpezjoyeria.com';
  const paths = ['/', '/catalogo', ...products.map(({ id }) => `/producto/${encodeURIComponent(id)}`)];
  const entries = paths.map(path => `  <url><loc>${origin}${path}</loc></url>`).join('\n');
  res.type('application/xml').send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`,
  );
});

// Serve product-specific metadata in the initial HTML, before React runs.
app.get(['/producto/:id', '/p/:code'], createProductPreview({
  findProduct: id => prisma.product.findUnique({ where: { id }, select: { id: true, name: true, description: true, material: true, price: true, image: true, images: true, visible: true } }),
  readTemplate: () => readFile(resolve(__dirname, '../../dist/app.html'), 'utf8'),
  readNotFoundTemplate: () => readFile(resolve(__dirname, '../../dist/404.html'), 'utf8'),
}));

app.get('/api/health', (_req: Request, res: Response) => {
  res.status(200).json({ ok: true, message: 'Backend funcionando correctamente.' });
});

app.get('/api/health/ready', async (_req: Request, res: Response) => {
  try {
    await prisma.product.count();
    res.json({
      ok: true,
      database: 'connected',
      configuration: {
        databaseUrl: Boolean(process.env.DATABASE_URL),
        supabaseUrl: Boolean(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL),
        supabaseAnonKey: Boolean(process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY),
      },
    });
  } catch {
    res.status(503).json({
      ok: false,
      database: 'unavailable',
      configuration: { databaseUrl: Boolean(process.env.DATABASE_URL) },
    });
  }
});

app.use('/api/products', productRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/sales', salesRoutes);
app.use('/api/finance', financeRoutes);

app.use((error: any, _req: Request, res: Response, _next: NextFunction) => {
  const status = error instanceof MulterError ? 400 : error.statusCode || error.status || 500;
  const message = status < 500 || status === 503 ? error.message : 'Error interno del servidor. Intenta nuevamente.';
  if (status >= 500) console.error('Backend error:', error.code || error.name);

  res.status(status).json({
    ok: false,
    message,
  });
});

export default app;
