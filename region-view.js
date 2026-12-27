/* Read-only visual samples. No simulation RNG, clock, state writes or agent lives. */
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./sim.js'):root.FlatSim);if(typeof module==='object'&&module.exports)module.exports=api;else root.FlatRegionView=api;})(globalThis,function(S){
 'use strict';
 function reaction(world,r){
  if(!S.sum(r.people))return 'No surviving tribe here. There can be no local awakening without living humans.';
  const nearby=r.neighbors.some(id=>world.regions[id].mages>0);
  if(!r.mages&&!nearby)return 'No living magic users here or next door. Rare awakenings need surviving humans.';
  const action=r.priority==='learn'?'Seek peaceful exchanges of neighboring magic lore; local carriers study faster.':r.priority==='guard'?'Avoid initiating magic raids; guarding strengthens defense and protects the tribe.':'Seek neighboring carriers through possible raids; captives change allegiance with their human cohorts.';
  return action+(r.mages?' Local carriers reduce dragon damage; training strengthens protection and reduces disease mortality.':' Lore alone does not create carriers.');
 }
 function sampleRegion(world,id){
  const r=world.regions[id],counts={human:S.sum(r.people)},representatives=[];
  for(const [key,ages]of Object.entries(r.animals))counts[key]=S.sum(ages);
  const humans=Math.min(12,counts.human);
  // Oversample rare carriers for visibility, but keep both subsets within census bounds.
  const magic=Math.max(Math.min(3,r.mages,humans),humans-(counts.human-r.mages));
  for(const [species,count]of Object.entries(counts)){
   const n=Math.min(species==='human'?12:8,count);
   for(let i=0;i<n;i++)representatives.push({id:species+'-'+i,species,mage:species==='human'&&i<magic,
    phase:(id*29+Object.keys(counts).indexOf(species)*137+i*83)%720,
    lane:140+((id*7+Object.keys(counts).indexOf(species)*67+i*41)%270),target:null});
  }
  const prey=representatives.filter(p=>p.species==='hare'||p.species==='deer');
  for(const p of representatives){
   const eligible=p.species==='human'?(r.knowledge.hunting>0&&!p.mage?prey.filter(q=>q.species==='deer'):[]):['wolf','bear'].includes(p.species)?prey:[];
   if(eligible.length)p.target=eligible[Number(p.id.split('-')[1])%eligible.length].id;
  }
  return {counts,carriers:r.mages,representatives,fire:r.fire,rain:r.weather.rain,lightning:r.weather.lightning,
   reaction:reaction(world,r),priority:r.priority};
 }
 function frame(model,seconds){
  const fleeing=new Set(model.representatives.map(p=>p.target).filter(Boolean));
  const route=(p,fast)=>({x:40+(p.phase+seconds*(fast?42:12))%720,y:p.lane+Math.sin(seconds*(fast?2:1)+p.phase)*9});
  return model.representatives.map(p=>{
   const target=model.representatives.find(q=>q.id===p.target);
   const activity=model.fire>.1?'fleeing':target?'hunting':fleeing.has(p.id)?'fleeing':p.mage?'studying':p.species==='human'?(model.priority==='guard'?'guarding':'foraging'):'roaming';
   const at=route(model.fire>.1?p:target||p,activity==='hunting'||activity==='fleeing');
   if(target&&model.fire<=.1){
    const offset=30+Number(p.id.split('-')[1])*4;
    at.x=40+((at.x-40+720-offset)%720);
    at.y+=p.species==='bear'?15:p.species==='human'?-15:0;
   }
   return {id:p.id,...at,activity};
  });
 }
 return {sampleRegion,frame};
});
