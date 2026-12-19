const albumTheme=(()=>{
 let current="";
 const colors=new Map();
 function apply([r,g,b]){
  const root=document.body.style;
  const blend=(v,p)=>[r,g,b].map(x=>Math.round(x*p+v*(1-p))).join(' ');
  root.setProperty('--base',blend(245,.58));
  root.setProperty('--halo',blend(249,.76));
  root.setProperty('--deep',blend(9,.31));
  root.setProperty('--accent',blend(20,.5))
 }
 return function(t,mode){
  const demo=mode==='demo',k=demo?t.pic:0;
  const id=demo?'d'+k:t.img||'none';
  if(id===current)return;
  current=id;
  if(colors.has(id))return apply(colors.get(id));
  const fallback=[93,145,128];
  if(!demo&&!t.img)return apply(fallback);
  const img=new Image();
  img.onload=()=>{
   const c=document.createElement('canvas');c.width=c.height=36;
   const ctx=c.getContext('2d');
   const w=img.width/(demo?3:1),h=img.height/(demo?3:1);
   ctx.drawImage(img,(k%3)*w,Math.floor(k/3)*h,w,h,0,0,36,36);
   const data=ctx.getImageData(0,0,36,36).data;
   const buckets=new Map();
   for(let i=0;i<data.length;i+=4){
    let r=data[i],g=data[i+1],b=data[i+2],mx=Math.max(r,g,b),min=Math.min(r,g,b),d=mx-min;
    if(data[i+3]<128||mx<24||min>239)continue;
    const hue=d<18?99:Math.round(2*(mx===r?(g-b)/d:mx===g?2+(b-r)/d:4+(r-g)/d)+12)%12;
    const p=buckets.get(hue)||[0,0,0,0],weight=(d+16)**1.4;
    p[0]+=weight*r;p[1]+=weight*g;p[2]+=weight*b;p[3]+=weight;buckets.set(hue,p)
   }
   const best=[...buckets.values()].sort((a,b)=>b[3]-a[3])[0];
   const rgb=best?best.slice(0,3).map(v=>v/best[3]):fallback;
   colors.set(id,rgb);if(current===id)apply(rgb)
  };
  img.onerror=()=>{if(current===id)apply(fallback)};
  img.src=demo?'assets/covers.webp':t.img
 }
})();
function attachBass(media){
 let context,analyser,samples,job=0,last=0,peak=.01;
 function init(){
  try{
   if(!context){
    const AC=window.AudioContext||window.webkitAudioContext;
    if(!AC)return;
    context=new AC();
    analyser=context.createAnalyser();
    analyser.fftSize=2048;analyser.smoothingTimeConstant=.12;
    samples=new Float32Array(analyser.frequencyBinCount);
    const source=context.createMediaElementSource(media);
    source.connect(context.destination);
    source.connect(analyser)
   }
   if(context.state==='suspended')context.resume().catch(()=>{});
  }catch{}
 }
 for(const event of ['pointerdown','keydown','touchend'])document.addEventListener(event,init,{capture:true,passive:true});
 function measure(now){
  job=0;
  if(media.paused||media.ended||!analyser)return;
  job=requestAnimationFrame(measure);
  if(media.muted||!media.volume||document.hidden||!document.body.classList.contains('shelved')||reducedMotion.matches)return;
  analyser.getFloatFrequencyData(samples);
  const bin=context.sampleRate/analyser.fftSize;
  const bands=[0,0,0];
  for(let k=Math.max(1,Math.round(35/bin));k<=Math.round(150/bin);k++){
   const hz=k*bin;
   bands[hz<64?0:hz<102?1:2]+=10**(samples[k]/10)
  }
  const energy=Math.sqrt(bands[0]+bands[1]+bands[2]);
  peak=Math.max(.006,energy,peak*Math.exp(-Math.min(now-last,100)/2600));
  last=now;
  const values=bands.map(v=>Math.pow(Math.max(0,Math.sqrt(v)-.00045)/peak,.68));
  if(energy>.0007)window.bassFlow?.(...values)
 }
 function reset(){last=0;peak=.01;window.clearBass?.()}
 media.addEventListener('playing',()=>{if(!job)job=requestAnimationFrame(measure)});
 media.addEventListener('pause',()=>{cancelAnimationFrame(job);job=0;reset()});
 for(const name of ['seeking','emptied'])media.addEventListener(name,reset)
}
