import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { WORLD_UNITS_PER_LOGICAL_PIXEL, fieldStepDuration, loadFieldCast, selectFieldFrame, fieldVisualPosition, fieldSpriteGeometry, drawFieldActor } from '../public/field-cast.js';

const root=new URL('../',import.meta.url);
const read=path=>readFileSync(new URL(path,root));
const json=path=>JSON.parse(read(path).toString('utf8'));
const reference=json('field-cast/field-sprites.json');
const content=json('public/data/village-content.json');
const expectedIds=['kiri','asa',...content.residents.map(person=>person.id)].sort();
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function pngSize(bytes){
  assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(bytes.subarray(12,16).toString(),'IHDR');
  return {width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)};
}

test('field reference registry covers the same 25 people as the game, with Chiyo standing and seated poses',()=>{
  assert.equal(expectedIds.length,25);
  assert.equal(reference.frames.length,26);
  assert.deepEqual([...new Set(reference.frames.map(frame=>frame.id))].sort(),expectedIds);
  assert.deepEqual(reference.frames.filter(frame=>frame.id==='chiyo').map(frame=>frame.pose).sort(),['sit','stand']);
  assert.equal(new Set(reference.frames.map(frame=>`${frame.id}:${frame.pose}`)).size,26);
});

test('reference source sheets retain the supplied SHA-256 identities',()=>{
  for(const [source,expected]of Object.entries(reference.sheets)){
    assert.equal(sha(read('field-cast/'+source)),expected,source);
  }
});

test('measured source rectangles and shoe anchors stay inside the named source PNG',()=>{
  for(const frame of reference.frames){
    const image=pngSize(read('field-cast/'+frame.source));
    const [x,y,width,height]=frame.sourceRect;
    assert.ok([x,y,width,height].every(Number.isInteger),frame.id);
    assert.ok(x>=0&&y>=0&&width>0&&height>0,frame.id);
    assert.ok(x+width<=image.width&&y+height<=image.height,`${frame.id}:${frame.pose}`);
    assert.ok(frame.groundAnchor.every(value=>Number.isFinite(value)&&value>=0&&value<=1),frame.id);
    assert.ok(frame.logicalSize.every(value=>Number.isInteger(value)&&value>0),frame.id);
  }
});

test('the shared logical scale preserves the source height differences',()=>{
  const byId=id=>reference.frames.find(frame=>frame.id===id&&frame.pose==='stand');
  assert.equal(WORLD_UNITS_PER_LOGICAL_PIXEL,5);
  assert.equal(byId('kiri').logicalSize[1]*WORLD_UNITS_PER_LOGICAL_PIXEL,210);
  assert.equal(byId('asa').logicalSize[1]*WORLD_UNITS_PER_LOGICAL_PIXEL,210);
  assert.equal(byId('chiyo').logicalSize[1]*WORLD_UNITS_PER_LOGICAL_PIXEL,190);
  assert.ok(byId('yui').logicalSize[1]<byId('haru').logicalSize[1]);
  assert.ok(byId('mine').logicalSize[1]<byId('michi').logicalSize[1]);
});

test('runtime atlas maps every person to its measured reference base, preserving all logical sizes',()=>{
  const atlas=json('public/assets/field-cast/atlas.json');
  assert.deepEqual(Object.keys(atlas.actors).sort(),expectedIds);
  assert.deepEqual(atlas.sources,reference.sheets);
  assert.equal(atlas.worldUnitsPerPixel,WORLD_UNITS_PER_LOGICAL_PIXEL);
  for(const source of reference.frames){
    const actor=atlas.actors[source.id],frame=actor.base[source.pose];
    assert.ok(frame,`${source.id}:${source.pose}`);
    assert.equal(frame.source,'field-cast/'+source.source);
    assert.deepEqual(frame.sourceRect,source.sourceRect);
    assert.deepEqual(frame.logicalSize,source.logicalSize);
  }
});

test('all runtime base and animation rectangles fit their person-specific exported sheet',()=>{
  const atlas=json('public/assets/field-cast/atlas.json');
  for(const [id,actor]of Object.entries(atlas.actors)){
    assert.equal(actor.file,`/assets/field-cast/${id}.png`);
    const image=pngSize(read('public'+actor.file));
    const frames=[...Object.values(actor.base),...Object.values(actor.walk||{}).flat(),...Object.values(actor.actions||{}).flat()];
    assert.equal(new Set(frames.map(frame=>frame.key)).size,frames.length,`${id} frame identifiers`);
    for(const frame of frames){
      assert.ok([frame.x,frame.y,frame.w,frame.h,frame.px,frame.py].every(Number.isInteger),frame.key);
      assert.deepEqual([frame.w,frame.h],atlas.cell,frame.key);
      assert.deepEqual([frame.px,frame.py],atlas.ground,frame.key);
      assert.ok(frame.x>=0&&frame.y>=0&&frame.x+frame.w<=image.width&&frame.y+frame.h<=image.height,frame.key);
    }
  }
});

test('integer pixel enlargement and snapped shoe contacts do not alter simulation coordinates',()=>{
  const actor=json('public/assets/field-cast/atlas.json').actors.kiri,frame=actor.base.stand;
  const position=Object.freeze({x:737.125,y:819.875});
  for(const dpr of [1,1.25,2,3])for(const scale of [.27,.508,.619,.683,.848,1.2]){
    const camera=Object.freeze({x:160.3,y:243.9,scale});
    const result=fieldSpriteGeometry(frame,position.x,position.y,camera,dpr);
    assert.ok(result.zoom>=1&&Number.isInteger(result.zoom));
    assert.equal(result.zoom,Math.max(1,Math.round(WORLD_UNITS_PER_LOGICAL_PIXEL*scale*dpr)));
    for(const key of ['x','y','width','height','footX','footY'])assert.ok(Number.isInteger(result[key]),key);
    assert.equal(result.width,frame.w*result.zoom);
    assert.equal(result.height,frame.h*result.zoom);
    assert.equal(result.x+frame.px*result.zoom,result.footX);
    assert.equal(result.y+frame.py*result.zoom,result.footY);
  }
  assert.deepEqual(position,{x:737.125,y:819.875});
  assert.deepEqual(fieldVisualPosition('kiri','waiting-room',position.x,position.y),position);
});

test('all direction frames remain still while stopped, and walking advances actual contact frames',()=>{
  const atlas=json('public/assets/field-cast/atlas.json');
  for(const id of ['kiri','asa','nell','colin','may'])for(const direction of ['down','up','left','right']){
    const actor=atlas.actors[id],frames=actor.walk?.[direction];
    assert.equal(frames?.length,4,`${id} ${direction}: stop plus three foot poses`);
    assert.equal(selectFieldFrame(actor,{direction,moving:false,phase:100}).key,frames[0].key);
    assert.equal(selectFieldFrame(actor,{direction,moving:true,phase:100,reducedMotion:true}).key,frames[0].key);
    const duration=fieldStepDuration(actor);
    const poses=[0,1.05,2.05].map(step=>selectFieldFrame(actor,{direction,moving:true,phase:step*duration}).key);
    assert.equal(new Set(poses).size,3,`${id} ${direction}: contact frames advance`);
  }
});

test('walking residents retain their individual pace and answer only while stopped',()=>{
  const actors=json('public/assets/field-cast/atlas.json').actors;
  for(const [id,seconds] of Object.entries({kiri:.14,asa:.14,nell:.28,colin:.22,may:.30})){
    assert.equal(fieldStepDuration(actors[id]),seconds,id);
  }
  for(const id of ['nell','colin','may'])for(const direction of ['up','down','left','right']){
    const actor=actors[id];
    assert.ok(actor.actions.response.length,`${id}: response exists`);
    const responseKeys=new Set(actor.actions.response.filter(f=>f.direction===direction||!f.direction).map(f=>f.key));
    for(const time of [0,701,1401]){
      assert.ok(responseKeys.has(selectFieldFrame(actor,{direction,active:true,moving:false,time}).key),`${id} ${direction}: stopped answer`);
      assert.ok(actor.walk[direction].some(f=>f.key===selectFieldFrame(actor,{direction,active:true,moving:true,time}).key),`${id} ${direction}: walking contact`);
    }
  }
});

test('seated household gestures remain available when approached from every runtime direction',()=>{
  const actors=json('public/assets/field-cast/atlas.json').actors;
  for(const [id,action] of [['eda','basket-adjust'],['burt','bird-inspect']])for(const direction of ['up','down','left','right'])for(const active of [false,true]){
    const actor=actors[id],keys=new Set(actor.actions[action].map(f=>f.key));
    const poses=[0,901,1801,2701].map(time=>selectFieldFrame(actor,{direction,active,time}).key);
    assert.ok(poses.every(key=>keys.has(key)),`${id} ${direction} active=${active}: chair-facing gesture selected`);
    assert.ok(new Set(poses).size>=2,`${id} ${direction} active=${active}: actual gesture advances`);
    assert.equal(selectFieldFrame(actor,{direction,active,time:0,reducedMotion:true}).key,selectFieldFrame(actor,{direction,active,time:2701,reducedMotion:true}).key);
  }
});

test('Chiyo greets and raises her hand toward each approach without changing her seat',()=>{
  const actor=json('public/assets/field-cast/atlas.json').actors.chiyo;
  for(const direction of ['up','down','left','right']){
    const poses=[0,901,1801].map(time=>selectFieldFrame(actor,{direction,active:true,time}));
    assert.ok(poses.every(frame=>frame.direction===direction),direction);
    assert.ok(poses.some(frame=>frame.key.includes('response')),`${direction}: greeting`);
    assert.ok(poses.some(frame=>frame.key.includes('raise-hand')),`${direction}: raised hand`);
    assert.equal(selectFieldFrame(actor,{direction,active:false,time:1801}).key,actor.base.sit.key);
    const bell=selectFieldFrame(actor,{direction,active:true,time:421,resolved:['bell']});
    assert.equal(bell.direction,direction);
    assert.ok(bell.requires.includes('bell'));
  }
});

test('field asset loader requests only unique scene actors and identifies missing files',async()=>{
  const originalFetch=globalThis.fetch,atlas=json('public/assets/field-cast/atlas.json'),requested=[];
  try{
    globalThis.fetch=async path=>{assert.equal(path,'/assets/field-cast/atlas.json');return {ok:true,json:async()=>atlas};};
    const cast=await loadFieldCast(['kiri','chiyo','kiri'],async path=>{requested.push(path);return {complete:true,naturalWidth:48};});
    assert.deepEqual(Object.keys(cast.atlas).sort(),['chiyo','kiri']);
    assert.deepEqual(requested.sort(),['/assets/field-cast/chiyo.png','/assets/field-cast/kiri.png']);
    await assert.rejects(()=>loadFieldCast(['missing-person'],async()=>{}),/missing-person/);
    await assert.rejects(()=>loadFieldCast(['asa'],async path=>{throw Error('Missing image: '+path);}),/\/assets\/field-cast\/asa\.png/);
    const isolated=await import('../public/field-cast.js?test-missing-atlas');
    globalThis.fetch=async()=>({ok:false});
    await assert.rejects(()=>isolated.loadFieldCast(['kiri'],async()=>{}),/\/assets\/field-cast\/atlas\.json/);
    globalThis.fetch=async()=>({ok:true,json:async()=>atlas});
    assert.ok((await isolated.loadFieldCast(['kiri'],async()=>({complete:true,naturalWidth:48}))).atlas.kiri,'retry after failed atlas request');
  }finally{globalThis.fetch=originalFetch;}
});

test('Chiyo remains seated without a bell before return; returned bell actions require the bell case',()=>{
  const actor=json('public/assets/field-cast/atlas.json').actors.chiyo;
  assert.ok(actor.base.sit);
  assert.ok(actor.actions?.response?.length,'seated response exists');
  assert.ok(actor.actions?.['bell-after-return']?.length,'returned bell action exists');
  for(const resolved of [[],['glove'],['timetable']])for(const active of [false,true])for(const time of [0,420,840,1260]){
    const frame=selectFieldFrame(actor,{resolved,active,time});
    assert.equal(frame.key.includes('bell-after-return'),false);
    assert.equal((frame.requires||[]).includes('bell'),false);
  }
  for(const time of [0,420,840]){
    const frame=selectFieldFrame(actor,{resolved:['bell'],time});
    assert.ok(frame.key.includes('bell-after-return'));
    assert.ok(frame.requires.includes('bell'));
  }
});

function drawingContext(){
  const calls=[],stack=[];
  return {calls,imageSmoothingEnabled:true,
    save(){stack.push(this.imageSmoothingEnabled);},restore(){this.imageSmoothingEnabled=stack.pop();},
    setTransform(...args){calls.push(['transform',...args]);},beginPath(){},ellipse(...args){calls.push(['shadow',...args]);},fill(){},
    drawImage(...args){calls.push(['image',this.imageSmoothingEnabled,...args]);},
  };
}
test('field draw uses nearest-neighbor only locally, one contact shadow, and never mutates actor runtime',()=>{
  const actors=json('public/assets/field-cast/atlas.json').actors;
  for(const id of ['kiri','asa','chiyo','eda','burt']){
    const actor=actors[id],image={complete:true,naturalWidth:800};
    const cast={atlas:{[id]:actor},images:{[actor.file]:image}};
    const state=Object.freeze({x:645.4,y:697.6,mapId:id==='chiyo'?'waiting-room':'village',direction:'left',moving:false,phase:0,time:0,resolved:[]});
    const before=JSON.stringify(state),ctx=drawingContext();
    const result=drawFieldActor(ctx,cast,id,state,{x:10.2,y:243.5,scale:.619},2);
    assert.equal(JSON.stringify(state),before);
    assert.equal(ctx.imageSmoothingEnabled,true,'background/conversation smoothing restored');
    assert.equal(ctx.calls.find(call=>call[0]==='image')[1],false);
    assert.equal(ctx.calls.filter(call=>call[0]==='shadow').length,actor.base.sit?0:1);
    assert.equal(result.id,id);
    assert.equal(result.sourceFile,actor.file);
  }
});

test('missing field actors and undecoded images identify the exact missing ID or path',()=>{
  const actors=json('public/assets/field-cast/atlas.json').actors,ctx=drawingContext();
  assert.throws(()=>drawFieldActor(ctx,{atlas:actors,images:{}},'no-such-person',{},{}),/no-such-person/);
  assert.throws(()=>drawFieldActor(ctx,{atlas:actors,images:{}},'kiri',{x:0,y:0},{x:0,y:0,scale:1}),/\/assets\/field-cast\/kiri\.png/);
});

test('field renderer references are separate from the existing conversation portraits',()=>{
  const field=read('public/village-field.js').toString(),app=read('public/village-app.js').toString();
  assert.match(field,/from ['"]\.\/field-cast\.js['"]/);
  assert.doesNotMatch(field,/NPC_ATLAS|assets\/rpg\/atlas\.js/);
  assert.match(app,/import\s*\{NPC_ATLAS\}\s*from ['"]\.\/assets\/village\/atlas\.js['"]/);
  const face=app.slice(app.indexOf('function facePortrait('),app.indexOf('function facePortrait(')+700);
  assert.match(face,/NPC_ATLAS\[id\]/);
  assert.doesNotMatch(face,/field-cast/);
});
