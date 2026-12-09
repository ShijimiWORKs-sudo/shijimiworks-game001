import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { MAPS, SPEED, WORLD_WIDTH, WORLD_HEIGHT, isWalkable, sanitizePosition, movePosition, lineClear, findPath, nearbyTargets, doorAt, cameraFor } from '../public/village-world.js';
import { NPC_ATLAS } from '../public/assets/village/atlas.js';
import { mapNpcRuntime } from '../public/village-field.js';

function assertRoute(mapId,from,to,label='') {
  assert.ok(isWalkable(mapId,from.x,from.y),`${label} safe start`);
  assert.ok(isWalkable(mapId,to.x,to.y),`${label} safe destination`);
  const route=findPath(mapId,from,to);
  assert.ok(route.length,`${mapId} ${label} route`);
  let previous=from;
  for(const p of route) {
    assert.ok(isWalkable(mapId,p.x,p.y),`${mapId} ${label} safe waypoint`);
    assert.ok(lineClear(mapId,previous,p),`${mapId} ${label} collision-free segment`);
    previous=p;
  }
  assert.ok(Math.hypot(previous.x-to.x,previous.y-to.y)<.01,`${mapId} ${label} exact destination`);
  return route;
}

test('village world: maps have existing backgrounds, safe spawns and unique targets; later homes may share their supplied room plate',()=>{
  const files=new Set();
  for(const [id,m] of Object.entries(MAPS)) {
    assert.ok(existsSync(new URL('../public'+m.file,import.meta.url)),m.file);
    if(!id.startsWith('home-'))assert.ok(!files.has(m.file),`${id} independent original background`);files.add(m.file);
    assert.ok(isWalkable(id,m.spawn.x,m.spawn.y),id);
    assert.deepEqual(sanitizePosition({mapId:id,...m.spawn}),{mapId:id,...m.spawn});
    assert.equal(new Set(m.targets.map(t=>t.id)).size,m.targets.length,id);
    for(const t of m.targets)if(t.type==='observe')assert.equal(t.npc,undefined,`${id} ${t.id} does not become an NPC`);
  }
});

test('village homes: fifteen residents and their desks move together, while outdoor evidence stays in its chapter',()=>{
  const homes=Object.entries(MAPS).filter(([id])=>id.startsWith('home-'));
  assert.equal(homes.length,15);
  const all=Object.values(MAPS).flatMap(m=>m.targets);
  for(const [id,m] of homes){
    const npc=m.targets.find(t=>t.npc),desk=m.targets.find(t=>t.type==='desk'),door=m.targets.find(t=>t.type==='door');
    assert.equal(npc.npc,m.residentId);assert.equal(desk.caseId,npc.caseId);
    assert.equal(all.filter(t=>t.id===npc.id).length,1);assert.equal(all.filter(t=>t.id===desk.id).length,1);
    const street=MAPS[m.exterior];
    assert.equal(door.to,m.exterior);
    assert.ok(street.targets.some(t=>t.type==='door'&&t.to===id));
    assert.ok(street.targets.some(t=>t.id==='observe-'+m.residentId));
    assert.ok(!street.targets.some(t=>t.npc===m.residentId||t.type==='desk'&&t.caseId===npc.caseId));
  }
  assert.equal(MAPS['waiting-room'].targets.filter(t=>t.npc).length,1);
  assert.equal(MAPS.village.targets.filter(t=>t.npc).length,5);
  assert.equal(MAPS.village.targets.filter(t=>t.patrol).length,3);
});

test('village homes: wide room art keeps its aspect and camera bounds without changing original world dimensions',()=>{
  for(const [id,m] of Object.entries(MAPS))for(const [width,height] of [[1365,1000],[320,540],[390,620],[430,680],[844,280]]){
    const c=cameraFor({mapId:id,...m.spawn},width,height),worldHeight=m.worldHeight||WORLD_HEIGHT;
    assert.ok(c.x>=0&&c.y>=0,id);
    assert.ok(c.x+c.width<=WORLD_WIDTH+.001&&c.y+c.height<=worldHeight+.001,id);
    assert.ok(Math.abs(c.width/c.height-width/height)<.001,id);
    if(m.file.endsWith('.webp'))assert.equal(worldHeight,680);
    else assert.equal(worldHeight,1024);
  }
  assert.deepEqual(MAPS['haru-home'].spawn,{x:245,y:780,direction:'right'});
  assert.deepEqual(MAPS['courier-home'].spawn,{x:245,y:760,direction:'right'});
  assert.deepEqual(MAPS.chapter2.spawn,{x:230,y:900,direction:'up'});
  assert.equal(SPEED,320);
  assert.match(readFileSync(new URL('../public/field-cast.js',import.meta.url),'utf8'),/WORLD_UNITS_PER_LOGICAL_PIXEL\s*=\s*5/);
});

test('village homes: existing outdoor save positions remain usable after residents move indoors',()=>{
  const old=[['chapter2',275,780],['chapter2',1370,520],['chapter3',385,770],['chapter4',330,910],['chapter5',350,755],['chapter6',1240,765]];
  for(const [mapId,x,y] of old){const p={mapId,x,y,direction:'up'};assert.deepEqual(sanitizePosition(p),p);}
});

test('village homes: legacy outdoor NPC runtime cannot leave invisible collision bodies, and live patrol state survives',()=>{
  const old={fumi:{x:270,y:710,direction:'right',phase:20},yoshi:{x:1380,y:455,direction:'up'},nono:{x:290,y:455,direction:'left'}};
  const original=structuredClone(old);
  assert.deepEqual(mapNpcRuntime('chapter2',old),{});
  assert.deepEqual(old,original,'the saved source record is read-only');
  const indoors=mapNpcRuntime('home-fumi');assert.deepEqual(Object.keys(indoors),['fumi']);
  assert.deepEqual(mapNpcRuntime('home-fumi',null),indoors);
  assert.equal(indoors.fumi.x,MAPS['home-fumi'].targets.find(t=>t.npc).x);
  const live={nell:{x:1120,y:720,direction:'right',leg:1,rest:1.25,phase:12},colin:{x:460,y:730,direction:'left',leg:2,rest:0,phase:3.8}};
  const resumed=mapNpcRuntime('village',live);assert.deepEqual(resumed.nell,live.nell);assert.deepEqual(resumed.colin,live.colin);
  resumed.nell.phase=99;assert.equal(live.nell.phase,12);
});

test('village world: all targets connect from spawn and from every other target',()=>{
  for(const [id,m] of Object.entries(MAPS)) {
    for(const from of [m.spawn,...m.targets.map(t=>t.approach)])for(const to of m.targets)assertRoute(id,from,to.approach,to.id);
    for(const npc of m.targets.filter(t=>t.npc&&!t.patrol))assertRoute(id,m.spawn,{x:npc.x,y:npc.y+65},`${npc.id} runtime approach`);
  }
});

test('village world: all doors preserve safe arrival positions outside immediate triggers',()=>{
  for(const [id,m] of Object.entries(MAPS))for(const door of m.targets.filter(t=>t.type==='door')) {
    assert.ok(MAPS[door.to]);
    assert.equal(doorAt({mapId:id,x:door.x,y:door.y})?.id,door.id);
    assert.ok(isWalkable(door.to,door.spawn.x,door.spawn.y),`${id} ${door.id} arrival`);
    assert.equal(doorAt({mapId:door.to,...door.spawn}),null,`${id} ${door.id} does not bounce`);
  }
});

test('village world: input uses elapsed time, normalizes diagonals and bounds resumed frames',()=>{
  const start={mapId:'hall',x:790,y:850,direction:'up'};
  for(const [x,y] of [[1,0],[1,1]]) {
    const moved=movePosition(start,x,y,.04);
    assert.ok(Math.abs(Math.hypot(moved.x-start.x,moved.y-start.y)-SPEED*.04)<1e-8);
  }
  assert.deepEqual(movePosition(start,0,0,30),start);
  assert.ok(Math.abs(movePosition(start,1,0,30).x-start.x-SPEED*.05)<1e-8);
});

test('village world: furniture, rivers and walls cannot be crossed, patrol origins do not stay blocked',()=>{
  for(const [id,x,y] of [['haru-home',900,730],['haru-home',1400,850],['courier-home',1320,860],['courier-home',170,920],['chapter2',800,700],['chapter2',850,910],['chapter3',1200,500],['chapter4',500,400],['chapter5',1100,400],['chapter6',880,560],['river',600,650]])assert.equal(isWalkable(id,x,y),false,`${id} ${x},${y}`);
  for(const npc of MAPS.village.targets.filter(t=>t.patrol))assert.ok(isWalkable('village',npc.x,npc.y),npc.id);
  let p={mapId:'haru-home',x:1290,y:870,direction:'right'};
  for(let i=0;i<100;i++)p=movePosition(p,1,0,.05);
  assert.ok(p.x<1328);assert.ok(isWalkable(p.mapId,p.x,p.y));
});

test('village world: live off-grid bridge feet can reach every rain-street target',()=>{
  const starts=[{x:753.1,y:350.7}];
  for(let x=560.3;x<1180;x+=51.7)for(let y=321.9;y<415;y+=18.3)if(isWalkable('chapter2',x,y))starts.push({x,y});
  assert.ok(starts.length>15);
  for(const from of starts)for(const t of MAPS.chapter2.targets)assertRoute('chapter2',from,t.approach,t.id);
});

test('village world: all six permitted gates require walking into their own garden',()=>{
  const m=MAPS['ending-b'];
  let p={mapId:'ending-b',...m.spawn};
  for(let i=1;i<=6;i++) {
    const permission=m.targets.find(t=>t.id===`gate-${i}`),cross=m.targets.find(t=>t.id===`gate-cross-${i}`);
    assert.ok(Math.hypot(permission.approach.x-cross.approach.x,permission.approach.y-cross.approach.y)>=150);
    for(const goal of [permission.approach,cross.approach])for(const point of assertRoute(p.mapId,p,goal)) {
      let steps=0;
      while(Math.hypot(point.x-p.x,point.y-p.y)>.4&&steps++<2000) {
        const dx=point.x-p.x,dy=point.y-p.y,d=Math.hypot(dx,dy),amount=Math.min(1,d/(SPEED*.016));
        p=movePosition(p,dx/d*amount,dy/d*amount,.016);
        assert.ok(isWalkable(p.mapId,p.x,p.y));
      }
      assert.ok(steps<2000,`gate ${i} did not stall`);
    }
  }
  assertRoute(p.mapId,p,m.targets.find(t=>t.id==='transfer-record').approach);
  assert.equal(m.targets.find(t=>t.id==='next-chapter').to,'ending-c');
});

test('village world: home observations and route investigations stay distinct from residents',()=>{
  for(const [id,person] of [['haru-home','haru'],['courier-home','courier']]) {
    const target=MAPS[id].targets.find(t=>t.id===`observe-${person}`);
    assert.equal(target.personId,person);assert.equal(target.type,'observe');assert.equal(target.npc,undefined);
  }
  for(const id of ['chapter5','chapter6'])assert.ok(MAPS[id].targets.some(t=>t.id==='route-investigation'));
  const p={mapId:'haru-home',x:1160,y:875,direction:'up'};
  assert.ok(nearbyTargets(p).some(t=>t.id==='observe-haru'));
  assert.ok(!nearbyTargets({...p,direction:'down'}).some(t=>t.id==='observe-haru'));
});

test('village world: cameras fit desktop whole-town view and 320/390/430 mobile screens',()=>{
  for(const [width,height] of [[1280,720],[320,540],[390,620],[430,680],[740,280]])for(const p of [{x:0,y:0},{x:1536,y:1024},{x:780,y:680}]) {
    const c=cameraFor(p,width,height);
    assert.ok(c.x>=0&&c.y>=0);assert.ok(c.x+c.width<=WORLD_WIDTH+.001);assert.ok(c.y+c.height<=WORLD_HEIGHT+.001);
    assert.ok(Math.abs(c.width/c.height-width/height)<.001);
  }
  assert.equal(cameraFor({x:780,y:680},1280,720).width,1536);
});

test('village atlas: every resident has bounded original portraits and transparent field frames',()=>{
  assert.equal(Object.keys(NPC_ATLAS).length,23);
  const pngSize=url=>{const b=readFileSync(new URL('../public'+url,import.meta.url));return [b.readUInt32BE(16),b.readUInt32BE(20),b[25]];};
  for(const [id,sprite] of Object.entries(NPC_ATLAS)) {
    const [w,h,colorType]=pngSize(sprite.file);
    assert.equal(colorType,6,`${id} field PNG has alpha channel`);
    for(const f of [...Object.values(sprite.frames||{}).flat(),...(sprite.idle||[])]) {
      assert.ok(f.x>=0&&f.y>=0&&f.w>0&&f.h>0&&f.x+f.w<=w&&f.y+f.h<=h,id);
      assert.ok(f.px>=0&&f.px<=f.w&&f.py>=0&&f.py<=f.h,id);
    }
    const [pw,ph]=pngSize(sprite.portrait.file),p=sprite.portrait;
    assert.ok(p.x>=0&&p.y>=0&&p.x+p.w<=pw&&p.y+p.h<=ph,id);
  }
  for(const id of ['nell','colin','may'])for(const direction of ['down','left','right','up'])assert.equal(NPC_ATLAS[id].frames[direction].length,3);
  assert.ok(NPC_ATLAS.eda.seat&&NPC_ATLAS.burt.seat);
});
