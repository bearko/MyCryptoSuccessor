// Service worker for offline play (generated into dist/sw.js by the pwa plugin in vite.config.ts; lists from scripts/precache.ts).
// 束 Q・W2G（R6-08・R7-10）：
// - install: only the core (start bundles, CSS, map ground and roads, title art, icons). Files the page already loaded come from the
//   HTTP cache (no second download). Hashed bundles never change, so they use the normal cache; other files are revalidated.
// - The page (src/island/swclient.ts) registers this only after play starts, then:
//   'seen'  – the files it loaded before this worker took over (the town's buildings, fonts): copy them in, so one visit is enough offline.
//   'more'  – when the page is idle: save the next few files of LATER (small first, the big sprite sheets last). Replies { left }.
// - Pages are fetched from the network first so updates arrive; the cache is the fallback offline.
// - An image that is neither cached nor reachable gets a transparent placeholder (no broken-image mark).
const VERSION = '__VERSION__';
const SHELL = `mcs-shell-${VERSION}`;
const ASSETS = 'mcs-assets';
const CORE = __CORE__;
/** [path, bytes], small first */
const LATER = __LATER__;
const KNOWN = new Set([...CORE, ...LATER.map((x) => x[0])]);
/** 1×1 transparent PNG */
const BLANK = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNgYGBgAAAABQABeqhXUAAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));

/** Path under the scope ('assets/x.js'), or null for other origins */
const rel = (url) => {
  const u = new URL(url, self.registration.scope);
  if (u.origin !== self.location.origin) return null;
  const scope = new URL(self.registration.scope).pathname;
  return u.pathname.startsWith(scope) ? decodeURIComponent(u.pathname.slice(scope.length)) || './' : null;
};
/** Fetch for saving: hashed bundles may come from the HTTP cache; anything else is revalidated (ETag → 304) so old art is not kept */
const getFor = (path) => fetch(new Request(path, { cache: /^assets\//.test(path) ? 'default' : 'no-cache' }));
/** Save one file into the cache (skip if already there). Returns true when it is there afterwards */
async function keep(cache, path) {
  if (await cache.match(path, { ignoreSearch: true })) return true;
  try {
    const res = await getFor(path);
    if (!res.ok || res.type !== 'basic') return false;
    await cache.put(path, res);
    return true;
  } catch {
    return false;
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      // One by one: a file that fails is tried again later (the page's 'seen' / 'more'), not the whole list.
      .then((cache) => Promise.all(CORE.map((p) => keep(cache, p))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('mcs-shell-') && k !== SHELL).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  const d = event.data || {};
  if (d.type === 'seen' && Array.isArray(d.urls)) {
    event.waitUntil(
      (async () => {
        const shell = await caches.open(SHELL);
        const assets = await caches.open(ASSETS);
        for (const url of d.urls.slice(0, 400)) {
          const p = rel(url);
          if (!p || p === 'sw.js' || /\/uixlab\//.test(p)) continue;
          await keep(KNOWN.has(p) ? shell : assets, p);
        }
      })(),
    );
  } else if (d.type === 'more') {
    const budget = Math.max(1, Number(d.budget) || 300000);
    event.waitUntil(
      (async () => {
        const cache = await caches.open(SHELL);
        let used = 0;
        let left = 0;
        for (const [p, size] of LATER) {
          if (await cache.match(p, { ignoreSearch: true })) continue;
          if (used > 0 && used + size > budget) {
            left++;
            continue;
          }
          if (await keep(cache, p)) used += size;
          else left++;
        }
        if (event.source) event.source.postMessage({ type: 'more', left, version: VERSION });
      })(),
    );
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  // The touch lab (public/uixlab/) is a set of standalone sample pages: network only, so opening one never
  // replaces the cached shell and its files are never served stale.
  if (url.pathname.includes('/uixlab/')) return;
  if (req.mode === 'navigate' && !/(\/|index\.html)$/.test(url.pathname)) {
    // Other pages (island.html, which only forwards to ./): network only, so they never replace the cached shell below.
    return;
  }
  if (req.mode === 'navigate') {
    // Network first, so a new version is picked up; the cached shell offline.
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(SHELL).then((c) => c.put('./', copy));
          return res;
        })
        .catch(() => caches.match('./', { ignoreSearch: true }).then((r) => r || caches.match('index.html'))),
    );
    return;
  }
  // Everything else: cache first (this version's shell before older first-use copies), then the network (and remember it).
  const image = req.destination === 'image' || /\.(png|jpe?g|webp|gif)$/i.test(url.pathname);
  event.respondWith(
    caches
      .open(SHELL)
      .then((c) => c.match(req, { ignoreSearch: true }))
      .then((hit) => hit || caches.match(req, { ignoreSearch: true }))
      .then(
        (hit) =>
          hit ||
          fetch(req)
            .then((res) => {
              if (res.ok && res.type === 'basic' && !req.headers.has('range')) {
                const copy = res.clone();
                const p = rel(req.url);
                caches.open(p && KNOWN.has(p) ? SHELL : ASSETS).then((c) => c.put(req, copy));
              }
              return res;
            })
            .catch((err) => {
              // Offline and not saved yet: an empty picture instead of the broken-image mark (it is tried again next time)
              if (image) return new Response(BLANK, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' } });
              throw err;
            }),
      ),
  );
});
