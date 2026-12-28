// 1) 여러 CPU 코어를 쓰는 데 필요한 헤더를 붙이고 2) 큰 모델 파일을 기기에 저장해 다음부터 바로 연다.
const C='organ-v1',SHELL='organ-shell',KEEP=/\/(models|ort|vendor)\/|\/py\/(?!driver\.py)/;
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k!==C&&k!==SHELL&&k.startsWith('organ-'))await caches.delete(k);await self.clients.claim()})()));
const wrap=r=>{if(!r||r.status===0)return r;const h=new Headers(r.headers);h.set('Cross-Origin-Opener-Policy','same-origin');h.set('Cross-Origin-Embedder-Policy','require-corp');h.set('Cross-Origin-Resource-Policy','cross-origin');return new Response(r.body,{status:r.status,statusText:r.statusText,headers:h})};
self.addEventListener('fetch',e=>{const q=e.request,u=new URL(q.url);if(q.method!=='GET'||u.origin!==location.origin)return;
  e.respondWith((async()=>{
    if(!KEEP.test(u.pathname)){ // 화면은 늘 새것을 받고, 인터넷이 없으면 저장해 둔 것으로 연다
      const key=u.origin+u.pathname;
      try{const r=await fetch(q);if(r.status===200){const k=r.clone();e.waitUntil(caches.open(SHELL).then(c=>c.put(key,k)).catch(()=>{}))}return wrap(r)}
      catch(err){const hit=await (await caches.open(SHELL)).match(key);if(hit)return wrap(hit);throw err}}
    let c=null;try{c=await caches.open(C);const hit=await c.match(q.url);if(hit)return wrap(hit)}catch{}
    const r=await fetch(q);if(c&&r.status===200){const k=r.clone();e.waitUntil(c.put(q.url,k).catch(()=>{}))}
    return wrap(r)})())});
