/* Online: always revalidate from the network, bypass the HTTP disk cache for
   app code. Offline: only this release's own cache, never another release. */
const REV='paper-mask48';
const PREFIX='living-ocean-static-'+encodeURIComponent(self.registration.scope)+'-';
const CACHE=PREFIX+REV;
const CODE=['style.css','vision.js','vision-worker.js','kelp-assets.js','kelp.js','engine.js','demo.js','app.js'];
const FILES=['./','index.html',...CODE.map(p=>p+'?rev='+REV),'drawing-sheet.html','그림_용지_A4.pdf','assets/ocean.webp','assets/reef-middle.webp','assets/reef-front.webp','assets/mid_left.webp','assets/mid_leftlow.webp','assets/mid_mid.webp','assets/mid_midright.webp','assets/mid_right.webp','assets/front_leftlow.webp','assets/front_lefttop.webp','assets/front_rightlow.webp','assets/front_righttop.webp','assets/bgm.mp3','assets/ambient.mp3','assets/splash.mp3','assets/bubbles.mp3','assets/sand.mp3','assets/icon.svg'];
const urls=FILES.map(p=>new URL(p,self.registration.scope).href);
const allowed=new Set(urls.map(p=>new URL(p).pathname));
const codePaths=new Set(CODE.map(p=>new URL(p,self.registration.scope).pathname));
self.addEventListener('install',e=>e.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  // Atomic addAll: a failed download must not replace a working release.
  await cache.addAll(urls.map(url=>new Request(url,{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k!==CACHE&&(k.startsWith(PREFIX)||/^living-ocean-static-\d+$/.test(k))).map(k=>caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
  const req=e.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==self.location.origin||!allowed.has(url.pathname))return;
  // Never return an old version of executable code as an offline fallback.
  const canonical=codePaths.has(url.pathname)?url.pathname+'?rev='+REV:url.pathname;
  const key=new URL(canonical,url.origin).href;
  if(codePaths.has(url.pathname)&&url.search!==('?rev='+REV)){
    // A page still controlled by an earlier release may request old query strings.
    // Online, load from the network; offline, do not mix releases.
    e.respondWith(fetch(req,{cache:'no-store'}));return;
  }
  e.respondWith((async()=>{
    try{
      const r=await fetch(req,{cache:codePaths.has(url.pathname)||req.mode==='navigate'?'no-store':'no-cache'});
      // Do not overwrite the install snapshot with a later release's HTML/code.
      return r;
    }catch(err){
      const cache=await caches.open(CACHE);return (await cache.match(key))||Response.error();
    }
  })());
});
