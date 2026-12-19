"use strict";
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
