// Map game snapshots into the compact, serializable cheat payload. Aim/trigger eligibility
// fails closed unless both the simulation marks the actor active and its own sight test passes.
const finiteOrNull=value=>value!=null&&Number.isFinite(Number(value))?Number(value):null;
const vector=value=>value?{x:Number(value.x)||0,y:Number(value.y)||0,z:Number(value.z)||0}:null;

export function mapCheatActors(actors,canSeeTarget,view=null,headPointFor=null){
 if(!Array.isArray(actors))return [];
 return actors.filter(actor=>actor&&actor.alive!==false&&actor.position).map((actor,index)=>{
  const position=vector(actor.position),offset=vector(actor.offset)??{x:0,y:0,z:0};
  const rawScale=finiteOrNull(actor.scale),scale=rawScale!=null&&rawScale>=.25&&rawScale<=3?rawScale:1;
  const rawHeight=finiteOrNull(actor.height),baseHeight=rawHeight!=null&&rawHeight>=.5&&rawHeight<=3.5?rawHeight:1.8,height=baseHeight*scale;
  const rawHead=finiteOrNull(actor.headHeight),headHeight=(rawHead!=null&&rawHead>=.5&&rawHead<=baseHeight?rawHead:baseHeight*.92)*scale;
  let exactHead=null;
  if(actor.visible===true&&typeof headPointFor==='function')try{const point=headPointFor(actor);if(point&&[point.x,point.y,point.z].every(Number.isFinite))exactHead={x:point.x,y:point.y,z:point.z};}catch{}
  let visible=false;
  const head=exactHead??{x:position.x+offset.x,y:position.y+offset.y+headHeight,z:position.z+offset.z};
  const dx=head.x-(view?.eye?.x??0),dy=head.y-(view?.eye?.y??0),dz=head.z-(view?.eye?.z??0),distance=Math.hypot(dx,dy,dz)||1;
  const forward=view?.forward;
  const inFront=!forward||!Number.isFinite(forward.x+forward.y+forward.z)||(dx*forward.x+dy*forward.y+dz*forward.z)/distance>=0;
  if(actor.visible===true&&inFront&&typeof canSeeTarget==='function'){
   try{visible=canSeeTarget(head)===true}catch{}
  }
  return{id:actor.id??actor.actorId??(actor.templateId!=null?`${actor.templateId}:${index}`:`actor:${index}`),bornTick:finiteOrNull(actor.bornTick),templateId:actor.templateId,name:typeof actor.name==='string'?actor.name:typeof actor.templateId==='string'?actor.templateId:null,team:actor.team??actor.teamId,alive:actor.alive!==false,visible,isPlayer:actor.isPlayer===true,position,offset,headPosition:exactHead,health:finiteOrNull(actor.health),maxHealth:finiteOrNull(actor.maxHealth),height:rawHeight,headHeight:rawHead,scale,yaw:finiteOrNull(actor.yaw??actor.rotation?.y)};
 });
}
