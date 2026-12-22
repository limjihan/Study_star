// Study Star 서비스 워커 — 사이트 뒤에서 도는 작은 프로그램
//   1) 알림을 눌렀을 때 사이트를 열거나 타이머를 멈춥니다.
//   2) 항상 최신 파일을 먼저 받고, 인터넷이 끊겼을 때만 저장해 둔 파일로 엽니다.

const CACHE = 'studystar-files';
const SDK = 'https://www.gstatic.com/firebasejs/'; // 주소에 버전이 들어 있어 바뀌지 않는 파일

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

/* ───────────────────────── 알림 ───────────────────────── */

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const action = event.action || event.notification.data?.action || 'open';
  if (action !== 'close') event.waitUntil(openSite(action));
});

async function openSite(action) {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const mine = windows.find((client) => client.url.startsWith(self.registration.scope));
  if (!mine) return self.clients.openWindow(action === 'stop' ? './?do=stop' : './');
  mine.postMessage({ type: 'notification', action });
  return mine.focus().catch(() => {});
}

self.addEventListener('message', (event) => {
  if (event.data?.type === 'closing') event.waitUntil(notifyIfClosed(event.data));
  if (event.data?.type === 'keep') event.waitUntil(keep(event.data.files));
});

// 새로고침이라면 곧 다시 열리니, 잠시 뒤에도 열린 창이 없을 때만 알려 줍니다.
async function notifyIfClosed({ title, options }) {
  await new Promise((done) => setTimeout(done, 2500));
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  if (!windows.length) await self.registration.showNotification(title, options);
}

/* ───────────────────────── 파일 ───────────────────────── */

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  if (request.url.startsWith(SDK)) event.respondWith(savedFirst(request));
  else if (request.url.startsWith(self.registration.scope)) event.respondWith(latestFirst(event));
});

/** 처음 열었을 때 쓴 파일들을 보관해 둡니다. 한 번만 열어 봐도 다음부터는 인터넷 없이 열려요. */
async function keep(files) {
  const cache = await caches.open(CACHE);
  for (const file of new Set(files)) {
    const mine = file.startsWith(self.registration.scope) || file.startsWith(SDK);
    if (mine && !(await cache.match(file))) await cache.add(file).catch(() => {});
  }
}

async function latestFirst(event) {
  const { request } = event;
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request, { cache: 'no-cache' });
    if (response.ok) event.waitUntil(cache.put(request, response.clone()));
    return response;
  } catch (err) {
    const saved = await cache.match(request, { ignoreSearch: request.mode === 'navigate' });
    if (saved) return saved;
    throw err;
  }
}

async function savedFirst(request) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}
