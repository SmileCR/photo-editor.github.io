const C="vyriz-v18",SHELL=["./","index.html","ai.js","ort/ort.wasm.min.js","ort/ort-wasm-simd-threaded.mjs","ort/ort-wasm-simd-threaded.wasm","manifest.webmanifest","icon-192.png","hero.png"];
self.addEventListener("install",e=>e.waitUntil(caches.open(C).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil((async()=>{const keys=await caches.keys();await Promise.all(keys.filter(k=>k.startsWith("vyriz-")&&k!==C).map(k=>caches.delete(k)));await clients.claim()})()));
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);if(e.request.method!="GET"||u.origin!=location.origin||/\.onnx(?:_data)?$/.test(u.pathname))return;
 e.respondWith(caches.open(C).then(async c=>{const hit=await c.match(e.request),net=fetch(e.request).then(r=>{if(r.ok)c.put(e.request,r.clone());return r}).catch(()=>hit);return hit||net}))});
