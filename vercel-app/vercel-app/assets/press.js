// Coordinates refer to the printed 320 x 320 album artwork.
const syncPop=(()=>{
 const cuts=[
 [69,147,231,171,'M72 217L101 198 129 214 144 209 168 166 183 162 201 150 217 163 226 177 250 179 273 202 295 211 291 279 261 300 203 314 152 308 103 284 83 255Z'],
 [45,111,161,207,'M49 191Q53 175 71 173L54 164 63 158 85 161 74 145 102 157 117 143Q137 108 163 118L176 128 176 134 190 142 190 148 197 152 195 158 187 159 180 178 183 189 194 196 204 237 195 269 202 316 96 316 108 277 100 257 81 247 96 225 71 234 89 205 63 213 77 196Z'],
 [113,89,165,155,'M117 164L146 133 173 128 187 105 220 92Q269 100 275 147L264 195 232 221 188 240 144 226 121 206Z'],
 [90,12,107,146,'M97 45L113 43 102 34 114 31 104 21 122 25 120 15 146 16 150 30 169 27 174 40 188 46 195 61 186 63 194 78 181 77 184 89 163 78 146 77 121 127 109 156 100 153 134 75 123 69 108 69Z'],
 [133,37,54,54,'M135 64A25 25 0 1 1 185 64A25 25 0 1 1 135 64'],
 [20,3,260,297,'M24 148L71 105 126 92 138 43Q191 -14 238 32L251 72 234 111 258 155 275 211 244 256 195 278 115 298 44 272 24 218Z'],
 [53,152,159,111,'M56 176L63 164 81 162 86 155 112 155 120 163 127 165 205 215 209 250 186 258 126 253 58 238Z'],
 [42,41,236,235,'M48 131Q80 49 165 45Q251 47 275 133L258 224 179 273 92 251 47 191Z'],
 [143,66,106,216,'M152 214L163 195 165 176 181 166 175 124 165 78 184 68 199 101 200 163 218 169 230 209 245 234 244 266 213 278 173 277 151 265 146 240Z']
 ];
 // Select a high-detail region using local contrast and color separation.
 function detail(img){
  const c=document.createElement('canvas');c.width=c.height=48;
  const ctx=c.getContext('2d');ctx.drawImage(img,0,0,48,48);
  const d=ctx.getImageData(0,0,48,48).data;
  let best=-1,cx=24,cy=24;
  for(let y=13;y<=35;y+=2)for(let x=13;x<=35;x+=2){
   let sum=0;
   for(let j=-10;j<=10;j++)for(let i=-10;i<=10;i++){
    const t=1-(i*i+j*j)/108;if(t<=0)continue;
    const k=((y+j)*48+x+i)*4;
    for(let b=k;b<k+3;b++)sum+=t*(Math.abs(d[b]-d[b-8])+Math.abs(d[b]-d[b-384]))*d[k+3]/255
   }
   sum*=1-.0013*((x-24)**2+(y-24)**2);
   if(sum>best){best=sum;cx=x;cy=y}
  }
  return [(cx-13)*320/48,(cy-13)*320/48,26*320/48,26*320/48]
 }
 function print(img,pic){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=540;
  const ctx=canvas.getContext('2d');
  const demo=pic!=null,sw=img.width/(demo?3:1),sh=img.height/(demo?3:1);
  const [x,y,w,h,path]=demo?cuts[pic]:detail(img);
  const scale=484/Math.max(w,h);
  ctx.translate(270,270);ctx.scale(scale,scale);ctx.translate(-x-w/2,-y-h/2);
  const mask=new Path2D(path||'');
  if(!path){
   for(let j=0;j<96;j++){
    const a=j*Math.PI/48,r=w*(.454+.026*Math.sin(a*3)+.014*Math.cos(a*5)+.009*Math.sin(a*17));
    mask.lineTo(x+w/2+r*Math.cos(a),y+h/2+r*Math.sin(a))
   }
   mask.closePath()
  }
  ctx.strokeStyle='#fffcf2';ctx.lineWidth=24/scale;ctx.lineJoin='round';ctx.stroke(mask);
  ctx.clip(mask);
  ctx.drawImage(img,demo?pic%3*sw:0,demo?Math.floor(pic/3)*sh:0,sw,sh,0,0,320,320);
  return canvas
 }
 return function(track,mode,playing){
  const host=document.getElementById('albumPop');
  if(!host)return;
  const demo=mode==='demo',src=demo?'assets/covers.webp':track.popup||track.img;
  const id=mode+'-'+track.album_id+'-'+(track.popup||'');
  if(!playing||!src){host.classList.remove('visible');host.want='';return}
  if(host.want===id)return;
  host.want=id;
  const img=new Image();
  img.onload=()=>{
   if(host.want!==id||!host.isConnected)return;
   const art=track.popup?img:print(img,demo?track.pic:null);
   host.replaceChildren(art);
   host.style.setProperty('--lean',demo?([9,-8,8,2,10,6,-5,8,12][track.pic]+'deg'):'8deg');
   host.offsetWidth;
   host.classList.add('visible')
  };
  img.onerror=()=>{
   if(host.want!==id)return;
   host.want='';
   if(track.popup&&track.img)syncPop({...track,popup:null},mode,true)
  };
  img.src=src
 }
})();
