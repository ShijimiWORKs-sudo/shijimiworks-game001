import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm,rmdir} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {collectPwaFiles,createPwaBuild} from '../scripts/build-pwa.mjs';
import {verifyPagesBuild} from '../scripts/verify-pages-build.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
test('Pages publication gate verifies only the selected current-game artifact',async t=>{
 const sandbox=await mkdtemp(path.join(tmpdir(),'moon-pages-audit-'));
 assert.ok(path.resolve(sandbox).startsWith(path.resolve(tmpdir())+path.sep));
 t.after(async()=>{assert.ok(path.basename(sandbox).startsWith('moon-pages-audit-'));await rm(sandbox,{recursive:true,force:true});});
 const source=path.join(sandbox,'source'),publicDir=path.join(source,'public');await mkdir(publicDir,{recursive:true});
 const collected=await collectPwaFiles({root});
 for(const [name,data]of collected.buffers){const file=path.join(publicDir,name);await mkdir(path.dirname(file),{recursive:true});await writeFile(file,data);}
 await writeFile(path.join(source,'package.json'),'{"type":"module"}');
 const options={root:source,publicDir,outputDir:path.join(sandbox,'dist'),base:'/shijimiworks-game001/'};
 const build=await createPwaBuild(options);
 await t.test('all current source bytes, cache signatures, font license and subpath agree',async()=>{
  const audit=await verifyPagesBuild(options);assert.equal(audit.passed,true);assert.equal(audit.version,build.version);assert.equal(audit.cacheFiles,build.files.length);assert.equal(audit.files,build.distributionFiles);assert.equal(audit.bytes,build.distributionBytes);assert.ok(audit.publishedFiles.includes('fonts/OFL.txt'));assert.ok(!audit.publishedFiles.includes('.moon-pwa-build.json'));
 });
 const withChanged=async(name,change,pattern)=>{const file=path.join(options.outputDir,name),original=await readFile(file);try{await writeFile(file,change(original));await assert.rejects(()=>verifyPagesBuild(options),pattern);}finally{await writeFile(file,original);}};
 const png=build.files.find(file=>file.url.endsWith('.png')).url.slice(2);
 await t.test('rejects an extra local save or production document',async()=>{
  const directory=path.join(options.outputDir,'evidence');await mkdir(directory);const file=path.join(directory,'private-save.json');
  try{await writeFile(file,'{"player":"private fixture"}');await assert.rejects(()=>verifyPagesBuild(options),/Unexpected or private file/);}finally{await rm(file);await rmdir(directory);}
 });
 await t.test('rejects a Git LFS pointer in place of the real image',()=>withChanged(png,()=>Buffer.from('version https://git-lfs.github.com/spec/v1\noid sha256:'+'a'.repeat(64)+'\nsize 123\n'),/Git LFS pointer/));
 await t.test('rejects a successful-HTTP-looking 404 HTML asset',()=>withChanged(png,()=>Buffer.from('<!doctype html><html><title>404</title></html>'),/HTML fallback/));
 await t.test('rejects a malformed binary before publication',()=>withChanged(png,()=>Buffer.from('not a PNG'),/Invalid binary signature/));
 await t.test('rejects local development URLs and machine paths',async()=>{
  await withChanged('village-app.js',old=>Buffer.concat([old,Buffer.from('\n// http://127.0.0.1:5173/\n')]),/Local machine path or URL/);
  await withChanged('village-app.js',old=>Buffer.concat([old,Buffer.from('\n// C:\\Users\\Example\\project\n')]),/Local machine path or URL/);
 });
 await t.test('rejects changed source bytes and changed cache signatures',async()=>{
  await withChanged('village-app.js',old=>Buffer.concat([old,Buffer.from('\n// accidental artifact-only change\n')]),/Published bytes differ/);
  await withChanged('offline-manifest.js',old=>Buffer.from(old.toString().replace(/"sha256": "[a-f0-9]{64}"/,'"sha256": "'+'0'.repeat(64)+'"')),/Offline manifest does not match/);
 });
 await t.test('does not accept an artifact built for a different Pages base',async()=>{await assert.rejects(()=>verifyPagesBuild({...options,base:'/another-game/'}),/Published bytes differ/);});
});
