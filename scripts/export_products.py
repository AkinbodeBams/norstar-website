"""Bake the supplied procedural Blender materials and export mesh-only glTF assets.
Run: blender --background --python scripts/export_products.py
Source masters are only read; export is metre scale, +Y up, with no animation.
"""
import bpy,bmesh,json,time,math,struct
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parent.parent
SOURCE=ROOT/'.codex-qa/product-assets/norstar-3d-products'
OUT=ROOT/'public/models';BAKES=ROOT/'artifacts/bakes';OUT.mkdir(exist_ok=True,parents=True);BAKES.mkdir(exist_ok=True,parents=True)
SPECS=json.loads((SOURCE/'validation.json').read_text(encoding='utf-8'))
report=[]
for spec in SPECS:
 started=time.monotonic();slug=spec['id'];print('START '+slug,flush=True)
 bpy.ops.wm.open_mainfile(filepath=str(SOURCE/'models'/(slug+'.blend')))
 scene=bpy.context.scene;scene.frame_set(1);scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=8;scene.render.threads_mode='FIXED';scene.render.threads=6
 meshes=[o for o in scene.objects if o.type=='MESH' and o.parent and o.parent.type=='EMPTY']
 assert len(meshes)==1,(slug,[o.name for o in meshes]);obj=meshes[0]
 bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj
 original_dims=list(obj.dimensions);world=obj.matrix_world.copy();obj.parent=None;obj.matrix_world=world;obj.animation_data_clear()
 for mod in list(obj.modifiers):bpy.ops.object.modifier_apply(modifier=mod.name)
 bm=bmesh.new();bm.from_mesh(obj.data);assert all(e.is_manifold for e in bm.edges),slug+' nonmanifold';euler=len(bm.verts)-len(bm.edges)+len(bm.faces);bm.free();assert euler==2-2*spec['holes'],(slug,'openings',euler)
 tri=obj.modifiers.new('Export triangulation','TRIANGULATE');bpy.ops.object.modifier_apply(modifier=tri.name)
 bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=math.radians(66),island_margin=.015);bpy.ops.object.mode_set(mode='OBJECT')
 mat=obj.data.materials[0];nt=mat.node_tree;bsdf=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED');roughness=float(bsdf.inputs['Roughness'].default_value)
 baked={}
 for kind,bake_type in [('basecolor','DIFFUSE'),('normal','NORMAL')]:
  image=bpy.data.images.new(slug+'-'+kind,width=1024,height=1024,alpha=False);image.colorspace_settings.name='sRGB' if kind=='basecolor' else 'Non-Color'
  node=nt.nodes.new('ShaderNodeTexImage');node.image=image;nt.nodes.active=node
  scene.render.bake.margin=16;scene.render.bake.use_clear=True;scene.render.bake.use_selected_to_active=False
  if kind=='basecolor':scene.render.bake.use_pass_direct=False;scene.render.bake.use_pass_indirect=False;scene.render.bake.use_pass_color=True
  else:scene.render.bake.normal_space='TANGENT'
  bpy.ops.object.bake(type=bake_type);image.filepath_raw=str(BAKES/(slug+'-'+kind+'.png'));image.file_format='PNG';image.save();baked[kind]=image;nt.nodes.remove(node)
 # Replace procedural nodes with browser-compatible PBR texture inputs after baking.
 nt.nodes.clear();out=nt.nodes.new('ShaderNodeOutputMaterial');pbr=nt.nodes.new('ShaderNodeBsdfPrincipled');pbr.inputs['Roughness'].default_value=roughness;pbr.inputs['Metallic'].default_value=0;pbr.inputs['Specular IOR Level'].default_value=.2;nt.links.new(pbr.outputs['BSDF'],out.inputs['Surface'])
 color=nt.nodes.new('ShaderNodeTexImage');color.image=baked['basecolor'];nt.links.new(color.outputs['Color'],pbr.inputs['Base Color'])
 normal=nt.nodes.new('ShaderNodeTexImage');normal.image=baked['normal'];nm=nt.nodes.new('ShaderNodeNormalMap');nt.links.new(normal.outputs['Color'],nm.inputs['Color']);nt.links.new(nm.outputs['Normal'],pbr.inputs['Normal'])
 obj.name=slug;obj['product_id']=slug;obj['dimensions_mm_LWH']=spec['mm'];obj['opening_count']=spec['holes'];obj['geometry_status']='Source geometry preserved; mould details and surface rendering require final review.'
 for im in baked.values():im.pack()
 bpy.context.view_layer.update();assert all(abs(a-b)<1e-6 for a,b in zip(obj.dimensions,original_dims))
 bpy.ops.export_scene.gltf(filepath=str(OUT/(slug+'.glb')),export_format='GLB',use_selection=True,export_animations=False,export_cameras=False,export_lights=False,export_yup=True,export_apply=True,export_texcoords=True,export_normals=True,export_tangents=True,export_materials='EXPORT',export_image_format='AUTO',export_extras=True)
 raw=(OUT/(slug+'.glb')).read_bytes();n=struct.unpack_from('<I',raw,12)[0];g=json.loads(raw[20:20+n]);assert not g.get('animations') and not g.get('cameras');assert len(g['meshes'])==1 and len(g.get('images',[]))==2
 row={'id':slug,'name':spec['name'],'mm':spec['mm'],'openings':spec['holes'],'source_dimensions_m':original_dims,'euler':euler,'vertices':len(obj.data.vertices),'triangles':sum(len(p.vertices)-2 for p in obj.data.polygons),'texture_size':1024,'baked':['basecolor','tangent-normal'],'roughness':roughness,'mesh_only':True,'animations':0,'glb_bytes':len(raw),'seconds':round(time.monotonic()-started,2)};report.append(row);(OUT/'export-manifest.json').write_text(json.dumps(report,indent=2),encoding='utf-8');print('EXPORTED '+slug+' '+str(row['seconds'])+'s',flush=True)
print('ALL_TEN_EXPORTED',flush=True)

