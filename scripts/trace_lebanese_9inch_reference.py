from PIL import Image,ImageFilter,ImageDraw
import numpy as np,json
from pathlib import Path
from collections import deque
R=Path('.');O=R/'artifacts/model-review/lebanese-9inch-correction';source=Image.open(R/'artifacts/product-library-v2/references/lebanese-block-9.png').convert('RGB');quad=[(395,44),(340,1025),(910,1040),(850,47)];dest=[(0,0),(0,800),(450,800),(450,0)];A=[];b=[]
for (u,v),(x,y) in zip(dest,quad):A.extend([[u,v,1,0,0,0,-x*u,-x*v],[0,0,0,u,v,1,-y*u,-y*v]]);b.extend([x,y])
coeff=np.linalg.solve(np.array(A,float),np.array(b,float));im=source.transform((450,800),Image.Transform.PERSPECTIVE,coeff,Image.Resampling.BICUBIC);im.save(O/'reference-top-rectified.png');gray=im.convert('L').filter(ImageFilter.GaussianBlur(1.2));mask=gray.point(lambda v:255 if v<170 else 0).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3));a=np.asarray(mask)>0;seen=np.zeros(a.shape,bool);comps=[]
for yy,xx in zip(*np.where(a)):
 if seen[yy,xx]:continue
 q=deque([(int(yy),int(xx))]);seen[yy,xx]=True;pts=[]
 while q:
  y,x=q.popleft();pts.append((x,y))
  for ny,nx in [(y-1,x),(y+1,x),(y,x-1),(y,x+1)]:
   if 0<=ny<a.shape[0] and 0<=nx<a.shape[1] and a[ny,nx] and not seen[ny,nx]:seen[ny,nx]=True;q.append((ny,nx))
 if len(pts)>700:comps.append(pts)
print([(len(p),[min(x for x,y in p),min(y for x,y in p),max(x for x,y in p),max(y for x,y in p)]) for p in comps])
assert len(comps)==13,len(comps)
draw=ImageDraw.Draw(im);profiles=[]
for pts in comps:
 # Convex hull removes surface-pore outliers and pixel-level indentations from the mouth outline.
 points=sorted(set(pts))
 def cross(o,a,b):return (a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0])
 lower=[]
 for p in points:
  while len(lower)>=2 and cross(lower[-2],lower[-1],p)<=0:lower.pop()
  lower.append(p)
 upper=[]
 for p in reversed(points):
  while len(upper)>=2 and cross(upper[-2],upper[-1],p)<=0:upper.pop()
  upper.append(p)
 poly=lower[:-1]+upper[:-1]
 # Corner cutting smooths pixel quantisation while retaining the traced taper.
 smooth=[]
 for i,p in enumerate(poly):
  v=poly[(i+1)%len(poly)];smooth +=[(.75*p[0]+.25*v[0],.75*p[1]+.25*v[1]),(.25*p[0]+.75*v[0],.25*p[1]+.75*v[1])]
 draw.line(smooth+[smooth[0]],fill='#ee3344',width=2)
 physical=[[(.5-y/800)*400,(.5-x/450)*225] for x,y in smooth];profiles.append({'outline_mm_XY':physical,'centre_mm_XY':[sum(p[0] for p in physical)/len(physical),sum(p[1] for p in physical)/len(physical)],'pixels':len(pts)})
im.save(O/'traced-opening-outlines.png');(O/'traced-profiles.json').write_text(json.dumps({'threshold':170,'rectification_quad_px_UL_LL_LR_UR':[395,44,340,1025,910,1040,850,47],'profiles':profiles},indent=2),encoding='utf-8')
