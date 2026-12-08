const src = id => `/assets/rpg/${id}.png`;
export function portrait(id) { return `<svg class="raster-portrait" viewBox="${id==='kiri'?0:768} 0 768 1024" aria-hidden="true"><image href="${src('cast')}" width="1536" height="1024"/></svg>`; }
export function stationScene(){ return `<img src="${src('hall')}" alt="" decoding="async">`; }
export function npcPortrait(id,returned=false){
 const rain={fumi:[21,45,527],yoshi:[568,21,438],nono:[1033,92,485]}[id];
 if(rain)return `<svg viewBox="${rain[0]} ${rain[1]} ${rain[2]} 430" aria-hidden="true"><image href="${src('rain-residents')}" width="1536" height="1024"/></svg>`;
 const x={chiyo:0,haru:512,courier:1024}[id]??0;return `<svg viewBox="${x} ${returned?0:30} 512 ${returned?1024:440}" aria-hidden="true"><image href="${src('townspeople')}" width="1536" height="1024"/></svg>`;
}
export function postcardArt(stage=0) {
 return `<svg viewBox="0 0 1536 1024" aria-hidden="true"><image href="${src('postcard')}" width="1536" height="1024"/>${[0,1,2].filter(i=>i>=stage).map(i=>`<rect x="${i*512}" y="0" width="512" height="1024" fill="#e9dfc8"/><text x="${i*512+256}" y="510" text-anchor="middle" fill="#645d50" font-size="28">まだ届かない朝</text>`).join('')}</svg>`;
}
export async function preloadPortraits() {
 await Promise.all(['cast','hall','townspeople','postcard'].map(id=>new Promise((resolve,reject)=>{
  const img=new Image(); img.onload=()=>img.decode().then(resolve,()=>reject(new Error(`画像を復号できません: ${src(id)}`)));img.onerror=()=>reject(new Error(`画像を読み込めません: ${src(id)}`));img.src=src(id);
 })));
}
