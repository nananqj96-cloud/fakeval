// Local practice-simulation target selection shared by the worker shot hook and tests.
// No FOV cap is applied: choose the visible enemy closest to the current crosshair ray.
const finiteVector=value=>value&&[value.x,value.y,value.z].every(Number.isFinite);

export function chooseSilentAimDirection(origin,crosshair,actors,player,pointFor,canSee){
 if(!finiteVector(origin)||!finiteVector(crosshair)||!Array.isArray(actors)||typeof pointFor!=='function'||typeof canSee!=='function')return null;
 const crossLength=Math.hypot(crosshair.x,crosshair.y,crosshair.z);
 if(!(crossLength>1e-8))return null;
 const forward={x:crosshair.x/crossLength,y:crosshair.y/crossLength,z:crosshair.z/crossLength};
 let best=null;
 for(const actor of actors){
  if(!actor||actor.alive===false||actor.visible!==true||actor.isPlayer===true)continue;
  if(actor.team==='ALLY'||(player?.team!=null&&actor.team===player.team))continue;
  let point;
  try{point=pointFor(actor)}catch{continue;}
  if(!finiteVector(point))continue;
  try{if(canSee(point)!==true)continue;}catch{continue;}
  const x=point.x-origin.x,y=point.y-origin.y,z=point.z-origin.z,distance=Math.hypot(x,y,z);
  if(!(distance>1e-6))continue;
  const dot=(x*forward.x+y*forward.y+z*forward.z)/distance;
  const angularError=1-Math.max(-1,Math.min(1,dot));
  if(best&& (angularError>best.angularError+1e-12 || (Math.abs(angularError-best.angularError)<=1e-12&&distance>=best.distance)))continue;
  best={actor,point,distance,angularError,direction:{x:x/distance,y:y/distance,z:z/distance}};
 }
 return best?.direction??null;
}
