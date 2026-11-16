import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import { request } from 'node:http';

test('ingress enforces origin, ignores development and bots, and protects reports and operator exclusion', async () => {
  const scratch = mkdtempSync(join(tmpdir(), 'fin-term-analytics-test-'));
  process.env.DB_PATH = join(scratch, 'test.db');
  const { mountVisitorRoutes } = await import('./visitor-routes.js');
  const { db } = await import('./db.js');
  const app = express();
  app.use(express.json());
  mountVisitorRoutes(app, (req, res, next) => {
    if (req.header('Authorization') === 'test-admin') next();
    else res.sendStatus(401);
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const base = `http://127.0.0.1:${address.port}`;
  const headers = { Host: 'fin-term.com', Origin: 'http://fin-term.com', 'Content-Type': 'application/json', 'User-Agent': 'Browser' };
  const send = (path: string, body: object, extra: Record<string, string> = {}) => new Promise<Response>((resolve, reject) => {
    const payload = JSON.stringify(body);
    const req = request(`${base}${path}`, { method: 'POST', headers: { ...headers, ...extra, 'Content-Length': Buffer.byteLength(payload) } }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => {
        const responseHeaders = new Headers();
        for (const [key, value] of Object.entries(res.headers)) {
          if (Array.isArray(value)) value.forEach((v) => responseHeaders.append(key, v));
          else if (value) responseHeaders.set(key, value);
        }
        resolve(new Response(res.statusCode === 204 ? null : Buffer.concat(chunks), { status: res.statusCode, headers: responseHeaders }));
      });
    });
    req.on('error', reject);
    req.end(payload);
  });
  const post = (body: object, extra: Record<string, string> = {}) => send('/api/analytics', body, extra);
  const report = async () => {
    const res = await fetch(`${base}/api/admin/analytics`, { headers: { Authorization: 'test-admin' } });
    return res.json();
  };
  try {
    assert.equal((await fetch(`${base}/api/admin/analytics`)).status, 401);
    assert.equal((await post({ event: 'page_view' }, { Origin: 'https://foreign.test' })).status, 403);
    assert.equal((await post({ event: 'page_view' }, { Host: 'localhost', Origin: 'http://localhost' })).status, 204);
    assert.equal((await post({ event: 'page_view' }, { 'User-Agent': 'Googlebot' })).status, 204);
    assert.equal((await report()).current.visitors, 0);
    assert.equal((await post({ event: 'unapproved_action' })).status, 400);
    const res = await post({ event: 'page_view' });
    assert.equal(res.status, 204);
    const cookie = res.headers.get('set-cookie')!.split(';')[0];
    assert.ok(cookie.startsWith('ft_visitor='));
    await post({ event: 'page_view' }, { Cookie: cookie });
    await post({ event: 'diary_save' }, { Cookie: cookie });
    const before = await report();
    assert.equal(before.current.visitors, 1);
    assert.equal(before.current.sessions, 1);
    assert.equal(before.current.views, 2);
    assert.equal(before.current.core, 1);
    const excluded = await send('/api/admin/analytics/exclude', {}, { Cookie: cookie, Authorization: 'test-admin' });
    assert.equal(excluded.status, 204);
    assert.equal((await report()).current.visitors, 0);
    assert.equal((await report()).excludedSessions, 1);
    assert.equal((await post({ event: 'page_view' }, { Cookie: 'ft_internal=1' })).status, 204);
    assert.equal((await report()).current.visitors, 0);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    db.close();
    rmSync(scratch, { recursive: true });
  }
});
