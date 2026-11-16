export const ACTIONS = ['brief_read', 'watchlist_add', 'diary_save'] as const;
export type VisitorAction = typeof ACTIONS[number];
export type VisitorEvent = VisitorAction | 'page_view' | 'activity';
export interface VisitorSession {
  id: string;
  visitor: string;
  started: number;
  seen: number;
  active: number;
  interacted: number;
  views: number;
  source: string;
  device: string;
  internal: number;
  brief_read: number;
  watchlist_add: number;
  diary_save: number;
}
export const dayOf = (at: number) => new Date(at + 9 * 3600_000).toISOString().slice(0, 10);
export const qualified = (s: VisitorSession) => ACTIONS.some((a) => s[a] > 0) || (s.active >= 30 && s.interacted > 0);

// This calculation needs only session data, never HTTP, identity credentials or a database.
export function summarizeVisitors(rows: VisitorSession[], days: number, now: number, startedAt: number) {
  const end = Date.parse(`${dayOf(now)}T00:00:00+09:00`) + 86400_000;
  const start = end - days * 86400_000;
  const external = rows.filter((s) => !s.internal);
  const firstDay = new Map<string, string>();
  for (const s of external) {
    const day = dayOf(s.started);
    if (!firstDay.has(s.visitor) || day < firstDay.get(s.visitor)!) firstDay.set(s.visitor, day);
  }
  const distinct = (list: VisitorSession[]) => new Set(list.map((s) => s.visitor)).size;
  const summary = (list: VisitorSession[]) => {
    const engaged = list.filter(qualified);
    return {
      visitors: distinct(list), sessions: list.length, engaged: distinct(engaged),
      core: distinct(list.filter((s) => ACTIONS.some((a) => s[a] > 0))),
      returning: distinct(engaged.filter((s) => firstDay.get(s.visitor)! < dayOf(s.started))),
      views: list.reduce((sum, s) => sum + s.views, 0),
    };
  };
  const current = external.filter((s) => s.started >= start && s.started < end);
  const previous = external.filter((s) => s.started >= start - days * 86400_000 && s.started < start);
  const breakdown = (key: 'source' | 'device') => [...new Set(current.map((s) => s[key]))].map((label) => {
    const part = current.filter((s) => s[key] === label);
    return { label, ...summary(part) };
  }).sort((a, b) => b.visitors - a.visitors);
  return {
    demo: false, from: dayOf(start), to: dayOf(now), days,
    generatedAt: now, startedAt,
    lastReceivedAt: rows.length ? rows.reduce((max, s) => Math.max(max, s.seen), 0) : null,
    partial: startedAt > start, previousPartial: startedAt > start - days * 86400_000,
    current: summary(current), previous: summary(previous),
    excludedSessions: rows.filter((s) => s.internal && s.started >= start).length,
    live: distinct(external.filter((s) => s.seen >= now - 60_000 && s.interacted > 0)),
    trend: Array.from({ length: days }, (_, i) => {
      const at = start + i * 86400_000;
      return { day: dayOf(at), observed: at + 86400_000 > startedAt, ...summary(current.filter((s) => dayOf(s.started) === dayOf(at))) };
    }),
    sources: breakdown('source'), devices: breakdown('device'),
    actions: ACTIONS.map((action) => ({ action, visitors: distinct(current.filter((s) => s[action] > 0)), sessions: current.filter((s) => s[action] > 0).length })),
  };
}
export type VisitorReport = ReturnType<typeof summarizeVisitors>;

// Persist only a known source group. Query values and full referrer URLs are never stored.
export function sourceGroup(source: unknown, referrer: unknown): string {
  const known: Record<string, string> = { google: 'Google', naver: 'Naver', github: 'GitHub', kakao: 'Kakao', newsletter: 'Newsletter', instagram: 'Social', threads: 'Social', x: 'Social', linkedin: 'Social' };
  if (typeof source === 'string' && source) return known[source.toLowerCase()] ?? 'Campaign';
  if (typeof referrer !== 'string' || !referrer) return 'Direct';
  try {
    const host = new URL(referrer).hostname.toLowerCase();
    if (host === 'fin-term.com' || host === 'www.fin-term.com') return 'Direct';
    if (/(^|\.)google\.(com|co\.kr)$/.test(host)) return 'Google';
    if (/(^|\.)naver\.com$/.test(host)) return 'Naver';
    if (host === 'github.com') return 'GitHub';
    return 'Referral';
  } catch { return 'Direct'; }
}
