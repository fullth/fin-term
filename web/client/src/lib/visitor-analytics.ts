type Action = 'brief_read' | 'watchlist_add' | 'diary_save';
let started = false;
let queue = Promise.resolve();
const source = new URLSearchParams(location.search).get('utm_source') ?? '';
// Send only known source groups. Never send URL query values, diary text or asset choices.
const approved = ['google', 'naver', 'github', 'kakao', 'newsletter', 'instagram', 'threads', 'x', 'linkedin'];
const sourceGroup = source ? (approved.includes(source.toLowerCase()) ? source.toLowerCase() : 'campaign') : '';
const referrer = (() => { try { return document.referrer ? new URL(document.referrer).origin : ''; } catch { return ''; } })();

function send(event: Action | 'page_view' | 'activity', detail: { seconds?: number; interacted?: boolean } = {}) {
  queue = queue.then(async () => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8000);
    try {
      await fetch('/api/analytics', {
        method: 'POST', credentials: 'same-origin', keepalive: true, signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event, source: sourceGroup, referrer, ...detail }),
      });
    } finally { window.clearTimeout(timeout); }
  }).catch(() => { /* Collection failure must not interrupt the application. */ });
}

export function startVisitorAnalytics() {
  if (started) return;
  started = true;
  send('page_view');
  let interacted = false;
  let active = 0;
  let last = performance.now();
  const interact = (event: Event) => { if (event.isTrusted) interacted = true; };
  for (const event of ['pointerdown', 'keydown', 'scroll']) window.addEventListener(event, interact, { passive: true, capture: true });
  window.setInterval(() => {
    const now = performance.now();
    if (document.visibilityState === 'visible' && document.hasFocus()) active += Math.min(1, (now - last) / 1000);
    last = now;
  }, 1000);
  window.setInterval(() => {
    if (active >= 1) send('activity', { seconds: Math.min(15, Math.floor(active)), interacted });
    active = 0;
  }, 15_000);
}

export function trackVisitorAction(action: Action) {
  startVisitorAnalytics();
  send(action);
}
