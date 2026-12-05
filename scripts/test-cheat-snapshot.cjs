const assert=require('node:assert/strict');

(async()=>{
 const {mapCheatActors}=await import('../app/site/local/cheat-snapshot.mjs');
 const source=[
  {id:'visible',alive:true,visible:true,team:'ENEMY',position:{x:1,y:2,z:3},offset:{x:.1,y:0,z:-.2}},
  {id:'blocked',alive:true,visible:true,position:{x:4,y:0,z:0}},
  {id:'unknown',alive:true,position:{x:0,y:0,z:0}},
  {id:'dead',alive:false,visible:true,position:{x:0,y:0,z:0}},
 ];
 const tested=[];
 const mapped=mapCheatActors(source,target=>{tested.push(target);return target.x<2;});
 assert.equal(mapped.length,3,'dead actors are excluded');
 assert.equal(mapped[0].visible,true,'simulation-confirmed line of sight stays eligible');
 assert.equal(mapped[1].visible,false,'a simulation sight test blocked by world geometry is ineligible');
 assert.equal(mapped[2].visible,false,'missing visibility evidence fails closed');
 assert.deepEqual(tested[0],{x:1.1,y:3.656,z:2.8},'missing dimensions use the same safe head-height fallback as ESP/aim');
 assert.equal(mapped[0].height,null,'missing height remains null rather than becoming NaN');
 assert.equal(mapped[0].headHeight,null,'missing head height remains null rather than becoming NaN');
 assert.equal(mapCheatActors(source,undefined).every(actor=>!actor.visible),true,'sight-test hook failure cannot enable aim/trigger');
 assert.equal(mapCheatActors(source,()=>{throw Error('stale simulation state')}).every(actor=>!actor.visible),true,'sight-test errors fail closed');
 const exactQueries=[];
 const exactMapped=mapCheatActors(source,target=>{exactQueries.push(target);return true;},null,actor=>actor.id==='visible'?{x:1.1,y:3.91,z:2.8}:null);
 assert.deepEqual(exactMapped[0].headPosition,{x:1.1,y:3.91,z:2.8},'the simulation-provided head hit point is preserved in the snapshot');
 assert.deepEqual(exactQueries[0],{x:1.1,y:3.91,z:2.8},'line-of-sight is checked against the exact simulation head point');
 assert.equal(exactMapped[1].headPosition,null,'actors without an exact simulation head point retain the safe fallback');
 let behindQueries=0;
 const rear=mapCheatActors([{id:'rear',alive:true,visible:true,position:{x:0,y:0,z:10}}],()=>{behindQueries++;return true;},{eye:{x:0,y:0,z:0},forward:{x:0,y:0,z:-1}});
 assert.equal(rear[0].visible,false,'actors behind the camera cannot be marked aim-eligible');
 assert.equal(behindQueries,0,'behind-camera actors avoid unnecessary visibility raycasts');
 console.log('Cheat snapshot mapping tests passed (finite dimensions and wall-aware visibility).');
})().catch(error=>{console.error(error);process.exitCode=1});
