import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,cp,rm,readdir,rename} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {collectPwaFiles,createPwaBuild,prepareOfflineManifest,normalizeBase,prefixReferences} from '../scripts/build-pwa.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const sha=data=>createHash('sha256').update(data).digest('hex');
async function manifestAt(dir){const context={self:{}};runInNewContext(await readFile(path.join(dir,'offline-manifest.js'),'utf8'),context);return JSON.parse(JSON.stringify(context.self.MOON_OFFLINE));}

test('PWA distribution selects the complete active game and protects original files',async t=>{
 const sandbox=await mkdtemp(path.join(tmpdir(),'moon-pwa-build-test-'));
 assert.ok(path.resolve(sandbox).startsWith(path.resolve(tmpdir())+path.sep));
 t.after(async()=>{assert.ok(path.basename(sandbox).startsWith('moon-pwa-build-test-'));await rm(sandbox,{recursive:true,force:true});});
 const source=path.join(sandbox,'source'),web=path.join(source,'public');await mkdir(web,{recursive:true});
 // A private copy permits content-update and missing-asset tests without mutating public/.
 const baseline=await collectPwaFiles({root,normalizeText:true});
 for(const [name,data]of baseline.buffers){const file=path.join(web,name);await mkdir(path.dirname(file),{recursive:true});await writeFile(file,data);}
 await writeFile(path.join(source,'package.json'),' {"type":"module"}\n');
 const options={root:source,publicDir:web},output=path.join(sandbox,'dist'),sourceEntry=await readFile(path.join(web,'village-app.js'));
 let first;

 await t.test('dry-run includes all chapters, room maps, ending plates and four opening movies without writes',async()=>{
  first=await createPwaBuild({...options,outputDir:output,dryRun:true});
  assert.equal(first.applied,false);assert.deepEqual(first.counts,{maps:30,actors:25,bgm:26,se:6,movies:4,chapterPlates:6,endingPlates:3});
  assert.equal(first.files.filter(f=>f.url.startsWith('./audio/bgm/')).length,26);
  assert.equal(first.files.filter(f=>f.url.startsWith('./audio/se/')).length,6);
  assert.equal(first.files.filter(f=>f.url.startsWith('./media/')).length,4);
  assert.equal(first.files.filter(f=>f.url.startsWith('./assets/village/chapter-art/')).length,6);
  assert.ok(first.files.some(f=>f.url==='./assets/village/places/ending-b-six.png'));
  assert.ok(first.files.some(f=>f.url==='./assets/village/ending-a-farewell.png'));
  assert.ok(first.files.some(f=>f.url==='./fonts/OFL.txt'));
  for(const hero of ['kiri','asa'])assert.ok(first.files.some(f=>f.url==='./media/opening-'+hero+'-portrait.mp4'));
  assert.ok(first.files.every(f=>f.url!=='./assets/village/places/ending-b.png'));
  assert.equal(first.totalBytes,first.files.reduce((n,f)=>n+f.size,0));
  await assert.rejects(()=>readdir(output),error=>error.code==='ENOENT');
  await assert.rejects(()=>readFile(path.join(web,'offline-manifest.js')),error=>error.code==='ENOENT');
  const preview=await prepareOfflineManifest({...options,dryRun:true});assert.equal(preview.applied,false);assert.equal(preview.version,first.version);
  await assert.rejects(()=>readFile(path.join(web,'offline-manifest.js')),error=>error.code==='ENOENT');
  assert.deepEqual(await readFile(path.join(web,'village-app.js')),sourceEntry);
 });

 await t.test('root package has matching SHA and excludes circular worker/manifest entries',async()=>{
  const built=await createPwaBuild({...options,outputDir:output}),manifest=await manifestAt(output);
  assert.equal(built.version,first.version);assert.equal(manifest.version,built.version);
  assert.ok(manifest.files.every(f=>f.url.startsWith('./')&&!f.url.includes('..')&&!/[?#]/.test(f.url)));
  assert.ok(!manifest.files.some(f=>['./sw.js','./offline-manifest.js'].includes(f.url)));
  assert.ok(manifest.files.some(f=>f.url==='./offline-cache.js'));
  for(const file of manifest.files){const data=await readFile(path.join(output,file.url));assert.equal(data.length,file.size,file.url);assert.equal(sha(data),file.sha256,file.url);}
  for(const [name,size]of [['moon-192.png',192],['moon-512.png',512],['apple-touch-icon.png',180]]){
   const png=await readFile(path.join(output,'icons',name));assert.equal(png.subarray(1,4).toString(),'PNG');assert.equal(png.readUInt32BE(16),size,name);assert.equal(png.readUInt32BE(20),size,name);
  }
  await readFile(path.join(output,'sw.js'));assert.deepEqual(await readFile(path.join(output,'audio/bgm/title.mp3')),await readFile(path.join(web,'audio/bgm/title.mp3')));
 });

 await t.test('subpath transforms live HTML, module, CSS and atlas references while keeping scope relative',async()=>{
  const target=path.join(sandbox,'subpath'),built=await createPwaBuild({...options,outputDir:target,base:'/shijimiworks-game001/'});
  assert.notEqual(built.version,first.version);
  assert.match(await readFile(path.join(target,'index.html'),'utf8'),/src="\/shijimiworks-game001\/village-app\.js"/);
  assert.match(await readFile(path.join(target,'game-audio.js'),'utf8'),/['"]\/shijimiworks-game001\/audio\/bgm\//);
  assert.match(await readFile(path.join(target,'village.css'),'utf8'),/\/shijimiworks-game001\/fonts\/MochiyPopOne-Regular\.ttf/);
  const atlas=JSON.parse(await readFile(path.join(target,'assets/field-cast/atlas.json'),'utf8'));
  assert.ok(Object.values(atlas.actors).every(a=>a.file.startsWith('/shijimiworks-game001/assets/')));
  const manifest=JSON.parse(await readFile(path.join(target,'manifest.webmanifest'),'utf8'));
  assert.equal(manifest.start_url,'./');assert.equal(manifest.scope,'./');assert.equal(manifest.id,'./');
  assert.deepEqual(await readFile(path.join(web,'village-app.js')),sourceEntry);
 });

 await t.test('a changed or extra distribution file is never overwritten',async()=>{
  const file=path.join(output,'index.html'),original=await readFile(file),custom=Buffer.from('User edited this distribution');await writeFile(file,custom);
  await assert.rejects(()=>createPwaBuild({...options,outputDir:output}),/changed or extra output file/);assert.deepEqual(await readFile(file),custom);await writeFile(file,original);
  const extra=path.join(output,'personal-notes.txt');await writeFile(extra,'Keep me');
  await assert.rejects(()=>createPwaBuild({...options,outputDir:output}),/changed or extra output file/);assert.equal(await readFile(extra,'utf8'),'Keep me');await rm(extra);
 });

 await t.test('source updates create a new version and atomically replace only owned output',async()=>{
  const file=path.join(web,'village-app.js');await writeFile(file,Buffer.concat([sourceEntry,Buffer.from('\n// Private fixture version two.\n')]));
  const update=await createPwaBuild({...options,outputDir:output});assert.notEqual(update.version,first.version);
  assert.equal((await manifestAt(output)).version,update.version);assert.match(await readFile(path.join(output,'village-app.js'),'utf8'),/Private fixture version two/);
  await writeFile(file,sourceEntry);
  assert.ok((await readdir(sandbox)).every(name=>!name.startsWith('.moon-pwa-stage-')));
 });

 await t.test('Windows CRLF and Linux LF produce identical distributions while development hashes served bytes',async()=>{
  const textFiles=[...baseline.buffers].filter(([name])=>/\.(?:html|css|js|json|webmanifest|svg|txt)$/.test(name));
  const lf=await createPwaBuild({...options,outputDir:path.join(sandbox,'lf'),base:'/repo/'});
  try{
   for(const [name,data]of textFiles)await writeFile(path.join(web,name),data.toString('utf8').replace(/\r\n?/g,'\n').replace(/\n/g,'\r\n'));
   const crlf=await createPwaBuild({...options,outputDir:path.join(sandbox,'crlf'),base:'/repo/'});
   assert.equal(crlf.version,lf.version);assert.deepEqual(crlf.files,lf.files);assert.equal(crlf.distributionBytes,lf.distributionBytes);
   assert.deepEqual(await readFile(path.join(sandbox,'crlf/audio/bgm/title.mp3')),baseline.buffers.get('audio/bgm/title.mp3'));
   const raw=await prepareOfflineManifest(options);
   assert.equal(raw.files.find(f=>f.url==='./village-app.js').sha256,sha(await readFile(path.join(web,'village-app.js'))));
  }finally{for(const [name,data]of textFiles)await writeFile(path.join(web,name),data);}
 });

 await t.test('development prepare writes only the relative manifest with the same content version',async()=>{
  const prepared=await prepareOfflineManifest(options),manifest=await manifestAt(web);
  assert.equal(prepared.version,first.version);assert.equal(manifest.totalBytes,first.totalBytes);
  assert.deepEqual(await readFile(path.join(web,'village-app.js')),sourceEntry);
 });

 await t.test('authoritative root station data is packaged without modifying the served source; stale prepare is refused',async()=>{
  const served=await readFile(path.join(web,'data/station01.json')),data=JSON.parse(served.toString());data.station.name+=' — fixture authority';
  const authoritative=Buffer.from(JSON.stringify(data)),file=path.join(source,'station01.json');await writeFile(file,authoritative);
  try{
   const target=path.join(sandbox,'authoritative');await createPwaBuild({...options,outputDir:target});
   assert.deepEqual(await readFile(path.join(target,'data/station01.json')),authoritative);
   assert.deepEqual(await readFile(path.join(web,'data/station01.json')),served);
   await assert.rejects(()=>prepareOfflineManifest(options),/prepareData before --prepare/);
  }finally{await rm(file);}
 });

 await t.test('missing active art fails before a partial distribution is created',async()=>{
  const file=path.join(web,'assets/field-cast/chiyo.png'),hidden=file+'.missing';await rename(file,hidden);
  try{const target=path.join(sandbox,'missing');await assert.rejects(()=>createPwaBuild({...options,outputDir:target}),/ENOENT/);await assert.rejects(()=>readdir(target),error=>error.code==='ENOENT');}finally{await rename(hidden,file);}
 });

 await t.test('foreign output, unsafe base and overlapping source destinations are refused',async()=>{
  const target=path.join(sandbox,'foreign');await mkdir(target);await writeFile(path.join(target,'keep.txt'),'Keep this');
  await assert.rejects(()=>createPwaBuild({...options,outputDir:target}),/non-owned output directory/);assert.equal(await readFile(path.join(target,'keep.txt'),'utf8'),'Keep this');
  for(const base of ['https://host/','/../','/folder','//host/','/a/../../'])assert.throws(()=>normalizeBase(base),/absolute directory URL/);
  await assert.rejects(()=>createPwaBuild({...options,outputDir:web}),/overlap public/);
  await assert.rejects(()=>createPwaBuild({...options,outputDir:source}),/overlap public/);
 });
});

test('PWA prefixing changes only local root references',()=>{
 const source=`const image='/assets/village/a.png'; const url='https://example.com/assets/a.png'; const relative='./assets/a.png'; const audio='/audio/bgm/'+id; const module='/village-app.js';`;
 const rewritten=prefixReferences(source,'/repo/');
 assert.match(rewritten,/'\/repo\/assets\/village\/a\.png'/);assert.match(rewritten,/'\/repo\/audio\/bgm\/'/);
 assert.match(rewritten,/'https:\/\/example.com\/assets\/a\.png'/);assert.match(rewritten,/'\.\/assets\/a\.png'/);
 assert.match(rewritten,/'\/repo\/village-app\.js'/);
});
