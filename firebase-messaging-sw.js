/* firebase-messaging-sw.js — Haba service worker: offline app shell + asset cache
 * + push notifications. (Registered by app.js as the FCM service worker.)
 *
 * Caching:
 *  • index.html  → opens instantly from the on-device copy, refreshed quietly in the background.
 *  • Firebase SDK modules, Google Fonts, same-origin static files → cached for offline boot.
 *  • Firebase Storage images → cached on first view (latest 250).
 * Never touches non-GET / range requests, RTDB/Auth/Firestore traffic, or /__/ routes.
 *
 * Push (mirrors the official FCM service-worker protocol so app.js works unchanged):
 *  • a visible app window receives {isFirebaseMessaging:true, messageType:'push-received'}
 *    and Haba's own onMessage handler decides whether to show anything;
 *  • with no visible window, the SW shows the notification itself;
 *  • a click focuses/opens the app and posts {type:'open-chat'} (existing app.js listener)
 *    or {type:'open-group'}, plus {type:'notification-reply'} for the Reply action;
 *  • if the app had to be freshly opened, the click is remembered for 2 minutes and the
 *    page asks for it once signed in ({type:'notification-pending-get'} — see the
 *    notification-click bridge appended to the end of app.js).
 */
const HABA_SW_VERSION = 'v1';
const HABA_SHELL = 'haba-shell-' + HABA_SW_VERSION;
const HABA_LIBS = 'haba-libs-' + HABA_SW_VERSION;
const HABA_IMGS = 'haba-imgs-' + HABA_SW_VERSION;
const HABA_IMG_MAX = 250;

const habaScopeUrl = self.registration.scope;                 // e.g. https://app.example.com/
const habaScopePath = new URL(habaScopeUrl).pathname;         // e.g. /

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(HABA_SHELL)
            .then((cache) => cache.add(new Request(habaScopeUrl, { cache: 'reload' })))
            .catch(() => { /* offline install: shell gets cached on the next online open */ })
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys
                .filter((k) => k.startsWith('haba-') && ![HABA_SHELL, HABA_LIBS, HABA_IMGS].includes(k))
                .map((k) => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

async function habaTrim(cache, max) {
    const keys = await cache.keys();
    for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]); // oldest first
}

// index.html: serve the saved copy now, refresh it in the background.
async function habaNavigate(event) {
    const cache = await caches.open(HABA_SHELL);
    const cached = await cache.match(habaScopeUrl, { ignoreSearch: true });
    const refresh = fetch(new Request(habaScopeUrl, { cache: 'no-cache' }))
        .then((res) => {
            if (res && res.ok && !res.redirected) cache.put(habaScopeUrl, res.clone());
            return res;
        })
        .catch(() => null);
    if (cached) { event.waitUntil(refresh); return cached; }
    const fresh = await refresh;
    return fresh || new Response('You are offline and Haba has not been saved on this device yet.', {
        status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
}

// Generic stale-while-revalidate for static files / SDK modules / fonts.
async function habaStaleWhileRevalidate(event, cacheName) {
    const req = event.request;
    const cache = await caches.open(cacheName);
    const cached = await cache.match(req);
    const refresh = fetch(req)
        .then((res) => {
            if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
            return res;
        })
        .catch(() => null);
    if (cached) { event.waitUntil(refresh); return cached; }
    return (await refresh) || Response.error();
}

// Storage images: cache-first (their URLs carry an immutable access token).
async function habaImage(event) {
    const req = event.request;
    const cache = await caches.open(HABA_IMGS);
    const hit = await cache.match(req.url);
    if (hit) return hit;
    try {
        // A CORS fetch gives a normal (non-opaque) response, so it stores at its real size.
        const res = await fetch(req.url, { mode: 'cors', credentials: 'omit' });
        if (res && res.status === 200) {
            event.waitUntil(cache.put(req.url, res.clone()).then(() => habaTrim(cache, HABA_IMG_MAX)));
        }
        return res;
    } catch (e) {
        try { return await fetch(req); } catch (e2) { return Response.error(); }
    }
}

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET' || req.headers.has('range')) return;
    let url;
    try { url = new URL(req.url); } catch (e) { return; }

    if (url.origin === self.location.origin) {
        if (url.pathname.startsWith('/__/')) return;                                   // Firebase Hosting reserved routes
        if (/\/(firebase-messaging-sw|haba-offline)\.js$/.test(url.pathname)) return;  // let the browser manage SW scripts
        if (req.mode === 'navigate') {
            const isShell = url.pathname === habaScopePath || url.pathname === habaScopePath + 'index.html';
            if (isShell) event.respondWith(habaNavigate(event));
            return;
        }
        event.respondWith(habaStaleWhileRevalidate(event, HABA_SHELL));
        return;
    }

    if ((url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/')) ||
        url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
        event.respondWith(habaStaleWhileRevalidate(event, HABA_LIBS));
        return;
    }

    if (url.hostname === 'firebasestorage.googleapis.com' && req.destination === 'image') {
        event.respondWith(habaImage(event));
    }
});

/* ---------- push notifications ------------------------------------------------------ */
const HABA_PENDING_CACHE = 'pending-click-v1';   // deliberately not 'haba-*': activate() prunes those
const HABA_PENDING_URL = './notification-click';
const HABA_PENDING_TTL = 120000;                 // a remembered click is valid for 2 minutes
const HABA_DEFAULT_ICON = 'data:image/png;base64,' + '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';

self.addEventListener('push', (event) => {
    event.waitUntil(habaOnPush(event));
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    if (event.action === 'close') return;        // "Dismiss" — already closed above, nothing else to do
    const data = (event.notification && event.notification.data) || {};
    const reply = event.action === 'reply' && typeof event.reply === 'string' ? event.reply.trim() : '';
    event.waitUntil(habaOnNotificationClick(data, reply));
});

self.addEventListener('message', (event) => {
    if (!event.data || event.data.type !== 'notification-pending-get') return;
    event.waitUntil(habaServePendingClick(event.source));
});

async function habaOnPush(event) {
    let payload = null;
    try { payload = event.data ? event.data.json() : null; } catch (e) { return; }   // undecodable ping → ignore
    if (!payload || typeof payload !== 'object') return;

    // Foreground: a visible window exists → hand the payload to the page so the app's own
    // onMessage handler decides (exactly what the official FCM SDK does). Otherwise the
    // message would be dropped, because the page SDK only learns about pushes via this message.
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const visible = wins.filter((c) => c.visibilityState === 'visible' && !c.url.startsWith('chrome-extension://'));
    if (visible.length) {
        const msg = Object.assign({}, payload, { isFirebaseMessaging: true, messageType: 'push-received' });
        for (const c of visible) c.postMessage(msg);
        return;
    }

    const n = habaBuildNotification(payload);
    await self.registration.showNotification(n.title, n.options);
}

// Builds title/options from either an FCM `notification` block or the app's data-only
// payloads ({title, body, icon, url, chatUid, groupId}) — same shape the foreground
// path in app.js builds, including the per-conversation tag so repeats coalesce.
function habaBuildNotification(payload) {
    const data = payload.data && typeof payload.data === 'object' ? payload.data : {};
    const notif = payload.notification && typeof payload.notification === 'object' ? payload.notification : {};
    const uid = String(data.chatUid || data.uid || '');
    const groupId = String(data.groupId || '');
    const title = String(notif.title || data.title || 'New Message');
    return {
        title,
        options: {
            body: String(notif.body || data.body || ''),
            icon: String(notif.icon || data.icon || HABA_DEFAULT_ICON),
            badge: HABA_DEFAULT_ICON,
            tag: String(data.tag || (groupId ? 'group-' + groupId : uid ? 'chat-' + uid : 'new-message')),
            vibrate: [30, 40, 30],
            data: { url: String(data.url || '/'), uid, groupId, senderName: title },
            actions: [
                { action: 'reply', title: 'Reply', type: 'text', placeholder: 'Type a message…' },
                { action: 'close', title: 'Dismiss' }
            ]
        }
    };
}

async function habaOnNotificationClick(data, reply) {
    const uid = String(data.uid || '');
    const groupId = String(data.groupId || '');
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (wins.length) {
        // App already open → focus it and say which chat to open (and send any reply).
        const win = wins.find((c) => c.visibilityState === 'visible') || wins[0];
        await win.focus();
        habaPostOpen(win, uid, groupId);
        if (reply) win.postMessage({ type: 'notification-reply', uid, groupId, text: reply });
        return;
    }
    // Nothing open yet → remember the click for the page that is about to boot, then open it.
    // (The freshly opened window's SW message listener is not registered until app.js has
    // loaded, so posting right away would be lost — the page asks for this on sign-in.)
    await habaSavePendingClick({ uid, groupId, reply, ts: Date.now() });
    await self.clients.openWindow(habaAppUrl(data.url));
}

function habaPostOpen(client, uid, groupId) {
    if (uid) client.postMessage({ type: 'open-chat', uid });        // handled by the existing app.js listener
    else if (groupId) client.postMessage({ type: 'open-group', groupId });  // handled by the appended bridge
}

function habaAppUrl(raw) {
    try {
        const u = new URL(String(raw || './'), self.registration.scope);
        if (u.origin === self.location.origin) return u.href;       // never navigate off-origin from a payload
    } catch (e) { /* fall through */ }
    return self.registration.scope;
}

async function habaSavePendingClick(p) {
    try {
        const cache = await caches.open(HABA_PENDING_CACHE);
        await cache.put(HABA_PENDING_URL, new Response(JSON.stringify(p), { headers: { 'Content-Type': 'application/json' } }));
    } catch (e) { /* best effort — worst case the app just opens at its home screen */ }
}

async function habaServePendingClick(client) {
    if (!client) return;
    try {
        const cache = await caches.open(HABA_PENDING_CACHE);
        const hit = await cache.match(HABA_PENDING_URL);
        if (!hit) return;
        await cache.delete(HABA_PENDING_URL);                      // consume once
        const p = await hit.json();
        if (!p || typeof p.ts !== 'number' || Date.now() - p.ts > HABA_PENDING_TTL) return;
        habaPostOpen(client, String(p.uid || ''), String(p.groupId || ''));
        if (p.reply) client.postMessage({ type: 'notification-reply', uid: String(p.uid || ''), groupId: String(p.groupId || ''), text: String(p.reply) });
    } catch (e) { /* best effort */ }
}
