'use strict';
const PREFIX='ri88-public-app-';
const CACHE=PREFIX+'v3';
const ROOT=new URL(self.registration.scope);
const names=['index.html','app.css?v=2','app.js?v=2','manifest.webmanifest','assets/icon.svg','assets/icon-180.png','assets/icon-192.png','assets/icon-512.png','assets/icon-maskable.png','assets/ri88-display.woff2','assets/ri88-text.woff2','assets/ri88-sans-medium.woff2',...['ai','mkt','cx','build','lab'].flatMap(n=>['assets/r8-'+n+'.svg','assets/r8-'+n+'-dark.svg'])];
const assets=new Set(names.map(p=>new URL(p,ROOT).href));
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll([...assets])).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==ROOT.origin||!url.pathname.startsWith(ROOT.pathname))return;
 // Network-first only for our navigation and fixed shell assets. Never cache editorial content, auth, APIs, or visitor records.
 if(request.mode==='navigate'){
   event.respondWith(fetch(request).catch(()=>caches.match(new URL('index.html',ROOT).href)));return;
 }
 if(!assets.has(url.href))return;
 event.respondWith(fetch(request).then(async response=>{if(response.ok){try{await caches.open(CACHE).then(cache=>cache.put(request,response.clone()));}catch{}}return response;}).catch(()=>caches.match(request)));
});
