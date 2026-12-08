import { ATLAS, NPC_ATLAS } from './assets/rpg/atlas.js';

export const WORLD_WIDTH = 1536;
export const WORLD_HEIGHT = 1024;
export const SPEED = 320;
const DIRS = { up:[0,-1], down:[0,1], left:[-1,0], right:[1,0] };
const clamp = (v,a,b) => Math.max(a, Math.min(b,v));
const spot = (id,name,type,x,y,extra={}) => ({id,name,type,x,y,approach:{x,y:y+48},...extra});
export const MAPS = {
  hall:{name:'改札ホール',file:'hall',spawn:{x:790,y:682,direction:'down'},bounds:[65,480,1470,925],doorways:[[614,418,680,510],[1278,434,1430,510]],blocks:[],foreground:[],targets:[
    spot('desk','鑑定机','object',307,490),spot('shelf','預かり棚','object',440,490),spot('board','発車標','object',1105,490),
    spot('to-platform','一番ホーム','door',645,450,{approach:{x:645,y:450},to:'platform',spawn:{x:780,y:855,direction:'up'}}),
    spot('to-waiting','東待合室','door',1370,462,{approach:{x:1370,y:462},to:'waiting-room',spawn:{x:220,y:690,direction:'right'}})
  ]},
  'waiting-room':{name:'東待合室',file:'waiting-room',spawn:{x:220,y:690,direction:'right'},bounds:[65,608,1460,940],doorways:[[68,566,205,645]],blocks:[[1072,594,1460,627]],foreground:[],targets:[
    spot('chiyo','チヨ','npc',840,710,{npc:'chiyo'}),spot('haru','ハル','npc',1110,715,{npc:'haru'}),spot('window','向かいの窓','object',920,610),spot('worktable','針仕事台','object',1035,640,{approach:{x:1005,y:685}}),
    spot('to-hall','改札ホール','door',140,610,{approach:{x:140,y:610},to:'hall',spawn:{x:1310,y:560,direction:'down'}})
  ]},
  platform:{name:'一番ホーム',file:'platform',spawn:{x:780,y:855,direction:'up'},bounds:[80,510,1443,933],doorways:[[599,926,954,976]],blocks:[[715,510,781,575],[105,510,235,608],[245,510,499,575]],foreground:[{baseY:568,polygon:[[734,179],[756,180],[758,531],[766,539],[765,563],[729,565],[729,538],[735,531]]}],targets:[
    spot('courier','配達員','npc',1180,690,{npc:'courier'}),spot('timetable','時刻掲示板','object',355,605),spot('depart-stamp','乗車印の控え','object',840,820),spot('journey-rain','雨どい通り駅への乗車口','journey',1350,780,{approach:{x:1350,y:840}}),
    spot('to-hall','改札ホール','door',768,954,{approach:{x:768,y:954},to:'hall',spawn:{x:649,y:552,direction:'down'}})
  ]},
  'rain-street':{name:'雨どい通り駅・二つの橋',file:'rain-street',spawn:{x:230,y:900,direction:'up'},blocks:[],doorways:[],
    walkablePolygons:[
      [[80,960],[490,960],[450,850],[350,720],[370,620],[400,510],[475,450],[535,390],[560,325],[500,315],[460,350],[100,430]],
      [[500,365],[620,320],[800,309],[1000,320],[1195,367],[1208,432],[1000,370],[800,357],[620,370],[490,425]],
      [[1180,960],[1490,960],[1480,450],[1360,370],[1220,350],[1160,360],[1200,480],[1270,620],[1300,740],[1260,810]]
    ],
    foreground:[{baseY:417,polygon:[[520,412],[650,380],[790,365],[930,372],[1065,397],[1183,429],[1183,452],[1065,420],[930,397],[790,389],[650,403],[520,438]]}],
    targets:[
      spot('rain-fumi','フミ','npc',270,710,{npc:'fumi',approach:{x:275,y:780}}),
      spot('rain-nono','ノノ','npc',290,455,{npc:'nono',approach:{x:320,y:520}}),
      spot('rain-yoshi','ヨシ','npc',1380,455,{npc:'yoshi',approach:{x:1370,y:520}}),
      spot('rain-low','低い橋の通行止め札','observation',375,775,{approach:{x:335,y:810}}),
      spot('rain-high','高い石橋','observation',850,335,{approach:{x:850,y:344}}),
      spot('rain-level','川の水位印','observation',1425,660,{approach:{x:1370,y:730}}),
      spot('rain-exit','向かい窓駅への帰り口','object',230,860,{approach:{x:230,y:900}})
    ]
  }
};
const inside=(r,x,y)=>x>=r[0]&&x<=r[2]&&y>=r[1]&&y<=r[3];
export function targetsFor(mapId,returnedIds=[]) {
  return (MAPS[mapId]?.targets||[]).filter(t=>t.id!=='journey-rain'||['bell','glove','timetable'].every(id=>returnedIds.includes(id))).map(t=> {
    if(t.id==='haru'&&returnedIds.includes('glove'))return {...t,x:1000,y:715,approach:{x:1000,y:763}};
    if(t.id==='courier'&&!returnedIds.includes('glove'))return {...t,x:550,y:680,approach:{x:550,y:728}};
    return t;
  });
}
export function pointInPolygon(x,y,polygon) {
  let yes=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++) {
    const [xi,yi]=polygon[i],[xj,yj]=polygon[j];
    if(((yi>y)!==(yj>y))&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)yes=!yes;
  }
  return yes;
}
export function isWalkable(mapId,x,y,returnedIds=[],ignoreNpc=false) {
  const m=MAPS[mapId]; if(!m||!Number.isFinite(x)||!Number.isFinite(y))return false;
  const points=[[x-12,y],[x+12,y],[x,y-7],[x,y+7]];
  if(points.some(([px,py])=>!(m.walkablePolygons?m.walkablePolygons.some(p=>pointInPolygon(px,py,p)):(inside(m.bounds,px,py)||m.doorways.some(r=>inside(r,px,py))))))return false;
  if(m.blocks.some(r=>x+12>=r[0]&&x-12<=r[2]&&y+7>=r[1]&&y-7<=r[3]))return false;
  return ignoreNpc||!targetsFor(mapId,returnedIds).some(t=>t.npc&&Math.hypot((x-t.x)/36,(y-t.y)/22)<1);
}
export function sanitizePosition(value={},returnedIds=[]) {
  const mapId=MAPS[value.mapId]?value.mapId:'hall', m=MAPS[mapId];
  const direction=DIRS[value.direction]?value.direction:m.spawn.direction;
  if(isWalkable(mapId,value.x,value.y,returnedIds))return {mapId,x:value.x,y:value.y,direction};
  if(Number.isFinite(value.x)&&Number.isFinite(value.y)) {
    const x=clamp(value.x,0,WORLD_WIDTH),y=clamp(value.y,0,WORLD_HEIGHT);
    for(let r=20;r<=400;r+=20)for(let a=0;a<16;a++) {
      const nx=x+Math.cos(a*Math.PI/8)*r,ny=y+Math.sin(a*Math.PI/8)*r;
      if(isWalkable(mapId,nx,ny,returnedIds))return {mapId,x:nx,y:ny,direction};
    }
  }
  return {mapId,...m.spawn,direction};
}

export function normalizedInput(x,y) {
  const length=Math.hypot(x,y); return length>1?{x:x/length,y:y/length}:{x,y};
}
export function movePosition(position,inputX,inputY,dt,returnedIds=[]) {
  const result={...position},v=normalizedInput(inputX||0,inputY||0);
  const seconds=clamp(dt||0,0,.05), dx=v.x*SPEED*seconds,dy=v.y*SPEED*seconds;
  if(v.x||v.y) result.direction=Math.abs(v.x)>Math.abs(v.y)?(v.x>0?'right':'left'):(v.y>0?'down':'up');
  const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/5));
  for(let i=0;i<steps;i++) {
    if(isWalkable(result.mapId,result.x+dx/steps,result.y,returnedIds))result.x+=dx/steps;
    if(isWalkable(result.mapId,result.x,result.y+dy/steps,returnedIds))result.y+=dy/steps;
  }
  return result;
}
export function lineClear(mapId,a,b,returnedIds=[],ignoreNpc=false) {
  const steps=Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/6);
  for(let i=1;i<steps;i++)if(!isWalkable(mapId,a.x+(b.x-a.x)*i/steps,a.y+(b.y-a.y)*i/steps,returnedIds,ignoreNpc))return false;
  return true;
}
export function nearbyTargets(position,returnedIds=[]) {
  const facing=DIRS[position.direction]||DIRS.down;
  return targetsFor(position.mapId,returnedIds).map(t=>{
    const dx=t.x-position.x,dy=t.y-position.y,distance=Math.hypot(dx,dy);
    const dot=distance?(dx*facing[0]+dy*facing[1])/distance:1;
    return {...t,distance,dot};
  }).filter(t=>t.distance<=(t.type==='door'?95:112)&&t.dot>=-.12&&lineClear(position.mapId,position,t,returnedIds,true)).sort((a,b)=>(a.distance-a.dot*24)-(b.distance-b.dot*24));
}
export const nearestTarget=(position,returnedIds=[])=>nearbyTargets(position,returnedIds)[0]||null;
export function doorAt(position) {
  return (MAPS[position.mapId]?.targets||[]).find(t=>t.type==='door'&&Math.hypot(position.x-t.x,position.y-t.y)<27)||null;
}
export function findPath(mapId,start,end,returnedIds=[]) {
  const goal=sanitizePosition({mapId,x:end.x,y:end.y,direction:'down'},returnedIds);
  if(lineClear(mapId,start,goal,returnedIds))return [{x:goal.x,y:goal.y}];
  const step=20, key=(x,y)=>`${x},${y}`;
  const cell=p=>({x:Math.round(p.x/step),y:Math.round(p.y/step)}),rounded=cell(start),finish=cell(goal);
  // An arbitrary foot position can be safe while its rounded grid node lies in
  // water. Start from the closest reachable safe node rather than that cell.
  const starts=[];
  for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++) {
    const x=rounded.x+dx,y=rounded.y+dy,point={x:x*step,y:y*step};
    if(isWalkable(mapId,point.x,point.y,returnedIds)&&lineClear(mapId,start,point,returnedIds))starts.push({x,y,distance:Math.hypot(point.x-start.x,point.y-start.y)});
  }
  starts.sort((a,b)=>a.distance-b.distance);
  const initial=starts[0]; if(!initial)return [];
  const open=[{...initial,g:0,f:0}],closed=new Set(),parents=new Map(),cost=new Map([[key(initial.x,initial.y),0]]);
  const deltas=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
  let found=null;
  while(open.length&&closed.size<6000) {
    let bi=0;for(let i=1;i<open.length;i++)if(open[i].f<open[bi].f)bi=i;
    const n=open.splice(bi,1)[0],nk=key(n.x,n.y);if(closed.has(nk))continue;closed.add(nk);
    if(Math.hypot(n.x*step-goal.x,n.y*step-goal.y)<30&&lineClear(mapId,{x:n.x*step,y:n.y*step},goal,returnedIds)){found=n;break;}
    for(const [dx,dy] of deltas) {
      const x=n.x+dx,y=n.y+dy,k=key(x,y),a={x:n.x*step,y:n.y*step},b={x:x*step,y:y*step};
      if(closed.has(k)||!isWalkable(mapId,b.x,b.y,returnedIds)||!lineClear(mapId,a,b,returnedIds))continue;
      const g=n.g+Math.hypot(dx,dy);if(g>=(cost.get(k)??Infinity))continue;
      cost.set(k,g);parents.set(k,nk);open.push({x,y,g,f:g+Math.hypot(finish.x-x,finish.y-y)});
    }
  }
  if(!found)return [];
  const raw=[{x:goal.x,y:goal.y}];let at=key(found.x,found.y),limit=0;
  while(at!==key(initial.x,initial.y)&&limit++<6000){const [x,y]=at.split(',').map(Number);raw.unshift({x:x*step,y:y*step});at=parents.get(at);if(!at)break;}
  raw.unshift({x:initial.x*step,y:initial.y*step});
  const result=[];let from=start,index=0;
  while(index<raw.length){let far=index;while(far+1<raw.length&&lineClear(mapId,from,raw[far+1],returnedIds))far++;result.push(raw[far]);from=raw[far];index=far+1;}
  return result;
}
export function cameraFor(position,width,height) {
  const aspect=width/height;
  const vw=aspect<.9?Math.min(630,1024*aspect):Math.min(1280,1024*aspect),vh=vw/aspect;
  return {x:clamp(position.x-vw/2,0,WORLD_WIDTH-vw),y:clamp(position.y-vh*.65,0,WORLD_HEIGHT-vh),width:vw,height:vh,scale:width/vw};
}
