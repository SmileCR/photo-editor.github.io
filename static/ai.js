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

let upSession;
async function upscale4(src,onP){
 upSession??=(async()=>{const c=self.caches?await caches.open('model-v1').catch(()=>null):null;let r=c&&await c.match('upscale.onnx');
  if(!r){r=await fetch('upscale.onnx');if(!r.ok)throw Error('upscale model missing');if(c)await c.put('upscale.onnx',r.clone()).catch(()=>{})}
  ort.env.wasm.wasmPaths=new URL('ort/',location.href).href;ort.env.wasm.numThreads=1;ort.env.wasm.proxy=true;
  return ort.InferenceSession.create(new Uint8Array(await r.arrayBuffer()))})().catch(e=>{upSession=null;throw e});
 const s=await upSession,W=src.width,H=src.height,T=160,P=10,mk=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h}),out=mk(W*4,H*4),ox=out.getContext('2d'),sx=src.getContext('2d'),total=Math.ceil(W/T)*Math.ceil(H/T);let n=0;
 for(let ty=0;ty<H;ty+=T)for(let tx=0;tx<W;tx+=T){
  const x0=Math.max(0,tx-P),y0=Math.max(0,ty-P),x1=Math.min(W,tx+T+P),y1=Math.min(H,ty+T+P),w=x1-x0,h=y1-y0,d=sx.getImageData(x0,y0,w,h).data,N=w*h,t=new Float32Array(3*N);
  for(let i=0;i<N;i++)for(let j=0;j<3;j++)t[j*N+i]=d[i*4+j]/255;
  const o=(await s.run({[s.inputNames[0]]:new ort.Tensor('float32',t,[1,3,h,w])}))[s.outputNames[0]].data,ow=w*4,oh=h*4,M=ow*oh,id=new ImageData(ow,oh);
  for(let i=0;i<M;i++){for(let j=0;j<3;j++)id.data[i*4+j]=Math.max(0,Math.min(255,o[j*M+i]*255+.5));id.data[i*4+3]=255}
  const tc=mk(ow,oh);tc.getContext('2d').putImageData(id,0,0);const cw=Math.min(T,W-tx),ch=Math.min(T,H-ty);
  ox.drawImage(tc,(tx-x0)*4,(ty-y0)*4,cw*4,ch*4,tx*4,ty*4,cw*4,ch*4);onP?.(Math.round(100*++n/total))}
 const m=mk(W*4,H*4),mx=m.getContext('2d');mx.imageSmoothingQuality='high';mx.drawImage(src,0,0,W*4,H*4);ox.globalCompositeOperation='destination-in';ox.drawImage(m,0,0);return out}

let samP;
async function samSessions(){samP??=(async()=>{
 const get=async n=>{const c=self.caches?await caches.open('model-v1').catch(()=>null):null;let r=c&&await c.match(n);if(!r){r=await fetch(n);if(!r.ok)throw Error('sam missing');if(c)await c.put(n,r.clone()).catch(()=>{})}return new Uint8Array(await r.arrayBuffer())};
 ort.env.wasm.wasmPaths=new URL('ort/',location.href).href;ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;
 const enc=await ort.InferenceSession.create(await get('sam_encoder.onnx')),dec=await ort.InferenceSession.create(await get('sam_decoder.onnx'));return[enc,dec]})().catch(e=>{samP=null;throw e});return samP}
async function samEmbed(img){const[enc]=await samSessions(),r=1024/Math.max(img.width,img.height),w=Math.round(img.width*r),h=Math.round(img.height*r),c=Object.assign(document.createElement('canvas'),{width:w,height:h}),x=c.getContext('2d');
 x.drawImage(img,0,0,w,h);const d=x.getImageData(0,0,w,h).data,t=new Float32Array(w*h*3);for(let i=0;i<w*h;i++){t[i*3]=d[i*4];t[i*3+1]=d[i*4+1];t[i*3+2]=d[i*4+2]}
 const o=await enc.run({[enc.inputNames[0]]:new ort.Tensor('float32',t,[h,w,3])});return{emb:o[enc.outputNames[0]],r,w,h}}
async function samMask(E,x,y){const[,dec]=await samSessions(),f=(a,s)=>new ort.Tensor('float32',Float32Array.from(a),s);
 const o=await dec.run({image_embeddings:f(E.emb.data,E.emb.dims),point_coords:f([x*E.r,y*E.r,0,0],[1,2,2]),point_labels:f([1,-1],[1,2]),mask_input:f(new Array(65536).fill(0),[1,1,256,256]),has_mask_input:f([0],[1]),orig_im_size:f([E.h,E.w],[2])});
 return(o.masks||o[dec.outputNames[0]]).data}
