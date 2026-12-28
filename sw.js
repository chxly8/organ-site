// 1) 여러 CPU 코어를 쓰는 데 필요한 헤더를 붙이고 2) 큰 모델 파일을 기기에 저장해 다음부터 바로 연다.
const C='organ-v1',KEEP=/\/(models|py|ort|vendor)\//;
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k!==C&&k.startsWith('organ-'))await caches.delete(k);await self.clients.claim()})()));
const wrap=r=>{if(!r||r.status===0)return r;const h=new Headers(r.headers);h.set('Cross-Origin-Opener-Policy','same-origin');h.set('Cross-Origin-Embedder-Policy','require-corp');h.set('Cross-Origin-Resource-Policy','cross-origin');return new Response(r.body,{status:r.status,statusText:r.statusText,headers:h})};
self.addEventListener('fetch',e=>{const q=e.request,u=new URL(q.url);if(q.method!=='GET'||u.origin!==location.origin)return;
  e.respondWith((async()=>{
    if(!KEEP.test(u.pathname))return wrap(await fetch(q));
    let c=null;try{c=await caches.open(C);const hit=await c.match(q.url);if(hit)return wrap(hit)}catch{}
    const r=await fetch(q);if(c&&r.status===200){const k=r.clone();e.waitUntil(c.put(q.url,k).catch(()=>{}))}
    return wrap(r)})())});
