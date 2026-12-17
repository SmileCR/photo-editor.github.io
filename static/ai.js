let sessionPromise,benSessionPromise;
async function loadModel(file){
 const cache=self.caches?await caches.open('model-v1').catch(()=>null):null;
 let r=cache&&await cache.match(file),buf;
 if(r)buf=await r.arrayBuffer();
 else{const resp=await fetch(file);if(!resp.ok)throw Error('Модель не завантажилася. Перевірте інтернет.');
  const total=+resp.headers.get('content-length')||0,rd=resp.body.getReader(),parts=[];let got=0;
  for(;;){const{done,value}=await rd.read();if(done)break;parts.push(value);got+=value.length;if(total)self.onModelProgress?.(Math.min(99,Math.round(100*got/total)))}
  const blob=new Blob(parts);if(cache)await cache.put(file,new Response(blob)).catch(()=>{});buf=await blob.arrayBuffer()}
 ort.env.wasm.wasmPaths=new URL('ort/',location.href).href;ort.env.wasm.numThreads=1;ort.env.wasm.proxy=true;
 return ort.InferenceSession.create(new Uint8Array(buf))}
async function predict(img,model='isnet'){
 const highQuality=model==='ben2',file=highQuality?'ben2.onnx':'model.onnx';
 if(highQuality)benSessionPromise??=loadModel(file).catch(e=>{benSessionPromise=null;throw e});
 else sessionPromise??=loadModel(file).catch(e=>{sessionPromise=null;throw e});
 const s=await(highQuality?benSessionPromise:sessionPromise),S=1024,N=S*S,c=Object.assign(document.createElement('canvas'),{width:S,height:S}),x=c.getContext('2d');
 x.drawImage(img,0,0,S,S);const d=x.getImageData(0,0,S,S),p=d.data,t=new Float32Array(3*N);
 if(highQuality){for(let i=0;i<N;i++)for(let j=0;j<3;j++)t[j*N+i]=p[i*4+j]/255}
 else{let max=1;for(let i=0;i<p.length;i+=4)max=Math.max(max,p[i],p[i+1],p[i+2]);
  for(let i=0;i<N;i++)for(let j=0;j<3;j++)t[j*N+i]=p[i*4+j]/max-.5}
 const result=(await s.run({[s.inputNames[0]]:new ort.Tensor('float32',t,[1,3,S,S])}))[s.outputNames[0]],out=result.data;
 const oh=result.dims[result.dims.length-2],ow=result.dims[result.dims.length-1];
 if(!ow||!oh||ow*oh!==out.length)throw Error('Непідтримуваний формат маски моделі.');
 const mask=Object.assign(document.createElement('canvas'),{width:ow,height:oh}),mx=mask.getContext('2d'),md=mx.createImageData(ow,oh);
 let lo=Infinity,hi=-Infinity;for(let i=0;i<out.length;i++){lo=Math.min(lo,out[i]);hi=Math.max(hi,out[i])}
 for(let i=0;i<out.length;i++){const v=255*(out[i]-lo)/(hi-lo||1);md.data[i*4]=md.data[i*4+1]=md.data[i*4+2]=v;md.data[i*4+3]=255}
 mx.putImageData(md,0,0);return mask}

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
 const cache=self.caches?await caches.open('model-v1').catch(()=>null):null;
 if(cache)await Promise.all(['sam_encoder.onnx','sam_decoder.onnx'].map(n=>cache.delete(n)));
 const get=async n=>{let r=cache&&await cache.match(n);if(!r){r=await fetch(n);if(!r.ok)throw Error('sam missing');if(cache)await cache.put(n,r.clone()).catch(()=>{})}return new Uint8Array(await r.arrayBuffer())};
 ort.env.wasm.wasmPaths=new URL('ort/',location.href).href;ort.env.wasm.numThreads=1;ort.env.wasm.proxy=true;
 const encoderWeights=await get('vision_encoder_q4f16.onnx_data'),decoderWeights=await get('prompt_encoder_mask_decoder_q4f16.onnx_data');
 const enc=await ort.InferenceSession.create(await get('vision_encoder_q4f16.onnx'),{executionProviders:['wasm'],externalData:[{path:'vision_encoder_q4f16.onnx_data',data:encoderWeights}]});
 const dec=await ort.InferenceSession.create(await get('prompt_encoder_mask_decoder_q4f16.onnx'),{executionProviders:['wasm'],externalData:[{path:'prompt_encoder_mask_decoder_q4f16.onnx_data',data:decoderWeights}]});
 return{enc,dec}})().catch(e=>{samP=null;throw e});return samP}
async function samEmbed(img){const{enc}=await samSessions(),r=1024/Math.max(img.width,img.height),w=Math.round(img.width*r),h=Math.round(img.height*r),c=Object.assign(document.createElement('canvas'),{width:w,height:h}),x=c.getContext('2d');
 x.drawImage(img,0,0,w,h);const d=x.getImageData(0,0,w,h).data,t=new Float32Array(3*1024*1024),mean=[.485,.456,.406],std=[.229,.224,.225];
 for(let y=0;y<h;y++)for(let i=0;i<w;i++){const src=(y*w+i)*4,dst=y*1024+i;for(let j=0;j<3;j++)t[j*1024*1024+dst]=(d[src+j]/255-mean[j])/std[j]}
 const o=await enc.run({pixel_values:new ort.Tensor('float32',t,[1,3,1024,1024])}),emb=Object.fromEntries(enc.outputNames.map(n=>[n,o[n]]));return{emb,r,w,h}}
async function samMask(E,points){if(!Array.isArray(points)||!points.length)throw Error('Для AI-штриха потрібна хоча б одна точка.');
 const xy=new Float32Array(points.length*2),labels=new BigInt64Array(points.length);
 points.forEach(([x,y,label],i)=>{if(!Number.isFinite(x)||!Number.isFinite(y)||(label!==0&&label!==1))throw Error('Некоректна підказка AI-штриха.');xy[i*2]=Math.max(0,Math.min(1024,x*E.r));xy[i*2+1]=Math.max(0,Math.min(1024,y*E.r));labels[i]=BigInt(label)});
 const{dec}=await samSessions(),f=(a,s)=>new ort.Tensor('float32',a,s),feeds={};
 for(const[n,t]of Object.entries(E.emb))feeds[n]=f(new Float32Array(t.data),t.dims.slice());
 Object.assign(feeds,{input_points:f(xy,[1,1,points.length,2]),input_labels:new ort.Tensor('int64',labels,[1,1,points.length]),input_boxes:f(new Float32Array(0),[1,0,4])});
 const o=await dec.run(feeds),scores=o.iou_scores.data;let best=0;for(let i=1;i<scores.length;i++)if(scores[i]>scores[best])best=i;
 const mask=o.pred_masks,h=mask.dims[mask.dims.length-2],w=mask.dims[mask.dims.length-1],start=best*h*w;return{data:mask.data.subarray(start,start+h*w),width:w,height:h}}
