import { createHash, randomUUID } from 'node:crypto';
import type { Express, RequestHandler } from 'express';
import { db } from './db.js';
import { createVisitorStore } from './visitor-store.js';
import { ACTIONS, sourceGroup } from './visitor-metrics.js';
import type { VisitorEvent } from './visitor-metrics.js';
import { parseUA } from './ua.js';

const cookieName = 'ft_visitor';
const cookieValue = (header: string | undefined, name: string) => (header ?? '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1);

export function mountVisitorRoutes(app: Express, adminAuth: RequestHandler) {
  const store = createVisitorStore(db);
  // Short-lived ingress throttling only. No IP or digest is persisted in visitor statistics.
  const ingress = new Map<string, { until: number; count: number }>();
  app.post('/api/analytics', (req, res) => {
    res.set('Cache-Control', 'no-store');
    // Analytics is same-origin only. Local development, known robots and opted-out browsers are excluded.
    const origin = req.header('Origin');
    if (!origin || origin !== `${req.protocol}://${req.get('host')}`) { res.sendStatus(403); return; }
    const internal = cookieValue(req.header('Cookie'), 'ft_internal') === '1';
    const device = parseUA(req.header('User-Agent')).device;
    if (internal || device === 'bot' || ['localhost', '127.0.0.1', '::1', '[::1]'].includes(req.hostname)) { res.sendStatus(204); return; }
    const now = Date.now();
    const key = createHash('sha256').update(req.ip ?? 'unknown').digest('hex');
    for (const [id, bucket] of ingress) if (bucket.until <= now) ingress.delete(id);
    let bucket = ingress.get(key);
    if (!bucket) {
      if (ingress.size >= 5000) { res.sendStatus(429); return; }
      bucket = { until: now + 60_000, count: 0 };
      ingress.set(key, bucket);
    }
    if (++bucket.count > 120) { res.sendStatus(429); return; }
    const { event, seconds, interacted } = req.body ?? {};
    const events: string[] = ['page_view', 'activity', ...ACTIONS];
    if (!events.includes(event) || (seconds !== undefined && (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0 || seconds > 15)) || (interacted !== undefined && typeof interacted !== 'boolean')) { res.sendStatus(400); return; }
    const existing = cookieValue(req.header('Cookie'), cookieName);
    const visitor = existing && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(existing) ? existing : randomUUID();
    try {
      store.record({ visitor, event: event as VisitorEvent, source: sourceGroup(req.body?.source, req.body?.referrer), device, seconds, interacted }, Date.now());
      res.cookie(cookieName, visitor, { httpOnly: true, secure: req.secure, sameSite: 'strict', maxAge: 90 * 86400_000, path: '/' });
      res.sendStatus(204);
    } catch { res.status(503).json({ error: 'analytics_unavailable' }); }
  });
  app.get('/api/admin/analytics', adminAuth, (req, res) => {
    res.set('Cache-Control', 'no-store');
    const days = Number(req.query.days ?? 7);
    if (![7, 30].includes(days)) { res.sendStatus(400); return; }
    try { res.json({ ...store.report(days), operatorExcluded: cookieValue(req.header('Cookie'), 'ft_internal') === '1' }); } catch { res.status(503).json({ error: 'analytics_unavailable' }); }
  });
  app.post('/api/admin/analytics/exclude', adminAuth, (req, res) => {
    if (req.header('Origin') !== `${req.protocol}://${req.get('host')}`) { res.sendStatus(403); return; }
    const visitor = cookieValue(req.header('Cookie'), cookieName);
    if (visitor) store.exclude(visitor);
    res.cookie('ft_internal', '1', { httpOnly: true, secure: req.secure, sameSite: 'strict', maxAge: 365 * 86400_000, path: '/' });
    res.set('Cache-Control', 'no-store').sendStatus(204);
  });
}
