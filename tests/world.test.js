import test from 'node:test';
import assert from 'node:assert/strict';
import { MAPS,SPEED,isWalkable,sanitizePosition,normalizedInput,movePosition,lineClear,findPath,nearbyTargets,nearestTarget,doorAt,targetsFor } from '../public/world.js';
import { cameraFor } from '../public/world-renderer.js';

test('world: all districts have safe foot positions and preserve facing',()=>{
  for(const [mapId,m] of Object.entries(MAPS)) {
    assert.ok(isWalkable(mapId,m.spawn.x,m.spawn.y),mapId);
    assert.deepEqual(sanitizePosition({mapId,...m.spawn}),{mapId,...m.spawn});
    assert.equal(sanitizePosition({mapId,x:0,y:0,direction:'left'}).direction,'left');
  }
  assert.equal(sanitizePosition({mapId:'missing'}).mapId,'hall');
});
test('world: straight and diagonal velocity have identical magnitude',()=>{
  const start={mapId:'hall',x:790,y:700,direction:'down'};
  const straight=movePosition(start,1,0,.04),diagonal=movePosition(start,1,1,.04);
  assert.ok(Math.abs(Math.hypot(straight.x-start.x,straight.y-start.y)-SPEED*.04)<1e-8);
  assert.ok(Math.abs(Math.hypot(diagonal.x-start.x,diagonal.y-start.y)-SPEED*.04)<1e-8);
  assert.ok(Math.abs(Math.hypot(...Object.values(normalizedInput(1,1)))-1)<1e-8);
});
test('world: elapsed time is bounded after tab return and stopped input does not move',()=>{
  const start={mapId:'hall',x:790,y:700,direction:'up'};
  assert.deepEqual(movePosition(start,0,0,30),start);
  assert.equal(movePosition(start,1,0,30).x-start.x,SPEED*.05);
});
test('world: gates, table, bench wall, track and platform column block feet',()=>{
  assert.equal(isWalkable('hall',740,450),false,'brass barrier');
  assert.equal(isWalkable('hall',300,400),false,'desk');
  assert.equal(isWalkable('waiting-room',540,540),false,'bench');
  assert.equal(isWalkable('waiting-room',1250,620),false,'worktable');
  assert.equal(isWalkable('platform',900,475),false,'track');
  assert.equal(isWalkable('platform',748,550),false,'column');
  const start={mapId:'platform',x:700,y:580,direction:'right'};
  const next=movePosition(start,1,-1,.05);
  assert.ok(isWalkable('platform',next.x,next.y));
  assert.ok(next.y>=start.y-12,'substeps stop at column corner');
});
test('world: feet slide along boundaries and cannot tunnel through the column',()=>{
  const start={mapId:'hall',x:790,y:488,direction:'up'};
  const next=movePosition(start,1,-1,.05);
  assert.ok(next.x>start.x);assert.equal(next.y,start.y);
  let pos={mapId:'platform',x:690,y:550,direction:'right'};
  for(let i=0;i<50;i++)pos=movePosition(pos,1,0,.05);
  assert.ok(pos.x<715-12);
});
test('world: pathfinding detours around columns and NPC feet',()=>{
  for(const [start,end] of [[{x:670,y:540},{x:830,y:540}],[{x:470,y:680},{x:630,y:680}]]) {
    assert.equal(lineClear('platform',start,end),false);
    const route=findPath('platform',start,end);assert.ok(route.length>1);
    let prev=start;
    for(const p of route){assert.ok(isWalkable('platform',p.x,p.y));assert.ok(lineClear('platform',prev,p));prev=p;}
    assert.ok(Math.hypot(prev.x-end.x,prev.y-end.y)<1);
  }
});
test('world: every target remains reachable after each return stage',()=>{
  for(const returned of [[],['bell'],['bell','glove'],['bell','glove','timetable']]) {
    for(const [mapId,m] of Object.entries(MAPS)) {
      const targets=targetsFor(mapId,returned);
      for(const t of targets) {
        const path=findPath(mapId,m.spawn,t.approach,returned);
        assert.ok(path.length,`${mapId}/${t.id}`);
        let from=m.spawn;
        for(const point of path){assert.ok(isWalkable(mapId,point.x,point.y,returned));assert.ok(lineClear(mapId,from,point,returned));from=point;}
        assert.ok(Math.hypot(from.x-t.approach.x,from.y-t.approach.y)<1);
      }
    }
  }
});
test('world: target choice requires distance, facing, district and unobstructed floor',()=>{
  const p={mapId:'waiting-room',x:840,y:758,direction:'up'};
  assert.equal(nearestTarget(p)?.id,'chiyo');
  assert.equal(nearestTarget({...p,direction:'down'}),null);
  assert.equal(nearbyTargets({...p,x:80,y:900}).length,0);
  assert.ok(!nearbyTargets({mapId:'platform',x:355,y:510,direction:'down'}).some(t=>t.id==='timetable'),'cannot reach board through wall');
});
test('world: doors lead to safe positions outside immediate retrigger radius',()=>{
  for(const m of Object.values(MAPS))for(const target of m.targets.filter(t=>t.type==='door')) {
    const from={mapId:Object.keys(MAPS).find(id=>MAPS[id]===m),x:target.x,y:target.y,direction:'up'};
    assert.equal(doorAt(from)?.id,target.id);
    const arrival={mapId:target.to,...target.spawn};
    assert.ok(isWalkable(arrival.mapId,arrival.x,arrival.y));
    assert.equal(doorAt(arrival),null);
  }
});
test('world: desktop and 320/390/430 cameras remain inside the painted background',()=>{
  for(const [width,height] of [[1280,720],[320,540],[390,620],[430,680],[740,280]])for(const p of [{x:0,y:0},{x:1536,y:1024},{x:780,y:680}]) {
    const v=cameraFor({getBoundingClientRect:()=>({width,height})},p);assert.ok(v.x>=0&&v.y>=0);
    assert.ok(v.x+v.width<=1536+.001);assert.ok(v.y+v.height<=1024+.001);
    assert.ok(Math.abs(v.width/v.height-width/height)<.001);
  }
});
test('world: rain street blocks river and low bridge, with both banks connected only by high bridge',()=>{
  for(const p of [{x:700,y:790},{x:950,y:790},{x:800,y:600},{x:850,y:910},{x:800,y:280}])assert.equal(isWalkable('rain-street',p.x,p.y),false);
  const map=MAPS['rain-street'],targets=targetsFor('rain-street',['bell','glove','timetable']);
  for(const from of [map.spawn,...targets.map(t=>t.approach)])for(const to of targets) {
    const route=findPath('rain-street',from,to.approach,['bell','glove','timetable']);
    assert.ok(route.length,`from ${from.x},${from.y} to ${to.id}`);
    let previous=from;
    for(const p of route){assert.ok(lineClear('rain-street',previous,p,['bell','glove','timetable']));previous=p;}
    assert.ok(Math.hypot(previous.x-to.approach.x,previous.y-to.approach.y)<1);
  }
  const across=findPath('rain-street',map.spawn,{x:1370,y:730});
  assert.ok(across.some(p=>p.x>600&&p.x<1200&&p.y<430),'crosses high stone bridge');
  assert.ok(!lineClear('rain-street',map.spawn,{x:1370,y:730}),'never goes straight across river');
});
test('world: rain street path can actually be traversed with collision movement in both directions',()=>{
  const goals=[{x:1370,y:730},MAPS['rain-street'].spawn];
  let p={mapId:'rain-street',...MAPS['rain-street'].spawn};
  for(const goal of goals){
    const route=findPath(p.mapId,p,goal);assert.ok(route.length);
    for(const point of route){
      let iterations=0;
      while(Math.hypot(point.x-p.x,point.y-p.y)>.4&&iterations++<3000){
        const dx=point.x-p.x,dy=point.y-p.y,distance=Math.hypot(dx,dy),speed=Math.min(1,distance/(SPEED*.016));
        p=movePosition(p,dx/distance*speed,dy/distance*speed,.016);assert.ok(isWalkable(p.mapId,p.x,p.y));
      }
      assert.ok(iterations<3000,`did not stall at ${point.x},${point.y}`);
    }
    assert.ok(Math.hypot(p.x-goal.x,p.y-goal.y)<.4);
  }
});
test('world: rain-street journey appears only when all first-station cases are returned',()=>{
  for(const returned of [[],['bell'],['bell','glove']])assert.ok(!targetsFor('platform',returned).some(t=>t.id==='journey-rain'));
  assert.ok(targetsFor('platform',['bell','glove','timetable']).some(t=>t.id==='journey-rain'));
});
test('world: off-grid live positions on the narrow bridge route safely to either bank',()=>{
  const starts=[{x:753.1,y:350.7}];
  for(let x=560.3;x<1180;x+=41.7)for(let y=321.9;y<415;y+=13.3)if(isWalkable('rain-street',x,y))starts.push({x,y});
  const targets=targetsFor('rain-street').filter(t=>t.id!=='rain-high');
  assert.ok(starts.length>25);
  for(const from of starts)for(const target of targets) {
    const path=findPath('rain-street',from,target.approach);
    assert.ok(path.length,`start ${from.x.toFixed(1)},${from.y.toFixed(1)} -> ${target.id}`);
    let previous=from;
    for(const p of path){assert.ok(isWalkable('rain-street',p.x,p.y));assert.ok(lineClear('rain-street',previous,p));previous=p;}
    assert.ok(Math.hypot(previous.x-target.approach.x,previous.y-target.approach.y)<1);
  }
});
