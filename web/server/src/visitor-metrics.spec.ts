import { test } from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { createVisitorStore } from './visitor-store.js';
import { qualified, sourceGroup, summarizeVisitors } from './visitor-metrics.js';
import type { VisitorSession } from './visitor-metrics.js';

const now = Date.parse('2026-11-16T12:00:00+09:00');
const row = (visitor: string, at: number, patch: Partial<VisitorSession> = {}): VisitorSession => ({
  id: visitor + at, visitor, started: at, seen: at, active: 0, interacted: 0,
  views: 1, source: 'Direct', device: 'desktop', internal: 0,
  brief_read: 0, watchlist_add: 0, diary_save: 0, ...patch,
});
test('passive time alone is not qualified, while interaction or a core action qualifies', () => {
  assert.equal(qualified(row('a', now, { active: 100 })), false);
  assert.equal(qualified(row('a', now, { active: 29, interacted: 1 })), false);
  assert.equal(qualified(row('a', now, { active: 30, interacted: 1 })), true);
  assert.equal(qualified(row('a', now, { diary_save: 1 })), true);
});
test('period uniques exclude operators, deduplicate sessions and require a previous KST date for returning', () => {
  const rows = [row('a', now - 86400_000), row('a', now, { brief_read: 1 }), row('b', now, { active: 35, interacted: 1 }), row('b', now + 1000), row('admin', now, { internal: 1, diary_save: 1 })];
  const report = summarizeVisitors(rows, 7, now + 2000, now - 100 * 86400_000);
  assert.deepEqual(report.current, { visitors: 2, engaged: 2, core: 1, returning: 1, sessions: 4, views: 4 });
  assert.equal(report.excludedSessions, 1);
  assert.equal(report.trend.at(-1)?.visitors, 2);
});
test('unobserved dates remain marked and comparisons are incomplete', () => {
  const report = summarizeVisitors([], 7, now, now);
  assert.equal(report.partial, true);
  assert.equal(report.previousPartial, true);
  assert.equal(report.trend.filter((day) => day.observed).length, 1);
});
test('arbitrary campaign values and URLs are reduced to source groups', () => {
  assert.equal(sourceGroup('private@example.com', ''), 'Campaign');
  assert.equal(sourceGroup('', 'https://www.google.com/search?q=private'), 'Google');
  assert.equal(sourceGroup('', 'https://google.com.evil.test/private'), 'Referral');
});
test('reloads and tabs reuse a 30 minute session; activity is bounded and core actions are idempotent', () => {
  const db = new Database(':memory:');
  const store = createVisitorStore(db, now);
  const base = { visitor: 'browser', source: 'Direct', device: 'desktop' };
  store.record({ ...base, event: 'page_view' }, now);
  store.record({ ...base, event: 'page_view' }, now + 1000);
  store.record({ ...base, event: 'activity', seconds: 15, interacted: true }, now + 15_000);
  store.record({ ...base, event: 'activity', seconds: 15, interacted: true }, now + 15_000);
  assert.equal(store.report(7, now + 15_000).current.engaged, 0);
  store.record({ ...base, event: 'brief_read' }, now + 16_000);
  store.record({ ...base, event: 'brief_read' }, now + 17_000);
  assert.equal(store.report(7, now + 17_000).actions[0].sessions, 1);
  assert.equal(store.report(7, now + 17_000).current.sessions, 1);
  store.record({ ...base, event: 'page_view' }, now + 1817_000);
  assert.equal(store.report(7, now + 1817_000).current.sessions, 2);
  store.exclude(base.visitor);
  assert.equal(store.report(7, now + 1817_000).current.visitors, 0);
  db.close();
});
test('a page left open overnight creates a new KST day record even without a reload', () => {
  const db = new Database(':memory:');
  const beforeMidnight = Date.parse('2026-11-15T23:59:50+09:00');
  const store = createVisitorStore(db, beforeMidnight);
  const base = { visitor: 'overnight', source: 'Direct', device: 'desktop' };
  store.record({ ...base, event: 'page_view' }, beforeMidnight);
  store.record({ ...base, event: 'activity', seconds: 15, interacted: true }, beforeMidnight + 15_000);
  store.record({ ...base, event: 'watchlist_add' }, beforeMidnight + 16_000);
  const report = store.report(7, beforeMidnight + 16_000);
  assert.equal(report.current.visitors, 1);
  assert.equal(report.current.sessions, 2);
  assert.equal(report.current.returning, 1);
  assert.equal(report.trend.at(-1)?.visitors, 1);
  db.close();
});
