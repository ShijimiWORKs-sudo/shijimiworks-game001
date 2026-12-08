import {MAPS,SPEED,targetsFor,sanitizePosition,movePosition,findPath,nearestTarget,doorAt} from './world.js';
import {loadWorldImages,renderWorld,cameraFor} from './world-renderer.js';

export function mountWorld(canvas,options) {
 const {playerId,returnedIds=[],paused=false,reducedMotion=false}=options;
 let position=sanitizePosition(options.position,returnedIds),images=null,dead=false,transition=false;
 let lastTime=0,lastSave=0,lastNearby='',moving=false,walkTime=0,raf=0,path=[],walkingTarget=null;
 let joystick={x:0,y:0},doorArmed=!doorAt(position),nearby=null,pendingWalk=null;
 const keys=new Set();const removers=[];
 canvas.dataset.map=position.mapId;
 const listen=(target,event,fn,opts)=>{target.addEventListener(event,fn,opts);removers.push(()=>target.removeEventListener(event,fn,opts));};
 const save=()=>{if(!dead&&!transition){lastSave=performance.now();options.onMove?.({...position});}};
 const clear=()=>{keys.clear();joystick={x:0,y:0};path=[];walkingTarget=null;pendingWalk=null;moving=false;save();};
 function face(target){const dx=target.x-position.x,dy=target.y-position.y;position.direction=Math.abs(dx)>Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'up':'down');}
 function refreshNearby(){nearby=nearestTarget(position,returnedIds);const id=nearby?.id||'';if(id!==lastNearby){lastNearby=id;options.onNearby?.(nearby);}}
 function interact(){if(dead||transition||paused||!images)return;refreshNearby();if(!nearby)return;clear();face(nearby);save();if(nearby.type==='door')enter(nearby);else options.onInteract?.(nearby);}
 function enter(door){if(dead||transition||paused)return;transition=true;keys.clear();joystick={x:0,y:0};path=[];options.onDoor?.({mapId:door.to,...door.spawn});}
 function walkTo(id){if(dead||paused)return false;const target=targetsFor(position.mapId,returnedIds).find(t=>t.id===id);if(!target)return false;if(!images){pendingWalk=id;return true;}keys.clear();joystick={x:0,y:0};walkingTarget=target;path=findPath(position.mapId,position,target.approach,returnedIds);if(!path.length){face(target);save();refreshNearby();}return path.length>0;}
 const keydown=e=>{
  if(paused||dead||e.altKey||e.ctrlKey||e.metaKey)return;
  if(['INPUT','TEXTAREA','SELECT'].includes(e.target?.tagName))return;
  const key=e.key.toLowerCase();
  if(['arrowup','arrowdown','arrowleft','arrowright','w','a','s','d'].includes(key)){e.preventDefault();keys.add(key);path=[];walkingTarget=null;pendingWalk=null;}
  else if((key==='enter'||key===' ')&&!e.repeat&&e.target?.tagName!=='BUTTON'&&e.target?.tagName!=='SUMMARY'){e.preventDefault();options.onDecisionStart?.(key);interact();}
 };
 listen(window,'keydown',keydown);
 listen(window,'keyup',e=>{keys.delete(e.key.toLowerCase());if(!keys.size&&!joystick.x&&!joystick.y){moving=false;save();}});
 listen(window,'blur',clear);
 listen(document,'visibilitychange',()=>{lastTime=0;if(document.hidden)clear();});
 let tap=null;
 listen(canvas,'pointerdown',e=>{if(paused||!images||e.button>0)return;tap={id:e.pointerId,x:e.clientX,y:e.clientY};});
 listen(canvas,'pointerup',e=>{
  if(!tap||tap.id!==e.pointerId||paused||!images)return;const from=tap;tap=null;if(Math.hypot(e.clientX-from.x,e.clientY-from.y)>18)return;
  const rect=canvas.getBoundingClientRect(),camera=cameraFor(canvas,position);
  const goal={x:camera.x+(e.clientX-rect.left)/camera.scale,y:camera.y+(e.clientY-rect.top)/camera.scale};
  keys.clear();joystick={x:0,y:0};walkingTarget=null;path=findPath(position.mapId,position,goal,returnedIds);canvas.focus({preventScroll:true});
 });
 listen(canvas,'pointercancel',()=>{tap=null;clear();});
 function tick(time){
  if(dead)return;const dt=lastTime?Math.min(.05,Math.max(0,(time-lastTime)/1000)):0;lastTime=time;
  if(images&&!paused&&!transition&&!document.hidden){
   const before={...position};let dx=0,dy=0;
   if(keys.has('arrowleft')||keys.has('a'))dx--;if(keys.has('arrowright')||keys.has('d'))dx++;
   if(keys.has('arrowup')||keys.has('w'))dy--;if(keys.has('arrowdown')||keys.has('s'))dy++;
   if(joystick.x||joystick.y){dx=joystick.x;dy=joystick.y;}
   if(dx||dy){path=[];walkingTarget=null;position=movePosition(position,dx,dy,dt,returnedIds);}
   else if(path.length){
    const next=path[0],vx=next.x-position.x,vy=next.y-position.y,distance=Math.hypot(vx,vy);
    if(distance<3){path.shift();}
    else position=movePosition(position,vx,vy,Math.min(dt,distance/SPEED),returnedIds);
    if(path.length===0&&walkingTarget){face(walkingTarget);walkingTarget=null;save();}
   }
   const wasMoving=moving;moving=Math.hypot(position.x-before.x,position.y-before.y)>.05;
   if(moving)walkTime+=dt;else if(wasMoving)save();
   if(moving&&time-lastSave>900)save();
   const door=doorAt(position);if(!door)doorArmed=true;else if(doorArmed){enter(door);return;}
   refreshNearby();
  }
  canvas.dataset.x=position.x.toFixed(1);canvas.dataset.y=position.y.toFixed(1);canvas.dataset.direction=position.direction;canvas.dataset.moving=String(moving&&!paused);
  if(images)renderWorld(canvas,{position,playerId,returnedIds,moving:moving&&!paused,walkTime:walkTime*1000,images,reducedMotion,nearby});
  raf=requestAnimationFrame(tick);
 }
 loadWorldImages(position.mapId,playerId).then(loaded=>{if(dead)return;images=loaded;canvas.dataset.ready='true';options.onReady?.();options.onNearby?.(null);refreshNearby();if(pendingWalk){const id=pendingWalk;pendingWalk=null;walkTo(id);}}).catch(error=>{if(!dead){canvas.dataset.error=error.message;options.onError?.(error);}});
 raf=requestAnimationFrame(tick);
 return {destroy(){if(dead)return;if(!transition)save();dead=true;cancelAnimationFrame(raf);for(const remove of removers)remove();keys.clear();joystick={x:0,y:0};path=[];images=null;},walkTo,interact,getPosition:()=>({...position}),setJoystick(x,y){if(dead||paused)return;const n=Math.max(1,Math.hypot(x,y));joystick={x:x/n,y:y/n};pendingWalk=null;path=[];walkingTarget=null;if(!x&&!y){moving=false;save();}}};
}
