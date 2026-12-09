// Package only the current game. Source public/ and the file:// builder stay intact.
import {readFile,writeFile,readdir,mkdir,realpath,stat,rename,rm} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {BGM_IDS,SE_IDS} from './import-soundtrack.mjs';

const projectRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const digest=data=>createHash('sha256').update(data).digest('hex');
const posix=p=>p.split(path.sep).join('/');
const markerName='.moon-pwa-build.json';
const manifestName='offline-manifest.js';
const textExtensions=new Set(['.html','.css','.js','.json','.webmanifest']);
const canonicalTextExtensions=new Set([...textExtensions,'.svg','.txt']);
const json=async file=>JSON.parse(await readFile(file,'utf8'));
const cssUrls=source=>[...source.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/g)].map(match=>(match[1]??match[2]??match[3]).trim());

export function normalizeBase(base='/'){
 if(!/^\/(?:[a-zA-Z0-9._~-]+\/)*$/.test(base)||base.includes('/../')||base.includes('/./'))throw Error('base must be an absolute directory URL such as / or /shijimiworks-game001/');
 return base;
}

function localName(parent,reference){
 const clean=reference.split(/[?#]/)[0];
 if(/^[a-z][a-z\d+.-]*:/i.test(clean)||clean.startsWith('//'))throw Error('External dependency is not allowed: '+reference);
 const name=path.posix.normalize(clean.startsWith('/')?clean.slice(1):path.posix.join(path.posix.dirname(parent),clean));
 if(!name||name==='.'||name==='..'||name.startsWith('../')||name.includes('\\')||name.includes(':'))throw Error('Reference escapes public/: '+reference);
 return name;
}

async function readInside(web,name,encoding){
 const file=await realpath(path.join(web,...name.split('/'))),relative=path.relative(web,file);
 if(!relative||relative==='..'||relative.startsWith('..'+path.sep)||path.isAbsolute(relative))throw Error('Source escapes public/: '+name);
 return readFile(file,encoding);
}

export async function collectPwaFiles({root=projectRoot,publicDir=path.join(root,'public'),normalizeText=false}={}){
 const web=await realpath(publicDir),files=new Set(),modules=new Set(),styles=new Set();
 const add=name=>{files.add(name);return name;};
 async function module(name){
  if(modules.has(name))return;modules.add(name);add(name);
  const source=await readInside(web,name,'utf8');
  const imports=[...source.matchAll(/^\s*import\s+(?:[\w$*{}\s,]+?\s+from\s*)?['"]([^'"]+)['"]/gm),...source.matchAll(/^\s*export\s+[\w$*{}\s,]+?\s+from\s*['"]([^'"]+)['"]/gm),...source.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g)];
  for(const match of imports)await module(localName(name,match[1]));
  for(const match of source.matchAll(/["'`]((?:\/|\.{1,2}\/)[^\s"'`${}?#]+\.json)["'`]/g))add(localName(name,match[1]));
 }
 async function style(name){
  if(styles.has(name))return;styles.add(name);add(name);
  const source=await readInside(web,name,'utf8');
  if(/@import\b/i.test(source))throw Error('CSS @import needs an explicit dependency: '+name);
  for(const reference of cssUrls(source)){if(/^(data:|#)/.test(reference))continue;add(localName(name,reference));}
 }
 const html=await readInside(web,add('index.html'),'utf8');
 for(const match of html.matchAll(/<script\b[^>]*src=["']([^"']+)["'][^>]*>/gi))await module(localName('index.html',match[1]));
 for(const match of html.matchAll(/<link\b[^>]*>/gi)){
  const href=/\bhref=["']([^"']+)["']/i.exec(match[0])?.[1];if(!href||href.startsWith('data:'))continue;
  const name=localName('index.html',href);if(/\brel=["']stylesheet["']/i.test(match[0]))await style(name);else add(name);
 }
 if(!modules.has('village-app.js'))throw Error('The current village game must be the HTML entry');
 // These three read-only data models select active places, field sprites and
 // conversation portraits. Superseded fields in the old NPC atlas are not art dependencies.
 const dataModule=async name=>{
  const data=await readInside(web,name);return import(pathToFileURL(path.join(web,name)).href+'?pwa='+digest(data));
 };
 const [{MAPS},{NPC_ATLAS},field,{CHAPTER_ART,ENDING_ART}]=await Promise.all([dataModule('village-world.js'),dataModule('assets/village/atlas.js'),json(path.join(web,'assets/field-cast/atlas.json')),dataModule('chapter-art.js')]);
 if(Object.keys(MAPS).length<15||Object.keys(field.actors).length!==25)throw Error('Expected all chapter/ending maps and 25 field actors');
 for(const map of Object.values(MAPS))add(localName('index.html',map.file));
 for(const actor of Object.values(field.actors))add(localName('index.html',actor.file));
 for(const actor of Object.values(NPC_ATLAS))add(localName('index.html',actor.portrait?.file||actor.portraitFile||actor.file));
 for(const art of [...CHAPTER_ART,...Object.values(ENDING_ART)])add(localName('index.html',art.src));
 for(const hero of ['kiri','asa'])add('media/opening-'+hero+'-portrait.mp4');
 for(const name of ['assets/rpg/cast.png','assets/village/places/town-panorama.png','assets/village/postcards.png','assets/village/ending-a-farewell.png','fonts/OFL.txt','media/opening-kiri.mp4','media/opening-asa.mp4','manifest.webmanifest','icons/moon-192.png','icons/moon-512.png','icons/apple-touch-icon.png','sw.js','offline-cache.js'])add(name);
 for(const id of BGM_IDS)add('audio/bgm/'+id+'.mp3');for(const id of SE_IDS)add('audio/se/'+id+'.mp3');
 // Match server.prepareData/build:offline: root station01.json is authoritative.
 // A copied public-only QA fixture falls back to its already-served data file.
 let station;try{station=await readFile(path.join(root,'station01.json'));JSON.parse(station.toString());}catch(error){if(error.code!=='ENOENT')throw error;}
 // A distribution has stable bytes across Windows (autocrlf) and Linux. The
 // development manifest keeps raw source bytes because public/ is served as-is.
 const buffers=new Map();for(const name of [...files].sort()){
  const raw=name==='data/station01.json'&&station?station:await readInside(web,name);
  buffers.set(name,normalizeText&&canonicalTextExtensions.has(path.extname(name))?Buffer.from(raw.toString('utf8').replace(/\r\n?/g,'\n')):raw);
 }
 return {web,buffers,modules:[...modules].sort(),styles:[...styles].sort(),counts:{maps:Object.keys(MAPS).length,actors:Object.keys(field.actors).length,bgm:BGM_IDS.length,se:SE_IDS.length,movies:4,chapterPlates:CHAPTER_ART.length,endingPlates:Object.keys(ENDING_ART).length},sourceBytes:[...buffers.values()].reduce((sum,data)=>sum+data.length,0)};
}

export function prefixReferences(source,base='/'){
 normalizeBase(base);
 // Only quoted/HTML/CSS root-relative references are changed. External URLs,
 // JS imports already relative to their module, and user save keys stay intact.
 return source.replace(/(["'`(=])\/(?!\/)(?=(?:assets|audio|media|data|fonts|icons)\/|[a-zA-Z0-9_-]+\.(?:js|css|html|webmanifest)(?:["'`?\s)>]))/g,'$1'+base);
}

function makeManifest(buffers){
 const files=[...buffers].filter(([name])=>name!=='sw.js'&&name!==manifestName).map(([name,data])=>({url:'./'+name,size:data.length,sha256:digest(data)})).sort((a,b)=>a.url.localeCompare(b.url,'en'));
 const version='moon-'+digest(JSON.stringify({files,serviceWorker:digest(buffers.get('sw.js'))})).slice(0,24);
 return {version,files,totalBytes:files.reduce((sum,file)=>sum+file.size,0)};
}

function manifestText(manifest){return '// Generated by scripts/build-pwa.mjs; do not edit.\nself.MOON_OFFLINE='+JSON.stringify(manifest,null,2)+';\n';}

function validateReferences(buffers,base){
 const known=new Set(buffers.keys());known.add(manifestName);
 const requireFile=(parent,reference)=>{
  if(/^(?:data:|#|https?:)/i.test(reference))return;
  const normalized=reference.startsWith(base)&&base!=='/'?'/'+reference.slice(base.length):reference;
  const file=localName(parent,normalized);if(!known.has(file))throw Error(`${parent}: missing packaged reference ${reference}`);
 };
 const html=buffers.get('index.html').toString();
 for(const match of html.matchAll(/\b(?:href|src)=["']([^"']+)["']/gi))requireFile('index.html',match[1]);
 for(const [name,data]of buffers){
  if(name.endsWith('.css'))for(const reference of cssUrls(data.toString()))requireFile(name,reference);
  if(name.endsWith('.js')){
   for(const match of data.toString().matchAll(/^\s*import\s+(?:[\w$*{}\s,]+?\s+from\s*)?['"]([^'"]+)['"]/gm))requireFile(name,match[1]);
   for(const match of data.toString().matchAll(/importScripts\(([^)]*)\)/g))for(const item of match[1].matchAll(/['"]([^'"]+)['"]/g))requireFile(name,item[1]);
  }
  if(base!=='/'&&textExtensions.has(path.extname(name))&&/["'`(]\/(?:assets|audio|media|data|fonts|icons)\//.test(data.toString()))throw Error('Unprefixed live resource root in '+name);
 }
 const manifest=JSON.parse(buffers.get('manifest.webmanifest').toString());
 for(const key of ['id','scope','start_url'])if(manifest[key]!=='./')throw Error('Web manifest '+key+' must stay relative');
 for(const icon of manifest.icons)requireFile('manifest.webmanifest',icon.src);
 const field=JSON.parse(buffers.get('assets/field-cast/atlas.json').toString());for(const actor of Object.values(field.actors))requireFile('index.html',actor.file);
}

export async function prepareOfflineManifest(options={}){
 const collected=await collectPwaFiles(options),manifest=makeManifest(collected.buffers);
 validateReferences(collected.buffers,'/');
 // Development startup must run server.prepareData first; otherwise the cache
 // would receive a different station JSON from the SHA declared here.
 if(digest(await readInside(collected.web,'data/station01.json'))!==digest(collected.buffers.get('data/station01.json')))throw Error('Run server.prepareData before --prepare: public/data/station01.json differs from authoritative root/station01.json');
 const outputFile=path.join(collected.web,manifestName);if(!options.dryRun)await writeFile(outputFile,manifestText(manifest),'utf8');
 return {...manifest,outputFile,counts:collected.counts,distributionBytes:collected.sourceBytes+Buffer.byteLength(manifestText(manifest)),applied:!options.dryRun};
}

// Output ownership is verified before replacing any previous generated package.
async function inspectOutput(outputDir){
 let entries;try{entries=await readdir(outputDir);}catch(error){if(error.code==='ENOENT')return false;throw error;}
 if(!entries.length)return false;
 let marker;try{marker=await json(path.join(outputDir,markerName));}catch{throw Error('Refusing to replace a non-owned output directory: '+outputDir);}
 if(marker.generatedBy!=='scripts/build-pwa.mjs'||!Array.isArray(marker.files))throw Error('Output directory has a different owner');
 const expected=new Map(marker.files.map(file=>[file.file,file.sha256]));
 async function walk(dir){for(const entry of await readdir(dir,{withFileTypes:true})){
  const file=path.join(dir,entry.name),relative=posix(path.relative(outputDir,file));
  if(entry.isSymbolicLink())throw Error('Refusing symbolic links in generated output');
  if(entry.isDirectory())await walk(file);else if(relative!==markerName){if(!expected.has(relative)||digest(await readFile(file))!==expected.get(relative))throw Error('Refusing to replace changed or extra output file: '+relative);expected.delete(relative);}
 }}
 await walk(outputDir);if(expected.size)throw Error('Previous output has missing files');return true;
}

export async function createPwaBuild({root=projectRoot,publicDir=path.join(root,'public'),outputDir=path.join(root,'dist/iphone'),base='/',dryRun=false}={}){
 base=normalizeBase(base);const collected=await collectPwaFiles({root,publicDir,normalizeText:true}),destination=path.resolve(outputDir);
 const relation=path.relative(collected.web,destination),reverse=path.relative(destination,collected.web);
 if(!relation||!reverse||!relation.startsWith('..'+path.sep)&&relation!=='..'||!reverse.startsWith('..'+path.sep)&&reverse!=='..')throw Error('Distribution output cannot contain or overlap public/');
 const buffers=new Map([...collected.buffers].map(([name,data])=>[name,textExtensions.has(path.extname(name))?Buffer.from(prefixReferences(data.toString(),base)):data]));
 const manifest=makeManifest(buffers);buffers.set(manifestName,Buffer.from(manifestText(manifest)));validateReferences(buffers,base);
 const result={...manifest,base,outputDir:destination,counts:collected.counts,distributionFiles:buffers.size,distributionBytes:[...buffers.values()].reduce((sum,data)=>sum+data.length,0),applied:!dryRun};
 await inspectOutput(destination);if(dryRun)return result;
 const parent=path.dirname(destination);await mkdir(parent,{recursive:true});const parentReal=await realpath(parent);
 if(path.dirname(await realpath(destination).catch(error=>{if(error.code==='ENOENT')return destination;throw error;}))!==parentReal)throw Error('Output parent contains an unexpected symbolic link');
 const staging=path.join(parentReal,'.moon-pwa-stage-'+process.pid+'-'+Date.now()),backup=staging+'-previous';
 if(!staging.startsWith(parentReal+path.sep)||!backup.startsWith(parentReal+path.sep))throw Error('Unsafe staging location');
 await mkdir(staging);let movedOld=false,published=false;
 try{
  for(const [name,data]of buffers){const file=path.join(staging,...name.split('/'));await mkdir(path.dirname(file),{recursive:true});await writeFile(file,data,{flag:'wx'});}
  const marker={generatedBy:'scripts/build-pwa.mjs',version:manifest.version,base,files:[...buffers].map(([file,data])=>({file,sha256:digest(data)}))};
  await writeFile(path.join(staging,markerName),JSON.stringify(marker,null,2)+'\n',{flag:'wx'});
  for(const [name,data]of buffers)if(digest(await readFile(path.join(staging,name)))!==digest(data))throw Error('Staged output SHA mismatch: '+name);
  // Re-check ownership immediately before the atomic directory swap.
  await inspectOutput(destination);
  const exists=await stat(destination).then(()=>true,error=>{if(error.code==='ENOENT')return false;throw error;});
  if(exists){await rename(destination,backup);movedOld=true;}
  await rename(staging,destination);published=true;
  if(movedOld)await rm(backup,{recursive:true});
 }catch(error){if(!published&&movedOld)await rename(backup,destination);throw error;}
 finally{if(!published)await rm(staging,{recursive:true,force:true});}
 return result;
}

async function cli(){
 const args=process.argv.slice(2);let base='/',outputDir,prepare=false,dryRun=false;
 for(let i=0;i<args.length;i++){
  if(args[i]==='--base'){base=args[++i];if(!base||base.startsWith('--'))throw Error('--base requires a directory URL');}
  else if(args[i]==='--out'){outputDir=args[++i];if(!outputDir||outputDir.startsWith('--'))throw Error('--out requires a directory path');}
  else if(args[i]==='--prepare')prepare=true;else if(args[i]==='--dry-run')dryRun=true;else throw Error('Unknown option: '+args[i]);
 }
 if(prepare&&(base!=='/'||outputDir))throw Error('--prepare always targets public/ at root; --base/--out apply to distribution builds');
 const result=prepare?await prepareOfflineManifest({dryRun}):await createPwaBuild({base,outputDir,dryRun});
 console.log(JSON.stringify({version:result.version,base:result.base||'/',files:result.files.length,totalBytes:result.totalBytes,distributionBytes:result.distributionBytes,counts:result.counts,output:result.outputDir||result.outputFile,applied:result.applied??true},null,2));
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url)cli().catch(error=>{console.error(error.message);process.exitCode=1;});
