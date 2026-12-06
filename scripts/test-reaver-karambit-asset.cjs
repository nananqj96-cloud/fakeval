const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const assetDir = path.join(root, 'app/site/aim-viewmodel');
const manifest = JSON.parse(fs.readFileSync(path.join(assetDir, 'reaver-karambit.json'), 'utf8'));
const binary = fs.readFileSync(path.join(assetDir, 'reaver-karambit.bin'));
const [meshOffset, meshLength] = manifest.offsets['gun.mesh'];
assert.equal(meshOffset, 0);
assert.equal(meshLength, manifest.gun.verts * 40 + manifest.gun.tris * 6);
assert(manifest.gun.verts >= 3000, 'Reaver runtime should use the full karambit mesh, not the malformed source silhouette');
assert.equal(manifest.gun.groups.length, 1);
assert.equal(manifest.skinMaterials.length, 1);
for (const [key, [offset, length]] of Object.entries(manifest.offsets)) {
  assert(offset >= 0 && length >= 0 && offset + length <= binary.length, `${key} points beyond the Reaver asset binary`);
}
for (const filename of Object.values(manifest.skinMaterials[0].materialMaps)) {
  assert(fs.existsSync(path.join(assetDir, filename)), `Missing Reaver material map: ${filename}`);
}
assert(fs.existsSync(path.join(assetDir, 'reaver-karambit-sherwin-source.bin')), 'Sherwin source mesh must remain preserved');
assert(manifest.skin.modelProvenance.includes('Champions 2021 Karambit mesh'));
assert.equal(manifest.anims.armsFire.frames, 116, 'Existing Karambit attack animation should be preserved');
console.log(`Reaver Karambit asset validated: ${manifest.gun.verts} verts / ${manifest.gun.tris} tris.`);
