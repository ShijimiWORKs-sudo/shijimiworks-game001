import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createState, reduce, evaluate } from '../public/engine.js';
import { canAppraise, addFact, routeClue, objective } from '../public/rpg-flow.js';
const data=JSON.parse(readFileSync(new URL('../station01.json',import.meta.url)));
const create=playerId=>({playerId,appraisal:createState(data,playerId),flags:[]});
for(const player of ['kiri','asa'])test(`${player}: 現地の観察と固有行動は共通の物証の代わりにならない`,()=>{
 const r=create(player); const a=(action)=>r.appraisal=reduce(data,r.appraisal,action);
 a({type:'scene',scene:'envelope'});
 for(const [index,c] of data.cases.entries()){
  const npc=['chiyo','haru','courier'][index],card=['windows','hand','parcel'][index];
  assert.equal(routeClue(r,npc,card).ok,false);
  const facts=[['chiyo-talk','window-seen'],['haru-talk','window-seam','worktable-drawing'],['courier-talk','depart-stamp','platform-board']][index];
  facts.forEach(f=>addFact(r,f));
  assert.equal(routeClue(r,npc,'wrong').ok,false);
  assert.equal(routeClue(r,npc,card).ok,true);
  if(index===0)addFact(r,'bell-collected');
  assert.equal(canAppraise(r,c.id),true);
  a({type:'open',caseId:c.id});
  assert.equal(evaluate(data,r.appraisal).ok,false);
  a({type:'stamp'});assert.equal(r.appraisal.returnedIds.length,index);
  const z=c.solution;a({type:'select',itemId:z.itemId});
  for(const op of c.actions)a({type:'observe',itemId:z.itemId,actionId:op.id,subjectId:z.subjectId});
  for(const clueId of z.clueIds)a({type:'pin',itemId:z.itemId,clueId,subjectId:z.subjectId});
  a({type:'place',itemId:z.itemId});assert.equal(evaluate(data,r.appraisal).ok,true);
  a({type:'stamp'});a({type:'stamp'});
  assert.equal(r.appraisal.postcardStage,index+1);assert.equal(r.appraisal.destinationIds.length,index+1);
  assert.equal(canAppraise(r,c.id),false);
  a({type:'next'});
 }
 assert.match(objective(r),/完成/);
});
test('会話や絵を繰り返しても返却と葉書を進めない',()=>{
 const r=create('asa');addFact(r,'chiyo-talk');
 for(let i=0;i<25;i++)routeClue(r,'chiyo','windows');
 assert.equal(canAppraise(r,'bell'),false);assert.equal(r.appraisal.postcardStage,0);
 addFact(r,'window-seen');for(let i=0;i<25;i++)routeClue(r,'chiyo','windows');
 assert.equal(r.flags.filter(f=>f==='bell-route').length,1);assert.equal(r.appraisal.postcardStage,0);
});
test('別主人公の固有反応、誤答後も観察を保持',()=>{
 const texts=[];
 for(const id of ['kiri','asa']){const r=create(id);['chiyo-talk','window-seen'].forEach(f=>addFact(r,f));const before=[...r.flags];assert.equal(routeClue(r,'chiyo','hand').ok,false);assert.deepEqual(r.flags,before);texts.push(routeClue(r,'chiyo','windows').text);}
 assert.notEqual(texts[0],texts[1]);assert.match(texts[0],/照会/);assert.match(texts[1],/絵/);
});
