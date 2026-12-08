from PIL import Image
from pathlib import Path
import json
base=Path('public/assets/village/cast')
res=json.loads(Path('moon-village/residents.json').read_text(encoding='utf-8'))['residents']
def frame(im,cell):
 x,y,r,b=cell
 region=im.getchannel('A').crop(cell)
 box=region.point(lambda p:255 if p>100 else 0).getbbox()
 if not box:raise ValueError(cell)
 bx,by,br,bb=box
 return {'x':x+bx,'y':y+by,'w':br-bx,'h':bb-by,'px':(br-bx)/2,'py':bb-by-2}
atlas={}
for person in res:
 id=person['id'];chapter=person.get('chapter')
 source='chapter-%02d.png'%chapter if chapter else 'ambient.png'
 original=Image.open(base/source);ow,oh=original.size;focus=person.get('faceFocus',{'u':.5,'v':.15})
 pw=280 if chapter else 270;ph=300
 portrait={'file':'/assets/village/cast/'+source,'x':max(0,min(ow-pw,int(ow*focus['u']-pw/2))),'y':max(0,min(oh-ph,int(oh*focus['v']-ph*.35))),'w':pw,'h':ph}
 if id=='eda':portrait.update(x=89,y=208,w=157,h=183)
 if chapter:
  file='chapter-%02d-field.png'%chapter;im=Image.open(base/file);w,h=im.size;c=person['panelFromLeft']-1
  idle=[frame(im,(int(c*w/3),int(r*h/2),int((c+1)*w/3),int((r+1)*h/2))) for r in range(2)]
  atlas[id]={'file':'/assets/village/cast/'+file,**idle[0],'idle':idle,'portrait':portrait,'referenceHeight':h/2,'height':180 if id not in ['yui','chiyo','rii'] else 166}
 elif id in ['eda','burt']:
  file='seated-actions.png';im=Image.open(base/file);w,h=im.size;r=0 if id=='eda' else 1
  idle=[frame(im,(int(c*w/3),int(r*h/2),int((c+1)*w/3),int((r+1)*h/2))) for c in range(3)]
  atlas[id]={'file':'/assets/village/cast/'+file,**idle[0],'idle':idle,'portrait':portrait,'seat':True,'height':135 if id=='eda' else 150,'referenceHeight':h/2}
 else:
  file=id+('-walk-v2.png' if id=='may' else '-walk.png');im=Image.open(base/file);w,h=im.size
  frames={}
  for r,direction in enumerate(['down','left','right','up']):
   raw=[frame(im,(int(c*w/3),int(r*h/4),int((c+1)*w/3),int((r+1)*h/4))) for c in range(3)]
   frames[direction]=[raw[1],raw[0],raw[2]]
  atlas[id]={'file':'/assets/village/cast/'+file,**frames['down'][0],'frames':frames,'portrait':portrait,'referenceHeight':h/4,'height':{'nell':185,'colin':180,'may':148}[id]}
Path('public/assets/village/atlas.js').write_text('export const NPC_ATLAS = '+json.dumps(atlas,ensure_ascii=False,indent=2)+';\n',encoding='utf-8')
print('Measured sprites:',len(atlas),'walk frames:',sum(sum(len(a) for a in v.get('frames',{}).values()) for v in atlas.values()))
