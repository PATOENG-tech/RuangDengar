"use strict";
const librarySync=(()=>{
 let pending=Promise.resolve(), lastSaved="", revision="", refreshing=false;
 function store(data){
  const body=JSON.stringify(data);
  if(body===lastSaved)return;
  lastSaved=body;
  pending=pending.then(async()=>{
   const response=await fetch("/library",{method:"PUT",keepalive:body.length<14000,
    headers:{"Content-Type":"application/json","X-RD-Client":"player"},body});
   if(!response.ok)throw Error();
  }).catch(()=>{lastSaved="";toast("Perubahan masih di browser. Hubungkan ulang MusicBee untuk menyimpan.")})
 }
 async function check(){
  const r=await fetch("/scan",{method:"POST",headers:{"X-RD-Client":"player"}});
  const data=await r.json();
  if(!r.ok)throw Error(data.detail||"Tidak dapat memeriksa folder.");
  if(!data.tracks)throw Error("Tidak ada FLAC yang terbaca. Periksa folder di terminal.");
  return {root:r.headers.get("X-RD-Root"),rev:r.headers.get('X-RD-Revision'),count:data.tracks,skipped:data.skipped};
 }
 async function open(password,ticket,restore=false){
  if(ticket)await api("/launch",{},"POST",{"X-RD-Launch":ticket});
  else if(!restore)await api("/session",{},"POST",{"X-Owner-Key":password});
  await pending;
  const result=await check();
  const [data,songs]=await Promise.all([api("/library"),api("/tracks")]);
  const legacy=!saved.lastRoot||saved.lastRoot===result.root?saved.server:null;
  saved.lastRoot=result.root;
  saved.server=data||legacy||{likes:[],recent:[],lists:[]};
  lastSaved=data?JSON.stringify(data):"";
  revision=result.rev;
  loadCatalog(songs);
  save();
  if(result.skipped)toast(result.skipped+" file dilewati");
 }
 async function refresh(manual=false){
  if(refreshing||mode!=="server"||document.hidden||changing||opening||!["home","library"].includes(view)||$("modal").open)return;
  refreshing=true;
  try{
   const result=await check();
   if(revision===result.rev){if(manual)toast("Koleksi sudah terbaru");return}
   const updated=(await api("/tracks")).map(serverTrack);
   if(mode!=="server"||changing||opening||!["home","library"].includes(view)||$("modal").open)return;
   const byID=new Map(updated.map((t,i)=>[t.id,i]));
   const current=byID.get(tracks[idx].id);
   if(current===undefined){
    if(!audio.paused){if(manual)toast("Lagu aktif berubah. Jeda untuk memuat ulang.");return}
    switchTo(updated,"server")
   }else{
    const mapIndex=i=>byID.get(tracks[i]?.id);
    const oldIDs=new Set(tracks.map(t=>t.id));
    const newIDs=updated.flatMap((t,i)=>oldIDs.has(t.id)?[]:[i]);
    const before=queue.slice(0,pos).map(mapIndex).filter(i=>i!==undefined);
    queue=[...before,current,...queue.slice(pos+1).map(mapIndex).filter(i=>i!==undefined),...newIDs];
    pos=before.length;selected=mapIndex(selected)??current;
    inserted=mapIndex(inserted)??-1;idx=activeSong=current;
    tracks=updated;buildIndex();historyStack=[["home",0]];cursor=0;if(view==="library"){cursor=1;historyStack.push(["library",0])}
    $("rail")?.replaceChildren();render()
   }
   revision=result.rev;
   toast(updated.length+" lagu · Koleksi diperbarui")
  }catch(e){if(manual)toast(e.message)}
  finally{refreshing=false}
 }
 setInterval(()=>refresh(),60000);
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh()});
 return {open,store,refresh}
})();
function serverTrack(t){
 return {...t,src:"/stream/"+t.id,img:t.cover?"/art/"+t.id:null,popup:t.popup?"/popup/"+t.id:null}
}
function loadCatalog(a){switchTo(a.map(serverTrack),"server")}
async function restoreCatalog(){
 try{await librarySync.open(null,null,true)}catch{connect(true)}
}
async function openMusicRoom(password,ticket){
 await librarySync.open(password,ticket)
}
let songIndex,albumIndex,artistIndex;
function buildIndex(){
 songIndex=new Map();albumIndex=new Map();artistIndex=new Map();
 tracks.forEach((t,i)=>{
  songIndex.set(t.id,i);
  for(const [map,name] of [[albumIndex,t.album_id],[artistIndex,t.artist]]){
   if(!map.has(name))map.set(name,[]);
   map.get(name).push(i)
  }
 })
}

async function readFlac(f) {
  const buffer = await f
      .slice(0, Math.min(8 * 1024 * 1024, f.size))
      .arrayBuffer(),
    v = new DataView(buffer),
    decode = (i, n) => new TextDecoder().decode(new Uint8Array(buffer, i, n));
  if (decode(0, 4) !== "fLaC") throw Error();
  const hz = v.getUint32(18) >>> 12,
    bits = ((v.getUint32(18) >>> 4) & 31) + 1,
    seconds = ((v.getUint8(21) & 15) * 4294967296 + v.getUint32(22)) / hz;
  if (!hz || !seconds) throw Error();
  let tag = {},
    img,
    p = 4;
  while (p + 4 < buffer.byteLength) {
    let type = v.getUint8(p),
      len = v.getUint32(p) & 0xffffff,
      start = p + 4;
    p = start + len;
    if (p > buffer.byteLength) break;
    try {
      if ((type & 127) === 4) {
        let k = start + 4 + v.getUint32(start, true),
          n = v.getUint32(k, true);
        k += 4;
        while (n-- && k + 4 <= p) {
          let size = v.getUint32(k, true),
            s = decode(k + 4, size),
            j = s.indexOf("=");
          if (j > 0) tag[s.slice(0, j).toLowerCase()] = s.slice(j + 1);
          k += 4 + size;
        }
      }
      if ((type & 127) === 6 && !img) {
        let k = start + 4,
          n = v.getUint32(k),
          mime = decode(k + 4, n);
        k += 4 + n;
        k += v.getUint32(k) + 20;
        let size = v.getUint32(k);
        if (
          ["image/png", "image/jpeg", "image/webp"].includes(mime) &&
          k + 4 + size <= p
        )
          img = URL.createObjectURL(
            new Blob([buffer.slice(k + 4, k + 4 + size)], { type: mime }),
          );
      }
    } catch {}
    if (type & 128) break;
  }
  let artist = tag.artist || "Tanpa artis",
    album =
      tag.album || f.webkitRelativePath.split("/").at(-2) || "Tanpa album",
    id = (f.webkitRelativePath || f.name) + "-" + f.size;
  return {
    title: tag.title || f.name.slice(0, -5),
    artist,
    album,
    album_artist: tag.albumartist || artist,
    album_id: JSON.stringify([tag.albumartist || artist, album]),
    seconds,
    bits,
    hz,
    img,
    id,
    src: URL.createObjectURL(f),
    file: f,
  };
}
document.getElementById("files").onchange = document.getElementById("folder").onchange = async (e) => {
  const picked=[...e.target.files],artwork=new Map(),popups=new Map();
  const directory=f=>f.webkitRelativePath.slice(0,-f.name.length);
  for(const f of picked)if(/^popup\.png$/i.test(f.name)&&f.size<=16000000)popups.set(directory(f),f);
  for(const f of picked)if(/^(cover|folder|front)\.(jpe?g|png|webp)$/i.test(f.name)&&f.size<=16000000)
    artwork.set(directory(f),f);
  let a = [],
    files = picked
      .filter((f) => /\.flac$/i.test(f.name))
      .sort((a, b) =>
        a.webkitRelativePath.localeCompare(b.webkitRelativePath, "id", {
          numeric: true,
        }),
      );
  e.target.value = "";
  for (let f of files) {
    toast("Membaca " + (a.length + 1) + " dari " + files.length);
    try {
      const song=await readFlac(f), cover=artwork.get(directory(f));
      if(!song.img&&cover)song.img=URL.createObjectURL(cover);
      if(popups.has(directory(f)))song.popup=URL.createObjectURL(popups.get(directory(f)));
      a.push(song);
    } catch {}
  }
  switchTo(a, "local");
};
async function api(url, body, method = body ? "POST" : "GET", headers = {}) {
  let r = await fetch(url, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      "X-RD-Client":"player",
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok)
    throw Error((await r.json().catch(() => ({}))).detail || "Gagal terhubung");
  return r.json();
}
