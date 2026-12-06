const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const routes = ['next/js', '_assets/r20261021-1/next/js'];
const edits = {
  'DXHU7cEs.js': [
    [
      "if(H==='knife'&&(window.__aimMeleeSkin||localStorage.getItem('es-melee-skin'))==='blackmarket-butterfly')H='blackmarket-butterfly';try{const [I,J]=await Promise['all']([E(''+X+H+'.equip.json'),F(''+X+H+'.equip.bin')]);",
      "if(H==='knife'&&(window.__aimMeleeSkin||localStorage.getItem('es-melee-skin'))==='blackmarket-butterfly')H='blackmarket-butterfly';if(H==='knife'&&(window.__aimMeleeSkin||localStorage.getItem('es-melee-skin'))==='reaver-karambit')H='champions-2021-karambit';try{const [I,J]=await Promise['all']([E(''+X+H+'.equip.json'),F(''+X+H+'.equip.bin')]);"
    ],
    [
      "__aimStem==='champions-2021-karambit'?'champions-2021-karambit.motions':",
      "__aimStem==='champions-2021-karambit'||__aimStem==='reaver-karambit'?'champions-2021-karambit.motions':"
    ],
    [
      "I.startsWith('champions-2021-karambit-'))&&(O.anisotropy=16)",
      "I.startsWith('champions-2021-karambit-')||I.startsWith('reaver-karambit-'))&&(O.anisotropy=16)"
    ],
    [
      "const __aimKarambitMvp=H==='knife'&&(window.__aimMeleeSkin||localStorage.getItem('es-melee-skin'))==='champions-2021-karambit-mvp';if(H==='sheriff'",
      "const __aimKarambitMvp=H==='knife'&&(window.__aimMeleeSkin||localStorage.getItem('es-melee-skin'))==='champions-2021-karambit-mvp';if(H==='knife'&&(window.__aimMeleeSkin||localStorage.getItem('es-melee-skin'))==='reaver-karambit')H='reaver-karambit';if(H==='sheriff'"
    ],
    [
      'const __aimChampionsBladeVfx=__aimCreateChampionsBladeVfx(J,af);',
      'const __aimChampionsBladeVfx=__aimCreateChampionsBladeVfx(J,af);const __aimReaverKarambitVfx=__aimCreateReaverKarambitVfx(J,af);'
    ],
    [
      "__aimChampionsBladeVfx?.update(bz,ah.visible&&aW===0),sigilOutline?.update",
      "__aimChampionsBladeVfx?.update(bz,ah.visible&&aW===0),__aimReaverKarambitVfx?.update(bz,ah.visible&&aW===0),sigilOutline?.update"
    ],
    [
      "__aimChampionsBladeVfx?.dispose();__aimKarambitAura?.dispose();",
      "__aimChampionsBladeVfx?.dispose();__aimReaverKarambitVfx?.dispose();__aimKarambitAura?.dispose();"
    ],
  ],
  'OkAdunfX.js': [[
    '["silkleaf-fan","damascus-karambit","champions-2021-karambit-mvp"].includes(window.__aimMeleeSkin)',
    '["silkleaf-fan","damascus-karambit","champions-2021-karambit-mvp","reaver-karambit"].includes(window.__aimMeleeSkin)'
  ]]
};

for (const [name, replacements] of Object.entries(edits)) {
  const copies = routes.map(route => {
    const file = path.join(root, 'app/site', route, name);
    const original = fs.readFileSync(file, 'utf8');
    let updated = original;
    for (const [before, after] of replacements) {
      if (updated.includes(after)) continue;
      assert.equal(updated.split(before).length, 2, `Unexpected hook in ${file}: ${before.slice(0, 90)}`);
      updated = updated.replace(before, after);
    }
    if (name === 'DXHU7cEs.js') {
      const importLine = "import {createReaverKarambitVfx as __aimCreateReaverKarambitVfx} from '/aim-viewmodel/reaver-karambit-vfx.mjs';\n";
      if (!updated.includes(importLine)) updated = importLine + updated;
    }
    return { file, updated };
  });
  assert.equal(copies[0].updated, copies[1].updated, `${name} runtime copies diverged`);
  for (const { file, updated } of copies) fs.writeFileSync(file, updated);
}
console.log('Patched Reaver Karambit selection, Champions 2021 animation reuse, and Reaver VFX hooks.');
