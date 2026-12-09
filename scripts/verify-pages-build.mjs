// Read-only publication gate. The artifact must be exactly the current game's
// selected public files, with the builder's subpath transformation and signatures.
import {readFile,readdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {collectPwaFiles,normalizeBase,prefixReferences} from './build-pwa.mjs';

const projectRoot=fileURLToPath(new URL('../',import.meta.url));
const sha=value=>createHash('sha256').update(value).digest('hex');
const textExtensions=new Set(['.html','.css','.js','.json','.webmanifest','.svg','.txt']);
const transformedExtensions=new Set(['.html','.css','.js','.json','.webmanifest']);
const buildMarker='.moon-pwa-build.json';
const forbiddenDirectory=/^(?:\.git|\.github|\.qa|node_modules|tests|verification|evidence|production|reference|art-reference|release-kit|audio-source|movie-source|bk)(?:\/|$)/i;

async function listFiles(root){
 const files=[];
 async function walk(directory){for(const entry of await readdir(directory,{withFileTypes:true})){
  const file=path.join(directory,entry.name),name=path.relative(root,file).split(path.sep).join('/');
  if(entry.isSymbolicLink())throw Error('Symlink cannot be published: '+name);
  if(entry.isDirectory())await walk(file);else if(entry.isFile())files.push(name);else throw Error('Unexpected filesystem object: '+name);
 }}
 await walk(root);return files.sort();
}
function verifyContent(name,data){
 if(!data.length)throw Error('Empty game asset: '+name);
 const beginning=data.subarray(0,256).toString('utf8');
 if(beginning.startsWith('version https://git-lfs.github.com/spec/v1'))throw Error('Git LFS pointer instead of binary: '+name);
 if(name!=='index.html'&&/^\s*(?:<!doctype\s+html|<html\b)/i.test(beginning))throw Error('HTML fallback instead of game asset: '+name);
 const extension=path.extname(name).toLowerCase();
 const binaryChecks={
  '.png':()=>data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),
  '.webp':()=>data.toString('ascii',0,4)==='RIFF'&&data.toString('ascii',8,12)==='WEBP',
  '.jpg':()=>data[0]===255&&data[1]===216&&data[2]===255,
  '.jpeg':()=>data[0]===255&&data[1]===216&&data[2]===255,
  '.mp4':()=>data.toString('ascii',4,8)==='ftyp',
  '.mp3':()=>data.toString('ascii',0,3)==='ID3'||data[0]===255&&(data[1]&224)===224,
  '.ttf':()=>data.subarray(0,4).equals(Buffer.from([0,1,0,0]))||data.toString('ascii',0,4)==='OTTO'
 };
 if(binaryChecks[extension]&&!binaryChecks[extension]())throw Error('Invalid binary signature: '+name);
 if(!textExtensions.has(extension))return;
 const text=data.toString('utf8');
 if(/(?:https?:\/\/)(?:localhost|127\.0\.0\.1|0\.0\.0\.0|192\.168\.\d+\.\d+)(?::\d+)?(?:[\/\s'"`]|$)/i.test(text)||/(?:file:\/\/\/[a-z]:|(?<![a-z0-9])[a-z]:[\\/])/i.test(text))throw Error('Local machine path or URL in public artifact: '+name);
 if(/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|github_pat_[A-Za-z0-9_]{20,}|gh[pousr]_[A-Za-z0-9]{30,}|X-Amz-(?:Signature|Credential)=/i.test(text))throw Error('Credential or temporary signed URL in public artifact: '+name);
 if(extension==='.json'||extension==='.webmanifest')JSON.parse(text);
 if(extension==='.svg'&&!/<svg\b/i.test(text))throw Error('Invalid SVG game asset: '+name);
}

export async function verifyPagesBuild({root=projectRoot,publicDir=path.join(root,'public'),outputDir=path.join(root,'dist/iphone'),base='/'}={}){
 base=normalizeBase(base);const selected=await collectPwaFiles({root,publicDir,normalizeText:true}),directory=path.resolve(outputDir);
 const expected=new Map([...selected.buffers].map(([name,data])=>[name,transformedExtensions.has(path.extname(name))?Buffer.from(prefixReferences(data.toString(),base)):data]));
 const actualFiles=await listFiles(directory),allowed=new Set([...expected.keys(),'offline-manifest.js',buildMarker]);
 for(const name of actualFiles){
  if(forbiddenDirectory.test(name)||!allowed.has(name))throw Error('Unexpected or private file in Pages artifact: '+name);
  if(name!==buildMarker&&name.split('/').some(part=>part.startsWith('.')))throw Error('Hidden game file would not be uploaded by Pages: '+name);
 }
 for(const name of allowed)if(!actualFiles.includes(name))throw Error('Missing published game file: '+name);
 let bytes=0;
 for(const [name,wanted]of expected){const data=await readFile(path.join(directory,name));verifyContent(name,data);if(!data.equals(wanted))throw Error('Published bytes differ from the selected source: '+name);bytes+=data.length;}
 const script=await readFile(path.join(directory,'offline-manifest.js'),'utf8');verifyContent('offline-manifest.js',Buffer.from(script));
 const match=/self\.MOON_OFFLINE\s*=\s*([\s\S]*);\s*$/.exec(script);if(!match)throw Error('Offline manifest assignment is missing');
 const manifest=JSON.parse(match[1]);
 const files=[...expected].filter(([name])=>!['sw.js','offline-manifest.js'].includes(name)).map(([name,data])=>({url:'./'+name,size:data.length,sha256:sha(data)})).sort((a,b)=>a.url.localeCompare(b.url,'en'));
 if(JSON.stringify(manifest.files)!==JSON.stringify(files)||manifest.totalBytes!==files.reduce((n,f)=>n+f.size,0))throw Error('Offline manifest does not match all published bytes');
 const version='moon-'+sha(JSON.stringify({files,serviceWorker:sha(expected.get('sw.js'))})).slice(0,24);
 if(manifest.version!==version)throw Error('Offline manifest version does not identify the published files');
 const marker=JSON.parse(await readFile(path.join(directory,buildMarker),'utf8'));
 if(marker.generatedBy!=='scripts/build-pwa.mjs'||marker.version!==version||marker.base!==base)throw Error('Distribution ownership/base marker mismatch');
 const recorded=new Map(marker.files.map(entry=>[entry.file,entry.sha256]));
 for(const name of actualFiles.filter(n=>n!==buildMarker))if(recorded.get(name)!==sha(await readFile(path.join(directory,name))))throw Error('Generated artifact marker SHA mismatch: '+name);
 if(recorded.size!==actualFiles.length-1)throw Error('Generated artifact marker contains extra files');
 const html=expected.get('index.html').toString();
 if(!html.includes('忘れ物は、月の駅で')||!html.includes('village-app.js'))throw Error('The current game is not the publication entry');
 const webManifest=JSON.parse(expected.get('manifest.webmanifest').toString());
 for(const key of ['start_url','scope','id'])if(webManifest[key]!=='./')throw Error('PWA scope must be relative to the published game');
 if(!expected.has('fonts/OFL.txt'))throw Error('The bundled font license is missing');
 bytes+=Buffer.byteLength(script);
 return {passed:true,base,version,files:actualFiles.length-1,bytes,cacheFiles:files.length,cacheBytes:manifest.totalBytes,counts:selected.counts,publishedFiles:actualFiles.filter(n=>n!==buildMarker),excludedBuildMarker:buildMarker};
}

async function cli(){
 const args=process.argv.slice(2);let outputDir,base='/',report;
 for(let i=0;i<args.length;i++){const flag=args[i],value=args[++i];if(!value||value.startsWith('--'))throw Error(flag+' requires a value');if(flag==='--out')outputDir=value;else if(flag==='--base')base=value;else if(flag==='--report')report=value;else throw Error('Unknown option: '+flag);}
 const result=await verifyPagesBuild({outputDir,base});if(report)await writeFile(report,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({passed:result.passed,base:result.base,version:result.version,files:result.files,bytes:result.bytes,cacheFiles:result.cacheFiles,counts:result.counts},null,2));
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url)cli().catch(error=>{console.error(error.message);process.exitCode=1;});
