// Village topology. Art is fitted to a 1536 x 1024 world.
export const WORLD_WIDTH=1536, WORLD_HEIGHT=1024, SPEED=320;
const DIRS={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const s=(id,name,type,x,y,extra={})=>({id,name,type,x,y,approach:{x,y:y+55},...extra});
const map=(name,file,spawn,bounds,targets,extra={})=>({name,file:'/assets/village/places/'+file+'.png',spawn,bounds,targets,blocks:[],doorways:[],foreground:[],...extra});
export const MAPS={
 'waiting-room':map('向かい窓駅・待合室','waiting-room',{x:737,y:819,direction:'up'},[175,605,1430,965],[s('npc-chiyo','チヨ','npc',568,625,{npc:'chiyo',caseId:'bell',approach:{x:645,y:697}}),s('to-hall','駅舎の窓口','door',200,945,{approach:{x:200,y:945},to:'hall',spawn:{x:1310,y:770,direction:'left'}}),s('to-village','町側の扉','door',1245,570,{approach:{x:1245,y:590},to:'village',spawn:{x:185,y:697,direction:'right'},requires:['bell']})],{doorways:[[1140,558,1345,660]],blocks:[[840,560,980,600]]}),
 hall:map('向かい窓駅・遺失物窓口','station-hall',{x:1250,y:790,direction:'left'},[85,700,1465,960],[s('desk-bell','鈴の鑑定机','desk',235,735,{caseId:'bell'}),s('to-waiting','待合室','door',1380,700,{approach:{x:1380,y:720},to:'waiting-room',spawn:{x:260,y:870,direction:'up'}}),s('to-platform','駅のホーム','door',660,680,{approach:{x:660,y:710},to:'platform',spawn:{x:470,y:780,direction:'down'}})]),
 platform:map('向かい窓駅・ホーム','station-platform',{x:470,y:780,direction:'down'},[80,700,1450,950],[s('to-hall','駅舎','door',430,685,{approach:{x:430,y:720},to:'hall',spawn:{x:660,y:800,direction:'down'}}),s('next-chapter','次の町への列車','travel',1300,780,{approach:{x:1300,y:835}})]),
 village:map('窓辺の町・駅前通り','village-street',{x:185,y:697,direction:'right'},[50,630,1480,975],[s('to-waiting','駅の緑の扉','door',110,600,{approach:{x:110,y:640},to:'waiting-room',spawn:{x:1240,y:700,direction:'down'}}),s('to-haru','赤茶の扉・ハルの家','door',945,580,{approach:{x:945,y:620},to:'haru-home',spawn:{x:245,y:780,direction:'right'}}),s('to-courier','青い扉・配達員の家','door',1260,580,{approach:{x:1260,y:620},to:'courier-home',spawn:{x:245,y:760,direction:'right'}}),s('to-river','川辺の石橋','door',1470,660,{approach:{x:1470,y:680},to:'river',spawn:{x:845,y:860,direction:'up'}}),s('npc-eda','エダ','npc',475,620,{npc:'eda',seat:true,approach:{x:475,y:690}}),s('npc-burt','バート','npc',645,620,{npc:'burt',seat:true,approach:{x:645,y:690}}),s('npc-nell','ネル','npc',1075,745,{npc:'nell',patrol:[{x:1075,y:745},{x:1430,y:700}]}),s('npc-colin','コリン','npc',285,780,{npc:'colin',patrol:[{x:285,y:780},{x:920,y:690},{x:1180,y:790}]}),s('npc-may','メイ','npc',750,700,{npc:'may',patrol:[{x:750,y:700},{x:830,y:760},{x:750,y:810}]}),s('next-chapter','次の町へ','travel',1400,900)],{doorways:[[80,590,195,700],[900,575,1000,690],[1210,575,1315,690]],blocks:[]}),
 'haru-home':map('ハルの家・繕いの部屋','haru-home',{x:245,y:780,direction:'right'},[90,700,1445,970],[s('npc-haru','ハル','npc',1010,740,{npc:'haru',caseId:'glove',approach:{x:1010,y:810}}),s('desk-glove','窓辺の繕い机','desk',1280,780,{caseId:'glove'}),s('to-village','街路へ戻る','door',125,720,{approach:{x:145,y:750},to:'village',spawn:{x:945,y:710,direction:'down'}})]),
 'courier-home':map('配達員の家・仕分け室','courier-home',{x:245,y:760,direction:'right'},[100,690,1440,970],[s('npc-courier','配達員','npc',845,700,{npc:'courier',caseId:'timetable',approach:{x:845,y:775}}),s('desk-timetable','手紙と時刻表の机','desk',1110,745,{caseId:'timetable'}),s('to-village','街路へ戻る','door',140,700,{approach:{x:160,y:740},to:'village',spawn:{x:1260,y:710,direction:'down'}})]),
 river:map('川辺・二つの橋','river-bridge',{x:845,y:860,direction:'up'},[790,580,1440,970],[s('to-village','町へ戻る石道','door',845,920,{approach:{x:845,y:930},to:'village',spawn:{x:1380,y:760,direction:'left'}}),s('next-chapter','上流の町へ','travel',1300,620)])
};

const chapters=[
 [2,'雨どい通り駅','chapter2',['fumi','yoshi','nono'],['フミ','ヨシ','ノノ'],['folding_umbrella','river_rule','bread_ledger']],
 [3,'縫い目横丁駅','chapter3',['kana','sei','nao'],['カナ','セイ','ナオ'],['brass_thimble','sleeve_pattern','festival_dress']],
 [4,'潮待ち駅','chapter4',['en','maki','rii'],['エン','マキ','リイ'],['binoculars','crate_tag','harbor_sketch']],
 [5,'写真坂駅','chapter5',['towa','yui','hoto'],['トワ','ユイ','ホト'],['father_camera','family_photo','timer_receipt']],
 [6,'朝支度駅','chapter6',['fuku','michi','mine'],['フク','ミチ','ミネ'],['platform_broom','destination_board','night_log']]
];
for(const [number,name,file,people,names,cases] of chapters){
 const targets=[];
 people.forEach((id,i)=>{const x=310+i*430;targets.push(s('npc-'+id,names[i],'npc',x,655,{npc:id,caseId:cases[i]}),s('desk-'+cases[i],names[i]+'の品を調べる','desk',x+105,785,{caseId:cases[i]}),s('observe-'+id,names[i]+'の証言の場所','observe',x-95,850,{personId:id,caseId:cases[i],landmark:true}));});
 if(number>=5)targets.push(s('route-investigation','受け取った手掛かりを確かめる','observe',760,875));
 targets.push(s('next-chapter','次の行先へ','travel',1410,870));
 MAPS['chapter'+number]=map(name,file,{x:180,y:900,direction:'up'},[70,610,1470,970],targets);
}
MAPS['ending-a']=map('返し灯の小路','ending-a',{x:180,y:900,direction:'up'},[70,590,1470,970],[s('light-1','最初の窓','observe',290,640),s('light-2','向かいの窓','observe',755,620),s('light-3','駅へ返す窓','observe',1210,650),s('next-chapter','現駅の引き出しへ','door',1410,875,{approach:{x:1410,y:920},to:'ending-c',spawn:{x:180,y:900,direction:'up'}})]);
MAPS['ending-b']=map('庭門をつなぐ古道','ending-b',{x:170,y:910,direction:'up'},[70,590,1470,970],[s('gate-1','一つ目の庭門','observe',310,730),s('gate-2','二つ目の庭門','observe',700,670),s('gate-3','七番へ通じる庭門','observe',1090,620),s('transfer-record','旧停車場の移管控え','observe',1340,720),s('next-chapter','現駅の引き出しへ','door',1400,875,{approach:{x:1400,y:920},to:'ending-c',spawn:{x:180,y:900,direction:'up'}})]);
MAPS['ending-c']=map('朝の窓口・出発の引き出し','ending-c',{x:180,y:900,direction:'up'},[70,600,1470,970],[s('drawer','遺失物の上段と下段','observe',360,650),s('boarding','朝の列車を選ぶ','observe',1250,720),s('next-chapter','朝の列車','travel',1400,870)]);


// The following placements were measured against each final background plate.
const setTarget=(m,id,x,y,approach={x,y:y+55})=>Object.assign(MAPS[m].targets.find(t=>t.id===id),{x,y,approach});
setTarget('village','to-river',1460,660,{x:1450,y:690});
MAPS.hall.blocks=[[80,650,385,735]];
MAPS.platform.blocks=[[750,805,835,855]];
MAPS.platform.foreground=[{baseY:855,polygon:[[746,36],[823,36],[817,601],[830,647],[820,779],[839,835],[829,856],[747,856],[743,838],[760,781],[754,648],[763,603]]}];
Object.assign(MAPS['haru-home'],{blocks:[[795,580,1010,740],[1080,570,1445,775],[1340,775,1445,950]]});
setTarget('haru-home','npc-haru',1000,790,{x:1000,y:855});
setTarget('haru-home','desk-glove',1280,800,{x:1280,y:855});
MAPS['haru-home'].targets.push(s('observe-haru','窓ガラスに映る手と場所','observe',1160,820,{personId:'haru',caseId:'glove',approach:{x:1160,y:875}}));
Object.assign(MAPS['courier-home'],{bounds:[120,650,1440,970],blocks:[[120,800,240,970],[1230,720,1440,970],[930,500,1440,660]]});
MAPS['courier-home'].targets.push(s('observe-courier','古い配達図を確かめる','observe',1120,690,{personId:'courier',caseId:'timetable',approach:{x:1120,y:750}}));
Object.assign(MAPS.river,{walkablePolygons:[[[80,970],[995,970],[1040,880],[1080,820],[1250,760],[1370,715],[1340,575],[1260,530],[1150,555],[920,575],[800,550],[780,640],[850,680],[720,760],[560,820],[300,870],[140,850]],[[140,465],[340,420],[540,430],[820,540],[870,585],[755,605],[530,495],[350,475],[165,515]],[[70,440],[170,430],[300,415],[350,420],[365,485],[170,535],[65,540]],[[1190,600],[1320,575],[1360,380],[1320,360],[1240,470]]]});
Object.assign(MAPS.chapter2,{spawn:{x:230,y:900,direction:'up'},walkablePolygons:[[[80,960],[490,960],[450,850],[350,720],[370,620],[400,510],[475,450],[535,390],[560,325],[500,315],[460,350],[100,430]],[[500,365],[620,320],[800,309],[1000,320],[1195,367],[1208,432],[1000,370],[800,357],[620,370],[490,425]],[[1180,960],[1490,960],[1480,450],[1360,370],[1220,350],[1160,360],[1200,480],[1270,620],[1300,740],[1260,810]]],foreground:[{"baseY":417,"polygon":[[520,412],[650,380],[790,365],[930,372],[1065,397],[1183,429],[1183,452],[1065,420],[930,397],[790,389],[650,403],[520,438]]}]});
setTarget('chapter2','npc-fumi',270,710,{x:275,y:780});setTarget('chapter2','desk-folding_umbrella',350,865);setTarget('chapter2','observe-fumi',335,760,{x:335,y:815});
setTarget('chapter2','npc-nono',290,455,{x:320,y:520});setTarget('chapter2','desk-bread_ledger',330,550,{x:300,y:600});setTarget('chapter2','observe-nono',220,600,{x:220,y:660});
setTarget('chapter2','npc-yoshi',1380,455,{x:1370,y:520});setTarget('chapter2','desk-river_rule',1380,600,{x:1365,y:655});setTarget('chapter2','observe-yoshi',1425,660,{x:1370,y:730});setTarget('chapter2','next-chapter',1400,870);
Object.assign(MAPS.chapter3,{walkablePolygons:[[[70,735],[360,700],[425,635],[585,615],[1080,625],[1460,710],[1470,970],[70,970]],[[430,470],[555,470],[555,690],[410,690]]],blocks:[[80,545,315,690],[1000,570,1110,640]]});
setTarget('chapter3','npc-kana',385,715);setTarget('chapter3','desk-brass_thimble',310,770);setTarget('chapter3','observe-kana',470,530,{x:490,y:590});
setTarget('chapter3','npc-sei',820,665);setTarget('chapter3','desk-sleeve_pattern',900,785);setTarget('chapter3','observe-sei',665,690);
setTarget('chapter3','npc-nao',1240,725);setTarget('chapter3','desk-festival_dress',1315,805);setTarget('chapter3','observe-nao',1160,840);
Object.assign(MAPS.chapter4,{spawn:{x:330,y:910,direction:'up'},bounds:[70,590,1470,970],doorways:[[605,360,705,650]],blocks:[[70,720,255,915],[1370,725,1470,930]]});
setTarget('chapter4','npc-en',280,650);setTarget('chapter4','desk-binoculars',390,735);setTarget('chapter4','observe-en',655,380,{x:655,y:435});
setTarget('chapter4','npc-maki',930,625);setTarget('chapter4','desk-crate_tag',1035,730);setTarget('chapter4','observe-maki',830,785);
setTarget('chapter4','npc-rii',1240,680);setTarget('chapter4','desk-harbor_sketch',1280,805);setTarget('chapter4','observe-rii',550,615);setTarget('chapter4','next-chapter',1260,885,{x:1260,y:935});
Object.assign(MAPS.chapter5,{bounds:[80,655,1465,970],doorways:[[690,520,895,710],[170,585,400,710]],blocks:[[80,570,200,650],[1120,570,1240,650]]});
setTarget('chapter5','npc-towa',350,700);setTarget('chapter5','desk-father_camera',290,790);setTarget('chapter5','observe-towa',250,620,{x:250,y:680});
setTarget('chapter5','npc-yui',780,640);setTarget('chapter5','desk-family_photo',870,770);setTarget('chapter5','observe-yui',780,535,{x:780,y:590});
setTarget('chapter5','npc-hoto',1290,695);setTarget('chapter5','desk-timer_receipt',1240,805);setTarget('chapter5','observe-hoto',1090,840);setTarget('chapter5','route-investigation',1000,900);
Object.assign(MAPS.chapter6,{walkablePolygons:[[[60,700],[320,650],[540,635],[1120,635],[1490,670],[1470,970],[70,970]],[[120,610],[245,610],[300,730],[110,730]]],blocks:[[790,550,1040,625],[1320,550,1490,630]]});
setTarget('chapter6','npc-fuku',350,715);setTarget('chapter6','desk-platform_broom',430,810);setTarget('chapter6','observe-fuku',185,635,{x:195,y:690});
setTarget('chapter6','npc-michi',760,680);setTarget('chapter6','desk-destination_board',850,800);setTarget('chapter6','observe-michi',1000,680,{x:1030,y:740});
setTarget('chapter6','npc-mine',1240,710);setTarget('chapter6','desk-night_log',1340,810);setTarget('chapter6','observe-mine',1160,860);setTarget('chapter6','route-investigation',770,900);
Object.assign(MAPS['ending-a'],{walkablePolygons:[[[60,685],[420,640],[620,600],[1020,600],[1160,650],[1470,690],[1450,900],[1300,970],[220,970],[80,875]],[[425,650],[470,550],[590,465],[630,490],[590,570],[650,625]]],spawn:{x:270,y:850,direction:'up'},blocks:[[250,540,390,625]]});
setTarget('ending-a','light-1',290,680);setTarget('ending-a','light-2',785,620);setTarget('ending-a','light-3',1260,680);setTarget('ending-a','next-chapter',1330,850,{x:1330,y:900});
MAPS['ending-b'].file='/assets/village/places/ending-b-six.png';MAPS['ending-b'].bounds=[60,665,1480,970];MAPS['ending-b'].doorways=[];MAPS['ending-b'].targets=[];
const gateOwners=['chiyo','fumi','sei','rii','towa','fuku'];
[165,415,650,890,1130,1380].forEach((x,i)=>{MAPS['ending-b'].doorways.push([x-65,515,x+65,710]);MAPS['ending-b'].targets.push(s('gate-'+(i+1),'庭門の持ち主に尋ねる','observe',x,680,{personId:gateOwners[i],approach:{x,y:735}}),s('gate-cross-'+(i+1),'許可された庭の内側','observe',x,525,{personId:gateOwners[i],approach:{x,y:550}}));});
MAPS['ending-b'].targets.push(s('transfer-record','七番停車場の移管控え','observe',1380,520,{approach:{x:1380,y:555}}),s('next-chapter','現駅の引き出しへ','door',1450,880,{approach:{x:1430,y:925},to:'ending-c',spawn:{x:180,y:900,direction:'up'}}));
Object.assign(MAPS['ending-c'],{walkablePolygons:[[[65,810],[500,725],[510,610],[1470,610],[1470,970],[65,970]]],blocks:[]});
setTarget('ending-c','drawer',450,780,{x:500,y:835});setTarget('ending-c','boarding',1250,650,{x:1250,y:710});

// Each later resident keeps the same conversation/desk IDs, now inside their
// own home. Outdoor testimony landmarks and saved street coordinates stay put.
const homes=[
 [2,'fumi','橋詰の家','workshop',145,850,145,920],
 [2,'yoshi','川番の家','workshop',1380,455,1370,555],
 [2,'nono','石窯のパン屋','bakery',180,455,200,550],
 [3,'kana','針町の縫い場','tailor',355,640,355,735],
 [3,'sei','白布坂の家','haru-home',725,645,725,745],
 [3,'nao','晴れ着の家','tailor',1255,630,1255,740],
 [4,'en','船見台の家','harbor',160,610,280,690],
 [4,'maki','荷受け人の家','harbor',970,610,970,710],
 [4,'rii','灯守小路の画室','photo',1305,610,1305,710],
 [5,'towa','写真館の庭口','photo',320,635,320,745],
 [5,'yui','写真館の小部屋','courier-home',790,625,790,735],
 [5,'hoto','時計修理の家','workshop',1405,665,1405,775],
 [6,'fuku','駅裏の家','railway',185,630,260,735],
 [6,'michi','旧改札の宿舎','railway',650,645,650,755],
 [6,'mine','明け方小路の家','courier-home',1220,650,1220,760]
];
// Narrow door thresholds extend only into visible entrances, never the river.
MAPS.chapter3.walkablePolygons.push([[320,610],[390,610],[415,740],[320,740]],[[1200,600],[1310,600],[1330,750],[1190,750]]);
MAPS.chapter6.walkablePolygons.push([[600,610],[710,610],[720,720],[590,720]],[[1160,620],[1280,620],[1300,730],[1140,730]]);
for(const [chapter,id,name,background,x,y,returnX,returnY] of homes){
 const streetId='chapter'+chapter,street=MAPS[streetId],mapId='home-'+id;
 const original=street.targets.find(t=>t.id==='npc-'+id),caseId=original.caseId;
 const desk=street.targets.find(t=>t.id==='desk-'+caseId);
 street.targets=street.targets.filter(t=>t!==original&&t!==desk);
 let room;
 if(background==='haru-home'||background==='courier-home'){
  const base=MAPS[background],baseNpc=base.targets.find(t=>t.npc),baseDesk=base.targets.find(t=>t.type==='desk'),baseDoor=base.targets.find(t=>t.type==='door');
  room={...base,name,background,chapter,residentId:id,exterior:streetId,targets:[
   s(original.id,original.name,'npc',baseNpc.x,baseNpc.y,{npc:id,caseId,approach:{...baseNpc.approach}}),
   s(desk.id,desk.name,'desk',baseDesk.x,baseDesk.y,{caseId,approach:{...baseDesk.approach}}),
   s('to-street',name+'から通りへ','door',baseDoor.x,baseDoor.y,{approach:{...baseDoor.approach},to:streetId,spawn:{x:returnX,y:returnY,direction:'down'}})
  ]};
 }else{
  const photo=background==='photo',railway=background==='railway';
  const npcX=photo?650:railway?700:780;
  const deskX=photo?1080:railway?1020:1125,deskY=photo||railway?630:585;
  const approach=photo?{x:1000,y:650}:railway?{x:945,y:650}:{x:1030,y:620};
  const blocks=photo?[[750,350,880,505],[970,350,1080,600],[1110,400,1536,680]]:railway?[[930,450,1010,610],[1010,370,1536,680]]:[[1100,350,1536,680]];
  room=map(name,background,{x:280,y:610,direction:'right'},[110,500,1430,675],[
   s(original.id,original.name,'npc',npcX,535,{npc:id,caseId,approach:{x:npcX,y:600}}),
   s(desk.id,desk.name,'desk',deskX,deskY,{caseId,approach}),
   s('to-street',name+'から通りへ','door',165,520,{approach:{x:190,y:580},to:streetId,spawn:{x:returnX,y:returnY,direction:'down'}})
  ],{file:'/assets/village/places/'+background+'.webp',worldHeight:680,background,chapter,residentId:id,exterior:streetId,blocks});
 }
 MAPS[mapId]=room;
 street.targets.push(s('to-home-'+id,name+'に入る','door',x,y,{approach:{x,y:y+55},to:mapId,spawn:{...room.spawn}}));
}

const inside=(r,x,y)=>x>=r[0]&&x<=r[2]&&y>=r[1]&&y<=r[3];
export function targetsFor(mapId,resolvedCaseIds=[]) { return MAPS[mapId]?.targets || []; }
export function pointInPolygon(x,y,polygon) {
  let yes=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++) {
    const [xi,yi]=polygon[i],[xj,yj]=polygon[j];
    if(((yi>y)!==(yj>y))&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)yes=!yes;
  }
  return yes;
}
export function isWalkable(mapId,x,y,returnedIds=[],ignoreNpc=false) {
  const m=MAPS[mapId]; if(!m||!Number.isFinite(x)||!Number.isFinite(y))return false;
  const points=[[x-12,y],[x+12,y],[x,y-7],[x,y+7]];
  if(points.some(([px,py])=>!(m.walkablePolygons?m.walkablePolygons.some(p=>pointInPolygon(px,py,p)):(inside(m.bounds,px,py)||m.doorways.some(r=>inside(r,px,py))))))return false;
  if(m.blocks.some(r=>x+12>=r[0]&&x-12<=r[2]&&y+7>=r[1]&&y-7<=r[3]))return false;
  return ignoreNpc||!targetsFor(mapId,returnedIds).some(t=>t.npc&&!t.patrol&&Math.hypot((x-t.x)/36,(y-t.y)/22)<1);
}
export function sanitizePosition(value={},returnedIds=[]) {
  const mapId=MAPS[value.mapId]?value.mapId:'hall', m=MAPS[mapId];
  const direction=DIRS[value.direction]?value.direction:m.spawn.direction;
  if(isWalkable(mapId,value.x,value.y,returnedIds))return {mapId,x:value.x,y:value.y,direction};
  if(Number.isFinite(value.x)&&Number.isFinite(value.y)) {
    const x=clamp(value.x,0,WORLD_WIDTH),y=clamp(value.y,0,WORLD_HEIGHT);
    for(let r=20;r<=400;r+=20)for(let a=0;a<16;a++) {
      const nx=x+Math.cos(a*Math.PI/8)*r,ny=y+Math.sin(a*Math.PI/8)*r;
      if(isWalkable(mapId,nx,ny,returnedIds))return {mapId,x:nx,y:ny,direction};
    }
  }
  return {mapId,...m.spawn,direction};
}

export function normalizedInput(x,y) {
  const length=Math.hypot(x,y); return length>1?{x:x/length,y:y/length}:{x,y};
}
export function movePosition(position,inputX,inputY,dt,returnedIds=[]) {
  const result={...position},v=normalizedInput(inputX||0,inputY||0);
  const seconds=clamp(dt||0,0,.05), dx=v.x*SPEED*seconds,dy=v.y*SPEED*seconds;
  if(v.x||v.y) result.direction=Math.abs(v.x)>Math.abs(v.y)?(v.x>0?'right':'left'):(v.y>0?'down':'up');
  const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy)/5));
  for(let i=0;i<steps;i++) {
    if(isWalkable(result.mapId,result.x+dx/steps,result.y,returnedIds))result.x+=dx/steps;
    if(isWalkable(result.mapId,result.x,result.y+dy/steps,returnedIds))result.y+=dy/steps;
  }
  return result;
}
export function lineClear(mapId,a,b,returnedIds=[],ignoreNpc=false) {
  const steps=Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/6);
  for(let i=1;i<steps;i++)if(!isWalkable(mapId,a.x+(b.x-a.x)*i/steps,a.y+(b.y-a.y)*i/steps,returnedIds,ignoreNpc))return false;
  return true;
}
export function nearbyTargets(position,returnedIds=[]) {
  const facing=DIRS[position.direction]||DIRS.down;
  return targetsFor(position.mapId,returnedIds).map(t=>{
    const dx=t.x-position.x,dy=t.y-position.y,distance=Math.hypot(dx,dy);
    const dot=distance?(dx*facing[0]+dy*facing[1])/distance:1;
    return {...t,distance,dot};
  }).filter(t=>t.distance<=(t.type==='door'?95:112)&&t.dot>=-.12&&lineClear(position.mapId,position,t,returnedIds,true)).sort((a,b)=>(a.distance-a.dot*24)-(b.distance-b.dot*24));
}
export const nearestTarget=(position,returnedIds=[])=>nearbyTargets(position,returnedIds)[0]||null;
export function doorAt(position) {
  return (MAPS[position.mapId]?.targets||[]).find(t=>t.type==='door'&&Math.hypot(position.x-t.x,position.y-t.y)<27)||null;
}
export function findPath(mapId,start,end,returnedIds=[]) {
  const goal=sanitizePosition({mapId,x:end.x,y:end.y,direction:'down'},returnedIds);
  if(lineClear(mapId,start,goal,returnedIds))return [{x:goal.x,y:goal.y}];
  const step=20, key=(x,y)=>`${x},${y}`;
  const cell=p=>({x:Math.round(p.x/step),y:Math.round(p.y/step)}),rounded=cell(start),finish=cell(goal);
  // An arbitrary foot position can be safe while its rounded grid node lies in
  // water. Start from the closest reachable safe node rather than that cell.
  const starts=[];
  for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++) {
    const x=rounded.x+dx,y=rounded.y+dy,point={x:x*step,y:y*step};
    if(isWalkable(mapId,point.x,point.y,returnedIds)&&lineClear(mapId,start,point,returnedIds))starts.push({x,y,distance:Math.hypot(point.x-start.x,point.y-start.y)});
  }
  starts.sort((a,b)=>a.distance-b.distance);
  const initial=starts[0]; if(!initial)return [];
  const open=[{...initial,g:0,f:0}],closed=new Set(),parents=new Map(),cost=new Map([[key(initial.x,initial.y),0]]);
  const deltas=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
  let found=null;
  while(open.length&&closed.size<6000) {
    let bi=0;for(let i=1;i<open.length;i++)if(open[i].f<open[bi].f)bi=i;
    const n=open.splice(bi,1)[0],nk=key(n.x,n.y);if(closed.has(nk))continue;closed.add(nk);
    if(Math.hypot(n.x*step-goal.x,n.y*step-goal.y)<30&&lineClear(mapId,{x:n.x*step,y:n.y*step},goal,returnedIds)){found=n;break;}
    for(const [dx,dy] of deltas) {
      const x=n.x+dx,y=n.y+dy,k=key(x,y),a={x:n.x*step,y:n.y*step},b={x:x*step,y:y*step};
      if(closed.has(k)||!isWalkable(mapId,b.x,b.y,returnedIds)||!lineClear(mapId,a,b,returnedIds))continue;
      const g=n.g+Math.hypot(dx,dy);if(g>=(cost.get(k)??Infinity))continue;
      cost.set(k,g);parents.set(k,nk);open.push({x,y,g,f:g+Math.hypot(finish.x-x,finish.y-y)});
    }
  }
  if(!found)return [];
  const raw=[{x:goal.x,y:goal.y}];let at=key(found.x,found.y),limit=0;
  while(at!==key(initial.x,initial.y)&&limit++<6000){const [x,y]=at.split(',').map(Number);raw.unshift({x:x*step,y:y*step});at=parents.get(at);if(!at)break;}
  raw.unshift({x:initial.x*step,y:initial.y*step});
  const result=[];let from=start,index=0;
  while(index<raw.length){let far=index;while(far+1<raw.length&&lineClear(mapId,from,raw[far+1],returnedIds))far++;result.push(raw[far]);from=raw[far];index=far+1;}
  return result;
}
export function cameraFor(position,width,height) {
  const aspect=width/height,worldHeight=MAPS[position.mapId]?.worldHeight||WORLD_HEIGHT;
  const vw=aspect<.9?Math.min(630,worldHeight*aspect):Math.min(WORLD_WIDTH,worldHeight*aspect),vh=vw/aspect;
  return {x:clamp(position.x-vw/2,0,WORLD_WIDTH-vw),y:clamp(position.y-vh*.65,0,worldHeight-vh),width:vw,height:vh,scale:width/vw};
}
