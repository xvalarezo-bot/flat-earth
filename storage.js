(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./sim.js'):root.FlatSim);if(typeof module==='object'&&module.exports)module.exports=api;else root.FlatSave=api;})(globalThis,function(S){
 'use strict';
 const MAX_YEARS=1000000000;
 function createClock(now){return {lastWall:now,debt:0,speed:1,paused:false};}
 function accrue(clock,now){
  if(!Number.isFinite(now)||now<0)return;
  const elapsed=Math.max(0,now-clock.lastWall);clock.lastWall=Math.max(now,clock.lastWall);
  if(!clock.paused){
   clock.debt=Math.min(MAX_YEARS,clock.debt+elapsed/1000*clock.speed);
   // Ten 100 ms frames must complete the same year as one 1000 ms frame.
   // Snap only sub-nanoyear floating-point residue at whole-year boundaries.
   const whole=Math.round(clock.debt);if(Math.abs(clock.debt-whole)<1e-9)clock.debt=whole;
  }
 }
 function drain(world,clock,maxYears=12){
  if(!Number.isInteger(maxYears)||maxYears<1||maxYears>1000)throw Error('Invalid chunk size');
  if(clock.paused)return 0;
  const count=Math.min(Math.floor(clock.debt),maxYears,MAX_YEARS-world.year);
  for(let i=0;i<count;i++)S.step(world);
  clock.debt-=count;
  if(world.year>=MAX_YEARS){clock.paused=true;clock.debt=0;}
  return count;
 }
 function encode(world,clock){return JSON.stringify({format:'flat-earth-local',version:1,world,clock});}
 function decode(text){
  if(typeof text!=='string'||text.length>5000000)throw Error('Save is too large (5 MB maximum).');
  let x;try{x=JSON.parse(text,(key,value)=>{if(['__proto__','prototype','constructor'].includes(key))throw Error('Unsafe key');return value;});}catch{throw Error('This is not valid JSON.');}
  const fail=()=>{throw Error('Invalid or incompatible Flat Earth save.');};
  const num=(v,min=0,max=1e12,integer=false)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max||(integer&&!Number.isSafeInteger(v)))fail();};
  const str=(v,max=240)=>{if(typeof v!=='string'||v.length>max||/[<>\x00-\x1f]/.test(v))fail();};
  const arr=(v,n)=>{if(!Array.isArray(v)||(n!==undefined&&v.length!==n))fail();};
  const obj=v=>{if(!v||typeof v!=='object'||Array.isArray(v))fail();};
  obj(x);if(x.format!=='flat-earth-local'||x.version!==1)fail();
  const w=x.world,c=x.clock;obj(w);obj(c);
  if(![1,2].includes(w.version))fail();const legacy=w.version===1,animals=legacy?['hare','deer','wolf','bear']:S.ANIMALS;const species=['human',...animals];num(w.seed,0,4294967295,true);num(w.rng,0,4294967295,true);num(w.year,0,MAX_YEARS,true);
  num(c.lastWall,0,8640000000000000);num(c.debt,0,MAX_YEARS);if(![1,5,20,100].includes(c.speed)||typeof c.paused!=='boolean')fail();
  arr(w.regions,37);const template=S.createWorld(w.seed);
  const counts=(a,n)=>{arr(a,n);for(const v of a)num(v,0,1e9,true);};
  w.regions.forEach((r,i)=>{
   obj(r);const t=template.regions[i];
   for(const k of ['id','q','v','biome','name','tribe'])if(r[k]!==t[k])fail();
   arr(r.neighbors,t.neighbors.length);if(r.neighbors.some((v,i)=>v!==t.neighbors[i]))fail();
   counts(r.people,101);obj(r.animals);if(Object.keys(r.animals).length!==animals.length)fail();
   for(const k of animals)counts(r.animals[k],S.SPECIES[k].life+1);
   for(const k of ['fertility','spring'])num(r[k],0,2);
   for(const k of ['food','water'])num(r[k],0,1000000);
   for(const k of ['vegetation','disease','fire','foodRatio','waterRatio'])num(r[k],0,1);
   for(const k of ['shelters','tools','births','arrivals','departures'])num(r[k],0,1e10,true);
   // Optional v1 additions: old saves retain their exact stored state.
   if(r.migrationArrivals!==undefined)num(r.migrationArrivals,0,r.arrivals,true);
   if(r.migrationDepartures!==undefined)num(r.migrationDepartures,0,r.departures,true);
   if(!legacy){
    for(const [key,total,ordinary] of [['dragonArrivals','arrivals','migrationArrivals'],['dragonDepartures','departures','migrationDepartures']]){
     if(r[key]!==undefined)num(r[key],0,r[total]-(r[ordinary]||0),true);
    }
    if(r.animalLosses!==undefined||r.animalBirths!==undefined){
     obj(r.animalLosses);obj(r.animalBirths);
     if(Object.keys(r.animalLosses).length!==animals.length||Object.keys(r.animalBirths).length!==animals.length)fail();
     for(const key of animals){
      num(r.animalBirths[key],0,1e11,true);obj(r.animalLosses[key]);
      for(const [cause,n] of Object.entries(r.animalLosses[key])){if(!['ecology','age','dragon'].includes(cause))fail();num(n,0,1e11,true);}
     }
    }
   }else if(['dragonArrivals','dragonDepartures','animalLosses','animalBirths'].some(k=>Object.hasOwn(r,k)))fail();
   num(r.mages,0,S.sum(r.people),true);obj(r.knowledge);
   if(Object.keys(r.knowledge).length!==5)fail();for(const k of S.SKILLS)num(r.knowledge[k],0,1);
   arr(r.discovered);if(r.discovered.length>5||r.discovered.some(k=>!S.SKILLS.includes(k)))fail();
   if(!['forage','learn','guard'].includes(r.priority))fail();
   obj(r.losses);for(const [k,v] of Object.entries(r.losses)){if(!['hunger','thirst','disease','exposure','fire','predation','age','conflict',...(!legacy?['dragon']:[])].includes(k))fail();num(v,0,1e11,true);}
   const weather=a=>{obj(a);num(a.rain,0,1.6);num(a.temperature,-50,60);if(typeof a.thunder!=='boolean'||typeof a.lightning!=='boolean')fail();};
   weather(r.weather);arr(r.seasons);if(r.seasons.length!==(w.year===0?0:4))fail();r.seasons.forEach((v,i)=>{weather(v);if(v.name!==S.SEASONS[i])fail();});
  });
  obj(w.extinct);const totals=S.totals(w);
  for(const [k,v] of Object.entries(w.extinct)){if(!species.includes(k)||totals[k]!==0)fail();num(v,1,w.year,true);}
  arr(w.events);if(w.events.length>120)fail();
  for(const e of w.events){obj(e);num(e.year,0,w.year,true);str(e.kind,30);str(e.text,500);if(e.region!==null)num(e.region,0,36,true);if(e.species!==null&&!species.includes(e.species))fail();}
  num(w.historyStride,1,MAX_YEARS,true);arr(w.history);if(!w.history.length||w.history.length>300)fail();
  let previous=-1;for(const h of w.history){obj(h);num(h.year,0,w.year,true);if(h.year<=previous)fail();previous=h.year;for(const k of [...species,'mages'])num(h[k],0,1e12,true);num(h.extinctions,0,species.length,true);}
  if(w.history[0].year!==0||w.history.at(-1).year!==w.year)fail();
  if(legacy){
   if(['dragons','additionsYear'].some(k=>Object.hasOwn(w,k)))fail();
   S.upgradeLegacy(w);
  }else{
   num(w.additionsYear,0,w.year,true);arr(w.dragons);
   for(const key of ['cow','horse']){
    if(w.history.some(h=>h.year<w.additionsYear&&h[key]!==0))fail();
    if(w.extinct[key]!==undefined&&w.extinct[key]<w.additionsYear)fail();
   }
   const expected=S.livingDragons(w);if(w.dragons.length!==expected.length)fail();
   for(let i=0;i<expected.length;i++){
    const d=w.dragons[i],e=expected[i];obj(d);
    if(d.id!==e.id||d.born!==e.born||d.nextWake!==e.nextWake)fail();
    num(d.region,0,36,true);
    if(d.lastAttack===null){if(w.additionsYear<d.nextWake-100)fail();}
    else{num(d.lastAttack,d.born,w.year,true);if(d.lastAttack!==d.nextWake-100)fail();}
   }
  }
  return {world:w,clock:c};
 }
 return {MAX_YEARS,createClock,accrue,drain,encode,decode};
});
