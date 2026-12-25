/* Haba Next service worker — offline-first app shell.
   Keeps the UI available offline; Firebase data and auth always hit the network.
   Non-GET requests (including HEAD connectivity probes) bypass this worker. */
const VERSION='haba-next-v1';
const SHELL=VERSION+'-shell', RUNTIME=VERSION+'-runtime', IMAGES=VERSION+'-images';
const KEEP=[SHELL,RUNTIME,IMAGES];
const SCOPE=self.registration.scope;
const SHELL_URL=new URL('index.html',SCOPE).href;
const ROOT_URL=SCOPE;
const PRECACHE=[
 SHELL_URL,ROOT_URL,
 new URL('styles.css',SCOPE).href,
 new URL('app.js',SCOPE).href,
 'https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js',
 'https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js',
 'https://www.gstatic.com/firebasejs/10.8.1/firebase-database.js',
 'https://www.gstatic.com/firebasejs/10.8.1/firebase-storage.js',
 'https://fonts.googleapis.com/css2?family=Michroma&display=swap'
];
const MAX_IMAGES=120;

self.addEventListener('install',e=>{
 e.waitUntil((async()=>{
  const c=await caches.open(SHELL);
  await Promise.allSettled(PRECACHE.map(u=>c.add(new Request(u,{cache:'reload'}))));
  await precacheFont(c);
  await self.skipWaiting();
 })());
});
async function precacheFont(cache){
 try{
  const url='https://fonts.googleapis.com/css2?family=Michroma&display=swap';
  const r=await fetch(url);if(!r.ok)return;
  const css=await r.clone().text();
  await cache.put(url,r);
  await Promise.allSettled([...css.matchAll(/url\((https:[^)]+)\)/g)].map(m=>cache.add(m[1])));
 }catch{}
}
self.addEventListener('activate',e=>{
 e.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k.startsWith('haba-next-')&&!KEEP.includes(k)).map(k=>caches.delete(k)));
  await self.clients.claim();
 })());
});
self.addEventListener('message',e=>{if(e.data?.type==='SKIP_WAITING')self.skipWaiting()});

const ok=r=>r&&(r.ok||r.type==='opaque');
async function trim(name,max){
 const c=await caches.open(name),keys=await c.keys();
 for(let i=0;i<keys.length-max;i++)await c.delete(keys[i]);
}
async function cacheFirst(req,name,max){
 const c=await caches.open(name),hit=await c.match(req);
 if(hit)return hit;
 const r=await fetch(req);
 if(ok(r)){c.put(req,r.clone());if(max)trim(name,max)}
 return r;
}
async function staleWhileRevalidate(req,name){
 const c=await caches.open(name),hit=await c.match(req);
 const net=fetch(req).then(r=>{if(ok(r))c.put(req,r.clone());return r}).catch(()=>hit);
 return hit||net;
}
async function navigate(req){
 const c=await caches.open(SHELL);
 const hit=await c.match(SHELL_URL,{ignoreSearch:true})||await c.match(ROOT_URL,{ignoreSearch:true});
 const net=fetch(req).then(r=>{if(r&&r.ok)c.put(SHELL_URL,r.clone());return r});
 if(!hit)return net;
 try{return await Promise.race([net,new Promise((_,rej)=>setTimeout(rej,3500))])}
 catch{return hit}
}

self.addEventListener('fetch',e=>{
 const req=e.request;
 if(req.method!=='GET')return;                 // HEAD probes & writes go straight to network
 if(req.headers.has('range'))return;
 if(req.destination==='video'||req.destination==='audio')return;
 const u=new URL(req.url);
 if(req.mode==='navigate'){e.respondWith(navigate(req));return}
 if(u.origin===self.location.origin&&u.pathname.endsWith('/sw.js'))return;
 if(u.hostname.endsWith('.firebaseio.com')||u.hostname==='identitytoolkit.googleapis.com'||u.hostname==='securetoken.googleapis.com')return;
 if(u.hostname==='www.gstatic.com'&&u.pathname.startsWith('/firebasejs/')){e.respondWith(cacheFirst(req,SHELL));return}
 if(u.hostname==='fonts.googleapis.com'||u.hostname==='fonts.gstatic.com'){e.respondWith(staleWhileRevalidate(req,RUNTIME));return}
 if(req.destination==='image'){e.respondWith(cacheFirst(req,IMAGES,MAX_IMAGES));return}
 if(u.origin===self.location.origin){e.respondWith(staleWhileRevalidate(req,RUNTIME));return}
 if(['script','style','font','worker'].includes(req.destination)){e.respondWith(staleWhileRevalidate(req,RUNTIME))}
});
