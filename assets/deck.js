"use strict";
let selected=0,focused=false,activeSong=-1,dragging=null,lastWheel=0;
const serial=n=>String(n+1).padStart(2,"0");
function playerHome(){
 if(opening)return;
 if(inserted===idx||changing){focused=true;selected=idx}
 if(view!=='home')go('home');
 else {paintRack();player()}
}
function deck(){
 return `<div class="rack">
 <div class="rackTop"><button onclick="playerHome()" class="rdMark"><span class="logo"><img src="assets/mark.svg" alt=""></span>RuangDengar</button>
 <div class="functions"><button aria-label="Buka musik" onclick="sources()">${icon("folder-open")}<span>Buka musik</span></button><button aria-label="Koleksi" onclick="go('library')">${icon('library')}<span>Koleksi</span></button><button onclick="go('search','')" aria-label="Cari">${icon('search')}</button><button onclick="menu()" aria-label="Menu">${icon('ellipsis')}</button></div></div>
 <div class="readout"><div><h1 id="titleRD"></h1><button id="artistRD" onclick="go('album',selected)"></button></div><div id="numberRD"></div></div>
 <div id="stage">${machine()}<div id="rail"></div></div>
 <div class="under"><div id="hint"></div><div class="operate">
 <button aria-label="Geser kiri" onclick="slide(-1)">${icon("chevron-left")}</button>
 <button id="loadRD" onclick="insert(selected)"></button>
 <button aria-label="Geser kanan" onclick="slide(1)">${icon("chevron-right")}</button></div></div>
 </div>`
}
function menu(){
 box("RuangDengar · 0.9.0",opt("compass","Jelajahi","go('browse')")+opt("heart","Lagu disukai","go('likes')")+opt("history","Riwayat putar","go('recent')")+opt("list-music","Antrean","go('queue')")+opt("circle-plus","Buat playlist","newList()")+opt("radio","RuangDrop","sharing()")+opt("user","Pembuat RuangDengar","showCreators()")+opt("settings","Pengaturan","setup()"))
}
let inserted=-1,requestNo=0,changing=false,resumeAfter=true,previousDisc=-1,startedAt=0,origin=null;
const systemMotion=matchMedia('(prefers-reduced-motion: reduce)');
const reducedMotion={get matches(){return saved.motion==="off"||(saved.motion!=="on"&&systemMotion.matches)||!Element.prototype.animate||!Element.prototype.getAnimations}};
function setMotion(){
 saved.motion=reducedMotion.matches?"on":"off";save();
 
 setup()
}

function machine(){
 return `<div id="machine"><div id="albumPop" aria-hidden="true"></div>
 <div class="unit"><div class="well"></div>
 <div class="hardware"><strong>RD<span>•</span></strong><div class="lcd"><span id="trackNo"></span><span id="counter"></span></div>
 <div class="speaker"></div><button aria-label="Keluarkan CD" onclick="ejectCD()"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M3 14 12 4l9 10H3zm0 3h18v3H3z"/></svg></button></div></div>
 <div id="outgoing"></div><button id="tray" aria-label="Putar atau jeda CD"></button></div>`
}
function medium(i){
 const t=tracks[i];
 const fallback='<span class="cover custom" style="--h:'+i*67+'deg">'+esc((t.album||t.title).slice(0,2))+'</span>';
 return '<span class="cd">'+(t.img||mode==="demo"?art(i):fallback)+'<span class="hub"></span></span>'
}
function rackAlbums(){
 const list=albums(),p=list.findIndex(i=>tracks[i].album_id===tracks[selected].album_id);
 list[p]=selected;
 return {list,p}
}
function slide(d){
 if(focused&&d){step(d);return}
 const {list,p}=rackAlbums();
 focused=false;
 selected=list[(p+d+list.length)%list.length];
 paintRack()
}
function insert(i){
 if(focused){toggle();return}
 return unbox(i,$("rail")?.querySelector('[data-id="'+i+'"]'))
}
// Interpolate position and height separately so the disc settles vertically.
const glideMs=960, exitMs=730, handover=385;
let transferSide=1, oldRotation='none';
const smooth=t=>t*t*t*(10+t*(-15+6*t));
const clamp01=x=>Math.max(0,Math.min(1,x));
const sample=fn=>Array.from({length:61},(_,n)=>fn(n/60));
function locate(node){
 const r=node.getBoundingClientRect(), css=getComputedStyle(node);
 const m=css.transform==="none"||!window.DOMMatrix?{a:1,b:0}:new DOMMatrix(css.transform);
 return {x:r.x+r.width/2,y:r.y+r.height/2,
  size:node.offsetWidth*Math.hypot(m.a,m.b)*(parseFloat(css.scale)||1),
  angle:Math.atan2(m.b,m.a)*180/Math.PI};
}
function recedeRack(chosen){
 if(reducedMotion.matches)return;
 const rail=$("rail");
 for(const node of rail.children){
  if(node===chosen)continue;
  const pos=locate(node);
  if(pos.x+pos.size<0||pos.x-pos.size>innerWidth)continue;
  const ghost=node.firstElementChild.cloneNode(true);
  ghost.classList.add('departing');
  const dir=pos.x<innerWidth/2?-1:1;
  Object.assign(ghost.style,{left:pos.x-pos.size/2+'px',top:pos.y-pos.size/2+'px',width:pos.size+'px'});
  document.body.appendChild(ghost);
  const drift=ghost.animate([
   {transform:'translate(0,0) rotate('+pos.angle+'deg)',opacity:1},
   {transform:'translate('+dir*46+'%,10%) rotate('+(pos.angle+dir*9)+'deg) scale(.81)',opacity:0}
  ],{duration:550,easing:'cubic-bezier(.32,0,.2,1)',fill:'both'});
  drift.finished.then(()=>ghost.remove(),()=>ghost.remove())
 }
}
function showMachine(){
 if(!$("tray")||!focused)return;
 const tray=$("tray"),out=$("outgoing"),disc=changing?idx:inserted;
 if(disc<0||tray.dataset.request===String(requestNo))return;
 tray.dataset.request=requestNo;
 tray.onpointerdown=e=>{if(!changing)grab(e,tray,idx)};
 tray.onclick=e=>{if(e.detail===0)toggle()};
 for(const node of [tray,out])node.getAnimations?.().forEach(a=>a.cancel());
 tray.innerHTML=medium(disc);
 out.replaceChildren();
 if(!changing||reducedMotion.matches){origin=null;return}
 const r=tray.getBoundingClientRect(),cx=r.x+r.width/2,cy=r.y+r.height/2;
 const source=origin;
 origin=null;
 const travel=Math.min(innerWidth*.69,r.width*1.84);
 const dx=source?source.x-cx:transferSide*travel,dy=source?source.y-cy:-r.height*.14;
 const initial=source?source.size/r.width:.88;
 const angle=source?source.angle:transferSide*48;
 const elapsed=performance.now()-startedAt;
 const delay=previousDisc<0?0:handover;
 if(previousDisc>=0&&elapsed<exitMs){
  out.innerHTML=medium(previousDisc);
  out.querySelector('.cover').style.transform=oldRotation;
  const leave=out.animate(sample(t=>{
   const shift=smooth(clamp01((t-.08)/.92)),lift=Math.sin(Math.PI*t)**2;
   const x=-transferSide*travel*shift,y=-r.height*(.24*lift+.1*shift);
   return {transform:`translate3d(${x}px,${y}px,0) rotate(${-transferSide*52*shift}deg) scale(${1+.09*lift-.18*shift})`,
    opacity:1-smooth(clamp01((t-.55)/.45))}
  }),{duration:exitMs,fill:'both'});
  leave.currentTime=elapsed;
  leave.onfinish=()=>{if(out.firstChild&&tray.dataset.request===String(requestNo))out.replaceChildren()}
 }
 const arrival=tray.animate(sample(t=>{
  const u=smooth(clamp01(t/.9)),fall=smooth(t),lift=Math.sin(Math.PI*t)**2;
  const x=dx*(1-u),y=dy*(1-u)-r.height*.19*lift;
  const scale=1+(initial-1)*(1-fall)+.115*lift;
  return {transform:`translate3d(${x}px,${y}px,0) rotate(${angle*(1-fall)-transferSide*8*lift}deg) scale(${scale})`,
   opacity:source?1:smooth(clamp01(t/.38))}
 }),{delay,duration:glideMs,fill:'backwards'});
 arrival.currentTime=elapsed;
 tray.querySelector('.cd').animate([
  {boxShadow:'0 8px 15px #102e222e'},
  {boxShadow:'-14px 28px 32px #102e2244',offset:.5},
  {boxShadow:'0 2px 4px #0009'}
 ],{delay,duration:glideMs,easing:'ease-in-out'}).currentTime=elapsed;
}
function ejectCD(){
 if(changing||inserted<0)return;
 const ticket=++requestNo;
 inserted=-1;audio.pause();
 const done=()=>{if(ticket!==requestNo)return;inserted=-1;focused=false;audio.removeAttribute('src');audio.load();paintRack();player()};
 if(reducedMotion.matches){done();return}
 const a=$("tray").animate([
  {transform:'none',opacity:1},
  {transform:'translate(-6%,-14%) scale(1.09) rotate(-6deg)',offset:.4,opacity:1},
  {transform:'translate(-155%,-12%) scale(.86) rotate(-48deg)',opacity:0}
 ],{duration:exitMs,easing:'cubic-bezier(.42,0,.35,1)'});
 a.finished.then(done,done)
}
function refreshDeck(){
 document.body.classList.toggle('shelved',view==='home'&&!!$('rail'));
 if(!$('rail'))return;
 if(idx!==activeSong){activeSong=idx;selected=idx}
 if(!$('rail').children.length||!$('rail').querySelector('[data-id="'+selected+'"].center'))paintRack();
 else updateRack()
}
function updateRack(){
 albumTheme(tracks[focused?idx:selected],mode);
 const playing=!audio.paused&&!changing;
 syncPop(tracks[idx],mode,focused&&playing);
 document.body.classList.toggle('running',playing);
 $('stage').classList.toggle('loaded',focused);
 $('loadRD').style.display=focused?'':'none';
 $('loadRD').innerHTML=focused?(icon((changing?resumeAfter:playing)?'pause':'play',true)+((changing?resumeAfter:playing)?'Jeda':'Putar')):'';
 $('hint').innerHTML=focused?'<button onclick="slide(0)">← Lihat album</button>':''+({server:"MusicBee",local:"Folder lokal",demo:"Demo"})[mode]+" · "+tracks.length+" lagu · Ketuk sampul untuk melihat lagu"+'';
 $('trackNo').textContent=serial(members(idx,false).indexOf(idx));
 $('counter').textContent=changing?'•••':fmt(audio.currentTime);
 $('titleRD').textContent=focused?tracks[idx].title:tracks[selected].album;
 $('artistRD').textContent=focused?tracks[idx].artist+' / '+tracks[idx].album:(tracks[selected].album_artist||tracks[selected].artist)+' · '+members(selected,false).length+' lagu';
 showMachine()
}
function paintRack(){
 if(!$("rail"))return;
 const {list,p}=rackAlbums(),n=list.length;
 $("numberRD").innerHTML=serial(p)+'<small>/ '+serial(n-1)+'</small>';
 const rail=$("rail");
 rail.parentElement.classList.toggle('loaded',focused);
 const seen=new Set();
 for(let offset of [0,-1,1,-2,2,-3,3]){
 const i=list[(p+offset+3*n)%n];
 if(seen.has(i))continue;
 seen.add(i);
 let node=rail.querySelector('[data-id="'+i+'"]');
 if(!node){
 node=document.createElement("button");
 node.dataset.id=i;
 node.setAttribute("aria-label","Buka "+tracks[i].album);
 node.innerHTML=jacket(i);
 rail.append(node);
 node.onclick=e=>{if(e.detail===0)go("album",i)};
 node.onpointerdown=e=>grab(e,node,i);
 }
 node.className="piece"+(offset===0?" center":"");
 node.tabIndex=offset===0?0:-1;
 const [x,y,angle,z]=[[-44,12,-14,.86],[-35,-13,11,.88],[-21,12,-13,.94],[0,-1,-3,1],[21,-9,13,.94],[33,14,-9,.9],[44,-7,16,.82]][offset+3];
 node.style.setProperty('--x',x+'vw');node.style.setProperty('--y',y+'%');node.style.setProperty('--a',angle+'deg');node.style.setProperty('--z',z);
 node.style.setProperty('--d',offset);
 node.style.setProperty('--k',Math.abs(offset));
 node.style.zIndex=10-Math.abs(offset);
 node.style.setProperty('--twist',([0,-10,8,-13,12,-6,10][offset+3]+(offset===0?13:0))+'deg');
 }
 for(let b of [...rail.children])if(!seen.has(+b.dataset.id))b.remove();
 rail.parentElement.onwheel=e=>{
 if(Math.abs(e.deltaY)+Math.abs(e.deltaX)<3)return;
 e.preventDefault();if(performance.now()-lastWheel<300)return;
 lastWheel=performance.now();slide(Math.sign(Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY))
 };
 updateRack()
}
function grab(e,b,i){
 if(dragging||e.button!==0)return;
 const x=e.clientX,y=e.clientY,rect=b.getBoundingClientRect(),midX=rect.x+rect.width/2,midY=rect.y+rect.height/2;
 const angle=(a,c)=>Math.atan2(c-midY,a-midX);
 let delta=0,last=angle(x,y),distance=0;
 dragging=b;b.setPointerCapture(e.pointerId);
 function cleanup(){
 b.style.translate='';b.style.rotate='';b.classList.remove('held');document.body.classList.remove('dropping');dragging=null;
 b.onpointerup=b.onpointermove=b.onpointercancel=null
 }
 b.onpointercancel=cleanup;
 b.onpointermove=p=>{
 let dx=p.clientX-x,dy=p.clientY-y;
 distance=Math.max(distance,Math.hypot(dx,dy));if(distance<6)return;
 b.classList.add('held');
 if(focused){
 let a=angle(p.clientX,p.clientY);
 delta+=Math.atan2(Math.sin(a-last),Math.cos(a-last));last=a;b.style.rotate=delta+'rad';
 }else{
 const drop=dy>24;document.body.classList.toggle('dropping',drop);
 b.style.translate=dx+'px '+(drop?dy:0)+'px';
 }
 };
 b.onpointerup=p=>{
 let dx=p.clientX-x,dy=p.clientY-y;
 const r=document.querySelector("footer").getBoundingClientRect();
 const released=locate(b);
 cleanup();
 if(distance<6){if(focused)toggle();else go("album",i);return}
 if(focused){
 if(audio.src&&i===idx)seek(Math.max(0,Math.min(999,Number($("progress").value)+delta*1000/(Math.PI*2))));
 return
 }
 if(p.clientY>=r.top-82&&p.clientX>=r.left-28&&p.clientX<=r.right+28)insert(i,released);
 else if(Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy))slide(dx>0?-1:1);
 }
}
document.addEventListener('keydown',e=>{
 if(document.body.classList.contains("entering")||opening||!$('rail')||$("modal").open||e.target.matches('input,textarea'))return;
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();slide(e.key==='ArrowRight'?1:-1)}
 if(e.key==="Escape")slide(0);
 if(e.key==='Enter'&&e.target===document.body)insert(selected)
});
