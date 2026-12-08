from pathlib import Path
from PIL import Image
import hashlib,json,statistics

root=Path('production/field-cast')
directions=['down','left','up','right']
poses=['stop','left-contact','passing','right-contact']
result={'version':1,'status':'partial','rectConvention':'[x,y,w,h] source pixels; pivot within rectangle','normalization':'One fixed scale per actor/source sheet: kit logical height / frame.referenceHeightPx (fall back to actor.referenceHeightPx). Root packs 48x56 cells at ground [24,52]. Do not stretch individual frames.','walkOrder':{'rows':directions,'columns':poses},'sheets':{},'actors':{}}
logical={'kiri':42,'asa':42,'chiyo':32,'eda':31,'burt':32,'nell':42,'colin':41,'may':37}

def sheet(file,rows=4,columns=4):
 path=root/file;im=Image.open(path).convert('RGBA');w,h=im.size
 result['sheets'][file]={'source':path.as_posix(),'width':w,'height':h,'rows':rows,'columns':columns,'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'alphaExtrema':list(im.getchannel('A').getextrema()),'transparentPixels':im.getchannel('A').histogram()[0]}
 return im

def frame(im,file,row,col,pose,direction,rows=4,columns=4):
 w,h=im.size;x0=int(col*w/columns);y0=int(row*h/rows);x1=int((col+1)*w/columns);y1=int((row+1)*h/rows)
 mask=im.getchannel('A').crop((x0,y0,x1,y1)).point(lambda p:255 if p>=128 else 0)
 box=mask.getbbox()
 if box is None:raise ValueError(f'Empty cell {file} {row} {col}')
 l,t,r,b=box
 # Shoe contact measured from the bottom opaque band, not props or the cell center.
 feet=mask.crop((l,max(t,b-8),r,b)).getbbox()
 px=(feet[0]+feet[2])/2 if feet else (r-l)/2
 return {'source':(root/file).as_posix(),'rect':[x0+l,y0+t,r-l,b-t],'pivot':[px,b-t-1],'bodyHeightPx':b-t,'pose':pose,'direction':direction,'cell':[x0,y0,x1-x0,y1-y0]}

for actor in ['kiri','asa','nell','colin','may']:
 file=actor+'-walk.png'
 if not (root/file).exists():continue
 im=sheet(file);walk={d:[frame(im,file,r,c,p,d) for c,p in enumerate(poses)] for r,d in enumerate(directions)}
 height=statistics.median([frames[0]['rect'][3] for frames in walk.values()])
 for frames in walk.values():
  for f in frames:f.update(referenceHeightPx=height,logicalHeight=logical[actor])
 result['actors'][actor]={'referenceHeightPx':height,'logicalHeight':logical[actor],'referenceHeightSource':'median opaque whole-height of the four stopped poses, including the hat lever/card','walk':walk}
 if actor=='kiri':
  for frames in walk.values():
   for f in frames:f['bodyHeightPx']=f['rect'][3]-14
  result['actors'][actor]['bodyHeightNote']='Visual measurement: main cap/head starts approximately 14 source px below the lever tip; full referenceHeightPx includes the lever.'

file='chiyo-actions.png'
if (root/file).exists():
 im=sheet(file);groups={'response':[],'raise-hand':[],'bell-after-return':[]};allframes=[]
 for r,d in enumerate(directions):
  for c,p in enumerate(['response','raise-hand','bell-outward','bell-inward']):
   f=frame(im,file,r,c,p,d);f['seated']=True
   if c>=2:f['requires']=['bell']
   groups['bell-after-return' if c>=2 else p].append(f);allframes.append(f)
 height=statistics.median([f['rect'][3] for f in groups['response']])
 for f in allframes:f.update(referenceHeightPx=height,logicalHeight=32)
 result['actors']['chiyo']={'referenceHeightPx':height,'logicalHeight':32,'referenceHeightSource':'median whole-height of four seated response poses; matches kit chiyo sit, not stand','actions':groups}

file='seated-actions.png'
if (root/file).exists():
 im=sheet(file,2,4)
 for r,actor in enumerate(['eda','burt']):
  key='basket-adjust' if actor=='eda' else 'bird-inspect'
  frames=[frame(im,file,r,c,key+'-'+str(c),'right',2,4) for c in range(4)]
  height=frames[0]['rect'][3]
  for f in frames:f.update(referenceHeightPx=height,logicalHeight=logical[actor],seated=True)
  result['actors'][actor]={'referenceHeightPx':height,'logicalHeight':logical[actor],'referenceHeightSource':'first seated rest pose; fixed across all gestures','actions':{key:frames}}

file='living-actions-final.png'
if (root/file).exists():
 im=sheet(file,3,4)
 for r,actor in enumerate(['nell','colin','may']):
  actual=['down','left','right','down'] if actor=='nell' else ['down','down','down','right']
  frames=[frame(im,file,r,c,'response-'+str(c),actual[c],3,4) for c in range(4)]
  height=frames[0]['rect'][3]
  for f in frames:
   f['poseDirection']=f.pop('direction') # A gesture sequence may itself contain a deliberate turn.
   f.update(referenceHeightPx=height,logicalHeight=logical[actor])
  result['actors'][actor].setdefault('actions',{})['response']=frames
 result['status']='complete'

(root/'actions.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print('Measured actors:',','.join(result['actors']))
