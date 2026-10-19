import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { Matrix4, Vector3, Quaternion, Box3 } from 'three';
const manifest=JSON.parse(await readFile('public/models/export-manifest.json','utf8'));
assert.equal(manifest.length,10);const report=[];
for(const v of manifest){
 const raw=await readFile(`public/models/${v.id}.glb`);const g=JSON.parse(raw.subarray(20,20+raw.readUInt32LE(12)).toString('utf8'));const bounds=new Box3();
 function visit(id,parent=new Matrix4()){
  const n=g.nodes[id];const local=n.matrix?new Matrix4().fromArray(n.matrix):new Matrix4().compose(new Vector3(...(n.translation??[0,0,0])),new Quaternion(...(n.rotation??[0,0,0,1])),new Vector3(...(n.scale??[1,1,1])));const world=parent.clone().multiply(local);
  if(n.mesh!==undefined)for(const p of g.meshes[n.mesh].primitives){const a=g.accessors[p.attributes.POSITION];assert.ok(a.min&&a.max);bounds.union(new Box3(new Vector3(...a.min),new Vector3(...a.max)).applyMatrix4(world));}
  for(const child of n.children??[])visit(child,world);
 }
 for(const id of g.scenes[g.scene??0].nodes)visit(id);
 const size=bounds.getSize(new Vector3()).multiplyScalar(1000).toArray();const expected=[v.mm[0],v.mm[2],v.mm[1]];size.forEach((value,i)=>assert.ok(Math.abs(value-expected[i])<.02,`${v.id}: GLB metre scale/axis mismatch ${size} expected ${expected}`));
 assert.equal(g.images.length,3);assert.equal(g.meshes.length,1);assert.equal(g.animations?.length??0,0);const p=g.meshes[0].primitives[0];const m=g.materials[p.material];assert.ok(m.normalTexture&&m.pbrMetallicRoughness.baseColorTexture&&m.pbrMetallicRoughness.metallicRoughnessTexture);
 report.push({id:v.id,glbDimensionsMmXYZ:size,expectedYUp:expected,maps:3,meshOnly:true});
}
await writeFile('artifacts/verification/product-library-v2-glb.json',JSON.stringify(report,null,2));console.log('All ten GLBs match actual physical dimensions and +Y-up axes, with embedded colour/normal/roughness maps.');
