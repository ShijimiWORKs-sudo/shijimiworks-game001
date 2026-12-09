import {advanceVillageNpcs} from './village-patrol.js';
import {MAPS,SPEED,targetsFor,sanitizePosition,movePosition,findPath,lineClear,cameraFor,isWalkable} from './village-world.js';
import {loadFieldCast,drawFieldActor,fieldVisualPosition} from './field-cast.js';
const directions={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]};
const imageCache=new Map();
export function loadImage(url){
 if(!imageCache.has(url))imageCache.set(url,new Promise((resolve,reject)=>{
  const image=new Image();image.onload=async()=>{try{await image.decode();if(!image.naturalWidth)throw Error();resolve(image);}catch{reject(Error('画像を復号できません: '+url));}};
  image.onerror=()=>reject(Error('画像を読み込めません: '+url));image.src=url;
 }).catch(error=>{imageCache.delete(url);throw error;}));
 return imageCache.get(url);
}
const face=(p,t)=>{const dx=t.x-p.x,dy=t.y-p.y;return Math.abs(dx)>Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'up':'down');};
const clone=x=>JSON.parse(JSON.stringify(x));
// A saved street may still contain a resident who now lives inside a home.
// Keep only actors actually placed on this map, so old saves cannot leave
// invisible collision bodies behind after a content update.
export function mapNpcRuntime(mapId,saved={}){
 saved=saved&&typeof saved==='object'?saved:{};
 return Object.fromEntries((MAPS[mapId]?.targets||[]).filter(t=>t.npc).map(t=>[t.npc,saved[t.npc]?clone(saved[t.npc]):{x:t.x,y:t.y,direction:'down',leg:1,rest:0,phase:0}]));
}

export function mountVillageField(canvas,options){
 const {playerId,resolved=[],reducedMotion=false,paused=false,activeNpc=null}=options;
 let position=sanitizePosition(options.position,resolved),dead=false,ready=false,images={},cast=null,raf=0,last=0,saveAt=0;
 let path=[],walkingTarget=null,nearby=null,preferredTarget=null,pendingWalk=null,moving=false,phase=0,guide=options.guide||null;
 let joy={x:0,y:0};const keys=new Set(),remove=[];
 const map=MAPS[position.mapId],staticTargets=targetsFor(position.mapId,resolved);
 const runtimes=clone(options.npcRuntime||{}),local=runtimes[position.mapId]=mapNpcRuntime(position.mapId,runtimes[position.mapId]);
 const listen=(el,type,fn,opts)=>{el.addEventListener(type,fn,opts);remove.push(()=>el.removeEventListener(type,fn,opts));};
 const save=()=>{if(dead)return;saveAt=performance.now();options.onMove?.({...position},clone(runtimes));};
 const targetList=()=>staticTargets.map(t=>t.npc?{...t,...local[t.npc],approach:t.patrol?{x:local[t.npc].x,y:local[t.npc].y+65}:(t.approach||{x:local[t.npc].x,y:local[t.npc].y+65})}:t).filter(t=>options.isVisible?.(t)!==false);
 function refreshNearby(){
  const dir=directions[position.direction]||directions.down;
  const found=targetList().map(t=>{const dx=t.x-position.x,dy=t.y-position.y,distance=Math.hypot(dx,dy),dot=distance?(dx*dir[0]+dy*dir[1])/distance:1;return {...t,distance,dot};})
   .filter(t=>t.distance<(t.type==='door'?112:125)&&t.dot>-.2&&lineClear(position.mapId,position,t.approach||t,resolved,true)).sort((a,b)=>(a.distance-a.dot*22)-(b.distance-b.dot*22));
  nearby=found.find(t=>t.id===preferredTarget)||found[0]||null;options.onNearby?.(nearby,found);
 }
 function clear(){keys.clear();joy={x:0,y:0};path=[];walkingTarget=null;preferredTarget=null;moving=false;}
 function interact(id){if(dead||!ready||paused)return;refreshNearby();const t=id?targetList().find(t=>t.id===id&&Math.hypot(t.x-position.x,t.y-position.y)<130):nearby;if(!t)return;clear();position.direction=face(position,t);if(t.npc)local[t.npc].direction=face(local[t.npc],position);save();options.onInteract?.(t);}
 function walkTo(id){const t=targetList().find(t=>t.id===id);if(!t||paused)return false;if(!ready){pendingWalk=id;return true;}clear();walkingTarget=id;preferredTarget=id;path=findPath(position.mapId,position,t.approach||t,resolved);if(!path.length)position.direction=face(position,t);return path.length>0;}
 function advanceNpcs(dt){advanceVillageNpcs(staticTargets,local,position,dt,activeNpc,resolved,position.mapId);}
 function draw(time){
  const dpr=Math.min(devicePixelRatio||1,2),stage=canvas.parentElement,box=stage.getBoundingClientRect();
  // A half-CSS-pixel canvas origin or fractional svh height lets the browser
  // blur an otherwise crisp sprite. Align the canvas surface, not the world.
  const left=box.left+stage.clientLeft,top=box.top+stage.clientTop;
  canvas.style.width=`${Math.round((box.width-stage.clientLeft*2)*dpr)/dpr}px`;
  canvas.style.height=`${Math.round((box.height-stage.clientTop*2)*dpr)/dpr}px`;
  canvas.style.transform=`translate(${Math.round(left*dpr)/dpr-left}px,${Math.round(top*dpr)/dpr-top}px)`;
  const rect=canvas.getBoundingClientRect(),w=Math.round(rect.width*dpr),h=Math.round(rect.height*dpr);
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  const ctx=canvas.getContext('2d'),camera=cameraFor(position,rect.width,rect.height);ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,w,h);
  ctx.setTransform(dpr*camera.scale,0,0,dpr*camera.scale,-camera.x*dpr*camera.scale,-camera.y*dpr*camera.scale);
  ctx.imageSmoothingEnabled=true;ctx.drawImage(images.background,0,0,1536,map.worldHeight||1024);
  const people=staticTargets.filter(t=>t.npc).map(t=>({...t,...local[t.npc]}));people.push({...position,hero:true});
  const layers=[...people.map(p=>({...p,renderY:fieldVisualPosition(p.hero?playerId:p.npc,position.mapId,p.x,p.y).y})),...(map.foreground||[]).map(f=>({...f,y:f.baseY,foreground:true}))].sort((a,b)=>(a.renderY??a.y)-(b.renderY??b.y));
  const sprites=[];
  for(const entity of layers){
   if(entity.foreground){ctx.save();ctx.beginPath();entity.polygon.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.clip();ctx.drawImage(images.background,0,0,1536,map.worldHeight||1024);ctx.restore();continue;}
   const id=entity.hero?playerId:entity.npc;
   sprites.push(drawFieldActor(ctx,cast,id,{...entity,mapId:position.mapId,moving:entity.hero?moving:entity.moving,phase:entity.hero?phase:entity.phase,time,reducedMotion,active:activeNpc===id,resolved},camera,dpr));
  }
  canvas.dataset.sprites=JSON.stringify(sprites);canvas.dataset.camera=JSON.stringify(camera);
  if(nearby){ctx.strokeStyle='#edca80';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(nearby.x,nearby.y+7,30,10,0,0,Math.PI*2);ctx.stroke();}
  const target=guide&&targetList().find(t=>t.id===guide.targetId);
  if(target){const gx=Math.max(camera.x+38,Math.min(camera.x+camera.width-38,target.x)),gy=Math.max(camera.y+50,Math.min(camera.y+camera.height-35,target.y));ctx.fillStyle='#ffe0a0';ctx.strokeStyle='#6e4d20';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(gx,gy-15);ctx.lineTo(gx-13,gy-42);ctx.lineTo(gx+13,gy-42);ctx.closePath();ctx.fill();ctx.stroke();ctx.beginPath();ctx.ellipse(target.x,target.y+7,38,13,0,0,Math.PI*2);ctx.stroke();ctx.font='15px MoonPOP';ctx.textAlign='center';const label=guide.label||target.name;ctx.fillStyle='#14232de8';const lw=Math.min(camera.width-20,ctx.measureText(label).width+20);ctx.fillRect(gx-lw/2,gy-75,lw,26);ctx.fillStyle='#ffedbd';ctx.fillText(label,gx,gy-56,lw-10);}
  options.onDraw?.(ctx,camera,time);
 }
 const onKey=e=>{if(paused||e.altKey||e.ctrlKey||e.metaKey||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;const k=e.key.toLowerCase();if(['arrowup','arrowdown','arrowleft','arrowright','w','a','s','d'].includes(k)){e.preventDefault();keys.add(k);path=[];walkingTarget=null;preferredTarget=null;}else if(['enter',' '].includes(k)&&!e.repeat&&!['BUTTON','SUMMARY'].includes(e.target.tagName)){e.preventDefault();options.onDecision?.(k);interact();}};
 listen(window,'keydown',onKey);listen(window,'keyup',e=>{keys.delete(e.key.toLowerCase());if(!keys.size){moving=false;save();}});listen(window,'blur',()=>{clear();save();});listen(document,'visibilitychange',()=>{last=0;if(document.hidden){clear();save();}});
 let tap=null;listen(canvas,'pointerdown',e=>{if(!paused&&e.button===0)tap={id:e.pointerId,x:e.clientX,y:e.clientY};});
 listen(canvas,'pointerup',e=>{if(!tap||tap.id!==e.pointerId||!ready)return;const start=tap;tap=null;if(Math.hypot(e.clientX-start.x,e.clientY-start.y)>18)return;const rect=canvas.getBoundingClientRect(),camera=cameraFor(position,rect.width,rect.height);clear();path=findPath(position.mapId,position,{x:camera.x+(e.clientX-rect.left)/camera.scale,y:camera.y+(e.clientY-rect.top)/camera.scale},resolved);canvas.focus({preventScroll:true});});
 listen(canvas,'pointercancel',()=>{tap=null;clear();save();});
 function tick(time){if(dead)return;const dt=last?Math.min(.05,(time-last)/1000):0;last=time;
  if(ready&&!document.hidden){advanceNpcs(dt);if(!paused){const old={...position};let dx=Number(keys.has('arrowright')||keys.has('d'))-Number(keys.has('arrowleft')||keys.has('a')),dy=Number(keys.has('arrowdown')||keys.has('s'))-Number(keys.has('arrowup')||keys.has('w'));if(joy.x||joy.y){dx=joy.x;dy=joy.y;}
   if(dx||dy){path=[];walkingTarget=null;position=movePosition(position,dx,dy,dt,resolved);}else if(path.length){const goal=path[0],vx=goal.x-position.x,vy=goal.y-position.y,d=Math.hypot(vx,vy);if(d<3)path.shift();else position=movePosition(position,vx,vy,Math.min(dt,d/SPEED),resolved);}
   const blocker=Object.values(local).find(p=>{const next=Math.hypot((p.x-position.x)/34,(p.y-position.y)/20),before=Math.hypot((p.x-old.x)/34,(p.y-old.y)/20);return next<1&&next<before+.0001;});
   if(blocker){position.x=old.x;position.y=old.y;
    if(path.length){const goal=path.at(-1),safe=q=>isWalkable(position.mapId,q.x,q.y,resolved)&&!Object.values(local).some(n=>{const d=Math.hypot((q.x-n.x)/40,(q.y-n.y)/25),before=Math.hypot((old.x-n.x)/40,(old.y-n.y)/25);return d<1&&d<before-.001;});
     const clearPeople=(a,b)=>{if(Object.values(local).some(n=>Math.hypot((a.x-n.x)/34,(a.y-n.y)/20)<1.2&&((b.x-a.x)*(a.x-n.x)/(34*34)+(b.y-a.y)*(a.y-n.y)/(20*20))<0))return false;const steps=Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/7);for(let i=1;i<=steps;i++)if(!safe({x:a.x+(b.x-a.x)*i/steps,y:a.y+(b.y-a.y)*i/steps}))return false;return true;};
     const candidates=[];for(let i=0;i<16;i++){const angle=i*Math.PI/8,q={x:blocker.x+Math.cos(angle)*76,y:blocker.y+Math.sin(angle)*58};if(safe(q)&&clearPeople(old,q)&&lineClear(position.mapId,old,q,resolved))candidates.push(q);}
     candidates.sort((a,b)=>(Math.hypot(a.x-old.x,a.y-old.y)+Math.hypot(goal.x-a.x,goal.y-a.y))-(Math.hypot(b.x-old.x,b.y-old.y)+Math.hypot(goal.x-b.x,goal.y-b.y)));
     if(candidates.length){const via=candidates[0],rest=findPath(position.mapId,via,goal,resolved);if(rest.length)path=[via,...rest];}
    }
   }
   if(!path.length&&walkingTarget){const t=targetList().find(t=>t.id===walkingTarget);if(t){position.direction=face(position,t);if(t.patrol&&Math.hypot(t.x-position.x,t.y-position.y)>110)path=findPath(position.mapId,position,t.approach,resolved);}if(!path.length)walkingTarget=null;}
   const was=moving;moving=Math.hypot(position.x-old.x,position.y-old.y)>.02;if(moving)phase+=dt;else if(was)save();if(time-saveAt>1200&&moving)save();refreshNearby();
  }draw(time);}
  Object.assign(canvas.dataset,{map:position.mapId,x:position.x.toFixed(1),y:position.y.toFixed(1),direction:position.direction,moving:String(moving&&!paused),walkTarget:walkingTarget||'',waypoint:JSON.stringify(path[0]||null),pathLength:String(path.length),npcs:JSON.stringify(local)});raf=requestAnimationFrame(tick);
 }
 async function load(){try{
  await document.fonts?.load('16px MoonPOP');
  const [background,fieldCast]=await Promise.all([loadImage(map.file),loadFieldCast([playerId,...staticTargets.filter(t=>t.npc).map(t=>t.npc)],loadImage)]);
  if(dead)return;images.background=background;cast=fieldCast;ready=true;canvas.dataset.map=position.mapId;canvas.dataset.ready='true';options.onReady?.();if(pendingWalk){walkTo(pendingWalk);pendingWalk=null;}
 }catch(error){if(!dead){canvas.dataset.error=error.message;options.onError?.(error);}}}
 load();raf=requestAnimationFrame(tick);
 return {destroy(){if(dead)return;save();dead=true;cancelAnimationFrame(raf);remove.forEach(fn=>fn());},flush:save,interact,walkTo,getPosition:()=>({...position}),getTargets:targetList,setGuide:value=>{guide=value;},setJoystick(x,y){if(paused)return;const n=Math.max(1,Math.hypot(x,y));joy={x:x/n,y:y/n};path=[];walkingTarget=null;if(!x&&!y){moving=false;save();}}};
}
