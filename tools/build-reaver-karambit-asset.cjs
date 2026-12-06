const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const assets = path.join(root, 'app/site/aim-viewmodel');
const reaverJsonPath = path.join(assets, 'reaver-karambit.json');
const reaverBinPath = path.join(assets, 'reaver-karambit.bin');
const sourceJsonPath = path.join(assets, 'reaver-karambit-sherwin-source.json');
const sourceBinPath = path.join(assets, 'reaver-karambit-sherwin-source.bin');
const champJson = JSON.parse(fs.readFileSync(path.join(assets, 'champions-2021-karambit.json'), 'utf8'));
const champBin = fs.readFileSync(path.join(assets, 'champions-2021-karambit.bin'));
let reaverJson, reaverBin;
if (fs.existsSync(sourceJsonPath) && fs.existsSync(sourceBinPath)) {
  reaverJson = JSON.parse(fs.readFileSync(sourceJsonPath, 'utf8'));
  reaverBin = fs.readFileSync(sourceBinPath);
} else {
  reaverJson = JSON.parse(fs.readFileSync(reaverJsonPath, 'utf8'));
  reaverBin = fs.readFileSync(reaverBinPath);
  fs.writeFileSync(sourceJsonPath, JSON.stringify(reaverJson));
  fs.writeFileSync(sourceBinPath, reaverBin);
}
const [oldMeshStart, oldMeshLength] = reaverJson.offsets['gun.mesh'];
const [newMeshStart, newMeshLength] = champJson.offsets['gun.mesh'];
assert.equal(oldMeshStart, 0);
assert.equal(newMeshStart, 0);
const mesh = champBin.subarray(newMeshStart, newMeshStart + newMeshLength);
const rebuiltBin = Buffer.concat([mesh, reaverBin.subarray(oldMeshStart + oldMeshLength)]);
const offsetDelta = newMeshLength - oldMeshLength;
const rebuiltJson = JSON.parse(JSON.stringify(reaverJson));
for (const key of ['verts', 'tris', 'groups', 'skeleton']) rebuiltJson.gun[key] = champJson.gun[key];
rebuiltJson.gun.texture = 'reaver-karambit-finish.png';
rebuiltJson.skinMaterials = [{
  name: 'Reaver dark steel and crimson inlay',
  baseColorTexture: true,
  normalTexture: true,
  baseColorFactor: [1, 1, 1, 1],
  roughness: 0.38,
  metalness: 0.78,
  emissiveFactor: [0, 0, 0],
  alphaMode: 'OPAQUE',
  doubleSided: true,
  envMapIntensity: 0.9,
  materialMaps: {
    map: 'reaver-karambit-finish.png',
    normalMap: 'champions-2021-karambit-normal.png',
    roughnessMap: 'reaver-karambit-roughness.png',
    metalnessMap: 'reaver-karambit-metallic.png',
  },
  normalScale: 1,
  normalScaleY: 1,
}];
rebuiltJson.skin.modelProvenance = 'The supplied Sherwin community mesh did not render as a usable karambit; runtime silhouette uses the existing Champions 2021 Karambit mesh, with a Reaver-style finish. Sherwin source files are retained alongside the runtime assets.';
rebuiltJson.skin.textureProvenance = 'Reaver-style recolor of the bundled Champions 2021 Karambit texture; normal and surface-detail maps are reused from the same mesh.';
rebuiltJson.offsets['gun.mesh'] = [0, newMeshLength];
for (const [key, [offset, length]] of Object.entries(reaverJson.offsets)) {
  if (key !== 'gun.mesh' && offset >= oldMeshStart + oldMeshLength) rebuiltJson.offsets[key] = [offset + offsetDelta, length];
}
assert.equal(rebuiltBin.length, reaverBin.length + offsetDelta);
const armsOffset = rebuiltJson.offsets['arms.mesh'][0];
assert(armsOffset + rebuiltJson.offsets['arms.mesh'][1] <= rebuiltBin.length);
fs.writeFileSync(reaverBinPath, rebuiltBin);
fs.writeFileSync(reaverJsonPath, JSON.stringify(rebuiltJson));
console.log(`Built Reaver finish using the ${rebuiltJson.gun.verts}-vertex Champions karambit mesh; preserved ${rebuiltJson.skin.creator}'s source files and attribution.`);
