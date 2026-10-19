from PIL import Image, ImageFilter, ImageOps
import numpy as np,json,hashlib
from pathlib import Path
out=Path('artifacts/model-review/hollow-6inch-v1');src=Path(r'C:/Users/bbamz/Downloads/norstar-code-only/assets/products/hollow-block-6.png');im=Image.open(src).convert('RGB')
# Visible side and long top rail only; never project the whole lit object onto geometry.
patches={'side':((640,690),(640,974),(1110,617),(1110,333)), 'top':((770,450),(805,481),(1130,219),(1095,202))}
report={'reference':str(src),'referenceSHA256':hashlib.sha256(src.read_bytes()).hexdigest(),'patches':{},'status':'Material study; estimated relief and roughness, not recovered physical maps'}
for name,quad in patches.items():
 w,h=(768,512) if name=='side' else (768,96)
 patch=im.transform((w,h),Image.Transform.QUAD,tuple(v for pt in quad for v in pt),Image.Resampling.BICUBIC)
 patch.save(out/f'{name}-reference-patch.png')
 a=np.asarray(patch).astype(float)/255;low=np.asarray(patch.filter(ImageFilter.GaussianBlur(24))).astype(float)/255
 # Remove broad illumination; keep aggregate colour and local contrast. No generative fill.
 neutral=np.clip(a/np.maximum(low,.08)*np.array([.68,.665,.63]),0,1)
 base=Image.fromarray((neutral*255).astype('uint8'))
 # Symmetric tiling yields matching boundaries without invented surface pixels.
 tile=Image.new('RGB',(w*2,h*2));tile.paste(base,(0,0));tile.paste(ImageOps.mirror(base),(w,0));tile.paste(ImageOps.flip(base),(0,h));tile.paste(ImageOps.flip(ImageOps.mirror(base)),(w,h));tile.save(out/f'{name}-basecolor.png')
 # Luminance is a starting estimate for bump, not measured depth.
 gray=tile.convert('L');arr=np.asarray(gray).astype(float)/255;rough=np.clip(.88+(1-arr)*.08,0,1)
 gray.save(out/f'{name}-height-estimate.png');Image.fromarray((rough*255).astype('uint8')).save(out/f'{name}-roughness-estimate.png')
 report['patches'][name]={'quad_UL_LL_LR_UR':quad,'rectifiedSize':[w,h],'tileSize':list(tile.size)}
(out/'texture-provenance.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print('Extracted and illumination-normalised side/top texture patches.')
