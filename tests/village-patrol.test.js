import test from 'node:test';
import assert from 'node:assert/strict';
import {MAPS,isWalkable} from '../public/village-world.js';
import {advanceVillageNpcs} from '../public/village-patrol.js';

const targets=MAPS.village.targets;
const walkers=targets.filter(t=>t.patrol);
const hero={mapId:'village',x:185,y:697,direction:'right'};
const create=()=>Object.fromEntries(targets.filter(t=>t.npc).map(t=>[t.npc,{x:t.x,y:t.y,direction:'down',leg:1,rest:0,phase:0}]));
const clone=value=>JSON.parse(JSON.stringify(value));

test('village patrol: 600 seconds retain all three patrols without the Colin/May deadlock',()=>{
 const local=create(),finished=Object.fromEntries(walkers.map(t=>[t.npc,0])),stalled={nell:0,colin:0,may:0},longest={...stalled};
 for(let frame=0;frame<37500;frame++){
  const before=clone(local);
  advanceVillageNpcs(targets,local,hero,.016,null,[],'village');
  for(const t of walkers){
   const n=local[t.npc],old=before[t.npc];
   assert.ok(isWalkable('village',n.x,n.y,[],true),t.npc);
   if(n.leg!==old.leg){
    assert.ok(Math.hypot(old.x-t.patrol[old.leg%t.patrol.length].x,old.y-t.patrol[old.leg%t.patrol.length].y)<4,`${t.npc} never skips a patrol leg`);
    finished[t.npc]++;
   }
   stalled[t.npc]=n.moving||n.rest>0?0:stalled[t.npc]+.016;
   longest[t.npc]=Math.max(longest[t.npc],stalled[t.npc]);
   for(const [id,other] of Object.entries(local))if(id!==t.npc)assert.ok(Math.hypot((n.x-other.x)/44,(n.y-other.y)/26)>=.9999,`${t.npc} does not overlap ${id}`);
  }
 }
 for(const id of Object.keys(finished)){
  assert.ok(finished[id]>=20,`${id}: ${finished[id]} completed legs over 600 seconds`);
  assert.ok(longest[id]<5,`${id}: longest unintended stop ${longest[id].toFixed(2)}s`);
 }
 for(const t of targets.filter(t=>t.seat)){assert.equal(local[t.npc].x,t.x);assert.equal(local[t.npc].y,t.y);}
});

test('village patrol: exact crossing deadlock resolves without teleporting or changing the original leg',()=>{
 const local=create();
 Object.assign(local.colin,{x:774.0612018752513,y:784.8861262597906,leg:0,rest:0});
 Object.assign(local.may,{x:753.0023448311243,y:807.9594415656984,leg:0,rest:0});
 const began=clone(local),farthest={colin:0,may:0};let detourSeen=false;
 for(let frame=0;frame<1250;frame++){
  const previous=clone(local);advanceVillageNpcs(targets,local,hero,.016,null,[],'village');
  for(const t of walkers){
   const n=local[t.npc],p=previous[t.npc];detourSeen ||= Boolean(n.detour);
   if(t.npc in farthest)farthest[t.npc]=Math.max(farthest[t.npc],Math.hypot(n.x-began[t.npc].x,n.y-began[t.npc].y));
   assert.ok(Math.hypot(n.x-p.x,n.y-p.y)<=61*.016+.001,'all movement uses walking velocity');
   if(n.leg!==p.leg)assert.ok(Math.hypot(p.x-t.patrol[p.leg%t.patrol.length].x,p.y-t.patrol[p.leg%t.patrol.length].y)<4);
  }
 }
 assert.ok(detourSeen,'temporary waypoint resolves the blocked crossing');
 for(const id of ['colin','may'])assert.ok(farthest[id]>70,`${id} leaves the deadlock even if the patrol subsequently returns nearby`);
});

test('village patrol: only the active speaker stops and its original patrol resumes afterwards',()=>{
 const local=create();
 for(let i=0;i<150;i++)advanceVillageNpcs(targets,local,hero,.016,null,[],'village');
 const before=clone(local),speaker='nell';
 for(let i=0;i<625;i++)advanceVillageNpcs(targets,local,hero,.016,speaker,[],'village');
 assert.equal(local[speaker].x,before[speaker].x);assert.equal(local[speaker].y,before[speaker].y);
 assert.equal(local[speaker].leg,before[speaker].leg);assert.equal(local[speaker].phase,before[speaker].phase);assert.equal(local[speaker].moving,false);
 assert.ok(Math.hypot(local.colin.x-before.colin.x,local.colin.y-before.colin.y)>50);
 assert.ok(Math.hypot(local.may.x-before.may.x,local.may.y-before.may.y)>20);
 for(let i=0;i<125;i++)advanceVillageNpcs(targets,local,hero,.016,null,[],'village');
 assert.ok(Math.hypot(local[speaker].x-before[speaker].x,local[speaker].y-before[speaker].y)>50);
});

test('village patrol: an unmoving player on the route is bypassed rather than walked through',()=>{
 const local=create(),player={mapId:'village',x:1200,y:729,direction:'left'};
 let maxX=0;
 for(let i=0;i<2500;i++){
  advanceVillageNpcs(targets,local,player,.016,null,[],'village');
  maxX=Math.max(maxX,local.nell.x);
  for(const t of walkers)assert.ok(Math.hypot((local[t.npc].x-player.x)/40,(local[t.npc].y-player.y)/25)>=.9999);
 }
 assert.ok(maxX>1400,'Nell reaches the far end beyond the stationary player');
});
