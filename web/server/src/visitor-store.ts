import type Database from 'better-sqlite3';
import { randomUUID } from 'node:crypto';
import { ACTIONS, dayOf, summarizeVisitors } from './visitor-metrics.js';
import type { VisitorEvent, VisitorSession } from './visitor-metrics.js';

export function createVisitorStore(db: Database.Database, activatedAt = Date.now()) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS visitor_metrics_meta (id INTEGER PRIMARY KEY CHECK(id=1), started INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS visitor_sessions (
      id TEXT PRIMARY KEY, visitor TEXT NOT NULL, started INTEGER NOT NULL, seen INTEGER NOT NULL,
      active REAL NOT NULL DEFAULT 0, interacted INTEGER NOT NULL DEFAULT 0,
      views INTEGER NOT NULL DEFAULT 0, source TEXT NOT NULL, device TEXT NOT NULL,
      internal INTEGER NOT NULL DEFAULT 0, brief_read INTEGER NOT NULL DEFAULT 0,
      watchlist_add INTEGER NOT NULL DEFAULT 0, diary_save INTEGER NOT NULL DEFAULT 0,
      last_activity INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS visitor_sessions_identity ON visitor_sessions(visitor, seen);
    CREATE INDEX IF NOT EXISTS visitor_sessions_started ON visitor_sessions(started);
  `);
  db.prepare('INSERT OR IGNORE INTO visitor_metrics_meta VALUES (1, ?)').run(activatedAt);
  const startedAt = (db.prepare('SELECT started FROM visitor_metrics_meta WHERE id=1').get() as { started: number }).started;
  let cleanedAt = 0;
  const record = db.transaction((input: { visitor: string; event: VisitorEvent; source: string; device: string; seconds?: number; interacted?: boolean }, now: number) => {
    if (now - cleanedAt > 3600_000) {
      db.prepare('DELETE FROM visitor_sessions WHERE started < ?').run(now - 90 * 86400_000);
      cleanedAt = now;
    }
    let session = db.prepare('SELECT * FROM visitor_sessions WHERE visitor=? ORDER BY seen DESC LIMIT 1').get(input.visitor) as (VisitorSession & { last_activity: number }) | undefined;
    if (!session || now - session.seen >= 30 * 60_000 || dayOf(session.started) !== dayOf(now)) {
      const id = randomUUID();
      db.prepare('INSERT INTO visitor_sessions (id,visitor,started,seen,source,device,last_activity) VALUES (?,?,?,?,?,?,?)').run(id, input.visitor, now, now, input.source, input.device, now);
      session = db.prepare('SELECT * FROM visitor_sessions WHERE id=?').get(id) as VisitorSession & { last_activity: number };
    }
    const seconds = input.event === 'activity' ? Math.min(15, input.seconds ?? 0, Math.max(0, (now - session.last_activity) / 1000)) : 0;
    db.prepare('UPDATE visitor_sessions SET seen=?,active=active+?,interacted=MAX(interacted,?),views=views+?,last_activity=? WHERE id=?')
      .run(now, seconds, input.interacted ? 1 : 0, input.event === 'page_view' ? 1 : 0, input.event === 'activity' ? now : session.last_activity, session.id);
    if (ACTIONS.some((a) => a === input.event)) {
      const action = ACTIONS.find((a) => a === input.event)!;
      db.prepare(`UPDATE visitor_sessions SET ${action}=1 WHERE id=?`).run(session.id);
    }
  });
  return {
    record,
    exclude(visitor: string) { db.prepare('UPDATE visitor_sessions SET internal=1 WHERE visitor=?').run(visitor); },
    report(days: number, now = Date.now()) {
      const rows = db.prepare('SELECT * FROM visitor_sessions WHERE started >= ?').all(now - 90 * 86400_000) as VisitorSession[];
      return summarizeVisitors(rows, days, now, startedAt);
    },
  };
}
