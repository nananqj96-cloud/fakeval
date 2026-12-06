import {
  AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Mesh,
  NormalBlending, ShaderMaterial,
} from '/studio/vendor/three.module.js';

const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
function hullOf(points) {
  const sorted = points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (items) => {
    const hull = [];
    for (const point of items) {
      while (hull.length > 1 && cross(hull.at(-2), hull.at(-1), point) <= .001) hull.pop();
      hull.push(point);
    }
    return hull;
  };
  return [...half(sorted).slice(0, -1), ...half(sorted.slice().reverse()).slice(0, -1)];
}

// Original Reaver-inspired recreation: slowly breathing violet-black edge smoke
// and transient slash ribbons. These effects are not extracted Riot assets.
export function createReaverKarambitVfx(manifest, gun) {
  if (manifest.skin?.id !== 'reaver-karambit') return null;
  const position = gun.geometry.getAttribute('position');
  const hull = hullOf(Array.from({ length: position.count }, (_, i) =>
    [position.getX(i), position.getZ(i)]));
  if (hull.length < 3) return null;
  const center = hull.reduce((sum, point) => [sum[0] + point[0] / hull.length, sum[1] + point[1] / hull.length], [0, 0]);
  const time = { value: 0 }, activity = { value: 0 };
  const materialRestores = [];
  for (const [index, material] of (Array.isArray(gun.material) ? gun.material : [gun.material]).entries()) {
    if (!material || index === 4) continue;
    const beforeCompile = material.onBeforeCompile;
    const beforeKey = material.customProgramCacheKey;
    material.onBeforeCompile = (shader) => {
      beforeCompile?.call(material, shader);
      shader.uniforms.reaverRuneTime = time;
      shader.uniforms.reaverRuneActivity = activity;
      shader.vertexShader = `varying vec3 vReaverLocalPosition;\n${shader.vertexShader}`;
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nvReaverLocalPosition=transformed;');
      shader.fragmentShader = `varying vec3 vReaverLocalPosition;uniform float reaverRuneTime;uniform float reaverRuneActivity;\n${shader.fragmentShader}`;
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        float runeT=fract(vReaverLocalPosition.z*.235);
        float runeBeat=1.0-smoothstep(.035,.085,abs(runeT-.5));
        float runeSpine=1.0-smoothstep(.12,.24,abs(vReaverLocalPosition.x-sin(vReaverLocalPosition.z*1.15)*.68));
        float runeBranch=1.0-smoothstep(.055,.10,abs(abs(vReaverLocalPosition.x)-(.28+abs(sin(vReaverLocalPosition.z*1.15))*.5)));
        float reaverGlyph=runeBeat*max(runeSpine,runeBranch)*smoothstep(2.0,5.0,vReaverLocalPosition.z);
        float runePulse=.45+.55*(.5+.5*sin(reaverRuneTime*2.2+vReaverLocalPosition.z*1.8));
        diffuseColor.rgb+=vec3(.34,.018,.075)*reaverGlyph*runePulse*(.7+.9*reaverRuneActivity);`);
    };
    material.customProgramCacheKey = () => `reaver-karambit-runes-v1:${index}`;
    material.needsUpdate = true;
    materialRestores.push({ material, beforeCompile, beforeKey });
  }
  const shells = [];
  const shellSpecs = [
    { spread: 2.2, opacity: .26, color: [0.13, 0.018, 0.055] },
    { spread: 1.0, opacity: .38, color: [0.31, 0.025, 0.11] },
  ];

  for (let layer = 0; layer < shellSpecs.length; layer++) {
    const spec = shellSpecs[layer], vertices = new Float32Array(hull.length * 8 * 3);
    const uv = new Float32Array(hull.length * 8 * 2), indices = [];
    const geometry = new BufferGeometry();
    const material = new ShaderMaterial({
      uniforms: { reaverTime: time, reaverActivity: activity, reaverColor: { value: spec.color }, reaverOpacity: { value: spec.opacity } },
      transparent: true, depthWrite: false, depthTest: true, side: DoubleSide,
      blending: NormalBlending, toneMapped: false,
      vertexShader: 'varying vec2 vReaverUv;void main(){vReaverUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: `uniform float reaverTime;uniform float reaverActivity;uniform vec3 reaverColor;uniform float reaverOpacity;varying vec2 vReaverUv;
        void main(){float n=sin(vReaverUv.y*18.0+reaverTime*1.7+sin(vReaverUv.y*7.0-reaverTime)*1.4);
        float wisps=smoothstep(-.2,.8,n)*(.55+.45*sin(vReaverUv.y*39.0-reaverTime*2.4));
        float fade=smoothstep(0.0,.12,vReaverUv.x)*(1.0-smoothstep(.78,1.0,vReaverUv.x));
        float pulse=.76+.24*sin(reaverTime*2.1+vReaverUv.y*8.0);
        float alpha=fade*reaverOpacity*(.3+.7*wisps)*pulse*(1.0+.8*reaverActivity);
        gl_FragColor=vec4(mix(reaverColor*.45,reaverColor*(1.0+.9*wisps),wisps),alpha);}`,
    });
    for (let i = 0; i < hull.length; i++) {
      const j = (i + 1) % hull.length, v = i / hull.length, nextV = (i + 1) / hull.length;
      const base = i * 8;
      // 4 vertices on each face; the shell stays just outside the supplied mesh.
      for (const [side, start] of [[-.42, 0], [.42, 4]]) {
        uv.set([0, v, 1, v, 0, nextV, 1, nextV], (base + start) * 2);
        if (start === 0) indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
        else indices.push(base + 4, base + 5, base + 6, base + 5, base + 7, base + 6);
        // Seed unanimated geometry at the exact contour before the first frame.
        const a = hull[i], b = hull[j];
        for (const [k, point, outer] of [[0, a, 0], [1, a, 1], [2, b, 0], [3, b, 1]]) {
          const dx = point[0] - center[0], dz = point[1] - center[1], len = Math.hypot(dx, dz) || 1;
          const amount = outer ? spec.spread : .12;
          vertices.set([point[0] + dx / len * amount, side, point[1] + dz / len * amount], (base + start + k) * 3);
        }
      }
    }
    geometry.setAttribute('position', new BufferAttribute(vertices, 3));
    geometry.setAttribute('uv', new BufferAttribute(uv, 2));
    geometry.setIndex(indices);
    const mesh = new Mesh(geometry, material);
    mesh.name = `reaver-karambit:smoke-${layer}`;
    mesh.frustumCulled = false;
    gun.add(mesh);
    shells.push({ geometry, material, mesh, vertices, spec, layer });
  }

  const segments = 36, slashPositions = new Float32Array((segments + 1) * 2 * 3);
  const slashUvs = new Float32Array((segments + 1) * 2 * 2), slashIndices = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments; slashUvs.set([t, 0, t, 1], i * 4);
    if (i < segments) { const p = i * 2; slashIndices.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); }
  }
  const slashGeometry = new BufferGeometry();
  slashGeometry.setAttribute('position', new BufferAttribute(slashPositions, 3));
  slashGeometry.setAttribute('uv', new BufferAttribute(slashUvs, 2));
  slashGeometry.setIndex(slashIndices);
  const slashMaterial = new ShaderMaterial({
    uniforms: { reaverTime: time, reaverActivity: activity },
    transparent: true, depthWrite: false, depthTest: true, side: DoubleSide,
    blending: AdditiveBlending, toneMapped: false,
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: `varying vec2 vUv;uniform float reaverActivity;uniform float reaverTime;
      void main(){float edge=pow(max(0.0,sin(3.14159265*vUv.x)),.65);float width=pow(abs(vUv.y-.5)*2.0,1.8);
      float alpha=edge*(1.0-width)*(.24+.58*reaverActivity);float flicker=.82+.18*sin(reaverTime*18.0+vUv.x*42.0);
      gl_FragColor=vec4(.72*flicker,.055*flicker,.19*flicker,alpha);}`,
  });
  const slash = new Mesh(slashGeometry, slashMaterial);
  slash.name = 'reaver-karambit:slash-trail'; slash.frustumCulled = false; slash.visible = false; gun.add(slash);

  let disposed = false;
  return {
    update(state, holding) {
      if (disposed) return;
      const seconds = Number.isFinite(state?.seconds) ? state.seconds : 0;
      time.value = seconds;
      let intensity = 0, slashAge = Infinity, slashDuration = 0, slashSeed = 0;
      if (holding) {
        const equipAge = seconds - state.equipAt;
        if (state.equipAt != null && equipAge >= 0 && equipAge < 1.25) intensity = Math.sin(Math.PI * equipAge / 1.25) * .55;
        const events = state.melee || [];
        for (let i = events.length - 1; i >= 0; i--) {
          const event = events[i], age = seconds - event.at, duration = event.inspect ? 2.8 : event.heavy ? .72 : .58;
          if (age >= 0 && age < duration) {
            intensity = Math.max(intensity, Math.sin(Math.PI * age / duration) * (event.inspect ? .42 : 1));
            if (!event.inspect && age < slashAge) { slashAge = age; slashDuration = duration; slashSeed = event.combo || 0; }
          }
        }
      }
      activity.value = intensity;
      for (const shell of shells) {
        const { geometry, vertices, spec, layer } = shell;
        for (let i = 0; i < hull.length; i++) {
          const j = (i + 1) % hull.length, a = hull[i], b = hull[j];
          const phase = Math.sin(seconds * 2.2 + i * 1.73 + layer * 1.2) * .34 + Math.sin(seconds * 3.1 - i * 1.11) * .18;
          for (const [side, start] of [[-.42, 0], [.42, 4]]) {
            for (const [k, point, outer] of [[0, a, 0], [1, a, 1], [2, b, 0], [3, b, 1]]) {
              const dx = point[0] - center[0], dz = point[1] - center[1], len = Math.hypot(dx, dz) || 1;
              const wobble = Math.sin(seconds * 2.8 + i * 2.1 + layer) * .14;
              const amount = outer ? spec.spread + phase * (1 + intensity * .6) : .12;
              const at = (i * 8 + start + k) * 3;
              vertices[at] = point[0] + dx / len * (amount + wobble);
              vertices[at + 1] = side;
              vertices[at + 2] = point[1] + dz / len * (amount + wobble);
            }
          }
        }
        geometry.attributes.position.needsUpdate = true;
        geometry.computeBoundingSphere();
        shell.mesh.visible = holding;
      }
      slash.visible = holding && slashAge < slashDuration;
      if (slash.visible) {
        const progress = Math.max(0, Math.min(1, slashAge / slashDuration));
        const radius = 6.8 + progress * 2, start = -1.95 + (slashSeed % 2) * .2 + progress * .28, sweep = 2.15 * (1 - progress * .2);
        for (let i = 0; i <= segments; i++) {
          const t = i / segments, angle = start + sweep * t, r = radius + Math.sin(t * Math.PI) * .28;
          const cx = center[0] + Math.cos(angle) * r, cz = center[1] + Math.sin(angle) * r;
          const width = .06 + Math.sin(Math.PI * t) * (.62 * (1 - progress * .45));
          slashPositions.set([cx - Math.sin(angle) * width, -.24, cz + Math.cos(angle) * width,
            cx + Math.sin(angle) * width, .24, cz - Math.cos(angle) * width], i * 6);
        }
        slashGeometry.attributes.position.needsUpdate = true;
        slashGeometry.computeBoundingSphere();
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const { mesh, geometry, material } of shells) { mesh.removeFromParent(); geometry.dispose(); material.dispose(); }
      for (const { material, beforeCompile, beforeKey } of materialRestores) { material.onBeforeCompile = beforeCompile; material.customProgramCacheKey = beforeKey; material.needsUpdate = true; }
      slash.removeFromParent(); slashGeometry.dispose(); slashMaterial.dispose();
    },
  };
}
