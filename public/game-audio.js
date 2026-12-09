// Sound is independent of story saves and field simulation. Only unlock(),
// called by a real input handler, may grant playback.
export const AUDIO_SETTINGS_KEY = 'moon-station:audio:v1';
export const CROSSFADE_MS = 1100;
export const BGM_TITLES = Object.freeze({
 title:'忘れ物は、月の駅で',opening:'町はずれに、灯がともる',station:'窓ぎわの鈴',
 'district-1':'向かい窓の石畳','district-2':'雨どいの向こう','district-3':'針町の三拍子',
 'district-4':'潮が読めるまで','district-5':'十二秒の写真坂','district-6':'朝支度の路地',
 home:'戸口の内側',river:'川面に消える足音',bridge:'高い石橋から','old-stop':'地図から消えた停車場',
 train:'始発の窓',finale:'余白の行先','ending-A':'窓から窓へ','ending-B':'七つ目のホーム','ending-C':'明日の差出人',
 hall:'黄銅の改札口','home-courier':'消印を押す手','home-bakery':'石窯の朝ごはん',
 'home-workshop':'手のひらの目盛り','home-tailor':'仮縫いのきらめき','home-harbor':'船窓の見える棚',
 'home-photo':'シャッターの手前で','home-railway':'最初の制服',
});
export const EFFECT_IDS = Object.freeze(['door','paper','stamp','bell','hint','train']);
export const MUSIC_TITLES = BGM_TITLES;
const interiors={'haru-home':'home','courier-home':'home-courier',bakery:'home-bakery',workshop:'home-workshop',tailor:'home-tailor',harbor:'home-harbor',photo:'home-photo',railway:'home-railway'};
const residentHomes={fumi:'workshop',yoshi:'workshop',nono:'bakery',kana:'tailor',sei:'haru-home',nao:'tailor',en:'harbor',maki:'harbor',rii:'photo',towa:'photo',yui:'courier-home',hoto:'workshop',fuku:'railway',michi:'railway',mine:'courier-home'};
const own=(object,key)=>Object.hasOwn(object,key);

/** Dialogue, desks and notebooks retain the visible landscape's track. */
export function resolveAudioScene(context={}) {
 if(own(BGM_TITLES,context.trackId))return context.trackId;
 if(own(BGM_TITLES,context.track))return context.track;
 const {screen,mode,mapId=context.position?.mapId,chapter,route,background}=context;
 if(screen==='title'||screen==='hero')return 'title';
 if(mode==='opening'||screen==='film')return 'opening';
 if(mode==='ending'||context.ending){const r=context.ending?.route||route;if(own(BGM_TITLES,'ending-'+r))return 'ending-'+r;}
 if(context.finale)return 'finale';
 if(interiors[mapId])return interiors[mapId];
 if(mapId?.startsWith('home-'))return interiors[residentHomes[mapId.slice(5)]]||interiors[background]||(own(BGM_TITLES,mapId)?mapId:'home');
 if(mapId==='hall')return 'hall';
 if(mapId==='platform')return 'train';
 if(mapId==='waiting-room'||mapId==='waiting')return 'station';
 if(mapId==='river')return Number.isFinite(context.position?.y)&&context.position.y<600?'bridge':'river';
 if(['upper','high-bridge','ending-a'].includes(mapId))return 'bridge';
 if(['old-stop','ending-b'].includes(mapId))return 'old-stop';
 if(mapId==='ending-c')return 'finale';
 if(mapId==='village')return 'district-1';
 const n=Number(/^chapter([2-6])$/.exec(mapId||'')?.[1]);
 if(n)return 'district-'+n;
 if(mapId==='street'&&Number.isInteger(chapter)&&chapter>=1&&chapter<=6)return 'district-'+chapter;
 return screen==='game'||screen==='play'||mapId?'station':'title';
}

const DEFAULTS={bgmVolume:.45,seVolume:.55,muted:false,bgmMuted:false,seMuted:false};
const silence='data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==';
const sanitize=(input,base=DEFAULTS)=>{
 const result={...base};
 for(const key of ['bgmVolume','seVolume'])if(typeof input?.[key]==='number'&&Number.isFinite(input[key]))result[key]=Math.max(0,Math.min(1,input[key]));
 for(const key of ['muted','bgmMuted','seMuted'])if(typeof input?.[key]==='boolean')result[key]=input[key];
 return result;
};
export function createGameAudio({
 storage, onError=()=>{},
 makeMedia=()=>{const media=document.createElement('audio');media.preload='none';media.hidden=true;document.body.append(media);return media;},
 // Direct-file media can have an opaque origin: routing it through Web Audio
 // may produce silence. Desktop native volume remains available for that build.
 createContext=()=>{if(globalThis.location?.protocol==='file:')return null;const Context=globalThis.AudioContext||globalThis.webkitAudioContext;return Context?new Context():null;},
 now=()=>performance.now(),frame=fn=>requestAnimationFrame(fn),cancelFrame=id=>cancelAnimationFrame(id),
}={}){
 let settings={...DEFAULTS},settingsError=null;
 try{storage??=globalThis.localStorage;settings=sanitize(JSON.parse(storage?.getItem(AUDIO_SETTINGS_KEY)||'{}'));}catch(error){settingsError=error.message;}
 const reasons=new Set(),errors=[],listeners=[];
 let unlocked=false,disposed=false,wanted='title',serial=0,animation=null,context=null,retry=false,effectCursor=0,pendingSeek=null;
 let lastEffect='',lastEffectTime=-Infinity;
 const report=(message,cause)=>{const error={message,cause:cause?.name||null};errors.push(error);if(errors.length>12)errors.shift();try{onError(message,error);}catch{};};
 const channel=loop=>{const media=makeMedia();media.loop=loop;media.preload='none';media.setAttribute?.('playsinline','');return {media,id:null,level:0,gain:null,source:null,token:0};};
 const decks=[channel(true),channel(true)],effects=[channel(false),channel(false)],all=[...decks,...effects];
 const isBgmBlocked=()=>disposed||!unlocked||reasons.size>0||settings.muted||settings.bgmMuted||settings.bgmVolume===0;
 const isEffectBlocked=()=>disposed||!unlocked||reasons.size>0||settings.muted||settings.seMuted||settings.seVolume===0;
 const stopFade=()=>{if(animation!==null)cancelFrame(animation);animation=null;};
 function volume(ch,value){const amount=settings.muted?0:ch.level*value;if(ch.gain)ch.gain.gain.value=amount;else ch.media.volume=amount;}
 function levels(){decks.forEach(ch=>volume(ch,settings.bgmMuted?0:settings.bgmVolume));effects.forEach(ch=>volume(ch,settings.seMuted?0:settings.seVolume));}
 function stopEffects(){for(const ch of effects){ch.token++;ch.media.pause();ch.level=0;}levels();}
 function seekChannel(ch){if(!pendingSeek||pendingSeek.id!==ch.id)return;try{const duration=ch.media.duration;ch.media.currentTime=Number.isFinite(duration)?Math.min(pendingSeek.seconds,Math.max(0,duration-.001)):pendingSeek.seconds;pendingSeek=null;}catch{/* loadedmetadata will apply a seek requested before the decoder was ready. */}}
 for(const ch of all){
  const failed=()=>{if(disposed||!ch.id)return;ch.media.pause();ch.level=0;levels();report('音声を読み込めません: /audio/'+(decks.includes(ch)?'bgm/':'se/')+ch.id+'.mp3',ch.media.error);};
  const metadata=()=>seekChannel(ch);
  ch.media.addEventListener?.('error',failed);ch.media.addEventListener?.('loadedmetadata',metadata);
  listeners.push(()=>{ch.media.removeEventListener?.('error',failed);ch.media.removeEventListener?.('loadedmetadata',metadata);});
 }
 function play(ch){try{return Promise.resolve(ch.media.play());}catch(error){return Promise.reject(error);}}
 function reconcile(){
  const version=++serial;stopFade();retry=false;
  if(isBgmBlocked()){decks.forEach(ch=>ch.media.pause());return Promise.resolve(false);}
  let incoming=decks.find(ch=>ch.id===wanted);
  if(!incoming){
   incoming=decks[0].level<=decks[1].level?decks[0]:decks[1];incoming.media.pause();incoming.token++;
   incoming.id=wanted;incoming.level=0;incoming.media.loop=wanted!=='opening';incoming.media.src='/audio/bgm/'+wanted+'.mp3';
   if(incoming.media.dataset)incoming.media.dataset.music=wanted;
  }
  const token=incoming.token,outgoing=decks.find(ch=>ch!==incoming);levels();seekChannel(incoming);
  return play(incoming).then(()=>{
   if(version!==serial||disposed||isBgmBlocked()){
    if(disposed||isBgmBlocked()||(incoming.token===token&&incoming.id!==wanted))incoming.media.pause();return false;
   }
   seekChannel(incoming);
   if(outgoing.level>0&&outgoing.media.paused){const outgoingToken=outgoing.token;play(outgoing).then(()=>{if(disposed||isBgmBlocked()||(outgoing.token===outgoingToken&&outgoing.level===0))outgoing.media.pause();}).catch(()=>{});}
   const start=now(),from=incoming.level,old=outgoing.level;
   const step=()=>{
    if(version!==serial||disposed)return;
    const t=Math.min(1,Math.max(0,(now()-start)/CROSSFADE_MS));incoming.level=from+(1-from)*t;outgoing.level=old*(1-t);levels();
    if(t<1)animation=frame(step);else{outgoing.media.pause();outgoing.token++;outgoing.id=null;outgoing.level=0;if(outgoing.media.dataset)delete outgoing.media.dataset.music;animation=null;}
   };step();return true;
  }).catch(error=>{
   if(version!==serial||disposed||incoming.token!==token)return false;
   incoming.media.pause();incoming.level=0;
   if(error?.name==='NotAllowedError'){retry=true;}else{
    outgoing.media.pause();outgoing.level=0;report('音声を再生できません: /audio/bgm/'+incoming.id+'.mp3',error);
   }levels();return false;
  });
 }
 function unlock(){
  if(disposed)return Promise.resolve(false);
  if(!unlocked){
   unlocked=true;
   try{context=createContext();}catch(error){report('音量調整を初期化できません。端末の音量設定を使います。',error);}
   for(const ch of all){
    if(context)try{ch.gain=context.createGain();ch.source=context.createMediaElementSource(ch.media);ch.source.connect(ch.gain);ch.gain.connect(context.destination);ch.media.volume=1;}catch(error){ch.gain=null;report('音量調整を初期化できません。端末の音量設定を使います。',error);}
    ch.level=0;volume(ch,0);ch.media.src=silence;play(ch).catch(()=>{});ch.media.pause();
   }
   if(context?.state!=='running')context?.resume()?.catch(error=>report('音声を開始できません。もう一度画面を操作してください。',error));
   return reconcile();
  }
  if(context?.state==='suspended'||context?.state==='interrupted')context.resume()?.catch(()=>{});
  return retry?reconcile():Promise.resolve(true);
 }
 function setScene(scene){if(disposed)return Promise.resolve(false);const id=typeof scene==='string'&&own(BGM_TITLES,scene)?scene:resolveAudioScene(scene);if(wanted===id)return Promise.resolve(true);wanted=id;pendingSeek=null;return reconcile();}
 function setSettings(patch){
  if(disposed)return {ok:false,error:'音声は終了しています。'};
  const blocked=isBgmBlocked();settings=sanitize(patch,settings);levels();if(isEffectBlocked())stopEffects();if(blocked!==isBgmBlocked())reconcile();
  try{storage?.setItem(AUDIO_SETTINGS_KEY,JSON.stringify(settings));settingsError=null;return {ok:true,error:null};}
  catch(error){settingsError='音の設定を保存できません: '+error.message;report(settingsError,error);return {ok:false,error:settingsError};}
 }
 function playEffect(id){
  if(!EFFECT_IDS.includes(id)||isEffectBlocked())return Promise.resolve(false);
  const time=now();if(id===lastEffect&&time-lastEffectTime<220)return Promise.resolve(false);lastEffect=id;lastEffectTime=time;
  const ch=effects[effectCursor++%effects.length];ch.media.pause();const token=++ch.token;ch.id=id;ch.media.src='/audio/se/'+id+'.mp3';ch.level=id==='train'?.4:1;
  if(ch.media.dataset)ch.media.dataset.effect=id;levels();
  return play(ch).then(()=>{if(disposed||isEffectBlocked()){ch.media.pause();return false;}return ch.token===token;}).catch(error=>{if(ch.token===token&&!disposed){ch.media.pause();report('効果音を再生できません: /audio/se/'+id+'.mp3',error);}return false;});
 }
 function suspend(reason='paused'){if(disposed||reasons.has(reason))return;reasons.add(reason);stopEffects();reconcile();}
 function resume(reason='paused'){if(disposed||!reasons.delete(reason))return Promise.resolve(false);return reconcile();}
 function seekBgm(seconds){if(disposed||!Number.isFinite(seconds)||seconds<0)return false;pendingSeek={id:wanted,seconds};const ch=decks.find(ch=>ch.id===wanted);if(ch)seekChannel(ch);return true;}
 function dispose(){if(disposed)return;disposed=true;serial++;stopFade();for(const ch of all){ch.token++;ch.media.pause();ch.media.removeAttribute?.('src');ch.media.load?.();ch.source?.disconnect();ch.gain?.disconnect();ch.media.remove?.();}listeners.forEach(fn=>fn());context?.close()?.catch(()=>{});}
 function getDiagnostics(){const current=decks.find(ch=>ch.id===wanted);return {unlocked,disposed,desired:wanted,currentTime:current?.media.currentTime||0,loop:current?.media.loop??null,crossfading:animation!==null,suspended:[...reasons],retry,contextState:context?.state||null,settingsError,errors:errors.map(e=>({...e})),decks:decks.map(ch=>({id:ch.id,level:ch.level,paused:ch.media.paused,currentTime:ch.media.currentTime||0})),effects:effects.map(ch=>({id:ch.id,paused:ch.media.paused,level:ch.level}))};}
 return {unlock,setScene,playEffect,setSettings,getSettings:()=>({...settings}),suspend,resume,seekBgm,getDiagnostics,dispose};
}
