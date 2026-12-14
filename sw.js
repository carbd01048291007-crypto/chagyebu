// 차계부 서비스워커: 오프라인 사용 + 공유받은 캡처 받기
const CACHE = 'chagyebu-v27';
const FILES = ['./', './index.html', './capture.js', './tutorial.js', './photos.js', './analysis.js', './search.js', './movedata.js', './move.html', './manifest.webmanifest', './distance_prices.json', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(k => k !== CACHE && k !== 'chagyebu-share').map(k => caches.delete(k))
  )).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // 다른 앱에서 "공유 → 차계부"로 보낸 캡처/글자
  if (e.request.method === 'POST' && url.pathname.endsWith('/share')) {
    e.respondWith((async () => {
      const form = await e.request.formData();
      const c = await caches.open('chagyebu-share');
      const img = form.get('image');
      const text = [form.get('title') || '', form.get('text') || ''].join('\n').trim();
      if (img && img.size) await c.put('./shared-image', new Response(img, { headers: { 'x-time': String(img.lastModified || Date.now()) } }));
      await c.put('./shared-text', new Response(text));
      return Response.redirect('./?shared=1', 303);
    })());
    return;
  }
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // 앱 파일: 인터넷 되면 새 버전, 안 되면 저장본
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then(r => {
      const copy = r.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy));
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
