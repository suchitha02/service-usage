import fs from 'node:fs';
import express, { type Express } from 'express';
import { z } from 'zod';
import type { Meta } from '../../shared/types';
import { cleanRecords, type CleanResult } from './clean.js';
import { isValidDate } from './dates.js';
import { buildDashboard, type Filters } from './metrics.js';

export function loadClean(file: string): CleanResult {
  return cleanRecords(JSON.parse(fs.readFileSync(file, 'utf8')));
}

const dateParam = z.string().refine(isValidDate, { message: 'must be a real date like 2026-10-01' });

export const dashboardQuery = z
  .object({ service: z.string().optional(), from: dateParam.optional(), to: dateParam.optional() })
  .refine((q) => !q.from || !q.to || q.from <= q.to, { message: "'from' must not be after 'to'", path: ['from'] });

export function createApp(clean: CleanResult, opts: { staticDir?: string } = {}): Express {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_req, res) => res.json({ ok: true }));

  app.get('/api/meta', (_req, res) => {
    const meta: Meta = { services: clean.services, from: clean.quality.from, to: clean.quality.to };
    res.json(meta);
  });

  app.get('/api/quality', (_req, res) => res.json(clean.quality));

  // Bad input is a 400 with a reason, never an empty 200.
  app.get('/api/dashboard', (req, res) => {
    const parsed = dashboardQuery.safeParse(req.query);
    if (!parsed.success) {
      const message = parsed.error.issues.map((i) => `${i.path.join('.') || 'query'}: ${i.message}`).join('; ');
      return res.status(400).json({ error: message });
    }
    const { service, from, to } = parsed.data;
    // A range that misses the data entirely is a mistake, not an empty selection. A range that
    // only partly overlaps is fine: the missing days show as gaps.
    const { from: dataFrom, to: dataTo } = clean.quality;
    if (dataFrom && dataTo) {
      if (from && from > dataTo) return res.status(400).json({ error: `from: ${from} is after the last day of data (${dataTo})` });
      if (to && to < dataFrom) return res.status(400).json({ error: `to: ${to} is before the first day of data (${dataFrom})` });
    }
    const filters: Filters = { from, to };
    if (service && service !== 'all') {
      const services = service.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
      const unknown = services.filter((s) => !clean.services.includes(s));
      if (unknown.length) return res.status(400).json({ error: `service: unknown service ${unknown.join(', ')}` });
      filters.services = services;
    }
    res.json(buildDashboard(clean, filters));
  });

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

  // express.static refuses paths that escape the folder, so '../' tricks get a 4xx.
  if (opts.staticDir && fs.existsSync(opts.staticDir)) app.use(express.static(opts.staticDir));

  return app;
}
