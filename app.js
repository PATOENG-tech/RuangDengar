"use strict";
const $ = (id) => document.getElementById(id),
  esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
const icon = (n, fill = false) =>
  '<svg aria-hidden="true" class="' +
  (fill ? "solid" : "") +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">' +
  icons[n] +
  "</svg>";
const btn = (i, label, fn, cls = "", solid = false) =>
  '<button title="' +
  label +
  '" aria-label="' +
  label +
  '" class="' +
  cls +
  '" onclick="' +
  fn +
  '">' +
  icon(i, solid) +
  "</button>";
const opt = (i, label, fn) =>
  '<button class="option" onclick="' +
  fn +
  '">' +
  icon(i) +
  esc(label) +
  "</button>";
const fmt = (n) =>
  Math.floor(n / 60) + ":" + String(Math.floor(n % 60)).padStart(2, "0");
const art = (i = 0) => {
  const t = tracks[i],
    k = t?.pic ?? i % 9;
  if (mode !== "demo" && !t?.img) return '<span class="cover vinyl"></span>';
  return (
    '<span class="cover" style="background-position:' +
    (k % 3) * 50 +
    "% " +
    Math.floor(k / 3) * 50 +
    "%;" +
    (t?.img
      ? "background-image:url(" +
        t.img +
        ");background-size:cover;background-position:center;"
      : "") +
    '"></span>'
  );
};
const data = [
  ["Langit Teduh", "Arka Bumi", "Jejak Hijau", 37.89],
  ["Sisa Cahaya", "Nara Senja", "Rona Jingga", 34.29],
  ["Arus Pulang", "Biru Laut", "Samudra", 41.14],
  ["Bunga Pagi", "Laras Kecil", "Mekar", 30],
  ["Bulan Sepi", "Rasi Utara", "Setelah Gelap", 45],
  ["Nada Kota", "Raka Birama", "Ruang Kecil", 35.12],
  ["Menuju Timur", "Sora", "Lintasan", 28.8],
  ["Pijar", "Kala", "Merah", 26.18],
  ["Jendela", "Laras Kecil", "Di Rumah", 38.92],
];
const demo = data.map(([title, artist, album, seconds], i) => ({
  id: "demo" + i,
  title,
  artist,
  album,
  seconds,
  pic: i,
  album_id: "d" + i,
  src: "assets/" + i + ".flac",
  bits: 16,
  hz: 44100,
}));
let tracks = demo,
  mode = "demo",
  audio = new Audio(),
  idx = 0,
  queue = tracks.map((_, i) => i),
  pos = 0,
  shuffle = false,
  repeat = 0,
  view = "home",
  arg = 0,
  visible = [],
  historyStack = [["home", 0]],
  cursor = 0,
  notifyTimer,
  poll,
  modalMode = "",
  filter = "",
  group = [],
  profile = "Pendengar",
  saved = {};
try {
  saved = JSON.parse(localStorage.getItem("rd4") || "{}") || {};
} catch {}
if(typeof saved!=="object"||Array.isArray(saved))saved={};
for(const source of ["demo","server","local"]){
 const s=saved[source];
 if(!s||typeof s!=="object"||Array.isArray(s)){delete saved[source];continue}
 for(const field of ["likes","recent","lists"])if(!Array.isArray(s[field]))s[field]=[];
 s.lists=s.lists.filter(l=>l&&typeof l.name==="string"&&Array.isArray(l.ids));
}
if(typeof saved.name==="string"&&saved.name.trim())profile=saved.name.trim();
const state = () =>
  (saved[mode] ??=
    mode === "demo"
      ? {
          likes: [],
          recent: [],
          lists: [
            { name: "Fokus Kerja", ids: ["demo2", "demo8", "demo0"] },
            { name: "Jalan Sore", ids: ["demo1", "demo6", "demo3"] },
            { name: "Pengantar Tidur", ids: ["demo4", "demo0", "demo8"] },
          ],
        }
      : { likes: [], recent: [], lists: [] });
function save() {
  if(mode==="server")librarySync.store(state());
  try {
    localStorage.setItem("rd4", JSON.stringify(saved));
  } catch {
    toast("Penyimpanan browser tidak tersedia.");
  }
}
buildIndex();
const everyTrack = () => tracks.map((_, i) => i),
  ids = (a) =>
    a.map((x) => songIndex.get(x)).filter((i) => i >= 0);
const liked = (i) => state().likes.includes(tracks[i].id);
function toast(t) {
  if ($("modal").open) {
    let e = $("msg");
    if (e) e.textContent = t;
    return;
  }
  $("toast").textContent = t;
  $("toast").style.display = "block";
  clearTimeout(notifyTimer);
  notifyTimer = setTimeout(() => ($("toast").style.display = "none"), 3000);
}
function closeBox() {
  clearInterval(poll);
  modalMode = "";
  $("modal").close();
}
function box(title, html, type = "") {
  clearInterval(poll);
  modalMode = type;
  $("modal").innerHTML =
    '<div class="section-title"><h2>' +
    esc(title) +
    "</h2>" +
    btn("x", "Tutup", "closeBox()") +
    "</div>" +
    html +
    '<p id="msg" role="status"></p>';
  if (!$("modal").open) $("modal").showModal();
}
$("modal").oncancel = () => {
  clearInterval(poll);
  modalMode = "";
};
$("modal").onclick = (e) => {
  if (e.target === $("modal") && !e.target.matches(":hover")) closeBox();
};
function navigatePage(direction){
 const next=historyStack[cursor][0];
 const pages=["library","browse","album","artist","list","likes","queue","recent"];
 if(!document.startViewTransition||reducedMotion.matches||changing||opening||!pages.includes(next)||!pages.includes(view))return route();
 document.documentElement.dataset.direction=direction;
 document.startViewTransition(()=>{route();$("content").focus({preventScroll:true})});
}
function go(v, a = 0) {
  closeBox();
  historyStack.splice(++cursor);
  historyStack.push([v, a]);
  navigatePage("forward");
}
function back(n) {
  if (historyStack[cursor + n]) {
    cursor += n;
    navigatePage(n<0?"back":"forward");
  }
}
function route() {
  [view, arg] = historyStack[cursor];
  $("q").value = view === "search" ? arg : "";
  filter = "";
  render();
  scrollTo(0, 0);
  if (view === "search") $("q").focus();
}
const quote = (s) => "'" + s + "'";
function nav(v, i, s) {
  return (
    '<button class="nav ' +
    (view === v ? "active" : "") +
    '" onclick="go(' +
    quote(v) +
    ')">' +
    icon(i) +
    s +
    "</button>"
  );
}
function sidebar() {
  $("avatar").textContent = profile[0].toUpperCase();
  $("side").innerHTML =
    nav("home", "house", "Beranda") +
    nav("browse", "compass", "Jelajahi") +
    nav("library", "library", "Koleksi Saya") +
    '<div class="label">Pustaka</div>' +
    nav("likes", "heart", "Lagu Disukai") +
    nav("recent", "history", "Riwayat Putar") +
    nav("queue", "list-music", "Antrean") +
    '<div class="label">Playlist' +
    btn("plus", "Buat playlist", "newList()") +
    "</div>" +
    state()
      .lists.map(
        (l, i) =>
          '<button class="nav listnav ' +
          (view === "list" && arg === i ? "active" : "") +
          "\" onclick=\"go('list'," +
          i +
          ')">' +
          art(ids(l.ids)[0] ?? i % tracks.length) +
          '<span class="truncate">' +
          esc(l.name) +
          "</span></button>",
      )
      .join("");
  $("bottom").innerHTML = [
    ["home", "house", "Beranda"],
    ["browse", "compass", "Jelajahi"],
    ["library", "library", "Koleksi"],
    ["likes", "heart", "Disukai"],
    ["queue", "list-music", "Antrean"],
  ]
    .map(
      ([v, i, s]) =>
        '<button class="' +
        (view === v ? "active" : "") +
        '" onclick="go(' +
        quote(v) +
        ')">' +
        icon(i) +
        s +
        "</button>",
    )
    .join("");
  $("prev").disabled = !cursor;
  $("next").disabled = cursor === historyStack.length - 1;
}
const section = (name, fn) =>
  '<div class="section-title"><h2>' +
  esc(name) +
  "</h2>" +
  (fn ? '<button class="link" onclick="' + fn + '">Lihat semua</button>' : "") +
  "</div>";
const albums=()=>Array.from(albumIndex.values(),a=>a[0]);
const heart = (i) =>
  btn(
    "heart",
    liked(i) ? "Hapus dari disukai" : "Sukai lagu",
    "like(" + i + ")",
    liked(i) ? "on" : "",
    liked(i),
  );
let displayLimit=100, lastPage="";
function more(a){
 return a.length<=displayLimit?"":`<button class="secondary moreRD" onclick="displayLimit+=100;render()">Tampilkan lagi · ${displayLimit} dari ${a.length}</button>`;
}
function jacket(i){
 return `<span class="jewel"><span class="basin">${medium(i)}</span><span class="lid"></span></span>`
}
function albumPage(i){
 const t=tracks[i], a=members(i,false);
 return `<button class="returnAlbum" onclick="back(-1)">← &nbsp; Kembali</button>
 <section class="albumSheet"><div class="tint">${art(i)}</div>
 <div class="heroCase" aria-hidden="true">${jacket(i)}</div>
 <div class="linerNotes"><small>ALBUM &nbsp; / &nbsp; ${a.length} LAGU &nbsp; · &nbsp; ${fmt(a.reduce((sum,k)=>sum+tracks[k].seconds,0))}</small>
 <h1>${esc(t.album)}</h1><p>${esc(t.album_artist||t.artist)}</p>
 <div class="actions">${btn("send","Kirim album","sharing(arg,true)","secondary")}</div></div>
 </section><div class="trackHeading">Daftar lagu</div><div class="albumSongs" style="--lines:${Math.ceil(a.length/2)}">${a.map((k,n)=>`<div class="cut"><button onclick="unbox(${k})"><span>${serial(n)}</span><b>${esc(tracks[k].title)}</b><time>${fmt(tracks[k].seconds)}</time></button>${heart(k)}${btn("ellipsis","Opsi lagu","options("+k+","+n+")")}</div>`).join("")}</div>`
}
let opening=false;
async function unbox(i,source){
 if(opening||changing)return;
 const list=members(i,false);
 const run=()=>{
  const other=everyTrack().filter(k=>tracks[k].album_id!==tracks[i].album_id);
  focused=false;inserted=-1;start([...list,...other],list.indexOf(i))
 };
 source=source||document.querySelector('.heroCase')||document.querySelector('.piece.center');
 if(reducedMotion.matches||!source){run();return}
 opening=true;
 audio.pause();
 const rect=source.getBoundingClientRect();
 const mat=document.createElement('div');
 mat.className='unboxing';
 mat.innerHTML=jacket(i);
 document.body.append(mat);
 const caseNode=mat.querySelector('.jewel'),lid=mat.querySelector('.lid'),disc=mat.querySelector('.cd');
 const r=caseNode.getBoundingClientRect(),ease='cubic-bezier(.32,0,.18,1)';
 const offset='translate('+(rect.x+rect.width/2-r.x-r.width/2)+'px,'+(rect.y+rect.height/2-r.y-r.height/2)+'px) scale('+rect.width/r.width+')';
 source.style.visibility='hidden';
 albumTheme(tracks[i],mode);
 document.body.classList.add('openingCase','caseOnly');
 try{

  await caseNode.animate([{transform:offset},{transform:'none'}],{duration:530,easing:ease}).finished;
  await lid.animate([{transform:'rotateY(0deg)'},{transform:'rotateY(-174deg)'}],{duration:960,easing:ease,fill:'forwards'}).finished;
  disc.style.zIndex='3';
  await disc.animate([{transform:'none'},{transform:'translate(-9%,-8%) scale(1.065) rotate(-6deg)',offset:.34,boxShadow:'-8px 20px 26px #0004'},{transform:'translate(-114%,-3%) scale(1.02) rotate(-25deg)',boxShadow:'-10px 24px 26px #0004'}],{duration:1130,easing:ease,fill:'forwards'}).finished;
  await new Promise(resolve=>setTimeout(resolve,600));
  origin=locate(disc);
  disc.style.visibility='hidden';
  mat.style.pointerEvents='none';
  mat.style.zIndex='0';
  document.body.classList.remove('caseOnly');
  caseNode.animate([{opacity:1},{opacity:0,transform:'translateY(18%) scale(.84)'}],{duration:530,fill:'both'});
  run();
  await new Promise(resolve=>setTimeout(resolve,550))
 }finally{document.body.classList.remove('openingCase','caseOnly');mat.remove();source.style.visibility='';opening=false}
}

function cards(a, home = false, artist = false) {
  return (
    '<div class="grid ' +
    (home ? "homegrid" : "") +
    '">' +
    a.slice(0,displayLimit)
      .map((i) => {
        let t = tracks[i];
        if(!artist)return `<div class="card"><button class="art boxed" aria-label="Buka ${esc(t.album)}" onclick="go('album',${i})">${jacket(i)}</button><button onclick="go('album',${i})"><b>${esc(t.album)}</b><small>${esc(t.album_artist||t.artist)}</small></button></div>`;
        return (
          '<div class="card"><button class="art" aria-label="Putar ' +
          esc(t.album) +
          '" onclick="playGroup(' +
          i +
          "," +
          artist +
          ')">' +
          medium(i) +
          '<span class="round">' +
          icon("play", true) +
          "</span></button><button onclick=\"go('" +
          (artist ? "artist" : "album") +
          "'," +
          i +
          ')"><b>' +
          esc(artist ? t.artist : t.album) +
          "</b><small>" +
          esc(artist ? "Artis" : t.album_artist || t.artist) +
          "</small></button></div>"
        );
      })
      .join("") +
    "</div>"+more(a)
  );
}
function rows(a) {
  visible = a;
  if (!a.length)
    return (
      '<div class="empty">' +
      icon("music-2") +
      "<p>" +
      (view === "search"
        ? "Tidak ada hasil. Coba kata kunci lain."
        : view==="likes"?"Ketuk hati di samping lagu untuk menyimpannya di sini."
        : view==="recent"||filter==="Riwayat"?"Riwayat muncul setelah lagu mulai diputar."
        : "Belum ada lagu di sini.") +
      '</p><button class="primary" onclick="go(\'browse\')">Jelajahi musik</button></div>'
    );
  return a.slice(0,displayLimit)
    .map((i, n) => {
      let t = tracks[i];
      return (
        '<div data-track="' +
        i +
        '" class="row ' +
        (i === idx ? "selected" : "") +
        '"><button class="num" onclick="playVisible(' +
        n +
        ')">' +
        (i === idx && !audio.paused ? icon("audio-lines") : n + 1) +
        '</button><button class="track" onclick="playVisible(' +
        n +
        ')">' +
        art(i) +
        '<span class="meta"><b>' +
        esc(t.title) +
        "</b><small>" +
        esc(t.artist) +
        '</small></span></button><button class="album" onclick="go(\'album\',' +
        i +
        ')">' +
        esc(t.album) +
        '</button><span class="pill">FLAC</span>' +
        heart(i) +
        '<span class="time">' +
        fmt(t.seconds) +
        "</span>" +
        btn("ellipsis", "Opsi lagu", "options(" + i + "," + n + ")") +
        "</div>"
      );
    })
    .join("")+more(a);
}
function sources(){
 box("Buka musik",opt("folder-open","Pilih folder FLAC","document.getElementById('folder').click()")+
 opt("disc-3","Pilih file FLAC","document.getElementById('files').click()")+
 (server?opt("headphones",mode==="server"?"Pindai ulang MusicBee":"Hubungkan MusicBee","connect()"):"")+
 opt("disc-3","Putar koleksi demo","switchTo(demo,'demo');start(everyTrack())")+
 "<small>File yang dipilih tetap di perangkat ini. Pilih ulang setelah halaman dimuat ulang.</small>")
}

function libraryHeading(){
 const source={server:"MusicBee",local:"Folder lokal",demo:"Musik demo"}[mode];
 const action=mode==="server"?'<button type="button" onclick="librarySync.refresh(true)">Periksa folder</button>':'<button type="button" onclick="sources()">Buka musik</button>';
 return `<div class="libraryInfo"><span>${source} · ${albumIndex.size} album · ${tracks.length} lagu</span>${action}</div>`
}
function render() {
  const pageKey=JSON.stringify([mode,view,arg,filter]);
  if(pageKey!==lastPage){lastPage=pageKey;displayLimit=100}
  sidebar();
  let s = state(),
    h = "",
    a = everyTrack(),
    t = tracks[arg],
    names = {
      likes: "Lagu Disukai",
      recent: "Riwayat Putar",
      queue: "Antrean",
      library: "Koleksi Saya",
      browse: "Jelajahi",
      album: t?.album,
      artist: t?.artist,
      list: s.lists[arg]?.name,
      mix: "Senja di Rumah",
      search: "Hasil pencarian",
    };
  if (view === "list" && !s.lists[arg]) {
    view = "library";
    arg = 0;
  }
  let title = names[view] || "";
  if (view === "home") {
    h = deck();
  } else if(view==="album"){h=albumPage(arg)
  } else if (view === "library" || view === "browse") {
    let tabs =
      view === "library"
        ? ["Album", "Lagu", "Artis", "Playlist", "Riwayat"]
        : ["Lagu", "Album", "Artis"];
    let f = filter || tabs[0];
    h =
      '<h1 class="page">' +
      title +
      '</h1>' + (view==="library"?libraryHeading():"") + '<div class="tabs">' +
      tabs
        .map(
          (name) =>
            '<button class="' +
            (f === name ? "active" : "") +
            '" onclick="filter=' +
            quote(name) +
            ';render()">' +
            name +
            "</button>",
        )
        .join("") +
      "</div>";
    if (f === "Album") h += cards(albums());
    if (f === "Artis")
      h += cards(
        [...new Map(tracks.map((t, i) => [t.artist, i])).values()],
        false,
        true,
      );
    if (f === "Lagu") h += rows(a);
    if (f === "Riwayat") h += rows(ids(s.recent));
    if (f === "Playlist")
      h +=
        opt("circle-plus", "Buat playlist", "newList()") +
        s.lists
          .map((l, i) => opt("list-music", l.name, "go('list'," + i + ")"))
          .join("");
    if (view === "library")
      h +=
        '<div class="actions"><button class="secondary" onclick="setup()">' +
        icon("folder-open") +
        " Sumber musik</button></div>";
  } else if (view === "search") {
    a = a.filter((i) =>
      [tracks[i].album, tracks[i].title, tracks[i].artist].some((x) =>
        x.toLowerCase().includes(String(arg).trim().toLowerCase()),
      ),
    );
    h = section(title + " · " + a.length) + rows(a);
  } else {
    if (view === "mix" && mode !== "demo") title = "Koleksi Pribadi";
    if (view === "album" || view === "artist")
      a = members(arg, view === "artist");
    if (view === "likes") a = ids(s.likes);
    if (view === "recent") a = ids(s.recent);
    if (view === "list") a = ids(s.lists[arg].ids);
    if (view === "queue") a = queue;
    h =
      '<div class="head">' +
      (a.length ? medium(a[0]) : "") +
      "<div><h1>" +
      esc(title) +
      "</h1><small>" +
      (view === "album" ? esc(t.album_artist || t.artist) + " · " : "") +
      a.length +
      " lagu · " +
      fmt(a.reduce((n, i) => n + tracks[i].seconds, 0)) +
      '</small><div class="actions">' +
      (a.length
        ? '<button class="primary" onclick="start(visible)">' +
          icon("play", true) +
          " Putar semua</button>"
        : "") +
      (view === "album"
        ? btn("send", "Kirim album", "sharing(arg,true)", "secondary")
        : "") +
      (view === "list"
        ? btn("ellipsis", "Kelola playlist", "manage()", "secondary")
        : "") +
      (view === "queue"
        ? '<button class="secondary" onclick="queue=[idx];pos=0;render()">Sisakan lagu aktif</button>'
        : "") +
      "</div></div></div>" +
      rows(a);
  }
  $("content").innerHTML = h;
  player();
}
$("q").oninput = (e) => {
  let v = e.target.value;
  if (view !== "search") {
    go("search", v);
  } else {
    arg = v;
    historyStack[cursor] = ["search", v];
    render();
  }
  if (!v && cursor) back(-1);
};
const members=(i,artist)=>artist?artistIndex.get(tracks[i].artist):albumIndex.get(tracks[i].album_id);
function playGroup(i, artist) {
  if(!artist){focused=false;insert(i);return}
  start(members(i, artist));
}
function playVisible(n) {
  if (visible[n] === idx && audio.src && inserted===idx && view !== "queue") {
    focused=true;selected=idx;go("home");if(audio.paused)play();
  }
  else start(visible, n);
}
function start(a, n = 0) {
  if (!a.length) return;
  queue = [...a];
  pos = n;
  loadSong();
}
function loadSong(direction=1){
 const next=queue[pos];
 if(next===undefined)return;
 const ticket=++requestNo;
 transferSide=direction;
 const onRack=$("rail")&&!focused;
 const chosen=onRack?$("rail").querySelector('[data-id="'+next+'"]'):null;
 if(onRack&&!opening){
  if(!origin&&chosen)origin=locate(chosen);
  recedeRack(chosen);
 }
 const cover=document.querySelector('#tray .cover');
 oldRotation=cover?getComputedStyle(cover).transform:'none';
 previousDisc=onRack||changing?-1:inserted;
 changing=true;resumeAfter=true;
 startedAt=performance.now();
 audio.pause();
 idx=selected=activeSong=next;
 focused=true;
 if($('modal').open)closeBox();
 audio.src=tracks[idx].src;
 audio.load();
 if(view!=='home')go('home');
 else {paintRack();player()}
 const wait=reducedMotion.matches?0:(previousDisc<0?glideMs:handover+glideMs);
 const finish=()=>{
  if(ticket!==requestNo||!changing)return;
  changing=false;inserted=idx;origin=null;
  if(resumeAfter)play();
  player()
 };
 const transfer=$('tray')?.getAnimations?.()[0];
 if(wait&&transfer&&document.visibilityState==='visible'){
   transfer.finished.then(finish,finish);
   setTimeout(()=>{if(ticket===requestNo&&changing)finish()},wait+400);
 }else setTimeout(finish,wait);
}
function play(){
 if(changing){resumeAfter=true;player();return}
 if(inserted!==idx||!audio.src){loadSong();return}
 audio.play().catch(e=>{
  if(e.name!=='AbortError')toast("Tekan Putar untuk mencoba lagi. Periksa file atau koneksi server.");
 })
}
// The footer starts the displayed album unless a track is already playing.
function selectedAlbum(){
 if(view==='album')return arg;
 if(view==='home'&&!focused)return selected;
 return null;
}
function toggle(){
 const choice=selectedAlbum();
 if(choice!=null && audio.paused && !changing && modalMode!=='big' &&
    (inserted!==idx || tracks[choice].album_id!==tracks[idx].album_id)){
   unbox(choice);
   return;
 }
 if(audio.paused&&inserted===idx&&!changing&&(!focused||view!=="home")){
   focused=true;selected=idx;go("home")
 }
 if(changing){resumeAfter=!resumeAfter;player();return}
 if(audio.paused)play();
 else audio.pause()
}
function step(d, auto = false) {
  if (auto && repeat === 2) {
    audio.currentTime = 0;
    play();
    return;
  }
  if (shuffle && queue.length > 1 && d > 0)
    pos =
      (pos + 1 + Math.floor(Math.random() * (queue.length - 1))) % queue.length;
  else if (auto && pos === queue.length - 1 && !repeat) {
    audio.currentTime = 0;
    player();
    return;
  } else pos = (pos + d + queue.length) % queue.length;
  loadSong(d);
}
function controls() {
  return (
    btn("shuffle", "Acak", "shuffle=!shuffle;player()", shuffle ? "on" : "") +
    btn("skip-back", "Sebelumnya", "step(-1)", "", true) +
    btn(
      (changing?!resumeAfter:audio.paused) ? "play" : "pause",
      (changing?!resumeAfter:audio.paused) ? "Putar" : "Jeda",
      "toggle()",
      "round",
      true,
    ) +
    btn("skip-forward", "Berikutnya", "step(1)", "", true) +
    btn(
      repeat === 2 ? "repeat-1" : "repeat",
      "Ulangi",
      "repeat=(repeat+1)%3;player()",
      repeat ? "on" : "",
    )
  );
}
function player() {
  refreshDeck();
  let t = tracks[idx];
  $("now").innerHTML =
    '<button onclick="expanded()">' +
    art(idx) +
    '<span class="meta"><b>' +
    esc(t.title) +
    "</b><small>" +
    esc(t.artist) +
    "</small></span></button>" +
    heart(idx);
  $("controls").innerHTML = controls();
  if ($("bigcontrols")) $("bigcontrols").innerHTML = controls();
  $("mute").innerHTML = icon(
    audio.muted || !audio.volume ? "volume-x" : "volume-2",
  );
  document.querySelectorAll("[data-track]").forEach((e, n) => {
    let active = Number(e.dataset.track) === idx;
    e.classList.toggle("selected", active);
    e.firstChild.innerHTML =
      active && !audio.paused ? icon("audio-lines") : n + 1;
  });
  tick();
}
function tick() {
  if($("counter")&&!changing)$("counter").textContent=fmt(audio.currentTime);
  let d = audio.duration || tracks[idx].seconds || 1;
  $("length").textContent = fmt(d);
  $("elapsed").textContent = fmt(audio.currentTime);
  $("progress").value = (1000 * audio.currentTime) / d;
  paint($("progress"));
  if (
    "mediaSession" in navigator &&
    audio.src &&
    navigator.mediaSession.metadata?.title !== tracks[idx].title
  )
    navigator.mediaSession.metadata = new MediaMetadata({
      title: tracks[idx].title,
      artist: tracks[idx].artist,
      album: tracks[idx].album,
    });
  if ($("bigtime"))
    $("bigtime").textContent = fmt(audio.currentTime) + " / " + fmt(d);
  if ($("bigseek")) {
    $("bigseek").value = $("progress").value;
    paint($("bigseek"));
  }
}
function paint(e) {
  e.style.setProperty("--pct", (e.value * 100) / e.max + "%");
}
function seek(n) {
  if (!audio.src) {
    loadSong();
    audio.currentTime = (tracks[idx].seconds * n) / 1000;
  } else
    audio.currentTime = ((audio.duration || tracks[idx].seconds) * n) / 1000;
  tick();
}
$("progress").oninput = (e) => seek(e.target.value);
$("vol").max = 100;
$("vol").value = saved.volume ?? 60;
$("vol").oninput = () => {
  audio.volume = $("vol").value / 100;
  audio.muted = false;
  paint($("vol"));
  saved.volume = $("vol").value;
  save();
  player();
};
function muteAudio() {
  audio.muted = !audio.muted;
  player();
}
attachBass(audio);
audio.ontimeupdate = tick;
audio.onpause = player;
audio.onended = () => {if(!changing&&audio.ended)step(1,true)};
audio.onplaying = () => {
  let s = state(),
    id = tracks[idx].id;
  s.recent = [id, ...s.recent.filter((x) => x !== id)].slice(0, 100);
  save();
  if (view === "recent") render();
  else player();
};
function expanded() {
  let t = tracks[idx];
  box(
    "Sedang diputar",
    '<div class="big">' +
      medium(idx) +
      "<h2>" +
      esc(t.title) +
      "</h2><p>" +
      esc(t.artist) +
      " · " +
      esc(t.album) +
      '</p><span class="pill">FLAC · ' +
      t.bits +
      " bit · " +
      t.hz / 1000 +
      ' kHz</span><p id="bigtime"></p><input id="bigseek" style="width:100%" aria-label="Posisi audio" oninput="seek(this.value)" type="range" max="1000"><div id="bigcontrols" class="controls">' +
      controls() +
      '</div><div class="actions" style="justify-content:center">' +
      heart(idx) +
      btn("list-plus", "Tambahkan ke playlist", "addList(idx)") +
      btn("send", "Kirim lagu", "sharing(idx)") +
      "</div></div>",
    "big",
  );
  tick();
}
function like(i) {
  let s = state(),
    id = tracks[i].id;
  s.likes = liked(i) ? s.likes.filter((v) => v !== id) : [id, ...s.likes];
  save();
  render();
  if (modalMode === "big") expanded();
}
function reorder(n, d) {
  const next = n + d;
  if (next < 0 || next >= queue.length) return;
  [queue[n], queue[next]] = [queue[next], queue[n]];
  if (pos === n) pos = next;
  else if (pos === next) pos = n;
  closeBox();
  render();
}
function options(i, n) {
  box(
    tracks[i].title,
    (view === "queue"
      ? (n > 0
          ? opt("arrow-up", "Naikkan urutan", "reorder(" + n + ",-1)")
          : "") +
        (n < queue.length - 1
          ? opt("arrow-down", "Turunkan urutan", "reorder(" + n + ",1)")
          : "")
      : "") +
      opt("list-plus", "Tambahkan ke playlist", "addList(" + i + ")") +
      opt("list-end", "Tambahkan ke antrean", "enqueue(" + i + ")") +
      opt("album", "Buka album", "go('album'," + i + ")") +
      opt("mic-2", "Lihat artis", "go('artist'," + i + ")") +
      opt("send", "Kirim lagu", "sharing(" + i + ")") +
      (view === "list" || (view === "queue" && n !== pos)
        ? opt("trash-2", "Hapus dari daftar", "removeItem(" + i + "," + n + ")")
        : ""),
  );
}
function enqueue(i) {
  queue.push(i);
  closeBox();
  toast("Ditambahkan ke antrean");
  if (view === "queue") render();
}
function removeItem(i, n) {
  if (view === "queue") {
    queue.splice(n, 1);
    if (n < pos) pos--;
  } else {
    let l = state().lists[arg];
    l.ids = l.ids.filter((id) => id !== tracks[i].id);
    save();
  }
  closeBox();
  render();
}
function addList(i) {
  box(
    "Tambahkan ke playlist",
    opt("plus", "Playlist baru", "newList(" + i + ")") +
      state()
        .lists.map((l, n) =>
          opt("list-music", l.name, "put(" + i + "," + n + ")"),
        )
        .join(""),
  );
}
function put(i, n) {
  let l = state().lists[n];
  if (!l.ids.includes(tracks[i].id)) l.ids.push(tracks[i].id);
  save();
  closeBox();
  render();
  toast("Tersimpan di " + l.name);
}
function newList(i = -1, edit = false) {
  box(
    edit ? "Ubah nama" : "Playlist baru",
    '<form id="create"><input required maxlength="52" class="field" id="name" placeholder="Nama playlist" value="' +
      (edit ? esc(state().lists[arg].name) : "") +
      '"><button class="primary">Simpan</button></form>',
  );
  $("name").focus();
  $("create").onsubmit = (e) => {
    e.preventDefault();
    let name = $("name").value.trim();
    if (!name) return;
    let a = state().lists;
    if (edit) a[arg].name = name;
    else a.push({ name, ids: i < 0 ? [] : [tracks[i].id] });
    save();
    closeBox();
    if (i < 0 && !edit) go("list", a.length - 1);
    else render();
  };
}
function manage() {
  box(
    "Kelola playlist",
    opt("music-2", "Ubah nama", "newList(-1,true)") +
      opt("trash-2", "Hapus playlist", "delList()"),
  );
}
function delList() {
  box(
    "Hapus playlist ini?",
    '<p>File asli tetap tersimpan.</p><button class="primary" onclick="state().lists.splice(arg,1);save();resetRoute()">Hapus</button>',
  );
}
function resetRoute() {
  closeBox();
  cursor = 0;
  historyStack = [["home", 0]];
  route();
}
const server =
  location.protocol.startsWith("http") &&
  document.querySelector("meta[name=rd-server]")?.content === "active";
function showCreators() {
  box("Pembuat RuangDengar", document.getElementById("creator-list").innerHTML, "creators");
}

function setup() {
  box(
    "Pengaturan",
    '<form id="profile"><label>Nama profil<input class="field" maxlength="30" id="person" value="' +
      esc(profile) +
      '" required></label><button class="secondary">Simpan nama</button></form>' +
      opt("disc-3",reducedMotion.matches?"Aktifkan animasi CD":"Matikan animasi CD","setMotion()")+
      opt("user","Pembuat RuangDengar","showCreators()") +
      section("Sumber musik") +
      "<p>" +
      {
        demo: "Contoh instrumental RuangDengar",
        local: "Folder lokal",
        server: "Server MusicBee",
      }[mode] +
      " · " +
      tracks.length +
      " lagu</p>" +
      opt(
        "folder-open",
        "Buka folder FLAC",
        "document.getElementById('folder').click()",
      ) +
      opt("headphones", "Hubungkan MusicBee", "connect()") +
      opt("disc-3", "Gunakan musik demo", "switchTo(demo,'demo')") +
      "<small>File lokal tetap di perangkat. Pilih ulang folder setelah memuat ulang halaman.</small>" +
      (server ? '<a class="lobby" target="_top" href="/">Buka logo interaktif</a>' : ""),
  );
  $("profile").onsubmit = (e) => {
    e.preventDefault();
    profile = $("person").value.trim() || profile;
    saved.name = profile;
    save();
    sidebar();
    closeBox();
    toast("Profil tersimpan");
  };
}
function switchTo(a, m) {
  if (!a.length) return box("Koleksi kosong","<p>Folder ini belum berisi FLAC yang bisa dibaca. Pilih folder yang berisi lagu, termasuk subfolder album.</p>"+opt("folder-open","Pilih folder FLAC","document.getElementById('folder').click()"));
  ++requestNo;changing=false;inserted=previousDisc=-1;origin=null;
  audio.pause();
  audio.removeAttribute("src");
  audio.load();
  if (mode === "local")
    for (let t of tracks) {
      URL.revokeObjectURL(t.src);
      if (t.img) URL.revokeObjectURL(t.img);
      if (t.popup) URL.revokeObjectURL(t.popup);
    }
  selected=0;activeSong=-1;focused=false;
  const covers=new Map(a.filter(t=>t.img).map(t=>[t.album_id,t.img]));
  for(const t of a)if(!t.img&&covers.has(t.album_id))t.img=covers.get(t.album_id);
  tracks = a;
  buildIndex();
  mode = m;
  if(server)history.replaceState(null,"","/?musik="+m);
  idx = pos = 0;
  queue = everyTrack();
  resetRoute();
  toast(albums().length+" album · "+a.length + " lagu siap diputar");
}
function connect(force=false) {
  if(mode==="server"&&!force){closeBox();librarySync.refresh(true);return}
  if (!server)
    return box(
      "Hubungkan MusicBee",
      "<p>Untuk sinkronisasi dan RuangDrop, jalankan app.py dari paket proyek dan buka http://127.0.0.1:8000 di PC. Kamu juga bisa memilih folder musik langsung di sini.</p>" +
        opt(
          "folder-open",
          "Buka folder FLAC",
          "document.getElementById('folder').click()",
        ),
    );
  box(
    "Hubungkan MusicBee",
    '<p>Masukkan X-Owner-Key dari terminal PC. Server akan membaca folder MUSIC_DIR.</p><form id="login"><input class="field" type="password" autocomplete="off" required placeholder="Kunci pemilik" id="pass"><button class="primary">Pindai koleksi</button></form>',
  );
  $("login").onsubmit = async (e) => {
    e.preventDefault();
    const password = $("pass").value.trim();
    $("msg").textContent="Memindai folder FLAC dan subfolder…";
    try {
      await librarySync.open(password);
    } catch (err) {
      $("msg").textContent=err.message;
    }
  };
}
document.body.classList.toggle("still",reducedMotion.matches);
document
  .querySelectorAll("[data-i]")
  .forEach((e) => (e.outerHTML = icon(e.dataset.i)));
if (document.querySelector("meta[name=guest]")) guest();
else {
  $("vol").oninput();
  render();
  if ("mediaSession" in navigator)
    for (const [name, fn] of Object.entries({
      play: () => play(),
      pause: () => {resumeAfter=false;audio.pause();player()},
      nexttrack: () => step(1),
      previoustrack: () => step(-1),
    }))
      try {
        navigator.mediaSession.setActionHandler(name, fn);
      } catch {}
  document.addEventListener("keydown", (e) => {
    if (document.body.classList.contains("entering")||opening||e.target.matches("input,textarea,button") || $("modal").open) return;
    if (e.key === "/") {
      e.preventDefault();
      $("q").focus();
    }
    if (e.code === "Space") {
      e.preventDefault();
      toggle();
    }
  });
}

if(server && !document.querySelector("meta[name=guest]")){
 if(location.search==="?musik=server")restoreCatalog();
 if(location.search==="?musik=local")sources()
}

