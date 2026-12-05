const assert=require('node:assert/strict');
(async()=>{
 const {chooseSilentAimDirection}=await import('../app/site/local/aim-selection.mjs');
 const origin={x:0,y:0,z:0},crosshair={x:0,y:0,z:-1},player={team:'ALLY'};
 const candidates=[
  {id:'far-angle',alive:true,visible:true,team:'ENEMY',point:{x:5,y:0,z:-10}},
  {id:'near-crosshair',alive:true,visible:true,team:'ENEMY',point:{x:1,y:0,z:-10}},
  {id:'ally',alive:true,visible:true,team:'ALLY',point:{x:0,y:0,z:-2}},
  {id:'hidden',alive:true,visible:false,team:'ENEMY',point:{x:0,y:0,z:-1}},
 ];
 const selected=chooseSilentAimDirection(origin,crosshair,candidates,player,a=>a.point,p=>p.x===1||p.x===5);
 assert(selected,'a visible enemy is selected even with no FOV bound');
 assert(Math.abs(selected.x/selected.z+0.1)<1e-10,'selects the enemy with the smallest angular distance from the crosshair');
 assert(selected.z<0,'result is a direction vector toward the target');
 const blocked=chooseSilentAimDirection(origin,crosshair,candidates,player,a=>a.point,p=>p.x===5);
 assert(Math.abs(blocked.x/blocked.z+0.5)<1e-10,'wall-blocked targets are skipped in favor of the nearest visible enemy');
 assert.equal(chooseSilentAimDirection(origin,crosshair,candidates,player,a=>a.point,()=>false),null,'no visible target leaves the original shot direction unchanged');
 console.log('Silent aim selection tests passed (infinite FOV, nearest crosshair target, LOS).');
})().catch(error=>{console.error(error);process.exitCode=1});
