import {isWalkable,lineClear} from './village-world.js';

const PACES={nell:42,colin:61,may:36};
const RESTS={nell:2.2,colin:1.4,may:3};
const facing=(a,b)=>Math.abs(b.x-a.x)>Math.abs(b.y-a.y)?(b.x<a.x?'left':'right'):(b.y<a.y?'up':'down');
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

// Mutates only this map's runtime records. No browser state, clocks or randomness.
// A temporary detour does not consume or reorder the resident's patrol legs.
export function advanceVillageNpcs(staticTargets,local,position,dt,activeNpc=null,resolved=[],mapId=position.mapId){
 const seconds=Math.max(0,Math.min(.05,Number.isFinite(dt)?dt:0));
 const residents=staticTargets.filter(t=>t.npc);
 const rank=new Map(residents.map((t,i)=>[t.npc,i]));
 for(const t of residents){
  const n=local[t.npc];if(!n)continue;
  n.moving=false;n.phase=Number.isFinite(n.phase)?n.phase:0;
  if(t.npc===activeNpc){n.direction=facing(n,position);continue;}
  if(!t.patrol?.length){n.phase+=seconds;continue;}
  n.leg=Number.isInteger(n.leg)?n.leg:1;
  if(n.rest>0){n.rest=Math.max(0,n.rest-seconds);n.blockedFor=0;continue;}
  const goal=t.patrol[n.leg%t.patrol.length];
  if(distance(n,goal)<4){n.leg=(n.leg+1)%t.patrol.length;n.rest=RESTS[t.npc]||1;n.detour=null;n.blockedFor=0;continue;}
  if(n.detour&&distance(n,n.detour)<4)n.detour=null;
  const obstacles=[{id:null,...position,rx:40,ry:25},...Object.entries(local).filter(([id])=>id!==t.npc).map(([id,p])=>({id,x:p.x,y:p.y,rx:44,ry:26}))];
  const metric=(p,o)=>Math.hypot((p.x-o.x)/o.rx,(p.y-o.y)/o.ry);
  const safePoint=p=>isWalkable(mapId,p.x,p.y,resolved,true)&&obstacles.every(o=>metric(p,o)>=1||metric(p,o)>=metric(n,o)-1e-7);
  const clearSegment=(a,b)=>{
   if(!lineClear(mapId,a,b,resolved,true))return false;
   const steps=Math.max(1,Math.ceil(distance(a,b)/5));
   for(let i=1;i<=steps;i++){
    const p={x:a.x+(b.x-a.x)*i/steps,y:a.y+(b.y-a.y)*i/steps};
    if(!safePoint(p))return false;
   }
   return true;
  };
  const destination=n.detour||goal,d=distance(n,destination),step=Math.min(d,(PACES[t.npc]||45)*seconds);
  n.direction=facing(n,destination);
  const next={x:n.x+(destination.x-n.x)/d*step,y:n.y+(destination.y-n.y)/d*step};
  if(safePoint(next)){
   Object.assign(n,next);n.moving=step>0;n.phase+=seconds;n.blockedFor=0;continue;
  }
  n.blockedFor=(n.blockedFor||0)+seconds;
  const blockers=obstacles.filter(o=>metric(next,o)<1&&metric(next,o)<metric(n,o)-1e-7);
  const blocker=blockers.sort((a,b)=>metric(n,a)-metric(n,b))[0];
  if(!blocker)continue;
  // Stable priority prevents both residents selecting a detour in the same
  // instant. The yielding resident steps around; the other retries later.
  const yields=blocker.id===null||blocker.id===activeNpc||rank.get(t.npc)>rank.get(blocker.id)||!residents.find(r=>r.npc===blocker.id)?.patrol;
  if(n.blockedFor<(yields ? .18 : .65))continue;
  const candidates=[];
  for(const radius of [1,1.45,1.95])for(let i=0;i<16;i++){
   const angle=i*Math.PI/8,q={x:blocker.x+Math.cos(angle)*78*radius,y:blocker.y+Math.sin(angle)*53*radius};
   if(distance(q,n)<8||!safePoint(q)||!clearSegment(n,q))continue;
   const remainder=distance(q,goal),total=distance(n,q)+remainder;
   const direct=clearSegment(q,goal);
   candidates.push({q,cost:total+(direct?0:65)});
  }
  candidates.sort((a,b)=>a.cost-b.cost);
  if(candidates.length){n.detour=candidates[0].q;n.blockedFor=0;}
 }
}
