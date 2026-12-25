/* Haba service worker
   Keeps the app shell available offline while always preferring fresh
   content when online. Feed data itself lives in IndexedDB (haba-offline).
   Keep this file in the same folder as index.html. */
const VERSION='haba-v2';
const SHELL_CACHE=VERSION+'-shell';
const RUNTIME_CACHE=VERSION+'-runtime';
const IMAGE_CACHE=VERSION+'-images';
const CURRENT_CACHES=[SHELL_CACHE,RUNTIME_CACHE,IMAGE_CACHE];
const SHELL_URL=new URL('index.html',self.registration.scope).href;
const ROOT_URL=self.registration.scope;
const PRECACHE=[
 SHELL_URL,
 ROOT_URL,
 'https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js',
 'https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js',
 'https://www.gstatic.com/firebasejs/10.8.1/firebase-database.js',
 'https://www.gstatic.com/firebasejs/10.8.1/firebase-storage.js',
 'https://fonts.googleapis.com/css2?family=Michroma&display=swap'
];
const MAX_IMAGES=120;

self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(SHELL_CACHE);
  /* Cache each file on its own so one failure cannot block the rest. */
  await Promise.allSettled([
   ...PRECACHE.map(url=>cache.add(new Request(url,{cache:'reload'}))),
   precacheFont(cache)
  ]);
  await self.skipWaiting();
 })());
});

/* Cache the Michroma font file itself, not just its CSS. */
async function precacheFont(cache){
 try{
  const cssUrl='https://fonts.googleapis.com/css2?family=Michroma&display=swap';
  const response=await fetch(cssUrl);
  if(!response.ok)return;
  const css=await response.clone().text();
  await cache.put(cssUrl,response);
  const urls=[...css.matchAll(/url\((https:[^)]+)\)/g)].map(m=>m[1]);
  await Promise.allSettled(urls.map(url=>cache.add(url)));
 }catch{}
}

self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys
   .filter(key=>key.startsWith('haba-')&&!CURRENT_CACHES.includes(key))
   .map(key=>caches.delete(key)));
  await self.clients.claim();
 })());
});

self.addEventListener('message',event=>{
 if(event.data&&event.data.type==='SKIP_WAITING')self.skipWaiting();
});

function cacheable(response){
 return response&&(response.ok||response.type==='opaque');
}

async function trimCache(cacheName,maxEntries){
 const cache=await caches.open(cacheName);
 const keys=await cache.keys();
 for(let i=0;i<keys.length-maxEntries;i++)await cache.delete(keys[i]);
}

async function cacheFirst(request,cacheName,maxEntries){
 const cache=await caches.open(cacheName);
 const cached=await cache.match(request);
 if(cached)return cached;
 const response=await fetch(request);
 if(cacheable(response)){
  await cache.put(request,response.clone());
  if(maxEntries)trimCache(cacheName,maxEntries);
 }
 return response;
}

async function staleWhileRevalidate(request,cacheName){
 const cache=await caches.open(cacheName);
 const cached=await cache.match(request);
 const network=fetch(request).then(response=>{
  if(cacheable(response))cache.put(request,response.clone());
  return response;
 }).catch(()=>cached);
 return cached||network;
}

/* Page loads: fresh from network when online, cached shell when offline.
   If the network hangs, fall back to cache after 3.5s while the fetch
   keeps going in the background to refresh the cache. */
async function handleNavigation(request){
 const cache=await caches.open(SHELL_CACHE);
 const cached=await cache.match(SHELL_URL,{ignoreSearch:true})
  ||await cache.match(ROOT_URL,{ignoreSearch:true});
 const network=fetch(request).then(response=>{
  if(response&&response.ok)cache.put(SHELL_URL,response.clone());
  return response;
 });
 if(!cached)return network;
 try{
  return await Promise.race([
   network,
   new Promise((_,reject)=>setTimeout(reject,3500))
  ]);
 }catch{
  return cached;
 }
}

self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET')return;
 /* Never touch video/audio or range requests: streaming and seeking
    must stay exactly as the browser and Firebase Storage handle them. */
 if(request.headers.has('range'))return;
 if(request.destination==='video'||request.destination==='audio')return;

 const url=new URL(request.url);

 if(request.mode==='navigate'){
  event.respondWith(handleNavigation(request));
  return;
 }

 /* Let the browser handle service worker updates itself. */
 if(url.origin===self.location.origin&&url.pathname.endsWith('/sw.js'))return;

 /* Firebase data and auth always go to the network. */
 if(url.hostname.endsWith('.firebaseio.com')
  ||url.hostname==='identitytoolkit.googleapis.com'
  ||url.hostname==='securetoken.googleapis.com')return;

 /* Firebase SDK modules: version pinned, cache first. */
 if(url.hostname==='www.gstatic.com'&&url.pathname.startsWith('/firebasejs/')){
  event.respondWith(cacheFirst(request,SHELL_CACHE));
  return;
 }

 /* Google Fonts CSS and font files. */
 if(url.hostname==='fonts.googleapis.com'||url.hostname==='fonts.gstatic.com'){
  event.respondWith(staleWhileRevalidate(request,RUNTIME_CACHE));
  return;
 }

 /* Post and profile images: cache as viewed so the saved feed
    still shows pictures offline. */
 if(request.destination==='image'){
  event.respondWith(cacheFirst(request,IMAGE_CACHE,MAX_IMAGES));
  return;
 }

 /* Same-origin static assets. */
 if(url.origin===self.location.origin){
  event.respondWith(staleWhileRevalidate(request,RUNTIME_CACHE));
  return;
 }

 /* Cross-origin scripts, styles and fonts. */
 if(['script','style','font','worker'].includes(request.destination)){
  event.respondWith(staleWhileRevalidate(request,RUNTIME_CACHE));
 }
});
