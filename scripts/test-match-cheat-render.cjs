const assert=require('node:assert/strict');

(async()=>{
  const {applyMatchCheatVisuals}=await import('../app/site/local/match-cheat-render.mjs');
  const makeMaterial=()=>({wireframe:false,userData:{},emissive:{set(value){this.value=value;}},clone(){return makeMaterial();}});
  const localRoot={name:'character',userData:{isLocalPlayer:true},rotation:{y:.25}};
  const localMesh={name:'body-mesh',isMesh:true,userData:{},parent:localRoot,material:makeMaterial()};
  const armsMesh={name:'viewmodel-arms',isMesh:true,userData:{isViewModel:true},rotation:{y:0},material:makeMaterial()};
  const scene={traverse(fn){fn(localRoot);fn(localMesh);fn(armsMesh);}};
  const camera={position:{z:0,clone(){return{z:this.z};},copy(other){this.z=other.z;}},translateZ(value){this.position.z+=value;},updateMatrixWorld(){}};
  let cfg={thirdPerson:true,spinbot:true,wireframe:true};
  const stage={scene,camera};
  const restore=applyMatchCheatVisuals(stage,{id:'player'},()=>cfg,()=>1000);
  assert.equal(camera.position.z,4.5,'third-person camera is moved back only for this render');
  assert(localRoot.rotation.y>.25,'spinbot rotates the tagged local character root');
  assert.equal(localMesh.material.wireframe,true,'local model receives wireframe material');
  assert.equal(armsMesh.material.wireframe,true,'viewmodel receives wireframe material');
  const shader={uniforms:{},fragmentShader:'#include <common>\n#include <color_fragment>'};
  localMesh.material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader,/uGhostyyTime/,'galaxy shader is installed on the actual worker-side material');
  restore();assert.equal(camera.position.z,0,'third-person camera offset is restored after rendering');
  cfg={thirdPerson:false,spinbot:false,wireframe:false};
  applyMatchCheatVisuals(stage,{id:'player'},()=>cfg,()=>2000);
  assert.equal(localRoot.rotation.y,.25,'spinbot restores original model yaw when disabled');
  assert.equal(localMesh.material.wireframe,false,'original material returns when wireframe is disabled');
  assert.equal(armsMesh.material.wireframe,false,'viewmodel material returns when wireframe is disabled');
  console.log('Worker model-render tests passed (third person, model spin, galaxy wireframe restore).');
})().catch(error=>{console.error(error);process.exitCode=1});
