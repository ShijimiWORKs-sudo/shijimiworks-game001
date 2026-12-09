import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {Script,createContext} from 'node:vm';
import {createOfflineHTML,buildOffline} from '../scripts/build-offline.mjs';

async function fixture(t){
 const root=await mkdtemp(path.join(tmpdir(),'moon-offline-')),publicDir=path.join(root,'public');
 await Promise.all(['data','fonts','assets'].map(dir=>mkdir(path.join(publicDir,dir),{recursive:true})));
 const files={
  'index.html':'<!doctype html><html><head><meta charset="UTF-8"><link rel="stylesheet" href="/style.css"><link rel="preload" as="font" href="/fonts/test.ttf"><script type="module" src="/main.js"></script></head><body><div id="app"></div></body></html>',
  'style.css':'@font-face{font-family:Moon;src:url("/fonts/test.ttf")}body{background-image:url("/assets/floor.png")}',
  'main.js':"import {WIDTH,HEIGHT,SPEED,label as renamed} from './values.js';\nconst data=await fetch('/data/config.json?build=1').then(r=>r.json());\nglobalThis.offlineProbe={sum:WIDTH+HEIGHT+SPEED,label:renamed,asset:data.asset,text:data.text,moduleURL:import.meta.url};",
  'values.js':"export const WIDTH=1536, HEIGHT=1024, SPEED=320;\nconst original='現行本編';\nexport {original as label};",
  'data/config.json':JSON.stringify({asset:'/assets/floor.png',text:'</script><script>残してよい物語の文字</script>'}),
  'fonts/test.ttf':'test-font-bytes',
 };
 await Promise.all(Object.entries(files).map(([name,body])=>writeFile(path.join(publicDir,name),body)));
 t.after(()=>rm(root,{recursive:true,force:true}));return {root,publicDir,files};
}

test('offline: named aliases, multiple const exports and top-level await retain real module behavior',async t=>{
 const f=await fixture(t),result=await createOfflineHTML(f);
 const program=/<script data-entry="main.js">([\s\S]*?)<\/script>/.exec(result.html)[1];
 const context=createContext({URL,Response,Request,console,document:{baseURI:'file:///C:/moon/public/',querySelector:()=>null},fetch:()=>{throw Error('JSON must not need a file fetch');}});
 new Script(program).runInContext(context);
 for(let i=0;i<20&&!context.offlineProbe;i++)await new Promise(resolve=>setTimeout(resolve,0));
 assert.ok(context.offlineProbe,'entry finished after its awaited JSON');
 assert.equal(context.offlineProbe.sum,2880);assert.equal(context.offlineProbe.label,'現行本編');
 assert.equal(context.offlineProbe.asset,'./assets/floor.png');assert.equal(context.offlineProbe.moduleURL,'file:///C:/moon/public/main.js');
 assert.equal(context.offlineProbe.text,'</script><script>残してよい物語の文字</script>');
 assert.deepEqual(result.modules,['values.js','main.js']);assert.deepEqual(result.jsonFiles,['data/config.json']);
});

test('offline: embeds fonts and CSS, uses adjacent public and boots after the body exists',async t=>{
 const f=await fixture(t),outputFile=path.join(f.root,'ゲームを開く.html'),result=await buildOffline({...f,outputFile});
 assert.equal(await readFile(outputFile,'utf8'),result.html);
 assert.match(result.html,/<base href="\.\/public\/">/);assert.match(result.html,/url\("data:font\/ttf;base64,/);
 assert.match(result.html,/url\("\.\/assets\/floor\.png"\)/);assert.doesNotMatch(result.html,/<link[^>]*as="font"/);
 assert.ok(result.html.indexOf('<script data-entry')>result.html.indexOf('<div id="app">'));
 assert.equal((result.html.match(/<script\b/g)||[]).length,1,'JSON cannot inject another script');
 for(const [name,original]of Object.entries(f.files))assert.equal(await readFile(path.join(f.publicDir,name),'utf8'),original,'canonical source stays untouched');
});

test('offline: missing exports, cycles and references outside public fail before producing a build',async t=>{
 const f=await fixture(t),main=path.join(f.publicDir,'main.js');
 await writeFile(main,"import {MISSING} from './values.js';\n");
 await assert.rejects(createOfflineHTML(f),/MISSING.*export/);
 await writeFile(main,"import {outside} from '../private.js';\n");
 await assert.rejects(createOfflineHTML(f),/public外/);
 await writeFile(main,"import {other} from './other.js';\nexport const item=1;");
 await writeFile(path.join(f.publicDir,'other.js'),"import {item} from './main.js';\nexport const other=item;");
 await assert.rejects(createOfflineHTML(f),/循環/);
});

test('offline: current entry bundles its existing story and field renderer, not moon-release',async()=>{
 const result=await createOfflineHTML();assert.equal(result.entry,'village-app.js');
 for(const module of ['story-state.js','village-world.js','village-field.js','field-cast.js','engine.js'])assert.ok(result.modules.includes(module),module);
 assert.ok(result.jsonFiles.includes('data/station01.json'));assert.ok(result.jsonFiles.includes('data/village-content.json'));assert.ok(result.jsonFiles.includes('assets/field-cast/atlas.json'));
 assert.match(result.html,/moon-station:story:v3:/);assert.doesNotMatch(result.html,/modules\["cast-story\.js"\]/);
 assert.equal((result.html.match(/<script\b/g)||[]).length,1);assert.match(result.html,/\.\/assets\/field-cast\/atlas\.json/);
 assert.doesNotMatch(result.html,/<link\b[^>]*rel=["'](?:manifest|apple-touch-icon)["']/);
});
