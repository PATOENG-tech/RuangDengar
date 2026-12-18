// A damped height field. The local slope bends the printed dot grid.
(()=>{
 const surface=document.createElement('canvas');
 surface.setAttribute('aria-hidden','true');
 surface.className='riak';
 const ctx=surface.getContext('2d');
 if(!ctx)return;
 document.body.prepend(surface);
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let w,h,g,n,m,level,velocity,scratch,frame=0,previous,clock=0,lastInput=0;
 // Three bands of audio history travel through staggered parts of the grid.
 const memory=new Float32Array(96*3),smooth=[0,0,0],input=[0,0,0];
 let head=0,lastAudio=-Infinity,field,travel=0;
 function prepare(){
   field=new Float32Array(n*m*6);
   for(let j=1;j<m-1;j++)for(let i=1;i<n-1;i++){
    const x=(i-1.5)*g/w,y=(j-1.5)*g/h,k=(j*n+i)*6;
    const u=x+.09*Math.sin(7*y+3*x)+.04*Math.cos(11*x-5*y);
    const v=y+.115*Math.cos(6*x-3*y)+.05*Math.sin(9*y+2*x);
    field[k]=Math.max(0,Math.min(49,5+u*33+v*7));
    field[k+1]=Math.max(0,Math.min(52,8+(1-u)*27+v*12));
    field[k+2]=Math.max(0,Math.min(48,5+(1-v)*35+u*5));
    field[k+3]=Math.sin(5.5*v+3*u);
    field[k+4]=Math.cos(7*u-2*v);
    field[k+5]=Math.sin(4*u+5*v)
   }
 }
 function sample(lag,band){
   const count=lag|0,t=lag-count,i=(head-count+96)%96;
   return memory[3*i+band]*(1-t)+memory[3*((i+95)%96)+band]*t
 }
 function record(time){
   head=(head+1)%96;
   for(let b=0;b<3;b++){
    const target=time-lastAudio<90?input[b]:0;
    smooth[b]+=(target-smooth[b])*(target>smooth[b]?.205:.092);
    memory[3*head+b]=smooth[b]
   }
   travel+=.023*smooth[0]+.015*smooth[1]+.012*smooth[2]
 }
 window.bassFlow=(a,b,c)=>{
   if(reduced.matches||document.hidden)return;
   lastInput=lastAudio=performance.now();
   input[0]=a;input[1]=b;input[2]=c;
   if(!frame)frame=requestAnimationFrame(loop)
 };
 window.clearBass=()=>{lastAudio=-Infinity;input.fill(0)};

 function reset(){
   cancelAnimationFrame(frame);frame=0;previous=null;clock=0;
   w=innerWidth;h=innerHeight;
   const ratio=Math.min(devicePixelRatio||1,2,Math.sqrt(5000000/(w*h)));
   surface.width=Math.round(w*ratio);surface.height=Math.round(h*ratio);
   ctx.setTransform(surface.width/w,0,0,surface.height/h,0,0);
   g=Math.max(w<640?13:15,Math.ceil(Math.sqrt(w*h/16000)));
   n=Math.ceil(w/g)+4;m=Math.ceil(h/g)+4;
   level=new Float32Array(n*m);velocity=new Float32Array(n*m);scratch=new Float32Array(n*m);
   prepare();memory.fill(0);smooth.fill(0);draw();
 }
 function draw(){
   ctx.clearRect(0,0,w,h);
   const music=!!document.querySelector('main #content');
   const nowPlaying=performance.now()-lastInput<2200;
   const size=music?1.22:.96;
   ctx.fillStyle=music?'rgba(22,48,45,.285)':'rgba(23,67,55,.18)';
   const a=Math.cos(travel),b=Math.sin(travel);
   ctx.beginPath();
   for(let j=1;j<m-1;j++)for(let i=1;i<n-1;i++){
     const k=j*n+i,f=k*6;
     let x=(i-1.5)*g,y=(j-1.5)*g;
     const dx=level[k-1]-level[k+1],dy=level[k-n]-level[k+n];
     const shift=g*1.18/(.9+Math.sqrt(dx*dx+dy*dy));
     x-=dx*shift;y-=dy*shift;
     if(music&&nowPlaying){
      const low=sample(field[f],0),mid=sample(field[f+1],1),hi=sample(field[f+2],2);
      const u=field[f+3],v=field[f+4],z=field[f+5];
      x+=g*(low*(.86*u+.56*a)+mid*(.62*v-.46*b)+hi*.55*z);
      y+=g*(low*(.84*v+.5*b)+mid*(.68*z+.52*a)-hi*.69*u);
     }
     ctx.moveTo(x+size,y);ctx.arc(x,y,size,0,Math.PI*2)
   }
   ctx.fill()
 }
 function step(){
   for(let j=1;j<m-1;j++)for(let k=j*n+1;k<(j+1)*n-1;k++){
     const lap=level[k-1]+level[k+1]+level[k-n]+level[k+n]-4*level[k];
     velocity[k]=(velocity[k]+.21*lap-.014*level[k])*.93;
     scratch[k]=level[k]+velocity[k]
   }
   [level,scratch]=[scratch,level]
 }
 function loop(now){
   frame=0;
   if(now-lastInput>2200){level.fill(0);velocity.fill(0);memory.fill(0);smooth.fill(0);draw();clock=0;return}
   if(!clock)clock=now-16.67;
   clock=Math.max(clock,now-66.7);
   while(clock+16.66<=now){step();record(clock);clock+=16.66}
   draw(now);frame=requestAnimationFrame(loop)
 }
 function pulse(x,y,amount){
   x=x/g+1.5;y=y/g+1.5;
   for(let j=Math.max(1,Math.floor(y)-4);j<=Math.min(m-2,y+4);j++)
    for(let i=Math.max(1,Math.floor(x)-4);i<=Math.min(n-2,x+4);i++){
      const d=(i-x)**2+(j-y)**2,k=j*n+i;
      velocity[k]=Math.max(-1.4,velocity[k]-amount*Math.exp(-d*.29))
    }
 }
 function trace(e){
   if(reduced.matches||!e.isPrimary||document.hidden)return;
   const x=e.clientX,y=e.clientY,t=performance.now(),down=e.type==='pointerdown';
   if(!previous||t-lastInput>160||previous.id!==e.pointerId||down)previous={x,y};
   const dx=x-previous.x,dy=y-previous.y,len=Math.hypot(dx,dy);
   if(down)pulse(x,y,1.15);
   else if(len>0&&len<Math.max(w,h)*.68){
    const count=Math.ceil(len/g);
    for(let i=1;i<=count;i++)pulse(previous.x+dx*i/count,previous.y+dy*i/count,.39*len/(g*count))
   }
   previous={x,y,id:e.pointerId};lastInput=t;
   if(!frame)frame=requestAnimationFrame(loop)
 }
 for(const event of ['pointermove','pointerdown'])window.addEventListener(event,trace,{passive:true});
 document.addEventListener('pointerleave',()=>previous=null);
 window.addEventListener('resize',reset);
 reduced.addEventListener('change',reset);
 document.addEventListener('visibilitychange',reset);
 reset()
})();
