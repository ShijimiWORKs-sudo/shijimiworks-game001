// Run BEFORE adding RPG migration code. Uses only the shipped v1 engine and an
// isolated Map-backed storage profile; never accesses a user's browser storage.
// Fixtures are written with wx, so an existing capture cannot be overwritten.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createState, reduce, saveSlot } from '../../../public/engine.js';
const data = JSON.parse(readFileSync(new URL('../../../station01.json', import.meta.url), 'utf8'));
const act = (state, action) => reduce(data, state, action);
const begin = player => act(act(createState(data, player, () => player === 'kiri' ? 0.1 : 0.9), {type:'scene',scene:'envelope'}), {type:'open',caseId:'bell'});
function solve(state) {
  const entry = data.cases.find(c => c.id === state.caseId), s = entry.solution;
  state = act(state, {type:'select',itemId:s.itemId});
  for (const action of entry.actions) state = act(state, {type:'observe',itemId:s.itemId,actionId:action.id,subjectId:s.subjectId});
  state = act(state, {type:'place',itemId:s.itemId});
  for (const clueId of s.clueIds) state = act(state, {type:'pin',itemId:s.itemId,clueId,subjectId:s.subjectId});
  return act(state, {type:'stamp'});
}
function next(state) { state = act(act(state,{type:'scene',scene:'postcard'}),{type:'next'}); return act(state,{type:'open',caseId:state.caseId}); }
function completed(player) { let state=begin(player); for(let i=0;i<3;i++){state=solve(state);if(i<2)state=next(state);} return act(state,{type:'scene',scene:'postcard'}); }
const empty = () => ({values:new Map(),getItem(key){return this.values.get(key)??null;},setItem(key,value){this.values.set(key,value);}});
const files=[];
function capture(name,description,states=[],extra={}) {
  const profile=empty(); for(const state of states)saveSlot(profile,state);
  for(const [key,value]of Object.entries(extra))profile.setItem(key,value);
  const fixture={profileId:`isolated-cli-legacy-${name}`,origin:'http://127.0.0.1:5173',description,storage:Object.fromEntries(profile.values)};
  const text=JSON.stringify(fixture,null,2)+'\n';
  writeFileSync(new URL(`./${name}.json`,import.meta.url),text,{flag:'wx'});
  files.push({file:`${name}.json`,sha256:createHash('sha256').update(text).digest('hex')});
}
capture('empty','勤務札が一つもない隔離ストレージ');
capture('new','旧版で両主人公の新規開始直後・導入を保存',[createState(data,'kiri',()=>0.1),createState(data,'asa',()=>0.9)]);
let partial=next(solve(begin('kiri')));
for(const action of [{type:'select',itemId:'glove_a'},{type:'observe',itemId:'glove_a',actionId:'pull_cuff'},{type:'pin',itemId:'glove_a',clueId:'palm_mend',subjectId:'glove_a'},{type:'place',itemId:'glove_a'}])partial=act(partial,action);
capture('partial-glove','キリ：鈴返却済み、手袋の袖と掌物証1点・仮置き済み',[partial,begin('asa')]);
let timetable=next(solve(next(solve(begin('asa')))));
for(const action of [{type:'select',itemId:'table_b'},{type:'observe',itemId:'table_b',actionId:'unfold'},{type:'observe',itemId:'table_b',actionId:'compare_depart',subjectId:'down_2'},{type:'pin',itemId:'table_b',clueId:'depart_stamp',subjectId:'down_2'},{type:'place',itemId:'table_b'}])timetable=act(timetable,action);
capture('partial-timetable','アサ：2件返却済み、下り次発の発車欄のみ照合・物証・仮置き済み',[timetable]);
capture('complete','旧版の両主人公が3件を返却して完成葉書を開いた保存',[completed('kiri'),completed('asa')]);
capture('corrupt','キリの保存が壊れ、アサは正常。破損だけは意図的な故障注入',[completed('asa')],{'moon-station:v1:kiri':'{"schemaVersion":1,"broken":'});
capture('unknown','未知の版を意図的に注入した隔離プロファイル',[],{'moon-station:v1:kiri':JSON.stringify({schemaVersion:999,playerId:'kiri'})});
writeFileSync(new URL('./capture-manifest.json',import.meta.url),JSON.stringify({
  capturedAt:new Date().toISOString(),method:'Isolated CLI storage profile; original engine.js createState/reduce/saveSlot; not an actual browser capture.',
  beforeMigrationModule:true,engineSha256:createHash('sha256').update(readFileSync(new URL('../../../public/engine.js',import.meta.url))).digest('hex'),files,
},null,2)+'\n',{flag:'wx'});
console.log(`Captured ${files.length} independent legacy profiles before migration implementation.`);
