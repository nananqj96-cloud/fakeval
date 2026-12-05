// Map game snapshots into the compact, serializable cheat payload. Aim/trigger eligibility
// fails closed unless both the simulation marks the actor active and its own sight test passes.
const finiteOrNull=value=>value!=null&&Number.isFinite(Number(value))?Number(value):null;
const vector=value=>value?{x:Number(value.x)||0,y:Number(value.y)||0,z:Number(value.z)||0}:null;

export function mapCheatActors(actors,canSeeTarget){
 if(!Array.isArray(actors))return [];
 return actors.filter(actor=>actor&&actor.alive!==false&&actor.position).map(actor=>{
  const position=vector(actor.position),offset=vector(actor.offset)??{x:0,y:0,z:0};
  const rawHeight=finiteOrNull(actor.height),height=rawHeight!=null&&rawHeight>=.5&&rawHeight<=3.5?rawHeight:1.8;
  const rawHead=finiteOrNull(actor.headHeight),headHeight=rawHead!=null&&rawHead>=.5&&rawHead<=height?rawHead:height*.92;
  let visible=false;
  if(actor.visible===true&&typeof canSeeTarget==='function'){
   try{visible=canSeeTarget({x:position.x+offset.x,y:position.y+offset.y+headHeight,z:position.z+offset.z})===true}catch{}
  }
  return{id:actor.id??actor.actorId??actor.templateId,templateId:actor.templateId,team:actor.team??actor.teamId,alive:actor.alive!==false,visible,isPlayer:actor.isPlayer===true,position,offset,health:finiteOrNull(actor.health),maxHealth:finiteOrNull(actor.maxHealth),height:rawHeight,headHeight:rawHead,yaw:finiteOrNull(actor.yaw??actor.rotation?.y)};
 });
}
