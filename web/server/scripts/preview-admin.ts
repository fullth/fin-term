// Local design preview only. No database, credentials or external market/provider calls.
import { createServer } from 'node:http';
import { ADMIN_HTML } from '../src/admin-page.js';
import { DESIGN_SYSTEM_HTML } from '../src/design-system-page.js';
import { dayOf, summarizeVisitors } from '../src/visitor-metrics.js';
import type { VisitorSession } from '../src/visitor-metrics.js';

const now = Date.now();
const midnight = Date.parse(`${dayOf(now)}T00:00:00+09:00`);
const rows: VisitorSession[] = [];
for (let d = 59; d >= 0; d--) {
  const count = 18 + ((59 - d) * 7 % 19) + Math.floor((59 - d) / 7);
  for (let i = 0; i < count; i++) {
    const engaged = i % 5 !== 0 && i % 7 !== 0;
    const at = midnight - d * 86400_000 + (i % 9) * 180_000;
    rows.push({ id: `sample-${d}-${i}`, visitor: i % 3 === 0 ? `repeat-${i}` : `new-${d}-${i}`, started: at, seen: Math.min(now, at + 150_000), active: engaged ? 35 + i * 2 : 8, interacted: 1, views: i % 4 === 0 ? 2 : 1, source: ['Direct', 'Google', 'Naver', 'GitHub', 'Social'][i % 5], device: i % 3 === 0 ? 'mobile' : 'desktop', internal: i === count - 1 ? 1 : 0, brief_read: engaged && i % 3 === 0 ? 1 : 0, watchlist_add: engaged && i % 4 === 0 ? 1 : 0, diary_save: engaged && i % 9 === 0 ? 1 : 0 });
  }
}
createServer((req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  if (url.pathname === '/api/admin/analytics') {
    res.setHeader('Content-Type', 'application/json');
    const days = url.searchParams.get('days') === '30' ? 30 : 7;
    res.end(JSON.stringify({ ...summarizeVisitors(rows, days, now, midnight - 70 * 86400_000), demo: true }));
  } else if (url.pathname === '/design-system') {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(DESIGN_SYSTEM_HTML);
  } else if (url.pathname === '/admin' || url.pathname === '/') {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(ADMIN_HTML);
  } else { res.writeHead(404); res.end(); }
}).listen(9192, '127.0.0.1', () => { console.log('Admin design preview: http://127.0.0.1:9192/admin'); });
