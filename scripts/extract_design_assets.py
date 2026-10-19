from pathlib import Path
import json,zipfile,subprocess,urllib.request,re,shutil
R=Path.cwd();D=json.loads((R/'.codex-qa/implementation-reference-document.json').read_text(encoding='utf-8'));z=zipfile.ZipFile(R/'.codex-qa/implementation-reference.figcraft');h=D['imageIndex'][0]['hash'];raw=z.read('images/'+h);ext='png' if raw[:4]==b'\x89PNG' else 'jpg';(R/'public/images'/('factory-photo.'+ext)).write_bytes(raw);print('FACTORY',ext)
for i in D['nodes']['282']['children']:
 n=D['nodes'][str(i)];print('LIGHT_HEADER',i,n['name'],n.get('children'))
lightlogo=next(D['nodes'][str(i)] for i in D['nodes']['282']['children'] if D['nodes'][str(i)].get('component')==205)['children'][0]
commands=[{'command':'file.export','params':{'ids':[i],'format':'svg','path':str(R/'public/images'/name)}} for i,name in [(33,'norstar-logo-dark.svg'),(lightlogo,'norstar-logo-light.svg')]]
p=R/'.codex-qa/extract-brand.json';p.write_text(json.dumps(commands),encoding='utf-8');subprocess.run([r'C:\Program Files\FigCraft\figcraft-cli.exe','run',str(p),'--in',str(R/'.codex-qa/implementation-reference.figcraft')],capture_output=True,check=True)
# Use the design's font families, served locally after the one-time font download.
cssurl='https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600&family=Inter:wght@400;500;600&family=IBM+Plex+Mono:wght@400&display=swap'
req=urllib.request.Request(cssurl,headers={'User-Agent':'Mozilla/5.0'});css=urllib.request.urlopen(req).read().decode();faces=css.split('@font-face')
for fam,key in [('Manrope','manrope'),('Inter','inter'),('IBM Plex Mono','ibm-plex-mono')]:
 weight='600' if fam=='Manrope' else '400'
 face=next((s for s in reversed(faces) if "font-family: '"+fam+"'" in s and 'font-weight: '+weight in s),None);url=re.search(r'url\(([^)]+)\)',face).group(1);data=urllib.request.urlopen(url).read();ext='woff2' if data[:4]==b'wOF2' else 'ttf';(R/'public/fonts'/(key+'.'+ext)).write_bytes(data);print('FONT',fam,ext,len(data))
(R/'artifacts/font-source.css').write_text(css,encoding='utf-8')
