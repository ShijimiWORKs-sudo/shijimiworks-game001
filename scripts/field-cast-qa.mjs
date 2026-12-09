// Field-cast visual evidence. Baselines are real first-entry conversations in
// isolated Chromium contexts; captured saves are reused for exact after scenes.
import {chromium} from '../.qa/node_modules/playwright/index.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {MAPS} from '../public/village-world.js';
import {NPC_ATLAS} from '../public/assets/village/atlas.js';
const phase=process.argv[2]||'baseline';
assert.ok(['baseline','preview','after','scenes','animation','missing','pairs','catalog','comparison'].includes(phase),'Use baseline, preview, after, scenes, animation, missing, pairs, catalog or comparison');
const base=process.env.GAME_URL||'http://127.0.0.1:5173';
const output=process.env.QA_OUTPUT||'evidence/field-cast',dir=`${output}/${phase}`;
const storyFixtures=process.env.QA_STORY_FIXTURES||'evidence/story';
const content=JSON.parse(await readFile('public/data/village-content.json','utf8'));
const chapterPeople=n=>content.residents.filter(p=>p.chapter===n&&p.kind==='quest').map(p=>p.id);
const sizes=[[1365,1000],[320,568],[390,844],[430,932]];
const sceneViewport=(process.env.QA_SCENE_VIEWPORT||'1365x1000').split('x').map(Number);
assert.ok(sceneViewport.length===2&&sceneViewport.every(n=>Number.isInteger(n)&&n>=240),'QA_SCENE_VIEWPORT must be WIDTHxHEIGHT');
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const results=[],errors=[];
await mkdir(dir,{recursive:true});await mkdir(`${output}/fixtures`,{recursive:true});
const hash=value=>createHash('sha256').update(value).digest('hex');
const key=hero=>`moon-station:story:v3:${hero}`;
const cmd=(page,id)=>page.locator(`[data-cmd="${id}"]`).first();
const ready=async page=>{await page.locator('#world[data-ready="true"]').waitFor();await page.waitForFunction(()=>Boolean(document.querySelector('#world')?.dataset.direction));};
async function fieldShot(page,path){
 const originalScroll=await page.evaluate(()=>({x:scrollX,y:scrollY}));
 await page.evaluate(()=>{const canvas=document.querySelector('#world'),header=document.querySelector('.village-header'),r=canvas.getBoundingClientRect(),bottom=header?.getBoundingClientRect().bottom||0;window.scrollBy({top:r.top-bottom-8,behavior:'instant'});});
 await page.waitForTimeout(35);await page.locator('#world').screenshot({path,animations:'disabled'});
 await page.evaluate(({x,y})=>window.scrollTo({left:x,top:y,behavior:'instant'}),originalScroll);await page.waitForTimeout(35);
}
async function pixelComparison(page,before,after,mask){return page.evaluate(async({before,after,mask})=>{
 const decode=async source=>{const image=new Image();image.src=source;await image.decode();const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;const context=canvas.getContext('2d');context.drawImage(image,0,0);return {width:canvas.width,height:canvas.height,data:context.getImageData(0,0,canvas.width,canvas.height).data};};
 const a=await decode(before),b=await decode(after);if(a.width!==b.width||a.height!==b.height)return {equal:false,beforeSize:[a.width,a.height],afterSize:[b.width,b.height],differentPixels:null};
 const rect=mask.rect,dpr=mask.dpr,radius=mask.radius*dpr,left=(rect.x-Math.floor(rect.x))*dpr,top=(rect.y-Math.floor(rect.y))*dpr,w=rect.width*dpr,h=rect.height*dpr;
 // A locator screenshot rounds outward to CSS pixels and includes transparent
 // rounded corners. Those pixels belong to the changed field behind the panel.
 // Keep the fixed CSS rounded-rectangle interior, at least one device pixel
 // inside its edge; never derive this mask from observed image differences.
 const owned=(x,y)=>{const qx=Math.abs(x+.5-left-w/2)-(w/2-radius),qy=Math.abs(y+.5-top-h/2)-(h/2-radius);return Math.hypot(Math.max(qx,0),Math.max(qy,0))+Math.min(Math.max(qx,qy),0)-radius<=-1;};
 let differentPixels=0,ownedPixels=0,differentOwnedPixels=0,minX=a.width,minY=a.height,maxX=0,maxY=0;
 for(let i=0;i<a.data.length;i+=4){const x=(i/4)%a.width,y=Math.floor(i/4/a.width),inside=owned(x,y);if(inside)ownedPixels++;
  if(a.data[i]!==b.data[i]||a.data[i+1]!==b.data[i+1]||a.data[i+2]!==b.data[i+2]||a.data[i+3]!==b.data[i+3]){differentPixels++;if(inside)differentOwnedPixels++;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
  if(!inside){a.data.fill(0,i,i+4);b.data.fill(0,i,i+4);}
 }
 const encode=value=>{const canvas=document.createElement('canvas');canvas.width=value.width;canvas.height=value.height;canvas.getContext('2d').putImageData(new ImageData(value.data,value.width,value.height),0,0);return canvas.toDataURL('image/png').split(',')[1];};
 return {equal:differentPixels===0,width:a.width,height:a.height,differentPixels,totalPixels:a.width*a.height,differenceBounds:differentPixels?{minX,minY,maxX,maxY}:null,ownedPixels,differentOwnedPixels,ownedEqual:differentOwnedPixels===0,maskRule:'CSS rounded rectangle, inset one device pixel; excludes only background and antialiased edge',isolatedBefore:encode(a),isolatedAfter:encode(b)};
},{before:'data:image/png;base64,'+before.toString('base64'),after:'data:image/png;base64,'+after.toString('base64'),mask});}
async function scene(page){return page.locator('#world').evaluate(async canvas=>{
 const {cameraFor}=await import('/village-world.js'),r=canvas.getBoundingClientRect();
 const position={mapId:canvas.dataset.map,x:Number(canvas.dataset.x),y:Number(canvas.dataset.y),direction:canvas.dataset.direction};
 return {position,camera:cameraFor(position,r.width,r.height),canvas:{width:canvas.width,height:canvas.height,cssWidth:r.width,cssHeight:r.height},npcs:JSON.parse(canvas.dataset.npcs||'{}')};
});}
async function walk(page,id){
 const details=page.locator('.travel-assist');if(!await details.evaluate(el=>el.open))await details.locator('summary').click();
 await page.locator(`[data-cmd="walk-to"][data-target="${id}"]`).click();
 await page.waitForFunction(id=>document.querySelector('#field-interact')?.dataset.target===id&&document.querySelector('#world')?.dataset.moving==='false',id,{timeout:20000});
}
async function talkMetadata(page){return page.locator('.talk-panel').evaluate(panel=>{
 const rect=el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};};
 const styles=el=>{const s=getComputedStyle(el);return Object.fromEntries(['fontFamily','fontSize','lineHeight','color','backgroundColor','backgroundImage','borderRadius','padding','display','gridTemplateColumns'].map(k=>[k,s[k]]));};
 return {html:panel.outerHTML,text:panel.innerText,rect:rect(panel),style:styles(panel),portrait:{html:panel.querySelector('.talk-portrait').outerHTML,rect:rect(panel.querySelector('.talk-portrait'))},images:[...panel.querySelectorAll('img,image')].map(el=>({tag:el.tagName,source:el.getAttribute('href')||el.getAttribute('src'),viewBox:el.closest('svg')?.getAttribute('viewBox'),rect:rect(el)})),choices:[...panel.querySelectorAll('[data-choice]')].map(el=>({id:el.dataset.choice,node:el.dataset.node,text:el.textContent,rect:rect(el),style:styles(el)})),fontReady:document.fonts.check('16px MoonPOP')};
});}
async function run(hero,width,height){
 const id=`${hero}-${width}`,fixture=`${output}/fixtures/${id}-before-talk.json`;
 if(phase!=='baseline'){
  const initial=JSON.parse(await readFile(`${output}/fixtures/${id}-initial-field.json`,'utf8'));
  const comparisonContext=await browser.newContext({viewport:{width,height},deviceScaleFactor:width<600?2:1,isMobile:width<600,hasTouch:width<600,reducedMotion:'reduce',storageState:initial});
  try{const p=await comparisonContext.newPage();await p.goto(base,{waitUntil:'networkidle'});await p.locator(`#character-${hero}`).click();await cmd(p,'start').click();await ready(p);await p.evaluate(()=>document.fonts.ready);
   const current=await scene(p),previous=JSON.parse(await readFile(`${output}/baseline/${id}-waiting-common-camera.json`,'utf8'));
   assert.deepEqual(current.position,previous.position,`${id} comparison position`);
   const dpr=width<600?2:1;for(const dimension of ['cssWidth','cssHeight'])assert.ok(Math.abs(current.canvas[dimension]-previous.canvas[dimension])<=.5/dpr+.001,`${id} only canvas surface rounding may differ`);
   current.baselineCamera=previous.camera;current.cameraDifference=Object.fromEntries(Object.keys(current.camera).map(k=>[k,current.camera[k]-previous.camera[k]]));current.surfaceAdjustment='Canvas surface rounded to device pixels; physical position unchanged. Both protagonists must share the exact resulting camera.';
   await fieldShot(p,`${dir}/${id}-waiting-common-camera.png`);await writeFile(`${dir}/${id}-waiting-common-camera.json`,JSON.stringify(current,null,2));
  }finally{await comparisonContext.close();}
 }
 const stored=phase!=='baseline'?JSON.parse(await readFile(fixture,'utf8')):undefined;
 const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:width<600?2:1,isMobile:width<600,hasTouch:width<600,reducedMotion:'reduce',storageState:stored});
 const page=await context.newPage();page.setDefaultTimeout(15000);
 page.on('pageerror',e=>errors.push({id,message:e.message}));
 page.on('response',r=>{if(r.status()>=400)errors.push({id,status:r.status(),url:r.url()});});
 try{
  await page.goto(base,{waitUntil:'networkidle'});await page.locator(`#character-${hero}`).click();await cmd(page,'start').click();
  if(phase==='baseline')await cmd(page,'begin').click();await ready(page);await page.evaluate(()=>document.fonts.ready);
  if(phase==='baseline'){
   const initial=await scene(page);await fieldShot(page,`${dir}/${id}-waiting-common-camera.png`);
   await context.storageState({path:`${output}/fixtures/${id}-initial-field.json`});
   await writeFile(`${dir}/${id}-waiting-common-camera.json`,JSON.stringify(initial,null,2));
   await walk(page,'npc-chiyo');await cmd(page,'save').click();await context.storageState({path:fixture});
  }
  const beforeTalk=await scene(page);
  // Preserve the exact old locator-screenshot scroll behavior before the
  // conversation; the separate visible field image restores this same scroll.
  await page.locator('#world').screenshot({path:`${dir}/${id}-waiting-near-chiyo.png`});
  await fieldShot(page,`${dir}/${id}-waiting-near-chiyo-visible.png`);
  await cmd(page,'interact').click();await page.locator('.talk-panel').waitFor();await page.evaluate(()=>document.fonts.ready);
  const metadata=await talkMetadata(page);assert.equal(metadata.fontReady,true);assert.equal(metadata.choices[0].node,'approach');
  const state=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key(hero));assert.equal(state.activeNpc,'chiyo');assert.deepEqual(state.heard,[]);
  const panel=await page.locator('.talk-panel').screenshot({path:`${dir}/${id}-talk-panel.png`,animations:'disabled'});
  await page.screenshot({path:`${dir}/${id}-conversation.png`,fullPage:true,animations:'disabled'});
  await writeFile(`${dir}/${id}-talk-panel.html`,metadata.html);await writeFile(`${dir}/${id}-metadata.json`,JSON.stringify({...metadata,beforeTalk,node:state.dialogueProgress.chiyo,sha256:hash(panel)},null,2));
  const result={id,hero,width,height,passed:true,node:state.dialogueProgress.chiyo.node,panelSha256:hash(panel),panelSize:metadata.rect,portraitSource:metadata.images[0]?.source,beforeTalk};
  if(phase!=='baseline'){
   const prior=JSON.parse(await readFile(`${output}/baseline/${id}-metadata.json`,'utf8'));
   result.domIdentical=prior.html===metadata.html;result.pngIdentical=prior.sha256===hash(panel);result.portraitIdentical=JSON.stringify(prior.images)===JSON.stringify(metadata.images);
   result.pixelComparison=await pixelComparison(page,await readFile(`${output}/baseline/${id}-talk-panel.png`),panel,{rect:metadata.rect,dpr:width<600?2:1,radius:parseFloat(metadata.style.borderRadius)});
   await writeFile(`${output}/baseline/${id}-talk-panel-isolated.png`,Buffer.from(result.pixelComparison.isolatedBefore,'base64'));await writeFile(`${dir}/${id}-talk-panel-isolated.png`,Buffer.from(result.pixelComparison.isolatedAfter,'base64'));
   delete result.pixelComparison.isolatedBefore;delete result.pixelComparison.isolatedAfter;
   await writeFile(`${dir}/${id}-comparison.json`,JSON.stringify(result,null,2));
   assert.equal(result.domIdentical,true,`${id} conversation DOM changed`);assert.equal(result.pixelComparison.ownedEqual,true,`${id} conversation interior pixels changed`);assert.equal(result.portraitIdentical,true,`${id} portrait changed`);
  }
  results.push(result);console.log(`PASS ${phase} ${id}`);
 }catch(error){await page.screenshot({path:`${dir}/${id}-failure.png`,fullPage:true}).catch(()=>{});throw error;}finally{await context.close();}
}
async function runScenes(){
 const onlyMap=process.argv[3];
 const actorFilter=process.env.QA_ACTOR_IDS?.split(',').filter(Boolean);
 const atlas=JSON.parse(await readFile('public/assets/field-cast/atlas.json','utf8'));
 const people=[...new Set(Object.values(MAPS).flatMap(map=>map.targets.filter(t=>t.npc).map(t=>t.npc)))];
 assert.equal(people.length,23);assert.deepEqual(Object.keys(atlas.actors).sort(),['kiri','asa',...people].sort());
 await mkdir(`${dir}/actors`,{recursive:true});const contact=new Map(),visits=[];
 if(onlyMap){
  const previous=JSON.parse(await readFile(`${dir}/visits.json`,'utf8').catch(()=>'null')),priorResults=JSON.parse(await readFile(`${dir}/results.json`,'utf8').catch(()=>'null'));
  if(previous&&priorResults?.passed){
   const refreshed=onlyMap==='village'?['eda','burt','nell','colin','may','haru','courier']:onlyMap.startsWith('chapter')?chapterPeople(Number(onlyMap.slice(7))):MAPS[onlyMap].targets.filter(t=>t.npc).map(t=>t.npc);
   visits.push(...previous.visits.filter(v=>!refreshed.includes(v.id)));
   for(const actor of previous.actors){const file=`${dir}/actors/${['kiri','asa'].includes(actor.id)?actor.id:actor.id+'-talking'}.png`;contact.set(actor.id,{...actor,crop:(await readFile(file)).toString('base64')});}
   results.push(...priorResults.results.filter(r=>!r.scenario.endsWith('-'+onlyMap)));
  }
 }
 const stateOf=(page,hero)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key(hero));
 async function contextFor(hero,mapId,chapter){
  // Explicit photography fixture: the real completed save is relocated to the
  // scene being reviewed; progress, event order and awarded hints are retained.
  const state=JSON.parse(await readFile(`${storyFixtures}/${hero}-A-save.json`,'utf8'));
  Object.assign(state,{mode:'field',chapter,position:{mapId,...MAPS[mapId].spawn},activeNpc:null,npcRuntime:{},dialogueProgress:{},readyReturns:[]});
  state.hints.visible=false;state.hints.active=null;
  const fixture={cookies:[],origins:[{origin:new URL(base).origin,localStorage:[{name:key(hero),value:JSON.stringify(state)}]}]};
  await writeFile(`${output}/fixtures/${hero}-${mapId}-photography.json`,JSON.stringify(fixture,null,2));
  const [width,height]=sceneViewport,phone=width<1000;
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:phone?2:1,isMobile:phone,hasTouch:phone,reducedMotion:'no-preference',storageState:fixture});
  const page=await context.newPage();page.setDefaultTimeout(20000);const requested=[];
  page.on('pageerror',error=>errors.push({scene:mapId,message:error.message}));
  page.on('response',response=>{if(response.url().includes('/assets/field-cast/'))requested.push(response.url());if(response.status()>=400)errors.push({scene:mapId,status:response.status(),url:response.url()});});
  await page.goto(base,{waitUntil:'networkidle'});await page.locator(`#character-${hero}`).click();await cmd(page,'start').click();await ready(page);
  const initial=await stateOf(page,hero);
  return {context,page,initial,requested};
 }
 async function collect(page,id,label){
  await page.waitForFunction(id=>JSON.parse(document.querySelector('#world')?.dataset.sprites||'[]').some(s=>s.id===id),id);
  const value=await page.locator('#world').evaluate((canvas,id)=>{
   const sprites=JSON.parse(canvas.dataset.sprites||'[]'),descriptor=sprites.find(s=>s.id===id);if(!descriptor)throw Error(`Missing rendered actor ${id}`);
   const g=descriptor.geometry,pad=7,x=Math.max(0,g.x-pad),y=Math.max(0,g.y-pad),width=Math.min(canvas.width-x,g.width+pad*2),height=Math.min(canvas.height-y,g.height+pad*2);
   const crop=document.createElement('canvas');crop.width=width;crop.height=height;crop.getContext('2d').drawImage(canvas,x,y,width,height,0,0,width,height);
   return {descriptor,allSprites:sprites,map:canvas.dataset.map,position:{x:Number(canvas.dataset.x),y:Number(canvas.dataset.y)},camera:JSON.parse(canvas.dataset.camera),crop:crop.toDataURL('image/png').split(',')[1]};
  },id);
  assert.equal(value.descriptor.sourceFile,atlas.actors[id].file,`${id} original actor asset`);
  assert.ok(value.allSprites.every(s=>s.geometry.zoom===value.descriptor.geometry.zoom),'one integer multiplier applies to everyone on a floor');
  for(const s of value.allSprites)for(const n of ['x','y','width','height','zoom'])assert.ok(Number.isInteger(s.geometry[n]),`${id} snapped ${n}`);
  await writeFile(`${dir}/actors/${label||id}.png`,Buffer.from(value.crop,'base64'));
  contact.set(id,{id,name:atlas.actors[id].name,source:value.descriptor.sourceFile,frame:value.descriptor.frameKey,scene:value.map,crop:value.crop});
  delete value.crop;return value;
 }
 async function visit(page,id){
  for(let attempt=0;attempt<3;attempt++){try{await walk(page,'npc-'+id);break;}catch(error){if(attempt===2)throw error;}}
  async function chairSequence(stage){
   if(!['eda','burt'].includes(id))return null;const samples=[],seen=new Set();
   for(let i=0;i<6;i++){await page.waitForTimeout(230);const sample=await page.locator('#world').evaluate((canvas,id)=>({sprite:JSON.parse(canvas.dataset.sprites).find(s=>s.id===id),physical:JSON.parse(canvas.dataset.npcs)[id]}),id);samples.push(sample);
    if(!seen.has(sample.sprite.frameKey)){seen.add(sample.sprite.frameKey);await fieldShot(page,`${dir}/${id}-${stage}-${seen.size}.png`);}
   }
   assert.ok(seen.size>=2,`${id} ${stage} must show at least two genuine seated gestures`);assert.ok(samples.every(s=>s.physical.x===samples[0].physical.x&&s.physical.y===samples[0].physical.y),`${id} seated feet stay fixed`);
   return {frames:[...seen],samples};
  }
  const before=await collect(page,id);await fieldShot(page,`${dir}/${id}-field.png`);const idleGestures=await chairSequence('idle');
  const geometry=await page.locator('#world').evaluate(canvas=>{const r=canvas.getBoundingClientRect();return {mapId:canvas.dataset.map,camera:JSON.parse(canvas.dataset.camera),rect:{x:r.x,y:r.y,width:r.width,height:r.height},viewport:{width:innerWidth,height:innerHeight},overflow:document.documentElement.scrollWidth>innerWidth};});
  const worldHeight=MAPS[geometry.mapId].worldHeight||1024;
  assert.ok(geometry.camera.y>=-.01&&geometry.camera.y+geometry.camera.height<=worldHeight+.01,`${id} camera bounded to actual room height`);
  assert.ok(!geometry.overflow,`${id} no horizontal page overflow`);
  if(worldHeight===680)await page.screenshot({path:`${dir}/${id}-room-viewport.png`,fullPage:true});
  await cmd(page,'interact').click();await page.locator('.talk-panel').waitFor();await ready(page);
  const portrait=await page.locator('.talk-portrait image').getAttribute('href'),a=NPC_ATLAS[id];
  assert.equal(portrait,a.portrait?.file||a.portraitFile||a.file,`${id} dialogue source retained`);
  await page.evaluate(async source=>{const image=new Image();image.src=source;await image.decode();await document.fonts.ready;await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));},portrait);
  const actionsLayout=await page.locator('.talk-actions').evaluate(el=>{const r=el.getBoundingClientRect();return {width:r.width,buttons:[...el.querySelectorAll('button')].map(b=>{const x=b.getBoundingClientRect();return {text:b.textContent,width:x.width,height:x.height,whiteSpace:getComputedStyle(b).whiteSpace};})};});
  assert.ok(actionsLayout.width>=190,`${id} conversation actions span the panel columns`);
  assert.ok(actionsLayout.buttons.every(b=>b.width>=44&&b.height>=44),`${id} conversation action touch targets`);
  const talking=await collect(page,id,id+'-talking');const conversationGestures=await chairSequence('conversation');await page.screenshot({path:`${dir}/${id}-talk.png`,fullPage:true});
  await cmd(page,'close-talk').click();await ready(page);
  const value={id,passed:true,before,talking,portraitSource:portrait,actionsLayout,geometry,idleGestures,conversationGestures};visits.push(value);console.log(`PASS field visit ${id}`);
 }
 async function use(page,id){await walk(page,id);await cmd(page,'interact').click();await ready(page);}
 async function go(page,destination){
  const current=await page.locator('#world').getAttribute('data-map');if(current===destination)return;
  const queue=[{map:current,path:[]}],seen=new Set();let path;
  while(queue.length){const n=queue.shift();if(seen.has(n.map))continue;seen.add(n.map);if(n.map===destination){path=n.path;break;}for(const d of MAPS[n.map].targets.filter(t=>t.type==='door'))queue.push({map:d.to,path:[...n.path,d]});}
  assert.ok(path,`door path ${current} to ${destination}`);
  for(const door of path){await use(page,door.id);await page.waitForFunction(id=>document.querySelector('#world')?.dataset.map===id,door.to);await ready(page);}
 }
 async function group(mapId,chapter,ids,hero='kiri'){
  if(actorFilter){ids=ids.filter(id=>actorFilter.includes(id));if(!ids.length)return;}
  const {context,page,initial,requested}=await contextFor(hero,mapId,chapter);
  try{
   await collect(page,hero);await fieldShot(page,`${dir}/${hero}-${mapId}-overview.png`);for(const id of ids){const targetMap=Object.entries(MAPS).find(([,m])=>m.targets.some(t=>t.npc===id))[0];await go(page,targetMap);await visit(page,id);}
   const final=await stateOf(page,hero);assert.deepEqual(final.events,initial.events,'photography does not modify order');assert.deepEqual(final.resolved,initial.resolved);assert.deepEqual(final.hints,initial.hints);
   results.push({scenario:`scene-${hero}-${mapId}`,passed:true,viewport:{width:sceneViewport[0],height:sceneViewport[1]},actors:ids,fixture:'Real A completion relocated for photography; walks, doors and conversations use normal UI',fieldAssets:[...new Set(requested)]});
  }catch(error){await page.screenshot({path:`${dir}/${hero}-${mapId}-failure.png`,fullPage:true}).catch(()=>{});throw error;}finally{await context.close();}
 }
 if(!onlyMap||onlyMap==='waiting-room'){await group('waiting-room',1,['chiyo']);await group('waiting-room',1,[],'asa');}
 if(!onlyMap||onlyMap==='village')await group('village',1,['eda','burt','nell','colin','may','haru','courier']);
 for(let n=2;n<=6;n++)if(!onlyMap||onlyMap==='chapter'+n)await group('chapter'+n,n,chapterPeople(n));
 if(!onlyMap&&!actorFilter)assert.equal(contact.size,25);if(actorFilter)assert.deepEqual(visits.map(v=>v.id).sort(),actorFilter.slice().sort());await writeFile(`${dir}/visits.json`,JSON.stringify({scope:'Actual main renderer crop and descriptor from normal game scenes. Fixture relocation is for photography, not a playthrough claim.',actorFilter,actors:[...contact.values()].map(({crop,...rest})=>rest),visits},null,2));
 const sheet=await browser.newPage({viewport:{width:1150,height:900},deviceScaleFactor:1});
 await sheet.setContent('<!doctype html><meta charset="utf-8"><style>body{margin:0;padding:20px;background:#e9ddc1;color:#28333c;font:13px sans-serif}h1{font-size:24px}main{display:grid;grid-template-columns:repeat(5,1fr);gap:12px}article{padding:12px;background:#f7f0df;border:1px solid #b8aa90;text-align:center}img{display:block;max-width:100%;height:182px;object-fit:contain;margin:auto;image-rendering:pixelated}b{display:block;margin-top:6px}small{display:block;overflow-wrap:anywhere;font-size:10px}</style><h1>本編描画から採取した25人 — 同じ整数倍率</h1><p>実プレイ完走保存を撮影用に各場面へ移動。各人への歩行・会話は通常 UI。立ち絵一覧専用の描画器は使用していません。</p><main></main>');
 await sheet.evaluate(items=>{for(const x of items){const a=document.createElement('article'),i=document.createElement('img');i.src='data:image/png;base64,'+x.crop;const b=document.createElement('b');b.textContent=x.name+' / '+x.id;const t=document.createElement('small');t.textContent=x.scene+' · '+x.frame;a.append(i,b,t);document.querySelector('main').append(a);}},[...contact.values()]);
 await sheet.evaluate(n=>{document.querySelector('h1').textContent=`本編描画から採取した${n}人 — 同じ整数倍率`;},contact.size);await sheet.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())));await sheet.screenshot({path:`${dir}/cast-${contact.size}-contact-sheet.png`,fullPage:true});await sheet.close();
}
async function runAnimations(){
 const content=JSON.parse(await readFile('public/data/village-content.json','utf8'));
 const playerActors=['kiri','asa'],movingActors=[...playerActors,'nell','colin','may'];
 const page=await browser.newPage({viewport:{width:1280,height:900}});await page.goto(base,{waitUntil:'networkidle'});
 for(const id of movingActors){
  const rendered=await page.evaluate(async id=>{
   const {loadFieldCast,drawFieldActor,selectFieldFrame,fieldStepDuration}=await import('/field-cast.js'),{loadImage}=await import('/village-field.js');
   const cast=await loadFieldCast([id],loadImage),actor=cast.atlas[id],camera={x:0,y:0,width:1200,height:1320,scale:1};
   const sheet=document.createElement('canvas');sheet.width=1200;sheet.height=1320;const ctx=sheet.getContext('2d');ctx.fillStyle='#e9ddc1';ctx.fillRect(0,0,sheet.width,sheet.height);
   const descriptions=[];for(const [row,direction]of ['down','left','right','up'].entries())for(let index=0;index<4;index++){
    if(actor.walk?.[direction]?.length!==4)throw Error(`${id} ${direction} needs four actual frames`);
    const state={x:index*300+150,y:row*330+280,mapId:'waiting-room',direction,moving:index!==0,phase:index===0?0:(index-1)*fieldStepDuration(actor)+.001,time:0,resolved:[]};
    const descriptor=drawFieldActor(ctx,cast,id,state,camera,1),frame=selectFieldFrame(actor,state);
    const sprite=document.createElement('canvas');sprite.width=frame.w;sprite.height=frame.h;const c=sprite.getContext('2d');c.drawImage(cast.images[actor.file],frame.x,frame.y,frame.w,frame.h,0,0,frame.w,frame.h);
    const digest=await crypto.subtle.digest('SHA-256',c.getImageData(0,0,frame.w,frame.h).data);const pixelsSha256=[...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join('');
    ctx.fillStyle='#253440';ctx.font='16px sans-serif';ctx.textAlign='center';ctx.fillText(`${id} / ${direction} / ${index===0?'idle':index}`,state.x,row*330+312);
    descriptions.push({direction,index,descriptor,pixelsSha256});
   }
   return {png:sheet.toDataURL('image/png').split(',')[1],descriptions};
  },id);
  for(const direction of ['down','left','right','up'])assert.equal(new Set(rendered.descriptions.filter(d=>d.direction===direction&&d.index>0).map(d=>d.pixelsSha256)).size,3,`${id} ${direction}: three genuinely different walk frames`);
  await writeFile(`${dir}/${id}-four-directions.png`,Buffer.from(rendered.png,'base64'));delete rendered.png;await writeFile(`${dir}/${id}-four-directions.json`,JSON.stringify(rendered,null,2));
  results.push({scenario:`render-frames-${id}`,passed:true,frames:16,source:'Same loadFieldCast/drawFieldActor exports and sprite assets as the game',directions:['down','left','right','up']});
 }
 await page.close();
 if(process.argv[3]==='frames')return;
 for(const hero of playerActors){
  const storage=JSON.parse(await readFile(`${output}/fixtures/${hero}-1365-initial-field.json`,'utf8'));
  const context=await browser.newContext({viewport:{width:1365,height:1000},deviceScaleFactor:1,reducedMotion:'no-preference',storageState:storage});const p=await context.newPage();p.setDefaultTimeout(20000);
  p.on('pageerror',e=>errors.push({hero,message:e.message}));await p.goto(base,{waitUntil:'networkidle'});await p.locator(`#character-${hero}`).click();await cmd(p,'start').click();await ready(p);
  const stateOf=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key(hero));
  const actors=()=>p.locator('#world').evaluate(c=>({position:{x:Number(c.dataset.x),y:Number(c.dataset.y),direction:c.dataset.direction,moving:c.dataset.moving},sprites:JSON.parse(c.dataset.sprites)}));
  try{
   const motion=[];for(const direction of ['up','right','down','left']){
    const keyName='Arrow'+direction[0].toUpperCase()+direction.slice(1);await p.locator('#world').focus();const before=await actors();await p.keyboard.down(keyName);const samples=[];
    for(let i=0;i<7;i++){await p.waitForTimeout(80);const snapshot=await actors();samples.push(snapshot);if(i%2===0)await fieldShot(p,`${dir}/${hero}-${direction}-${i}.png`);}
    await p.keyboard.up(keyName);await p.waitForTimeout(70);const stopped=await actors();await p.waitForTimeout(100);const still=await actors();
    assert.deepEqual(still.position,stopped.position,'key release stops feet');assert.equal(stopped.position.moving,'false');assert.ok(Math.hypot(stopped.position.x-before.position.x,stopped.position.y-before.position.y)>45,'real input moves player');
    const frames=[...new Set(samples.map(s=>s.sprites.find(a=>a.id===hero)?.frameKey))];assert.ok(frames.length>=3,`${hero} ${direction} actual field cycles three poses`);motion.push({direction,before,stopped,frames,samples});
   }
   await writeFile(`${dir}/${hero}-real-walking.json`,JSON.stringify(motion,null,2));results.push({scenario:`actual-input-${hero}`,passed:true,directions:4,releaseStops:true});
   await walk(p,'npc-chiyo');const beforeReturn=await actors();await fieldShot(p,`${dir}/${hero}-chiyo-before-return.png`);
   assert.ok(!beforeReturn.sprites.find(a=>a.id==='chiyo').frameKey.includes('bell'),'no bell before return');await cmd(p,'interact').click();await p.locator('.talk-panel').waitFor();
   const c=content.cases.find(c=>c.id==='bell'),conv=content.dialogue.conversations.chiyo;
   for(let i=0;i<8&&!(await stateOf()).accepted.includes('bell');i++){
    const state=await stateOf(),progress=state.dialogueProgress.chiyo;if(progress?.reply){await cmd(p,'dialogue-next').click();continue;}
    const node=progress?.node||conv.entry.initial,choice=conv.nodes[node].choices.find(x=>x.effects.some(e=>e==='heard:bell'||e==='accept:bell'))||conv.nodes[node].choices.find(x=>x.effects.length&&x.next);
    assert.ok(choice);await p.locator(`[data-cmd="question"][data-choice="${choice.id}"]`).click();
   }
   assert.ok((await stateOf()).accepted.includes('bell'));await cmd(p,'close-talk').click();await ready(p);await walk(p,'to-hall');await cmd(p,'interact').click();await ready(p);await walk(p,'desk-bell');await cmd(p,'interact').click();await p.locator('.desk').waitFor();
   const item=c.items.find(i=>i.id===c.solution.itemId);await p.locator(`[data-cmd="select"][data-item="${item.id}"]`).click();for(const action of c.actions)await p.locator(`[data-cmd="observe"][data-action="${action.id}"]`).first().click();for(const pin of item.pins)await p.locator(`[data-cmd="pin"][data-clue-id="${pin.id}"][data-subject="${item.id}"]`).click();await cmd(p,'place').click();await cmd(p,'stamp').click();await ready(p);
   assert.ok(!(await stateOf()).resolved.includes('bell'),'stamp does not deliver');await walk(p,'to-waiting');await cmd(p,'interact').click();await ready(p);await walk(p,'npc-chiyo');const prepared=await actors();assert.ok(!prepared.sprites.find(a=>a.id==='chiyo').frameKey.includes('bell'),'prepared item is not a returned bell');
   await cmd(p,'interact').click();await p.locator('[data-cmd="deliver"][data-case="bell"]').click();await p.locator('.returned-seal').waitFor();await cmd(p,'field').click();await ready(p);const returned=await actors();await fieldShot(p,`${dir}/${hero}-chiyo-after-return.png`);
   assert.ok((await stateOf()).resolved.includes('bell'));assert.ok(returned.sprites.find(a=>a.id==='chiyo').frameKey.includes('bell'),'bell pose appears after physical delivery');
   const bellFrames=[];for(let i=0;i<5;i++){await p.waitForTimeout(250);const s=await actors();bellFrames.push(s.sprites.find(a=>a.id==='chiyo').frameKey);await fieldShot(p,`${dir}/${hero}-chiyo-bell-${i}.png`);}
   assert.ok(new Set(bellFrames).size>=2,'returned bell has actual gesture frames');await writeFile(`${dir}/${hero}-bell-return.json`,JSON.stringify({source:'Initial-field baseline fixture, then all hearing, appraisal, walk and actual delivery through UI',beforeReturn,prepared,returned,bellFrames},null,2));results.push({scenario:`bell-return-${hero}`,passed:true,ordinaryUI:true,bellFrames:[...new Set(bellFrames)]});
  }catch(error){await p.screenshot({path:`${dir}/${hero}-failure.png`,fullPage:true}).catch(()=>{});throw error;}finally{await context.close();}
 }
}
async function runMissingAsset(){
 const atlas=JSON.parse(await readFile('public/assets/field-cast/atlas.json','utf8')),file=atlas.actors.kiri.file;
 const fixture=JSON.parse(await readFile(`${output}/fixtures/kiri-1365-initial-field.json`,'utf8'));
 const context=await browser.newContext({viewport:{width:1365,height:1000},storageState:fixture});let aborted=0;const failedRequests=[],uncaught=[];
 await context.route('**'+file,route=>{aborted++;return route.abort('failed');});const page=await context.newPage();page.on('pageerror',e=>uncaught.push(e.message));page.on('requestfailed',r=>failedRequests.push({url:r.url(),error:r.failure()?.errorText}));
 try{
  await page.goto(base,{waitUntil:'networkidle'});await page.locator('#character-kiri').click();await cmd(page,'start').click();
  await page.waitForFunction(file=>document.body.innerText.includes(file)&&document.querySelector('#world')?.dataset.error?.includes(file),file);
  const state=await page.locator('#world').evaluate(c=>({ready:c.dataset.ready||null,error:c.dataset.error,sprites:JSON.parse(c.dataset.sprites||'[]')}));
  assert.ok(aborted>=1);assert.notEqual(state.ready,'true');assert.deepEqual(state.sprites,[],'no substitute figure is rendered');assert.deepEqual(uncaught,[]);
  await page.screenshot({path:`${dir}/kiri-image-unavailable.png`,fullPage:true});results.push({scenario:'aborted-kiri-field-image',passed:true,injectedFailure:file,aborted,failedRequests,uncaught,state,displayedFileName:true,genericFallback:false});
 }finally{await context.close();}
}
async function runPairs(){
 for(const [width,height]of sizes.filter(([width])=>!process.argv[3]||width===Number(process.argv[3]))){
  const pair=[];
  for(const hero of ['kiri','asa']){
   const fixture=JSON.parse(await readFile(`${output}/fixtures/${hero}-${width}-initial-field.json`,'utf8'));
   const slot=fixture.origins[0].localStorage.find(s=>s.name===key(hero)),state=JSON.parse(slot.value);
   state.position={mapId:'waiting-room',x:690,y:640,direction:'down'};state.mode='field';state.npcRuntime={};slot.value=JSON.stringify(state);
   await writeFile(`${output}/fixtures/${hero}-${width}-front-pair-photography.json`,JSON.stringify(fixture,null,2));
   const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:width<600?2:1,isMobile:width<600,hasTouch:width<600,reducedMotion:'reduce',storageState:fixture});const page=await context.newPage();
   try{
    page.on('pageerror',e=>errors.push({scenario:`pair-${hero}-${width}`,message:e.message}));await page.goto(base,{waitUntil:'networkidle'});await page.locator(`#character-${hero}`).click();await cmd(page,'start').click();await ready(page);
    const snapshot=await scene(page),cast=await page.locator('#world').evaluate((canvas,hero)=>{
     const sprites=JSON.parse(canvas.dataset.sprites),subjects=sprites.filter(s=>[hero,'chiyo'].includes(s.id));const pad=12,x=Math.max(0,Math.min(...subjects.map(s=>s.geometry.x))-pad),y=Math.max(0,Math.min(...subjects.map(s=>s.geometry.y))-pad),right=Math.min(canvas.width,Math.max(...subjects.map(s=>s.geometry.x+s.geometry.width))+pad),bottom=Math.min(canvas.height,Math.max(...subjects.map(s=>s.geometry.y+s.geometry.height))+pad);
     const crop=document.createElement('canvas');crop.width=right-x;crop.height=bottom-y;crop.getContext('2d').drawImage(canvas,x,y,crop.width,crop.height,0,0,crop.width,crop.height);
     const enlarged=document.createElement('canvas');enlarged.width=crop.width*4;enlarged.height=crop.height*4;const ctx=enlarged.getContext('2d');ctx.imageSmoothingEnabled=false;ctx.drawImage(crop,0,0,enlarged.width,enlarged.height);
     return {sprites:subjects,crop:crop.toDataURL('image/png').split(',')[1],enlarged:enlarged.toDataURL('image/png').split(',')[1],cropBounds:{x,y,width:crop.width,height:crop.height}};
    },hero);
    assert.deepEqual(snapshot.position,state.position);assert.equal(cast.sprites.length,2);assert.equal(cast.sprites[0].geometry.zoom,cast.sprites[1].geometry.zoom);
    const name=`${hero}-${width}`;await fieldShot(page,`${dir}/${name}-front-pair.png`);await writeFile(`${dir}/${name}-closeup-native.png`,Buffer.from(cast.crop,'base64'));await writeFile(`${dir}/${name}-closeup-4x.png`,Buffer.from(cast.enlarged,'base64'));delete cast.crop;delete cast.enlarged;
    const record={scenario:`pair-${name}`,passed:true,fixture:'Captured fresh initial-field save relocated only for photography: x690 y640 facing down. No progression is awarded.',...snapshot,...cast};await writeFile(`${dir}/${name}-front-pair.json`,JSON.stringify(record,null,2));pair.push(record);results.push(record);
   }finally{await context.close();}
  }
  assert.deepEqual(pair[0].camera,pair[1].camera,`${width} face comparison uses identical cameras`);assert.deepEqual(pair[0].position,pair[1].position);
 }
}
async function runCatalog(){
 const atlas=JSON.parse(await readFile('public/assets/field-cast/atlas.json','utf8')),ids=Object.keys(atlas.actors);
 const visits=JSON.parse(await readFile(`${output}/scenes/visits.json`,'utf8'));assert.deepEqual(visits.actors.map(a=>a.id).sort(),ids.slice().sort());
 const page=await browser.newPage({viewport:{width:1280,height:900}});await page.goto(base,{waitUntil:'networkidle'});
 const sheet=await page.evaluate(async ids=>{
  const {loadFieldCast,drawFieldActor}=await import('/field-cast.js'),{loadImage}=await import('/village-field.js');const cast=await loadFieldCast(ids,loadImage);
  const canvas=document.createElement('canvas');canvas.width=1250;canvas.height=1660;const ctx=canvas.getContext('2d');ctx.fillStyle='#e9ddc1';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#26333b';ctx.font='20px MoonPOP';ctx.fillText('本編共通の描画関数と素材 — 25人の個別表示',20,31);
  const camera={x:0,y:0,width:canvas.width,height:canvas.height,scale:1},descriptors=[];
  for(const [index,id]of ids.entries()){
   const col=index%5,row=Math.floor(index/5),state={x:col*250+125,y:row*320+325,mapId:'catalog',direction:'down',moving:false,phase:0,time:0,reducedMotion:true,active:false,resolved:[]};
   const descriptor=drawFieldActor(ctx,cast,id,state,camera,1);descriptors.push(descriptor);
   ctx.fillStyle='#26333b';ctx.textAlign='center';ctx.font='15px MoonPOP';ctx.fillText(`${cast.atlas[id].name} / ${id}`,state.x,row*320+348);ctx.font='10px sans-serif';ctx.fillText(descriptor.frameKey,state.x,row*320+365);
  }
  return {png:canvas.toDataURL('image/png').split(',')[1],descriptors};
 },ids);
 assert.equal(sheet.descriptors.length,25);assert.ok(sheet.descriptors.every(d=>d.geometry.zoom===5));for(const d of sheet.descriptors)assert.equal(d.sourceFile,atlas.actors[d.id].file);
 await writeFile(`${dir}/cast-25-front-production-renderer.png`,Buffer.from(sheet.png,'base64'));delete sheet.png;await writeFile(`${dir}/cast-25-descriptors.json`,JSON.stringify(sheet,null,2));results.push({scenario:'individual-25-production-renderer',passed:true,actors:25,zoom:5,ids,source:'Production loadFieldCast and drawFieldActor; down/idle or seated pose, no substitute assets. Individual listing complements, not replaces, actual field visits.'});await page.close();
}
async function runComparisons(){
 const page=await browser.newPage();
 for(const hero of ['kiri','asa']){
  const beforeFile=`${output}/baseline/${hero}-1365-waiting-common-camera.png`,afterFile=`${output}/after/${hero}-1365-waiting-common-camera.png`;
  const before=(await readFile(beforeFile)).toString('base64'),after=(await readFile(afterFile)).toString('base64');
  const composed=await page.evaluate(async({before,after,hero})=>{
   const load=async value=>{const i=new Image();i.src='data:image/png;base64,'+value;await i.decode();return i;},a=await load(before),b=await load(after),gap=20,head=48;
   const canvas=document.createElement('canvas');canvas.width=a.naturalWidth+b.naturalWidth+gap;canvas.height=Math.max(a.naturalHeight,b.naturalHeight)+head;const c=canvas.getContext('2d');c.fillStyle='#e9ddc1';c.fillRect(0,0,canvas.width,canvas.height);c.fillStyle='#26333b';c.font='21px sans-serif';c.fillText(`${hero}: BEFORE / ${a.naturalWidth} x ${a.naturalHeight} / native pixels`,16,31);c.fillText(`AFTER / ${b.naturalWidth} x ${b.naturalHeight} / native pixels`,a.naturalWidth+gap+16,31);
   c.drawImage(a,0,head);c.drawImage(b,a.naturalWidth+gap,head);return {png:canvas.toDataURL('image/png').split(',')[1],beforeSize:[a.naturalWidth,a.naturalHeight],afterSize:[b.naturalWidth,b.naturalHeight],canvasSize:[canvas.width,canvas.height]};
  },{before,after,hero});
  await writeFile(`${dir}/${hero}-waiting-before-after-native.png`,Buffer.from(composed.png,'base64'));delete composed.png;results.push({scenario:`native-comparison-${hero}`,passed:true,beforeFile,afterFile,resampling:false,...composed});
 }
 await page.close();
}
try{
 if(phase==='scenes')await runScenes();else if(phase==='animation')await runAnimations();else if(phase==='missing')await runMissingAsset();else if(phase==='pairs')await runPairs();else if(phase==='catalog')await runCatalog();else if(phase==='comparison')await runComparisons();else for(const [width,height]of sizes.filter(([width])=>!process.argv[3]||width===Number(process.argv[3]))){await Promise.all(['kiri','asa'].map(hero=>run(hero,width,height)));const a=JSON.parse(await readFile(`${dir}/kiri-${width}-waiting-common-camera.json`,'utf8')),b=JSON.parse(await readFile(`${dir}/asa-${width}-waiting-common-camera.json`,'utf8'));assert.deepEqual(a.camera,b.camera,`${width} protagonists share the exact camera`);assert.deepEqual(a.position,b.position,`${width} protagonists share the exact floor position`);}
 const scopes={baseline:'Fresh normal title, opening skip and actual UI walk to first Chiyo conversation; captures pre-dialogue and common-position saves.',preview:'Intermediate field art review, before final animation integration. Replays captured baseline fixtures through the normal title.',after:'Final comparison against captured baseline fixtures. Entire panel DOM/portraits and all opaque panel pixels must match; changed field pixels at rounded edges are reported separately.',scenes:'Actual game renderer and normal UI visits. Real A-completion saves are explicitly relocated to chapters for photography; this is not another full playthrough.',animation:'Same production renderer draws all direction frames, then actual keyboard movement and ordinary UI bell appraisal/delivery from captured initial-field saves.',missing:'One isolated browser context aborts the actual Kiri field PNG request. The filename must be displayed and no fallback character may appear.',pairs:'Captured fresh saves relocated to the same waiting-room floor coordinates, facing front, for visual scale comparison only. Native canvas crop and exact nearest-neighbor 4x enlargement.'};
 scopes.catalog='Individually renders the exact 25 actors observed in game scenes through the production renderer and asset loader, without the player obscuring an NPC. A visual catalog, not a new gameplay scene.';
 scopes.comparison='Previously captured common-camera PC screenshots placed side by side at native pixels, without resizing or rerendering a game scene.';
 assert.deepEqual(errors,[]);await writeFile(`${dir}/results.json`,JSON.stringify({phase,subset:process.argv[3]||null,browser:browser.version(),origin:base,passed:true,scope:scopes[phase],ordinaryBrowserProfileUsed:false,results,errors,notTested:['Physical iPhone','iOS Safari','VoiceOver']},null,2));
}catch(error){
 await writeFile(`${dir}/results.json`,JSON.stringify({phase,subset:process.argv[3]||null,passed:false,error:String(error.stack||error),results,errors},null,2));throw error;
}finally{await browser.close();}
