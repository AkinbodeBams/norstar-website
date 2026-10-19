"""Correct only the 9-inch Lebanese visible profiles from the supplied PNG. Preserve originals."""
import bpy,bmesh,json,math,hashlib
from pathlib import Path
R=Path(__file__).resolve().parent.parent;C=json.loads((R/'docs/product-library-v2.json').read_text());S=next(p for p in C['products'] if p['id']=='lebanese-9inch');G=S['geometry_recipe'];O=R/'artifacts/model-review/lebanese-9inch-correction';src=R/S['original_source_blend'];before=hashlib.sha256(src.read_bytes()).hexdigest();bpy.ops.wm.open_mainfile(filepath=str(src));scene=bpy.context.scene;scene.frame_set(1);old=next(o for o in scene.objects if o.type=='MESH' and o.parent);parent=old.parent;material=old.data.materials[0];bpy.data.objects.remove(old,do_unlink=True)
def prism(name,L,W,H,r,x=0,y=0,angle=0,z0=-.01):
 pts=[];a=math.radians(angle)
 for cx,cy,start in [(L/2-r,W/2-r,0),(-L/2+r,W/2-r,90),(-L/2+r,-W/2+r,180),(L/2-r,-W/2+r,270)]:
  for i in range(9):
   t=math.radians(start+90*i/8);px=cx+r*math.cos(t);py=cy+r*math.sin(t);pts.append((x+px*math.cos(a)-py*math.sin(a),y+px*math.sin(a)+py*math.cos(a)))
 n=len(pts);verts=[(px,py,z) for z in [z0,H] for px,py in pts];faces=[tuple(reversed(range(n))),tuple(range(n,n*2))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)];mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update();ob=bpy.data.objects.new(name,mesh);scene.collection.objects.link(ob);return ob
L,W,H=[n/1000 for n in S['dimensions_mm_LWH']];block=prism('9-inch Lebanese block',L,W,H,G['outer_plan_corner_radius_mm']/1000,z0=0)
def cut(c):
 bpy.context.view_layer.objects.active=block;m=block.modifiers.new('Reference core profile','BOOLEAN');m.operation='DIFFERENCE';m.solver='EXACT';m.object=c;bpy.ops.object.modifier_apply(modifier=m.name);bpy.data.objects.remove(c,do_unlink=True)
centres=[]
profiles=json.loads((R/G['profiles_file']).read_text())['profiles'];assert len(profiles)==13
for k,profile in enumerate(profiles):
 pts=[(x/1000,y/1000) for x,y in profile['outline_mm_XY']]
 area=sum(pts[i][0]*pts[(i+1)%len(pts)][1]-pts[(i+1)%len(pts)][0]*pts[i][1] for i in range(len(pts)))
 if area<0:pts.reverse()
 n=len(pts);verts=[(x,y,z) for z in [-.01,H+.01] for x,y in pts];faces=[tuple(reversed(range(n))),tuple(range(n,n*2))]+[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)];mesh=bpy.data.meshes.new('Reference traced core');mesh.from_pydata(verts,[],faces);mesh.update();c=bpy.data.objects.new('Reference core '+str(k+1),mesh);scene.collection.objects.link(c);cut(c);centres.append(tuple(v/1000 for v in profile['centre_mm_XY']))
for sign in [-1,1]:
 bpy.ops.mesh.primitive_cube_add(size=1,location=(sign*L/2,0,H/2));c=bpy.context.object;c.dimensions=(.012,.018,H+.02);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);cut(c)
block.parent=parent;block.data.materials.append(material)
for face in block.data.polygons:face.use_smooth=False
bevel=block.modifiers.new('Fine concrete edge bevel','BEVEL');bevel.width=.0006;bevel.segments=3;bevel.limit_method='ANGLE';block['product_id']=S['id'];block['geometry_revision']=4;block['opening_count']=13;block['dimensions_mm_LWH']=S['dimensions_mm_LWH'];block['reference_status']=S['reference_status']
bpy.context.view_layer.update();assert all(abs(a*1000-b)<.01 for a,b in zip(block.dimensions,S['dimensions_mm_LWH']))
bm=bmesh.new();bm.from_mesh(block.data);assert all(e.is_manifold for e in bm.edges);euler=len(bm.verts)-len(bm.edges)+len(bm.faces);assert euler==-24;bm.free()
# Check all 13 actual bores with rays from above to below.
mesh=block.evaluated_get(bpy.context.evaluated_depsgraph_get())
for x,y in centres:
 hit,_,_,_=mesh.ray_cast((x,y,H+.01),(0,0,-1));assert not hit,(x,y,'blocked bore')
path=R/S['source_blend'];path.parent.mkdir(parents=True,exist_ok=True);bpy.ops.wm.save_as_mainfile(filepath=str(path));assert hashlib.sha256(src.read_bytes()).hexdigest()==before
(O/'geometry-check.json').write_text(json.dumps({'product':S['id'],'revision':4,'dimensions_mm_LWH':S['dimensions_mm_LWH'],'through_openings':len(centres),'manifold':True,'euler':euler,'original_preserved_sha256':before,'recipe':G},indent=2),encoding='utf-8');print('CORRECTED SOURCE / 13 through-cores / manifold / dimensions retained',flush=True)
