"""Bake approved V2 working models into mesh-only GLBs in staging. Never modifies source blends."""
import bpy,bmesh,json,math,hashlib,time,struct,os
from pathlib import Path
R=Path(__file__).resolve().parent.parent;O=R/'artifacts/product-library-v2';W=O/'web-models';B=O/'web-bakes';W.mkdir(exist_ok=True);B.mkdir(exist_ok=True);specs=json.loads((O/'manifest.json').read_text());report=[]
def write_json(path,value):
 tmp=path.with_suffix(path.suffix+'.tmp')
 with tmp.open('w',encoding='utf-8') as handle:
  json.dump(value,handle,indent=2);handle.flush();os.fsync(handle.fileno())
 tmp.replace(path)
for spec in specs:
 started=time.monotonic();slug=spec['id'];source=O/spec['blend'];source_hash=hashlib.sha256(source.read_bytes()).hexdigest();marker=W/(slug+'.json');target=W/(slug+'.glb')
 if marker.exists() and target.exists():
  try:row=json.loads(marker.read_text());valid=hashlib.sha256(target.read_bytes()).hexdigest()==row.get('glb_sha256')
  except (ValueError,OSError):row={};valid=False
  if valid and row.get('working_blend_sha256')==source_hash:report.append(row);print('REUSED WEB '+slug,flush=True);continue
 print('BAKING '+slug,flush=True);bpy.ops.wm.open_mainfile(filepath=str(source));scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=8;scene.render.threads_mode='FIXED';scene.render.threads=8;obj=bpy.data.objects[slug];bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj
 dims=list(obj.dimensions)
 for mod in list(obj.modifiers):bpy.ops.object.modifier_apply(modifier=mod.name)
 bm=bmesh.new();bm.from_mesh(obj.data);euler=len(bm.verts)-len(bm.edges)+len(bm.faces);assert all(e.is_manifold for e in bm.edges);bm.free();assert euler==2-2*spec['openings']
 # Export cavity occlusion separately from albedo for the reference-corrected Lebanese model.
 if spec.get('cavity_occlusion'):
  for source_mat in obj.data.materials:
   nt=source_mat.node_tree;pbr=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED');linked=pbr.inputs['Base Color'].links[0].from_node
   if linked.type=='MIX_RGB' and linked.inputs[1].is_linked:nt.links.new(linked.inputs[1].links[0].from_socket,pbr.inputs['Base Color'])
 # Freeze the physical-scale source texture coordinates before adding a distinct bake atlas.
 physical=obj.data.uv_layers.active.name
 for mat in obj.data.materials:
  nt=mat.node_tree;uv=nt.nodes.new('ShaderNodeUVMap');uv.uv_map=physical
  for n in list(nt.nodes):
   if n.type=='TEX_IMAGE':nt.links.new(uv.outputs['UV'],n.inputs['Vector'])
 atlas=obj.data.uv_layers.new(name='Web bake atlas');obj.data.uv_layers.active=atlas;atlas.active_render=True
 bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=math.radians(66),island_margin=.02);bpy.ops.object.mode_set(mode='OBJECT')
 tri=obj.modifiers.new('Web triangulation','TRIANGULATE');bpy.ops.object.modifier_apply(modifier=tri.name)
 baked={}
 passes=[('basecolor','DIFFUSE'),('normal','NORMAL'),('roughness','ROUGHNESS')]+([('occlusion','AO')] if spec.get('cavity_occlusion') else [])
 for kind,btype in passes:
  im=bpy.data.images.new(slug+'-v2-'+kind,width=1024,height=1024,alpha=False);im.colorspace_settings.name='sRGB' if kind=='basecolor' else 'Non-Color';targets=[]
  for mat in obj.data.materials:
   n=mat.node_tree.nodes.new('ShaderNodeTexImage');n.image=im;mat.node_tree.nodes.active=n;targets.append((mat,n))
  scene.render.bake.margin=16;scene.render.bake.use_clear=True;scene.render.bake.use_selected_to_active=False;scene.render.bake.use_pass_direct=False;scene.render.bake.use_pass_indirect=False;scene.render.bake.use_pass_color=True;scene.render.bake.normal_space='TANGENT'
  bpy.ops.object.bake(type=btype);im.filepath_raw=str(B/(slug+'-'+kind+'.png'));im.file_format='PNG';im.save();im.pack();baked[kind]=im
  for mat,n in targets:mat.node_tree.nodes.remove(n)
 mat=bpy.data.materials.new(slug+' / Approved V2 web PBR');mat.use_nodes=True;nt=mat.node_tree;nt.nodes.clear();out=nt.nodes.new('ShaderNodeOutputMaterial');p=nt.nodes.new('ShaderNodeBsdfPrincipled');p.inputs['Metallic'].default_value=0;p.inputs['Specular IOR Level'].default_value=.22;nt.links.new(p.outputs['BSDF'],out.inputs['Surface'])
 for kind,slot in [('basecolor','Base Color'),('roughness','Roughness')]:
  t=nt.nodes.new('ShaderNodeTexImage');t.image=baked[kind];nt.links.new(t.outputs['Color'],p.inputs[slot])
 t=nt.nodes.new('ShaderNodeTexImage');t.image=baked['normal'];nm=nt.nodes.new('ShaderNodeNormalMap');nt.links.new(t.outputs['Color'],nm.inputs['Color']);nt.links.new(nm.outputs['Normal'],p.inputs['Normal'])
 if spec.get('cavity_occlusion'):
  ao_texture=nt.nodes.new('ShaderNodeTexImage');ao_texture.image=baked['occlusion'];group=bpy.data.node_groups.new('glTF Material Output','ShaderNodeTree');group.interface.new_socket(name='Occlusion',in_out='INPUT',socket_type='NodeSocketFloat');g=nt.nodes.new('ShaderNodeGroup');g.node_tree=group;nt.links.new(ao_texture.outputs['Color'],g.inputs['Occlusion'])
 obj.data.materials.clear();obj.data.materials.append(mat)
 for face in obj.data.polygons:face.material_index=0
 obj['library_version']=2;obj['material_recipe']='docs/product-library-v2.json';obj['dimensions_mm_LWH']=spec['dimensions_mm_LWH'];obj['opening_count']=spec['openings'];obj['geometry_status']=spec.get('reference_status','Source geometry preserved; bevel at most 0.6 mm. Shape details remain visual approximations.')
 bpy.context.view_layer.update();assert all(abs(a-b)<1e-6 for a,b in zip(dims,obj.dimensions))
 bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',use_selection=True,export_animations=False,export_cameras=False,export_lights=False,export_yup=True,export_apply=True,export_texcoords=True,export_normals=True,export_tangents=True,export_materials='EXPORT',export_image_format='AUTO',export_extras=True)
 with target.open('rb+') as handle:handle.flush();os.fsync(handle.fileno())
 raw=target.read_bytes();length=struct.unpack_from('<I',raw,12)[0];g=json.loads(raw[20:20+length]);assert len(g['meshes'])==1 and len(g.get('images',[]))==3 and not g.get('animations') and not g.get('cameras')
 for prim in g['meshes'][0]['primitives']:
  assert 'TANGENT' in prim['attributes'];m=g['materials'][prim['material']];assert m['normalTexture'] and m['pbrMetallicRoughness']['baseColorTexture'] and m['pbrMetallicRoughness']['metallicRoughnessTexture']
 if spec.get('cavity_occlusion'):assert g['materials'][0].get('occlusionTexture'),'Missing packed cavity occlusion'
 row={'id':slug,'name':spec['name'],'mm':spec['dimensions_mm_LWH'],'openings':spec['openings'],'source_dimensions_m':dims,'euler':euler,'vertices':len(obj.data.vertices),'triangles':len(obj.data.polygons),'texture_size':1024,'baked':['basecolor','tangent-normal','roughness']+(['occlusion (packed ORM)'] if spec.get('cavity_occlusion') else []),'embedded_maps':3,'material_version':2,'roughness':'baked image-derived estimate','mesh_only':True,'animations':0,'glb_bytes':len(raw),'working_blend_sha256':source_hash,'glb_sha256':hashlib.sha256(raw).hexdigest(),'seconds':round(time.monotonic()-started,2)};assert hashlib.sha256(source.read_bytes()).hexdigest()==source_hash
 write_json(marker,row);report.append(row);write_json(W/'export-manifest.json',report);print('WEB COMPLETE '+slug+' '+str(row['seconds'])+'s',flush=True)
write_json(W/'export-manifest.json',report);print('ALL TEN V2 GLBS STAGED',flush=True)
