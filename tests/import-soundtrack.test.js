import test from 'node:test';
import assert from 'node:assert/strict';
import {cp,copyFile,mkdir,mkdtemp,readFile,readdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {auditSoundtrack,importSoundtrack,inspectMp3} from '../scripts/import-soundtrack.mjs';

const project=fileURLToPath(new URL('../',import.meta.url));
async function fixture(t){
 const sandbox=await mkdtemp(path.join(tmpdir(),'moon-soundtrack-test-'));
 assert.ok(path.resolve(sandbox).startsWith(path.resolve(tmpdir())+path.sep));
 t.after(async()=>{assert.ok(path.basename(sandbox).startsWith('moon-soundtrack-test-'));await rm(sandbox,{recursive:true,force:true});});
 const source=path.join(sandbox,'release'),destination=path.join(sandbox,'project');
 await mkdir(path.join(source,'audio-source'),{recursive:true});await mkdir(path.join(source,'verification'));await mkdir(destination);
 await cp(path.join(project,'public/audio'),path.join(source,'public/audio'),{recursive:true});
 for(const name of ['bgm-provenance.json','tracks.json','SOUND_EFFECTS.md','SUNO_TAKES.md'])await copyFile(path.join(project,'audio-source',name),path.join(source,'audio-source',name));
 await copyFile(path.join(project,'audio-source/from-release/SCORE_README.md'),path.join(source,'audio-source/SCORE_README.md'));
 for(const name of ['CODEX_SUNO.md','SOUND_UPDATE.md'])await copyFile(path.join(project,'audio-source/from-release',name),path.join(source,name));
 for(const name of ['suno-sheet.json','suno-mastering.json','suno-release-audio.json','soundeffect-lab.json'])await copyFile(path.join(project,'audio-source/from-release/verification',name),path.join(source,'verification',name));
 return {source,destination};
}
async function changeJSON(file,change){const data=JSON.parse(await readFile(file,'utf8'));change(data);await writeFile(file,JSON.stringify(data));}

test('soundtrack import: dry-run validates all 32 recordings without changing source or destination',async t=>{
 const {source,destination}=await fixture(t),manifest=path.join(source,'audio-source/bgm-provenance.json'),before=await readFile(manifest);
 const report=await importSoundtrack(source,{destination});
 assert.equal(report.applied,false);assert.equal(report.bgmCount,26);assert.equal(report.seCount,6);assert.equal(report.newFiles,43);
 assert.deepEqual(await readdir(destination),[]);assert.deepEqual(await readFile(manifest),before);
 assert.equal(report.currentPcmDecode,false,'structural scan never claims fresh PCM decoding');
});

test('soundtrack import: a changed audio byte fails SHA verification before any writes',async t=>{
 const {source,destination}=await fixture(t),file=path.join(source,'public/audio/bgm/title.mp3'),data=await readFile(file);
 // Alter a compressed-payload byte while preserving all MPEG frame headers.
 data[data.length-10]^=1;await writeFile(file,data);
 await assert.rejects(()=>importSoundtrack(source,{destination}),/SHA-256 differs/);
 assert.deepEqual(await readdir(destination),[]);
});

test('soundtrack import: an existing different target is never overwritten, even with apply',async t=>{
 const {source,destination}=await fixture(t),target=path.join(destination,'public/audio/bgm/title.mp3'),sentinel=Buffer.from('User supplied replacement recording');
 await mkdir(path.dirname(target),{recursive:true});await writeFile(target,sentinel);
 await assert.rejects(()=>importSoundtrack(source,{destination,apply:true}),/Refusing to replace a different existing file/);
 assert.deepEqual(await readFile(target),sentinel);assert.deepEqual(await readdir(path.dirname(target)),['title.mp3']);
 await assert.rejects(()=>readdir(path.join(destination,'audio-source')),error=>error.code==='ENOENT');
});

test('soundtrack import: plausible official URL with a different song ID fails provenance cross-check',async t=>{
 const {source,destination}=await fixture(t);
 await changeJSON(path.join(source,'audio-source/bgm-provenance.json'),data=>data.tracks.find(t=>t.id==='title').sourceURL='https://suno.com/song/00000000-0000-0000-0000-000000000000');
 await assert.rejects(()=>auditSoundtrack(source,{destination}),/mastering provenance mismatch/);
 assert.deepEqual(await readdir(destination),[]);
});

test('soundtrack import: truncated MPEG data cannot pass the structural verification',async()=>{
 const data=await readFile(path.join(project,'public/audio/bgm/title.mp3'));
 assert.ok(inspectMp3(data).frames>1000);
 assert.throws(()=>inspectMp3(data.subarray(0,data.length-99)),/Truncated MP3 frame/);
});
