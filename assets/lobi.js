if(document.body.classList.contains('entering')) mountEntrance();
function mountEntrance(){
 const host=document.getElementById("entry");
 host.hidden=false;
 const root=host.attachShadow({mode:"open"});
 const sheet=document.createElement("link");
 sheet.rel="stylesheet";sheet.href="assets/lobi.css?v=090";
 root.append(sheet,document.getElementById("entrance").content.cloneNode(true));
 const el=id=>root.getElementById(id);
 const controls=[...document.querySelectorAll("body>main,body>nav,body>aside,body>footer")];
 for(const node of controls)node.inert=true;
 let ticket=new URLSearchParams(location.hash.slice(1)).get("launch");
 if(ticket)history.replaceState(null,"",location.pathname);
 const offline=location.protocol==="file:";
 let frozen=false,autoStarted=false;
 if(ticket){
  el('manual').hidden=true;el('fast').hidden=false;
  el('fast').textContent="Menghubungkan folder musik di komputer ini…";
  el('enter').firstChild.textContent="Ketuk logo untuk membuka koleksi";
 }
 if(offline){
  el('manual').hidden=true;el('fast').hidden=false;
  el('fast').textContent='Mode pratinjau • 9 album demo. Kamu juga bisa memilih folder FLAC dari menu Buka musik.';
 }
 el('motion').onclick=()=>{
  frozen=!frozen;el('motion').setAttribute('aria-pressed',String(frozen));
  el('motion').textContent=frozen?'Lanjutkan animasi':'Jeda animasi'
 };

const model=el('model'),logo=el('emblem');
const reduced=matchMedia('(prefers-reduced-motion:reduce)');
function layer(i){
 const front=i===10;
 return `<svg aria-hidden="true" viewBox="0 0 160 160" style="transform:translateZ(${i*.66}px)">
 <g fill="none" stroke="${front?'#204c3e':'#0e2c23'}" stroke-linejoin="round" stroke-linecap="round">
 <path stroke-width="9" d="M20 92V75a60 60 0 0 1 120 0v17"/>
 <path stroke-width="9" d="M44 111V74L80 49 116 74V113Q116 121 108 121H91L71 139V121H53Q44 121 44 111Z"/>
 <path stroke-width="18" d="M20 83v22M140 83v22"/>
 </g>
 <path fill="none" stroke="${front?'#eb7825':'#b35012'}" stroke-linecap="round" stroke-width="7" d="M65 91v6M80 81v26M95 87v14"/>
 </svg>`;
}
model.innerHTML=Array.from({length:11},(_,i)=>layer(i)).join('');
logo.onpointermove=e=>{
 if(reduced.matches||frozen)return;
 const r=logo.getBoundingClientRect();
 model.style.setProperty('--x',(0.5-(e.clientY-r.top)/r.height)*24+'deg');
 model.style.setProperty('--y',((e.clientX-r.left)/r.width-0.5)*34+'deg');
};
logo.onpointerleave=()=>{model.style.removeProperty('--x');model.style.removeProperty('--y')};
const song=new Audio('assets/0.flac');song.loop=true;song.volume=.38;
song.onplay=song.onpause=()=>{
 el('soundLabel').textContent=song.paused?'Suara mati':'Suara aktif';
 el('sound').setAttribute('aria-pressed',String(!song.paused));
};
el('sound').onclick=()=>song.paused?song.play().catch(()=>el('soundLabel').textContent='Coba lagi'):song.pause();
window.addEventListener('pagehide',()=>song.pause());
const intro=el('intro'),login=el('login');
const records=[0,1,2,3,4,8].map((k,i)=>{
 const r=document.createElement('div');
 r.className='record';
 r.style.setProperty('--pos',(k%3)*50+'% '+Math.floor(k/3)*50+'%');
 r.innerHTML='<div class="glass"></div><div class="disk"><div class="art"></div><span class="hub"></span></div>';
 el('discs').append(r);return r
});
let phase=0,target=0,busy=false,done=false,px=0,py=0,mx=0,my=0,last=0,clock=0;
const clamp=x=>Math.min(1,Math.max(0,x)),mix=(a,b,f)=>a+(b-a)*f,ease=x=>x*x*x*(10+x*(-15+6*x));
addEventListener('pointermove',e=>{mx=e.clientX/innerWidth-.5;my=e.clientY/innerHeight-.5});
function draw(now){
 if(done)return;
 const dt=Math.min(55,now-(last||now));last=now;
 if(!reduced.matches&&!frozen){clock+=dt*.00068;px+=(mx-px)*(1-Math.exp(-dt/175));py+=(my-py)*(1-Math.exp(-dt/175))}
 const w=innerWidth,h=innerHeight,small=w<761,m=Math.min(w,h);
 phase=reduced.matches?target:phase+Math.sign(target-phase)*Math.min(Math.abs(target-phase),dt/1360);
 const p=ease(phase),t=clock;
 const a=small?[[.91,.19,.43],[.03,.8,.52],[.98,.79,.49],[.04,.17,.42],[-.4,.4,.3],[1.4,.6,.3]]:[[.93,.26,.47],[.065,.73,.49],[.96,.78,.35],[.13,.18,.29],[-.035,.32,.32],[.77,1.02,.32]];
 const b=small?[[.78,.122,.42],[-.04,.89,.58],[1.09,.78,.52],[-.14,.22,.4],[-.4,.5,.28],[1.4,.6,.3]]:[[.731,.485,.495],[-.065,.83,.31],[1.09,.68,.43],[.015,.04,.31],[-.14,.26,.25],[.94,1.09,.39]];
 records.forEach((r,i)=>{
  const size=m*mix(a[i][2],b[i][2],p);
  const drift=(1-p*.76)*(i%2?-1:1);
  const x=mix(a[i][0],b[i][0],p)*w+drift*(px*42+Math.sin(t+i)*9);
  const y=mix(a[i][1],b[i][1],p)*h+drift*(py*36+Math.cos(t*.9+i*3)*10);
  r.style.setProperty('--size',size+'px');
  r.style.transform='translate3d('+(x-size/2)+'px,'+(y-size/2)+'px,0) rotate('+(i===0?p*9:0)+'deg)';
  r.lastChild.style.transform='rotate('+((t*9+i*34+px*18)*(i%2?-1:1)*(1-p*(i===0?1:.4))+p*65*(1-p))+ 'deg)';
  if(i===0)r.firstChild.style.opacity=ease(clamp((phase-.46)/.46))
 });
 const out=ease(clamp(phase/.74)),arrive=ease(clamp((phase-.39)/.59));
 logo.style.transform='translateY('+out*55+'px) scale('+(1+out*1.42)+')';
 logo.style.opacity=1-ease(clamp((phase-.22)/.49));
 for(const e of [intro.children[1],el('enter'),el('credits')]){
  e.style.opacity=1-ease(clamp(phase/.39));e.style.transform='translateY('+out*76+'px)'
 }
 login.style.opacity=arrive;
 login.style.transform='translateY('+(1-arrive)*36+'px) translateX('+(1-arrive)*-26+'px)';
 if(phase===target&&login.inert&&target===1){
  login.inert=false;el('foot').firstChild.textContent='02  /  03';
  if(ticket&&!autoStarted){autoStarted=true;listen(false)}
  else (offline?el('demo'):el('pass')).focus({preventScroll:true})
 }
 requestAnimationFrame(draw)
}
requestAnimationFrame(draw);
function toLogin(v){
 if(busy||done)return;
 target=+v;intro.inert=v;
 el('credits').style.visibility=v?'hidden':'visible';
 login.inert=true;
 if(!v){el('foot').firstChild.textContent='01  /  03';logo.focus({preventScroll:true})}
}
logo.onclick=()=>toLogin(true);
el('credits').addEventListener('click',()=>showCreators());
el('back').onclick=()=>toLogin(false);
host.onkeydown=e=>{if(e.key==='Escape')toLogin(false)};
async function listen(demo){
 if(busy||!target)return;
 busy=true;
 const status=el('status');
 try{
  for(const b of root.querySelectorAll('button'))b.disabled=true;
  if(!demo){
   status.textContent='Memeriksa album dan lagu…';
   await openMusicRoom(el('pass').value.trim(),ticket);
   el('pass').value='';ticket=null;
  }
  status.textContent='';
  const doc=document;
  const center=doc.querySelector('.piece.center'),dest=center.getBoundingClientRect();
  const source=records[0].getBoundingClientRect();
  const dx=source.x+source.width/2-dest.x-dest.width/2,dy=source.y+source.height/2-dest.y-dest.height/2;
  const duration=reduced.matches?0:1350;
  done=true;
  const curve='cubic-bezier(.46,0,.18,1)';
  const anim=(e,frames,d=1,delay=0)=>!duration||!e.animate?{finished:Promise.resolve()}:e.animate(frames,{duration:duration*d,delay:duration*delay,easing:curve,fill:'both'});
  const scale=records[0].offsetWidth*1.205/center.offsetWidth;
  anim(login,[{opacity:1,transform:'none'},{opacity:0,transform:'translateX(-90px)'}],.51);
  for(const e of [el('foot'),root.querySelector('header'),...records.slice(1)])anim(e,[{opacity:1},{opacity:0}],.54);
  const hero=records[0];
  const left=dest.x+dest.width/2+center.offsetWidth*.03-hero.offsetWidth/2;
  const top=dest.y+dest.height/2-hero.offsetHeight/2;
  anim(hero,[{transform:hero.style.transform},{transform:'translate3d('+left+'px,'+top+'px,0) rotate(-3deg) scale('+1/scale+')'}],.75);
  anim(hero,[{opacity:1},{opacity:0}],.24,.70);
  document.body.classList.remove("entering");el("lobby").style.pointerEvents="none";
  for(const e of doc.querySelectorAll('.rackTop,.readout,.under,footer')){
   anim(e,[{opacity:0,translate:'0 '+(e.matches('.under,footer')?'45px':'-45px')},{opacity:1,translate:'0 0'}],.54,.46)
  }
  for(const e of doc.querySelectorAll('.piece:not(.center)')){
   const side=+e.style.getPropertyValue('--d');
   anim(e,[{opacity:0,translate:(Math.sign(side)*35)+'vw 10vh',rotate:(side*14)+'deg'},{opacity:1,translate:'0 0',rotate:'0deg'}],.58,.24+Math.abs(side)*.052)
  }
  const main=anim(center,[{opacity:0,translate:'0 0'},{opacity:1,offset:.55},{opacity:1,translate:'0 0'}],.30,.70);
  await main.finished;
  for(const e of doc.querySelectorAll('.piece,.rackTop,.readout,.under,footer'))for(const a of e.getAnimations?.()||[])if(a.playState==='finished')a.cancel();
  song.pause();host.hidden=true;
  for(const node of controls)node.inert=false;
  document.getElementById('content').focus({preventScroll:true});
  host.remove();
 }catch(e){
  busy=false;done=false;ticket=null;el('manual').hidden=false;el('fast').hidden=true;
  for(const b of root.querySelectorAll('button'))b.disabled=false;
  status.textContent=e.message||'Periksa kunci dan coba lagi.';
  el('pass').focus()
 }
}
el('demo').onclick=()=>listen(true);
el('access').onsubmit=e=>{e.preventDefault();if(!el('pass').value.trim()){el('pass').focus();return}listen(false)};

}
