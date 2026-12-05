// Runs beside the game renderer in the simulation worker (not in the Electron page).
// This is the render-side half of the locally saved Ghostyy visual settings.
const flag = (value) => value === true;
const meshOriginals = new WeakMap();
const spinOriginals = new WeakMap();
const activeMeshes = new Set();
const activeSpinObjects = new Set();

function materialWithGalaxy(source) {
  const material = source?.clone?.();
  if (!material) return source;
  material.wireframe = true;
  material.toneMapped = false;
  material.emissive?.set?.('#4820bc');
  material.emissiveIntensity = 1.1;
  const originalCompile = material.onBeforeCompile;
  material.onBeforeCompile = function (shader, renderer) {
    originalCompile?.call(this, shader, renderer);
    shader.uniforms.uGhostyyTime = { value: 0 };
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      '#include <common>\nuniform float uGhostyyTime;'
    ).replace(
      '#include <color_fragment>',
      '#include <color_fragment>\nvec2 ghostUV=gl_FragCoord.xy*0.012;float nebula=0.5+0.5*sin(ghostUV.x*2.1+sin(ghostUV.y*1.7+uGhostyyTime)*2.0+uGhostyyTime*0.4);vec3 galaxy=mix(vec3(0.16,0.025,0.48),vec3(0.015,0.82,0.92),nebula);float stars=pow(max(0.0,sin(ghostUV.x*19.0+sin(ghostUV.y*13.0))),18.0);diffuseColor.rgb=mix(diffuseColor.rgb,galaxy,0.82)+stars*0.5;'
    );
    material.userData ??= {};
    material.userData.ghostyyShader = shader;
  };
  const priorKey = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => `${priorKey?.() ?? ''}|ghostyy-galaxy-wire-v1`;
  material.needsUpdate = true;
  return material;
}

function ancestors(object) {
  const nodes=[];
  for(let node=object,depth=0;node&&depth<8;node=node.parent,depth++)nodes.push(node);
  return nodes;
}
function findLocalRoot(object,player) {
  for(const node of ancestors(object)){
    const data=node.userData??{},name=String(node.name??'').toLowerCase();
    if(data.isLocalPlayer===true||data.localPlayer===true||data.isSelf===true||data.isPlayer===true||
      data.playerId!=null&&String(data.playerId)===String(player?.id)||data.actorId!=null&&String(data.actorId)===String(player?.id)||
      /^(local|self|player|character)(?:$|[ _-])/.test(name))return node;
  }
  return null;
}
function findViewModelRoot(object) {
  return ancestors(object).find(node=>node.userData?.isViewModel===true||/(view.?model|first.?person|arms|hands|weapon|gun)/i.test(String(node.name??'')))??null;
}

function restoreMesh(object) {
  const original = meshOriginals.get(object);
  if (!original) return;
  object.material = original.material;
  object.onBeforeRender = original.onBeforeRender;
  meshOriginals.delete(object);
}

export function applyMatchCheatVisuals(stage, player, readSettings = () => ({}), clock = () => performance.now()) {
  let cfg = {};
  try { cfg = readSettings() ?? {}; } catch {}
  const camera = stage?.camera;
  const savedPosition = flag(cfg.thirdPerson) && camera?.position?.clone ? camera.position.clone() : null;
  if (savedPosition && typeof camera.translateZ === 'function') {
    camera.translateZ(4.5);
    camera.updateMatrixWorld?.(true);
  }

  const scene = stage?.scene;
  if (scene?.traverse) {
    const selected = new Set();
    scene.traverse((object) => {
      if(!object)return;
      const localRoot=findLocalRoot(object,player),viewModelRoot=findViewModelRoot(object);
      const spinRoot=localRoot??viewModelRoot;
      if(flag(cfg.spinbot)&&spinRoot===object&&object.rotation){
        if(!spinOriginals.has(object))spinOriginals.set(object,Number(object.rotation.y)||0);
        object.rotation.y=spinOriginals.get(object)+clock()/1000*5.5;activeSpinObjects.add(object);
      }else if(!flag(cfg.spinbot)&&spinOriginals.has(object)){
        object.rotation.y=spinOriginals.get(object);spinOriginals.delete(object);activeSpinObjects.delete(object);
      }
      if(!object.isMesh)return;
      const characterModel=!!localRoot||!!viewModelRoot;

      if (flag(cfg.wireframe) && characterModel && object.material) {
        selected.add(object);
        if (!meshOriginals.has(object)) {
          const original = { material: object.material, onBeforeRender: object.onBeforeRender };
          meshOriginals.set(object, original);
          const cloneOne = (material) => materialWithGalaxy(material);
          object.material = Array.isArray(object.material) ? object.material.map(cloneOne) : cloneOne(object.material);
          object.onBeforeRender = function (_renderer, _scene, _camera, _geometry, material) {
            const shader = material?.userData?.ghostyyShader;
            if (shader) shader.uniforms.uGhostyyTime.value = clock() / 1000;
          };
        }
      }
    });
    for (const object of activeMeshes) {
      if (!selected.has(object)) {
        restoreMesh(object);
        activeMeshes.delete(object);
      }
    }
    for (const object of selected) activeMeshes.add(object);
  }

  return () => {
    if (savedPosition && camera?.position) {
      camera.position.copy(savedPosition);
      camera.updateMatrixWorld?.(true);
    }
  };
}

export function resetMatchCheatVisuals() {
  for (const object of activeMeshes) restoreMesh(object);
  activeMeshes.clear();
  for (const object of activeSpinObjects) {
    const yaw = spinOriginals.get(object);
    if (object.rotation && yaw !== undefined) object.rotation.y = yaw;
    spinOriginals.delete(object);
  }
  activeSpinObjects.clear();
}
