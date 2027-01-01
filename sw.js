const CACHE='koun-v0.11.76-regular-headings';
const FILES=["./app.css","./app.js","./day-motion.js","./engine.js","./icon-192.png","./icon-512.png","./icon.svg","./index.html","./japan-data.js","./manifest.webmanifest","./map.js","./radar.js","./seasonal.js"];
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(async c=>{for(const f of FILES){const r=await fetch(f,{cache:'reload'});if(!r.ok||r.redirected)throw Error('認証済みの配信が必要です');await c.put(f,r);}}).then(()=>self.skipWaiting()));});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('koun-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET'||new URL(req.url).origin!==self.location.origin)return;
 if(req.mode==='navigate'){event.respondWith(fetch(req).catch(()=>caches.match('./index.html')));return;}
 const url=new URL(req.url);
 if(FILES.some(f=>new URL(f,self.registration.scope).href===url.href))event.respondWith(caches.match(req).then(r=>r||fetch(req)));
});
