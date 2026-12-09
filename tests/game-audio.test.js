import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,statSync,readdirSync} from 'node:fs';
import {AUDIO_SETTINGS_KEY,CROSSFADE_MS,MUSIC_TITLES,EFFECT_IDS,resolveAudioScene,createGameAudio} from '../public/game-audio.js';
import {MAPS} from '../public/village-world.js';

const flush=()=>new Promise(resolve=>setImmediate(resolve));
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
function rig(saved,{webAudio=false,storageFailure=false}={}){
 let tick=0,seq=0;const media=[],frames=new Map(),values=new Map(),errors=[],gains=[];
 if(saved!==undefined)values.set(AUDIO_SETTINGS_KEY,saved);
 values.set('moon-station:story:v3:kiri','existing story');
 const context={state:'suspended',destination:{},resume(){this.state='running';return Promise.resolve();},close(){this.state='closed';return Promise.resolve();},
  createGain(){const gain={gain:{value:0},connect(){},disconnect(){this.disconnected=true;}};gains.push(gain);return gain;},createMediaElementSource(){return {connect(){},disconnect(){}};}};
 const audio=createGameAudio({
  storage:{getItem:key=>values.get(key),setItem:(key,value)=>{if(storageFailure)throw Error('quota');values.set(key,value);}},
  onError:message=>errors.push(message),createContext:()=>webAudio?context:null,now:()=>tick,
  frame:fn=>{frames.set(++seq,fn);return seq;},cancelFrame:id=>frames.delete(id),
  makeMedia:()=>{
   const listeners=new Map();let src='';
   const m={dataset:{},paused:true,volume:1,starts:0,currentTime:0,duration:100,
    get src(){return src;},set src(value){src=value;this.currentTime=0;},setAttribute(){},removeAttribute(){},load(){},remove(){this.removed=true;},
    addEventListener(type,fn){listeners.set(type,fn);},removeEventListener(type){listeners.delete(type);},emit(type){listeners.get(type)?.();},
    play(){this.starts++;if(this.failure)return Promise.reject(this.failure);if(this.pending){const wait=this.pending;this.pending=null;return wait.promise.then(()=>{this.paused=false;});}this.paused=false;return Promise.resolve();},
    pause(){this.paused=true;},
   };media.push(m);return m;
  },
 });
 async function advance(ms){await flush();tick+=ms;const work=[...frames.values()];frames.clear();work.forEach(fn=>fn(tick));await flush();}
 return {audio,media,decks:media.slice(0,2),effects:media.slice(2),frames,values,errors,gains,context,advance};
}

test('current maps choose their landscape, while dialogue, desks and notebook retain it',()=>{
 const picks={ 'waiting-room':'station',hall:'hall',platform:'train',village:'district-1','haru-home':'home','courier-home':'home-courier',river:'river',chapter2:'district-2',chapter3:'district-3',chapter4:'district-4',chapter5:'district-5',chapter6:'district-6','ending-a':'bridge','ending-b':'old-stop','ending-c':'finale'};
 Object.assign(picks,{'home-fumi':'home-workshop','home-yoshi':'home-workshop','home-nono':'home-bakery','home-kana':'home-tailor','home-sei':'home','home-nao':'home-tailor','home-en':'home-harbor','home-maki':'home-harbor','home-rii':'home-photo','home-towa':'home-photo','home-yui':'home-courier','home-hoto':'home-workshop','home-fuku':'home-railway','home-michi':'home-railway','home-mine':'home-courier'});
 assert.deepEqual(Object.keys(picks).sort(),Object.keys(MAPS).sort());
 for(const [mapId,id]of Object.entries(picks))for(const mode of ['field','dialogue','desk','notebook','postcard','returned'])assert.equal(resolveAudioScene({screen:'game',mapId,mode,chapter:6,route:'A'}),id,`${mapId} ${mode}`);
 assert.equal(resolveAudioScene({screen:'game',mapId:'river',position:{x:850,y:599}}),'bridge');
 assert.equal(resolveAudioScene({screen:'game',mapId:'river',position:{x:850,y:600}}),'river');
 assert.equal(resolveAudioScene({screen:'title',mode:'ending',route:'A'}),'title');
 assert.equal(resolveAudioScene({screen:'game',mode:'opening'}),'opening');
 for(const route of ['A','B','C'])assert.equal(resolveAudioScene({screen:'game',mode:'ending',route}),'ending-'+route);
 assert.equal(resolveAudioScene({screen:'game',finale:true,mapId:'river'}),'finale');
});

test('all 26 title IDs and six effects retain the supplied asset names, with explicit preview overrides',()=>{
 assert.equal(Object.keys(MUSIC_TITLES).length,26);assert.equal(EFFECT_IDS.length,6);
 for(const id of Object.keys(MUSIC_TITLES))assert.equal(resolveAudioScene({screen:'title',trackId:id}),id);
 assert.equal(resolveAudioScene({screen:'title',trackId:'../../private'}),'title');
 for(const [background,id]of [['bakery','home-bakery'],['workshop','home-workshop'],['tailor','home-tailor'],['harbor','home-harbor'],['photo','home-photo'],['railway','home-railway']])assert.equal(resolveAudioScene({screen:'game',mapId:'home-future',background}),id);
});

test('every advertised soundtrack and effect is a nonempty local MP3, with no missing or unexpected IDs',()=>{
 for(const [folder,ids]of [['bgm',Object.keys(MUSIC_TITLES)],['se',EFFECT_IDS]]){
  const directory=new URL('../public/audio/'+folder+'/',import.meta.url);
  assert.deepEqual(readdirSync(directory).filter(name=>name.endsWith('.mp3')).sort(),ids.map(id=>id+'.mp3').sort());
  for(const id of ids){const path=new URL(id+'.mp3',directory),bytes=readFileSync(path);assert.ok(statSync(path).size>1000,id);assert.ok(bytes.subarray(0,3).toString()==='ID3'||bytes[0]===255&&((bytes[1]&224)===224),id+' MP3 signature');}
 }
});

test('no load or autoplay occurs before a gesture; same-scene overlays do not restart the track',async()=>{
 const r=rig();await r.audio.setScene({screen:'game',mapId:'village'});await r.audio.playEffect('bell');
 assert.ok(r.media.every(m=>m.starts===0&&m.src===''));
 await r.audio.unlock();await r.advance(CROSSFADE_MS);
 const playing=r.decks.find(m=>!m.paused);assert.equal(playing.src,'/audio/bgm/district-1.mp3');assert.equal(playing.volume,.45);
 playing.currentTime=17;const starts=playing.starts;
 for(const mode of ['dialogue','notebook','desk','field'])await r.audio.setScene({screen:'game',mapId:'village',mode});
 assert.equal(playing.starts,starts);assert.equal(playing.currentTime,17);
});

test('a scene transition shares the mix for 1.1 seconds, then pauses the previous track',async()=>{
 const r=rig();await r.audio.unlock();await r.advance(1100);const old=r.decks.find(m=>!m.paused);
 await r.audio.setScene('home');await r.advance(550);const next=r.decks.find(m=>m!==old);
 assert.equal(old.volume,.225);assert.equal(next.volume,.225);assert.equal(old.paused,false);
 await r.advance(550);assert.equal(old.paused,true);assert.equal(next.volume,.45);assert.equal(next.paused,false);
});

test('late play promises during rapid scene changes cannot replace or pause the latest choice',async()=>{
 const r=rig();await r.audio.unlock();await r.advance(1100);
 const quiet=r.decks.find(m=>m.paused),late=deferred();quiet.pending=late;
 const first=r.audio.setScene('station');await flush();const second=r.audio.setScene('home-photo');await second;
 late.resolve();await first;await r.advance(1100);
 assert.deepEqual(r.decks.filter(m=>!m.paused).map(m=>m.dataset.music),['home-photo']);
 assert.equal(r.audio.getDiagnostics().desired,'home-photo');
});

test('opening, visibility and buffering holds compose and preserve the opening playhead',async()=>{
 const r=rig();await r.audio.setScene('opening');await r.audio.unlock();await r.advance(1100);
 const deck=r.decks.find(m=>!m.paused);assert.equal(deck.loop,false);deck.currentTime=7.25;
 r.audio.suspend('opening-paused');r.audio.suspend('hidden');r.audio.suspend('opening-buffer');
 await r.audio.resume('opening-paused');await r.audio.resume('opening-buffer');assert.ok(r.decks.every(m=>m.paused));
 await r.audio.resume('hidden');await r.advance(1100);assert.equal(deck.paused,false);assert.equal(deck.currentTime,7.25);
 r.audio.seekBgm(22.5);assert.equal(deck.currentTime,22.5);assert.equal(r.audio.getDiagnostics().currentTime,22.5);
 await r.audio.setScene('station');await r.advance(1100);assert.equal(r.decks.find(m=>!m.paused).loop,true);
});

test('suspending while playback is pending cannot leak sound after the promise resolves',async()=>{
 const r=rig();await r.audio.unlock();await r.advance(1100);const idle=r.decks.find(m=>m.paused),late=deferred();idle.pending=late;
 const changing=r.audio.setScene('river');r.audio.suspend('hidden');late.resolve();await changing;await r.advance(1200);
 assert.ok(r.decks.every(m=>m.paused));await r.audio.resume('hidden');await r.advance(1100);
 assert.deepEqual(r.decks.filter(m=>!m.paused).map(m=>m.dataset.music),['river']);
});

test('opening seeks requested before unlock are applied when the real file starts',async()=>{
 const r=rig();await r.audio.setScene('opening');assert.equal(r.audio.seekBgm(13),true);await r.audio.unlock();await r.advance(1100);
 assert.equal(r.audio.getDiagnostics().currentTime,13);assert.equal(r.audio.seekBgm(NaN),false);assert.equal(r.audio.seekBgm(-2),false);
});

test('BGM and SE gains are independent on Web Audio, including master and per-channel mute',async()=>{
 const r=rig(undefined,{webAudio:true});await r.audio.unlock();await r.advance(1100);
 r.audio.setSettings({bgmVolume:.2,seVolume:.8});await r.audio.playEffect('train');
 assert.equal(r.gains.slice(0,2).reduce((sum,g)=>sum+g.gain.value,0),.2);
 assert.ok(r.gains.slice(2).some(g=>Math.abs(g.gain.value-.32)<1e-8));
 r.audio.setSettings({bgmMuted:true});assert.ok(r.decks.every(m=>m.paused));await r.advance(230);await r.audio.playEffect('bell');assert.ok(r.effects.some(m=>!m.paused));
 r.audio.setSettings({seMuted:true,bgmMuted:false});await r.advance(1100);assert.ok(r.effects.every(m=>m.paused));assert.ok(r.decks.some(m=>!m.paused));
 r.audio.setSettings({muted:true});assert.ok(r.media.every(m=>m.paused));assert.ok(r.gains.every(g=>g.gain.value===0));
 assert.equal(r.values.get('moon-station:story:v3:kiri'),'existing story');
 const saved=JSON.parse(r.values.get(AUDIO_SETTINGS_KEY));assert.equal(saved.bgmVolume,.2);assert.equal(saved.seVolume,.8);assert.equal(saved.muted,true);
});

test('settings changed before unlock do not leave a zero native volume underneath Web Audio gain',async()=>{
 const r=rig(undefined,{webAudio:true});
 r.audio.setSettings({bgmVolume:0,seVolume:.8});assert.ok(r.media.every(m=>m.volume===0),'before unlock inactive native channels are silent');
 await r.audio.unlock();assert.ok(r.media.every(m=>m.volume===1),'Web Audio owns gain after its graph connects');
 await r.audio.playEffect('door');
 const effect=r.effects.findIndex(m=>!m.paused);assert.ok(effect>=0);
 assert.equal(r.effects[effect].volume*r.gains[effect+2].gain.value,.8,'effective SE output remains audible while BGM is zero');
 r.audio.setSettings({bgmVolume:.3});await r.advance(1100);
 const bgm=r.decks.findIndex(m=>!m.paused);assert.ok(bgm>=0);
 assert.equal(r.decks[bgm].volume*r.gains[bgm].gain.value,.3,'restoring BGM volume also produces a nonzero effective output');
});

test('bad settings are sanitized and write failures keep the current visit playable',async()=>{
 const broken=rig('{broken');assert.equal(broken.audio.getSettings().bgmVolume,.45);
 const r=rig('{"bgmVolume":2,"seVolume":-1,"muted":"yes"}',{storageFailure:true});assert.deepEqual(r.audio.getSettings(),{bgmVolume:1,seVolume:0,muted:false,bgmMuted:false,seMuted:false});
 const result=r.audio.setSettings({bgmVolume:.3,seVolume:.2});assert.equal(result.ok,false);assert.match(result.error,/quota/);assert.equal(r.audio.getSettings().bgmVolume,.3);
 await r.audio.unlock();await r.advance(1100);assert.ok(r.decks.some(m=>!m.paused));assert.equal(r.values.get('moon-station:story:v3:kiri'),'existing story');
});

test('a saved master mute survives restart without losing either channel volume or the story slot',async()=>{
 const r=rig(JSON.stringify({bgmVolume:.27,seVolume:.63,muted:true,bgmMuted:false,seMuted:false}));
 await r.audio.setScene('station');await r.audio.unlock();await r.advance(1200);
 assert.ok(r.media.every(m=>m.paused));assert.equal(await r.audio.playEffect('bell'),false);
 r.audio.setSettings({muted:false});await r.advance(1100);
 assert.equal(r.decks.find(m=>!m.paused).volume,.27);assert.equal(r.audio.getSettings().seVolume,.63);
 assert.equal(r.values.get('moon-station:story:v3:kiri'),'existing story');
});

test('effects require intentional calls, suppress rapid duplicates and stop when hidden',async()=>{
 const r=rig();await r.audio.unlock();const baseline=r.effects.reduce((n,m)=>n+m.starts,0);
 await r.audio.playEffect('bell');await r.audio.playEffect('bell');await r.audio.playEffect('unknown');
 assert.equal(r.effects.reduce((n,m)=>n+m.starts,0)-baseline,1);
 await r.advance(230);await r.audio.playEffect('bell');assert.equal(r.effects.reduce((n,m)=>n+m.starts,0)-baseline,2);
 r.audio.suspend('hidden');assert.ok(r.effects.every(m=>m.paused));assert.equal(await r.audio.playEffect('stamp'),false);
});

test('an effect play promise resolving after a visibility hold remains silent and paused',async()=>{
 const r=rig();await r.audio.unlock();const late=deferred();r.effects[0].pending=late;
 const effect=r.audio.playEffect('paper');r.audio.suspend('hidden');late.resolve();assert.equal(await effect,false);
 assert.ok(r.effects.every(m=>m.paused&&m.volume===0));
});

test('resuming an outgoing deck during a fade cannot play through a new visibility hold',async()=>{
 const r=rig();await r.audio.unlock();await r.advance(1100);await r.audio.setScene('home');await r.advance(300);
 r.audio.suspend('opening-buffer');const outgoing=r.decks.find(m=>m.dataset.music==='title'),late=deferred();outgoing.pending=late;
 await r.audio.resume('opening-buffer');r.audio.suspend('hidden');late.resolve();await flush();assert.ok(r.decks.every(m=>m.paused));
});

test('missing BGM and SE report exact filenames, while autoplay denial retries on gesture',async()=>{
 const r=rig();await r.audio.unlock();await r.advance(1100);const idle=r.decks.find(m=>m.paused);
 idle.failure={name:'NotAllowedError'};assert.equal(await r.audio.setScene('home'),false);assert.equal(r.audio.getDiagnostics().retry,true);assert.equal(r.errors.length,0);
 delete idle.failure;await r.audio.unlock();await r.advance(1100);assert.equal(idle.paused,false);
 const next=r.decks.find(m=>m!==idle);next.failure={name:'NotSupportedError'};await r.audio.setScene('old-stop');assert.ok(r.errors.some(message=>message.includes('/audio/bgm/old-stop.mp3')));assert.ok(r.decks.every(m=>m.paused));
 r.effects[0].failure={name:'NotSupportedError'};await r.audio.playEffect('stamp');assert.ok(r.errors.some(message=>message.includes('/audio/se/stamp.mp3')));
});

test('dispose cancels fades and late playback, releases media, and ignores later calls',async()=>{
 const r=rig(undefined,{webAudio:true});await r.audio.unlock();await r.advance(1100);const late=deferred();r.decks.find(m=>m.paused).pending=late;const pending=r.audio.setScene('river');
 r.audio.dispose();late.resolve();await pending;await r.advance(1100);assert.ok(r.media.every(m=>m.paused&&m.removed));assert.equal(r.context.state,'closed');assert.equal(r.frames.size,0);
 assert.equal(await r.audio.unlock(),false);assert.equal(await r.audio.playEffect('bell'),false);assert.equal(r.audio.getDiagnostics().disposed,true);
});
