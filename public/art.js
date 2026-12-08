// Original, local vector illustrations for ShijimiWORKS. No remote assets.
const C = { ink:'#243e48', dark:'#142e39', blue:'#486574', pale:'#d7dfd4', paper:'#eee5ce', light:'#faf3e0', gold:'#ba9558', rust:'#a84f3d', grey:'#89918b', skin:'#dcc3a1' };
let serial = 0;
const esc = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const path = (d,fill=C.ink,extra='') => `<path d="${d}" fill="${fill}" ${extra}/>`;
const line = (d,color=C.ink,width=2,extra='') => path(d,'none',`stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}`);
const circle=(x,y,r,fill,extra='')=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
const rect=(x,y,w,h,fill,extra='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
const text=(x,y,str,size=14,fill=C.ink,extra='')=>`<text x="${x}" y="${y}" fill="${fill}" font-size="${size}" font-family="'Yu Mincho','Hiragino Mincho ProN',serif" ${extra}>${esc(str)}</text>`;
function svg(w,h,body,{interactive=false}={}) {
  const id=`wood${++serial}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" ${interactive?'role="group" aria-label="品物の拡大図"':'aria-hidden="true"'} focusable="false"><defs><pattern id="${id}" width="9" height="11" patternUnits="userSpaceOnUse"><path d="M1 1h2M6 7h1M3 10h1" stroke="${C.ink}" stroke-opacity=".055" stroke-width="1"/></pattern></defs>${body}<rect width="${w}" height="${h}" fill="url(#${id})" pointer-events="none"/></svg>`;
}
function pin(item,pinDef,body,x,y,large) {
  if (!large || !pinDef) return body;
  return `<g class="art-clue" data-clue="${esc(pinDef.id)}" data-subject="${esc(item.id)}" role="button" tabindex="0" aria-label="${esc(pinDef.label)}">${body}<circle class="art-hit" cx="${x}" cy="${y}" r="36" fill="transparent" stroke="transparent" stroke-width="2"/></g>`;
}

export function portrait(playerId) {
  const halo=circle(122,113,91,C.paper)+line('M30 180 Q120 200 213 180',C.gold,1)+circle(203,37,3,C.gold)+circle(34,74,2,C.gold);
  let body;
  if(playerId==='kiri') {
    body=path('M75 137 Q91 118 117 126 L146 127 Q166 137 172 167 L180 229 64 229Z',C.ink)+path('M85 138 111 170 122 144 133 169 152 137',C.blue)+path('M110 132 122 148 134 132',C.light)+path('M119 148 124 148 128 182 121 190 115 182Z',C.dark)+line('M126 180v49',C.gold,1)+[184,202,219].map(y=>circle(134,y,3,C.gold)).join('')+
    path('M79 143 Q65 155 54 170 L37 147 23 157 Q37 195 54 198 74 195 93 170',C.ink)+path('M35 148 Q26 126 29 120 33 118 38 135 L40 116 Q47 111 47 120 L48 139 56 131 Q64 132 57 142 L47 157Z',C.light)+line('M27 156 39 149',C.gold,4)+
    path('M151 144 Q181 156 190 207 L171 212 153 178Z',C.ink)+line('M169 200 189 194',C.gold,4)+path('M170 211 Q165 226 174 231 188 230 190 212Z',C.light)+
    path('M84 224 80 253 112 253 117 227M129 227 133 253 163 253 156 226',C.dark)+path('M81 248 Q67 252 69 261L114 261 112 249M135 249 132 261 178 261Q180 251 158 248',C.ink)+
    path('M75 68 155 61 162 111 140 114 127 102 114 117 99 103 91 116 75 111Z',C.gold,'stroke="#654f31" stroke-width="3"')+
    path('M120 63 Q144 27 180 17 Q192 12 199 22 Q203 32 188 36 Q157 42 145 66Z',C.gold,'stroke="#654f31" stroke-width="3"')+line('M134 60 Q157 33 191 25',C.light,3)+circle(88,82,4,C.dark)+circle(148,78,4,C.dark)+circle(89,81,1.5,C.light)+line('M84 70 153 65',C.light,2)+
    path('M58 61 Q59 40 80 30 L132 27 Q149 30 151 44 L143 59Z',C.ink,'stroke="#172c35" stroke-width="2"')+path('M64 57 141 45 145 54 70 68Z',C.rust)+path('M69 65 Q113 50 156 57 Q146 69 88 72Z',C.dark)+circle(111,44,10,C.gold)+line('M107 43h8m-4-5v12',C.ink,1.8)+
    [0,1,2,3].map(i=>`<g transform="translate(${61-i*7} ${167+i*8}) rotate(${-22+i*9})">${path('M0 0H31L28 8 31 15H0L3 8Z',C.paper)}${line('M5 8h20',C.rust,1)}${line('M9 2v12',C.gold,1,'stroke-dasharray="2 2"')}</g>`).join('')+
    path('M72 201 Q57 220 63 237 79 247 97 233 101 215 88 202Z',C.rust,'stroke="#783b30" stroke-width="2"')+line('M71 203 85 205M80 205v27M80 207 65 197 64 203 80 207 94 196 96 204Z',C.gold,2);
  } else {
    body=path('M77 135 Q111 116 146 135 L163 226 66 226Z',C.blue)+path('M78 134 107 162 121 139 138 163 148 134',C.pale)+line('M114 161 113 226',C.ink,2)+path('M78 222 75 252 104 252 111 226M119 226 124 252 151 252 148 224',C.ink)+path('M77 248 Q62 251 63 260H105L104 249M125 249 124 260H164Q166 250 146 248',C.dark)+
    path('M74 140 Q55 148 47 184 L71 193 91 155',C.blue)+path('M146 142 Q164 145 174 179L154 195 136 168',C.blue)+
    path('M86 65 Q102 39 132 49 162 60 158 93 156 122 129 133 101 133 88 111Z',C.skin)+path('M83 94 Q67 56 96 40 113 27 143 44 162 48 167 83L150 91 140 63Q117 84 83 84Z',C.ink)+path('M82 69 80 120 94 121 89 81M154 75 163 112 153 116 145 83',C.ink)+line('M103 95h2m29-1h2',C.ink,3)+line('M115 111q5 3 10-1',C.ink,1.5)+
    path('M83 125 Q114 141 149 123L152 137Q119 158 80 140Z',C.rust)+path('M91 141 97 176 110 169 106 145Z',C.rust)+
    path('M148 145 157 215 174 210 161 144Z',C.gold)+rect(149,203,45,43,C.gold,'rx="8" stroke="#654f31" stroke-width="2"')+line('M157 203v43m27-43v43M162 203v-8q10-9 18 0v8',C.ink,2)+
    `<g transform="rotate(-8 111 181)">${rect(76,153,78,58,C.light,'stroke="#92856b" stroke-width="2"')}${line('M91 199v-30h45v30M91 183h45m-23-14v30',C.blue,2)}${circle(124,177,4,C.gold)}${line('M96 196q6-8 13 0m9-2 7-5 7 7',C.blue,2)}</g>`+
    path('M64 183Q67 172 74 176L86 184 82 195 68 195Z',C.skin)+path('M155 180Q148 171 143 177L135 189 142 198 155 191Z',C.skin);
  }
  return svg(240,270,halo+`<ellipse cx="121" cy="260" rx="77" ry="5" fill="${C.ink}" opacity=".1"/>`+body);
}

export function stationScene() {
  const stars=[[70,50],[201,42],[281,83],[418,34],[493,66],[615,34],[773,80],[847,44],[820,145]];
  let b=rect(0,0,900,380,C.dark)+path('M0 177Q100 131 216 168T439 159T686 176T900 141V380H0Z','#203f49')+circle(696,88,42,C.paper)+circle(711,77,39,C.dark)+stars.map(([x,y])=>circle(x,y,1.5,C.paper)).join('');
  b+=path('M0 233 60 228 60 206 120 206 120 229 162 229 162 192 207 192 207 220 242 220V300H0Z','#284a52')+line('M0 273H900',C.blue,1);
  b+=path('M283 162 414 87 675 109 789 181Z',C.ink)+path('M274 164 416 95 677 116 798 181 792 195 279 179Z',C.blue)+line('M310 162 422 111 670 130 761 178',C.pale,2)+rect(315,184,414,133,C.ink)+rect(337,195,104,96,C.gold)+rect(453,195,111,96,C.gold)+rect(578,195,119,96,C.paper)+line('M346 198v91m44-91v91m45-91v91M342 244h92M462 199v89m45-89v89m49-89v89M460 245h95',C.ink,7)+rect(585,202,104,84,'#d8c49c')+rect(584,267,105,19,C.gold)+line('M632 202v66M585 233h104',C.ink,4)+
    path('M584 268Q595 243 606 249L620 268Z',C.ink)+path('M652 267 646 244 653 234 663 241 669 268Z',C.ink)+rect(314,284,416,22,C.gold)+rect(316,306,414,17,C.dark)+rect(296,179,15,154,C.dark)+rect(729,190,17,143,C.dark)+rect(280,324,485,10,C.paper)+rect(262,335,523,10,C.blue)+
    line('M426 100v38m-9 0h18',C.ink,3)+rect(397,136,61,31,C.paper,'rx="2"')+text(428,157,'遺失物',15,C.ink,'text-anchor="middle"')+
    line('M792 202v119',C.ink,7)+rect(756,205,74,31,C.paper)+text(793,226,'月の駅',15,C.ink,'text-anchor="middle"')+
    line('M0 357 900 340M0 378 900 355',C.pale,2)+[10,100,190,280,370,460,550,640,730,820].map(x=>line(`M${x} 380l30-27`,C.blue,6)).join('')+
    line('M107 153v172m-29-168h58m-11 2v17',C.ink,7)+path('M112 174 135 174 140 197 106 197Z',C.gold)+circle(124,185,7,C.light)+path('M107 203 67 319 181 317 140 203Z',C.gold,'opacity=".07"');
  return svg(900,380,b);
}

function bellArt(item,obs,large) {
  const bottom=obs.includes('flip');
  const shadow=`<ellipse cx="210" cy="262" rx="101" ry="13" fill="${C.ink}" opacity=".1"/>`;
  if(!bottom) return shadow+line('M209 46q-23-5-20 18 4 12 20 11 17 0 20-13 0-19-20-16Z',C.gold,9)+path('M153 95Q158 67 209 69 260 69 268 99L284 204 302 219Q310 237 210 242 108 239 116 221L134 204Z',C.gold,'stroke="#6b5839" stroke-width="3"')+path('M163 100Q174 80 192 82L173 208 141 218Z','#d6b879')+line('M137 207q75 21 146-1M120 222q94 25 181 1',C.ink,3)+line('M209 242v17',C.rust,5)+path('M204 254 196 279 207 275 213 284 221 278 215 255Z',C.rust)+[0,1,2].map(i=>line(`M${249+i*6} 116l9 59`,'#977845',1)).join('');
  const hasTongue=item.pins.some(p=>p.id==='metal_tongue');
  let b=shadow+path('M139 97 158 55Q210 29 265 58L285 98Z',C.gold)+line('M155 63Q212 45 269 66',C.light,3)+`<ellipse cx="210" cy="160" rx="114" ry="99" fill="${C.gold}" stroke="#6b5839" stroke-width="3"/><ellipse cx="210" cy="160" rx="96" ry="81" fill="#735d3e"/><ellipse cx="211" cy="166" rx="78" ry="63" fill="#463f31"/>`+line('M122 177Q137 231 196 240',C.light,4)+line('M220 87q54 4 74 49',C.light,2);
  let evidence=circle(210,144,19,'none',`stroke="${C.gold}" stroke-width="8"`)+circle(210,144,13,'none',`stroke="${C.light}" stroke-width="1.5"`);
  if(hasTongue) evidence+=path('M206 157 207 203Q193 211 200 223 213 231 224 221 229 210 216 202L214 157Z',C.gold,'stroke="#2b2d28" stroke-width="2"')+line('M211 166v36',C.light,2)+line('M170 205q-7 10 1 19m76-20q7 11-1 20',C.paper,2);
  return b+pin(item,item.pins[0],evidence,210,hasTongue?186:144,large)+text(210,284,'底をのぞく',14,C.ink,'text-anchor="middle"');
}

const gloveOutline='M77 221 75 163 67 121Q65 107 75 104 85 103 92 124L102 145 98 60Q98 46 109 45 121 45 122 60L124 124 128 39Q128 25 140 27 151 29 151 43L151 124 158 51Q159 39 169 41 181 42 179 58L173 137 184 82Q188 71 198 76 207 79 204 92L185 176 181 224Z';
function gloveShape({x=0,y=0,scale=1,back=false,cuff=false}={}) {
  const transform=`translate(${x} ${y}) scale(${scale})`;
  // A left palm faces the viewer with its thumb on the viewer's right.
  const flip=back?'':'translate(270 0) scale(-1 1)';
  return `<g transform="${transform}"><g transform="${flip}">${path(gloveOutline,C.grey,'stroke="#475956" stroke-width="2.5"')}${line('M85 165q30-12 60 9m-28-35q16 17 29 15m-28 28q18-7 27 4',back?'#a3aaa0':'#68776f',2)}${[107,138,165,192].map((x,i)=>line(`M${x} ${65+i*4}l${-i*2} 53`,'#b4b9aa',1.4)).join('')}${cuff?path('M78 216 180 220 176 264 82 262Z',C.grey,'stroke="#475956" stroke-width="2.5"'):path('M77 207 182 211 183 238 78 235Z','#a0a699','stroke="#475956" stroke-width="2.5"')}${[85,95,105,115,125,135,145,155,165,175].map(x=>line(`M${x} ${cuff?225:214}v${cuff?30:15}`,'#65746b',1.5)).join('')}</g></g>`;
}
function stitches(x,y,broken=false) {
  return `<g transform="translate(${x} ${y})">${line('M0 0 20-15 40 4',C.ink,1.6,'stroke-dasharray="1 4"')}${line(broken?'M0 0 13-10m19 9 8 5':'M0 0 20-15 40 4',C.paper,4)}${[ [0,0],[20,-15],[40,4] ].map(([a,b])=>circle(a,b,4,C.dark)).join('')}${broken?line('M13-10q8-2 7 6m12 3 3-7',C.paper,2):''}</g>`;
}
function gloveArt(item,obs,large) {
  if(!obs.includes('pull_cuff')) return `<ellipse cx="209" cy="268" rx="85" ry="10" fill="${C.ink}" opacity=".1"/>`+gloveShape({x:72,y:6,scale:1.04});
  const hasPalm=item.pins.some(p=>p.id==='palm_mend'), overlay=obs.includes('overlay_drawing');
  let b=gloveShape({x:-28,y:15,scale:.92,cuff:true})+gloveShape({x:193,y:28,scale:.80,cuff:true,back:true})+text(93,29,'掌',17,C.ink,'text-anchor="middle"')+text(302,29,'甲',17,C.ink,'text-anchor="middle"')+line('M209 65v186',C.gold,1,'stroke-dasharray="3 7"');
  const palmPin=item.pins.find(p=>p.id===(hasPalm?'palm_mend':'palm_scuff'));
  const backPin=item.pins.find(p=>p.id==='back_mend');
  let palm=hasPalm?stitches(115,184,true):line('M115 184l31-9m-28 16 30-10m-22 15 25-8',C.paper,2);
  b+=pin(item,palmPin,palm,135,178,large);
  if(!hasPalm)b+=pin(item,backPin,stitches(263,174,false),283,171,large);
  if(overlay) {
    b+=path('M91 145 176 136 188 212 93 223Z',C.light,'opacity=".32" stroke="#243e48" stroke-width="1.5" stroke-dasharray="4 4"')+line('M115 184 135 169 155 188',C.rust,1.5,'stroke-dasharray="4 5"')+[ [115,184],[135,169],[155,188] ].map(([x,y])=>circle(x,y,7,'none',`stroke="${C.rust}" stroke-width="1.5"`)).join('');
    b+=line('M156 187 214 208 214 219',C.ink,1)+circle(214,253,34,C.light,`stroke="${C.ink}" stroke-width="1.5"`);
    const detail=stitches(192,255,hasPalm)+line('M192 255 212 240 232 259',C.rust,1.5,'stroke-dasharray="3 4"');
    b+=pin(item,item.pins.find(p=>p.after.includes('overlay_drawing')),detail,214,253,large);
  }
  return b;
}

function timetableArt(item,obs) {
  const open=obs.includes('unfold');
  let b=`<ellipse cx="210" cy="269" rx="119" ry="11" fill="${C.ink}" opacity=".1"/>`;
  if(!open) return b+`<g transform="rotate(-7 210 150)">${path('M133 31 295 37 286 260 124 251Z',C.pale,'stroke="#647774" stroke-width="2"')}${path('M137 36 145 36 137 250 128 249Z','#a1b4ac')}${rect(162,66,100,135,C.paper,'stroke="#647774" stroke-width="1.5"')}${text(212,98,'冬',27,C.ink,'text-anchor="middle"')}${line('M181 113h61',C.ink,1)}${text(212,140,'時 刻 表',17,C.ink,'text-anchor="middle"')}${line('M174 172q20-11 34 0t38 0M176 179h69',C.blue,1.5)}${circle(248,224,18,'none',`stroke="${C.rust}" stroke-width="2"`)}${text(248,229,'冬',14,C.rust,'text-anchor="middle"')}</g>`;
  b+=path('M40 65 204 47 380 66 374 253 210 238 44 254Z',C.light,'stroke="#82918a" stroke-width="2"')+path('M204 47 215 48 219 239 210 238Z',C.paper)+line('M209 49 213 236',C.gold,1,'stroke-dasharray="4 4"')+text(122,93,item.directionAfterUnfold,23,C.ink,'text-anchor="middle"')+text(289,93,'窓辺駅へ',19,C.ink,'text-anchor="middle"');
  for(let i=0;i<4;i++)b+=line(`M64 ${120+i*29} 190 ${108+i*29}m40 0 124 12`,C.blue,1);
  b+=line('M103 117v103m49-107v103m121-101v103m48-99v103',C.blue,1)+circle(337,222,14,'none',`stroke="${C.rust}" stroke-width="1.5"`)+text(337,227,'冬',12,C.rust,'text-anchor="middle"');
  return b;
}

export function objectArt(caseData,item,observations=[],{large=false}={}) {
  const body=caseData.id==='bell'?bellArt(item,observations,large):caseData.id==='glove'?gloveArt(item,observations,large):timetableArt(item,observations);
  return svg(420,300,body,{interactive:large});
}

export function overlayArt() {
  return svg(240,150,path('M18 14 221 7 229 138 11 142Z',C.light,'fill-opacity=".58" stroke="#9c9a85" stroke-width="1.5" stroke-dasharray="4 3"')+line('M40 119 44 83 32 59q-3-13 9-12l17 20 1-43m0 37q22 1 36 24',C.blue,2)+`<g transform="translate(83 83) scale(2)">${stitches(0,0,true)}</g>`+text(128,131,'親指の付け根',13,C.ink,'text-anchor="middle"'));
}

function littlePerson(x,y,{old=false,coat=C.blue,scale=1,gesture=false}={}) {
  return `<g transform="translate(${x} ${y}) scale(${scale})">${path('M-22 37Q-22 7 0 9 22 7 25 38L32 85H-29Z',coat)}${circle(0,0,17,C.skin)}${old?path('M-19 0Q-20-26 4-23 23-18 19 2L11-8Q-3-2-14-8Z',C.pale)+circle(12,-19,9,C.pale):path('M-20 0Q-23-25 1-24 24-24 20 7L12-7-13-1-15 10Z',C.ink)}${line('M-5 3h1m9 0h1',C.ink,1.5)}${line('M-3 12q4 2 7-1',C.ink,1)}${gesture?path('M20 29 41 14 45-2 52 1 52 19 26 45Z',C.skin):path('M22 34 43 53 38 62 13 46Z',C.skin)}${path('M-16 83-17 105-3 105 1 84M8 84 13 105 27 105 24 83',C.ink)}</g>`;
}
function windowPart() {
  let b=rect(0,0,300,440,C.dark)+circle(148,57,22,C.paper)+circle(158,51,21,C.dark)+line('M29 94h9m221-33h5M140 131h4',C.paper,2);
  b+=rect(22,142,105,208,C.paper)+rect(30,151,89,188,C.gold)+littlePerson(77,221,{old:true,scale:1.0,coat:C.rust,gesture:true})+line('M26 273h98m-49-126v70',C.ink,5)+rect(14,340,121,10,C.gold)+path('M20 353V440H132V353Z',C.blue);
  b+=rect(168,180,114,178,C.paper)+rect(177,189,96,158,C.gold)+littlePerson(204,254,{scale:.65,gesture:true,coat:C.blue})+path('M225 329Q233 286 273 313V347H224Z',C.pale)+circle(255,311,10,C.skin)+line('M249 312h8',C.ink,1.5)+line('M173 294h104m-48-109v70',C.ink,5)+rect(160,350,130,10,C.gold)+path('M166 362V440H284V362Z',C.blue);
  b+=circle(124,212,6,C.gold)+line('M125 218 127 230',C.rust,3)+line('M138 219q8-5 7-13m-9 22q16-7 15-22',C.paper,1)+path('M0 405Q83 389 150 409T300 398V440H0Z',C.dark)+line('M10 420h280',C.pale,1);
  return b;
}
function stitchPart() {
  let b=rect(0,0,300,440,C.paper)+path('M0 0H300V124Q142 92 0 134Z',C.gold)+rect(29,27,242,96,C.ink)+rect(38,36,224,77,C.blue)+line('M150 37v77M39 74h222',C.paper,5)+path('M0 212Q74 133 134 162 201 121 300 213V440H0Z',C.blue)+path('M0 304Q78 244 142 284 238 246 300 309V440H0Z',C.ink);
  b+=path('M4 187Q54 181 91 211L136 241 122 266 82 247Q53 217 0 230Z',C.skin)+path('M300 185Q243 184 205 219L167 243 181 269 222 245Q254 220 300 228Z',C.skin)+
    `<g transform="translate(61 176) rotate(-14 100 100) scale(.76)">${gloveShape({x:0,y:0,scale:1,cuff:true})}${stitches(95,183,true)}</g>`+
    path('M21 290 89 272 130 251Q145 248 150 258 152 269 137 275L108 292 76 319 14 331Z',C.skin)+path('M291 269 240 262 205 232Q195 226 187 233 181 242 190 251L219 284 254 307 300 305Z',C.skin)+line('M189 234 152 206',C.light,2)+line('M154 207Q106 153 185 162 242 179 207 217',C.light,2)+line('M145 202 174 228',C.ink,1.5)+circle(154,209,2,C.ink)+line('M77 311q41 12 87 3M211 331q27 7 53 0',C.blue,2);
  return b;
}
function platformPart() {
  let b=rect(0,0,300,440,C.pale)+circle(250,91,53,C.paper)+path('M0 169Q69 134 131 168T300 161V265H0Z','#9fae9e')+path('M0 213 68 188 148 210 217 187 300 209V283H0Z','#7b9287')+rect(0,282,300,158,C.paper)+rect(0,300,300,8,C.gold)+line('M0 391 300 352m-300 60 300-39',C.blue,3)+[0,40,80,120,160,200,240,280].map(x=>line(`M${x} 421l16-29`,C.ink,4)).join('');
  b+=rect(239,107,9,208,C.ink)+circle(243,100,31,C.ink)+circle(243,100,25,C.light)+[0,1,2,3].map(i=>`<g transform="rotate(${i*90} 243 100)">${line('M243 79v5',C.ink,2)}</g>`).join('')+line('M243 100v-16m0 16v12',C.ink,3)+circle(243,100,3,C.rust)+
    littlePerson(89,219,{old:true,scale:1.02,coat:C.rust})+littlePerson(176,207,{coat:C.ink,scale:1.12})+path('M101 256 126 266 140 257 148 269 128 280 105 274Z',C.skin)+path('M159 246 143 260 131 257 125 264 138 275 151 267 170 260Z',C.grey)+circle(130,267,6,C.gold)+line('M132 272 133 284',C.rust,3)+
    `<g transform="translate(26 215) scale(.63)">${rect(0,35,35,28,C.gold,'stroke="#243e48" stroke-width="2"')}${line('M0 48h35M17 35v28',C.paper,2)}${littlePerson(3,-7,{coat:C.blue,scale:.75})}</g>`+
    rect(12,130,111,29,C.ink)+text(68,150,'窓辺駅',16,C.light,'text-anchor="middle"')+line('M16 160v59m103-59v59',C.ink,3);
  return b;
}
export function postcardArt(stage=0) {
  const pieces=[windowPart,stitchPart,platformPart];
  const hidden=i=>rect(0,0,300,440,C.paper)+rect(15,15,270,410,'none',`stroke="${C.gold}" stroke-width="1"`)+circle(150,207,37,'none',`stroke="${C.gold}" stroke-width="1"`)+text(150,216,String(i+1).padStart(2,'0'),24,C.gold,'text-anchor="middle"')+line('M132 256h36',C.gold,1);
  return svg(900,440,pieces.map((render,i)=>`<g class="postcard-panel ${i===stage-1?'newest':''}" data-part="${i+1}" transform="translate(${i*300} 0)">${i<stage?render():hidden(i)}</g>`).join('')+line('M300 0V440M600 0V440',C.light,3)+rect(2,2,896,436,'none',`stroke="${C.paper}" stroke-width="5"`));
}
