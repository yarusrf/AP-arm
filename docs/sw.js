const CACHE='armavir-address-v6';
const CORE=['./','./index.html','./tariffs.html','./style.css','./app.js','./manifest.webmanifest','./icon-192.png','./icon-512.png','./data/index.json'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('armavir-address-') && key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  const scope=new URL(self.registration.scope);
  const path=url.pathname.slice(scope.pathname.length);
  const item=CORE.includes('./'+path) || /^data\/\d+\.json$/u.test(path);
  if(event.request.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname)||!item)return;
  event.respondWith(caches.open(CACHE).then(async cache=>{
    const saved=await cache.match(event.request);
    if(saved)return saved;
    const response=await fetch(event.request);
    if(response.ok && !response.redirected) await cache.put(event.request,response.clone());
    return response;
  }));
});
