let sessionPromise;
async function loadModel(){
 const cache=self.caches?await caches.open('model-v1').catch(()=>null):null;
 let r=cache&&await cache.match('model.onnx'),buf;
 if(r)buf=await r.arrayBuffer();
 else{const resp=await fetch('model.onnx');if(!resp.ok)throw Error('Модель не завантажилася. Перевірте інтернет.');
  const total=+resp.headers.get('content-length')||0,rd=resp.body.getReader(),parts=[];let got=0;
  for(;;){const{done,value}=await rd.read();if(done)break;parts.push(value);got+=value.length;if(total)self.onModelProgress?.(Math.min(99,Math.round(100*got/total)))}
  const blob=new Blob(parts);if(cache)await cache.put('model.onnx',new Response(blob)).catch(()=>{});buf=await blob.arrayBuffer()}
 ort.env.wasm.wasmPaths=new URL('ort/',location.href).href;ort.env.wasm.numThreads=1;ort.env.wasm.proxy=true;
 return ort.InferenceSession.create(new Uint8Array(buf))}
async function predict(img){
 sessionPromise??=loadModel().catch(e=>{sessionPromise=null;throw e});
 const s=await sessionPromise,S=1024,N=S*S,c=Object.assign(document.createElement('canvas'),{width:S,height:S}),x=c.getContext('2d');
 x.drawImage(img,0,0,S,S);const d=x.getImageData(0,0,S,S),p=d.data,t=new Float32Array(3*N);
 let max=1;for(let i=0;i<p.length;i+=4)max=Math.max(max,p[i],p[i+1],p[i+2]);
 for(let i=0;i<N;i++)for(let j=0;j<3;j++)t[j*N+i]=p[i*4+j]/max-.5;
 const out=(await s.run({[s.inputNames[0]]:new ort.Tensor('float32',t,[1,3,S,S])}))[s.outputNames[0]].data;
 let lo=Infinity,hi=-Infinity;for(let i=0;i<N;i++){lo=Math.min(lo,out[i]);hi=Math.max(hi,out[i])}
 for(let i=0;i<N;i++){const v=255*(out[i]-lo)/(hi-lo||1);p[i*4]=p[i*4+1]=p[i*4+2]=v;p[i*4+3]=255}
 x.putImageData(d,0,0);return c}
