/* Deterministic, deliberately approximate ecology. No wall clock or browser APIs. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FlatSim=api;})(globalThis,function(){
  'use strict';
  const SPECIES={human:{label:'Humans',color:'#f3c979'},hare:{label:'Hares',color:'#c1ce9f',life:8,mature:1,fertile:6,birth:.95},deer:{label:'Deer',color:'#73c8a5',life:20,mature:2,fertile:14,birth:.42},wolf:{label:'Wolves',color:'#9baee5',life:16,mature:2,fertile:11,birth:.38},bear:{label:'Bears',color:'#c391af',life:28,mature:4,fertile:20,birth:.23},cow:{label:'Cows',color:'#e1b697',life:25,mature:2,fertile:17,birth:.36},horse:{label:'Horses',color:'#d5a568',life:30,mature:3,fertile:22,birth:.28}};
  const ANIMALS=Object.keys(SPECIES).filter(k=>k!=='human');
  const SKILLS=['hunting','fire','shelter','tools','magic'];
  const SEASONS=['Spring','Summer','Autumn','Winter'];
  const BIOMES=[{name:'Meadow',fertility:1,spring:.95,color:'#527965'},{name:'Woodland',fertility:1.2,spring:.9,color:'#355d50'},{name:'Dry steppe',fertility:.65,spring:.55,color:'#8a7d54'},{name:'Highlands',fertility:.7,spring:.85,color:'#657a79'},{name:'Wetland',fertility:1.1,spring:1.3,color:'#436f73'}];
  const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
  const sum=a=>a.reduce((n,v)=>n+v,0);
  function random(s){s.rng=(s.rng+0x6D2B79F5)>>>0;let t=s.rng;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;}
  function rounded(s,n){const f=Math.floor(Math.max(0,n));return f+(random(s)<n-f?1:0);}
  function cohorts(total,length,spread){const a=Array(length).fill(0);for(let i=0;i<spread;i++)a[i]=Math.floor(total/spread)+(i<total%spread?1:0);return a;}
  function event(s,kind,text,region=null,species=null){s.events.push({year:s.year,kind,text,region,species});if(s.events.length>120)s.events.shift();}
  function totals(s){const t={...Object.fromEntries(Object.keys(SPECIES).map(k=>[k,0])),mages:0};for(const r of s.regions){t.human+=sum(r.people);t.mages+=r.mages;for(const k of Object.keys(r.animals))t[k]+=sum(r.animals[k]);}return t;}
  function createWorld(seed=20261226){
    seed=Number(seed)>>>0;
    const s={version:2,additionsYear:0,dragons:[],seed,rng:seed,year:0,regions:[],events:[],extinct:{},history:[],historyStride:1};
    const coords=[];for(let q=-3;q<=3;q++)for(let r=-3;r<=3;r++)if(Math.abs(q+r)<=3)coords.push([q,r]);
    const names=['Ash','Moss','Dawn','Reed','Star','Fern','Amber','Rain','Stone','Willow','Frost','Ember','Sage','Mist','River','Thorn','Bloom','Moon','Sun','Alder','Hollow','Cedar','Quiet','Silver','Birch','Ochre','Cloud','Wild','Jade','Blue','Bracken','Rose','Dusk','Copper','Haze','Pine','Last'];
    coords.forEach(([q,v],id)=>{
      const biome=Math.floor(random(s)*BIOMES.length),b=BIOMES[biome];
      s.regions.push({id,q,v,name:names[id]+' Reach',tribe:names[id]+' kin',biome,fertility:b.fertility,spring:b.spring,
        people:cohorts(Math.floor(1000000/37)+(id<1000000%37?1:0),101,56),
        animals:{hare:cohorts(18000+Math.floor(random(s)*10000),9,6),deer:cohorts(9000+Math.floor(random(s)*4000),21,12),wolf:cohorts(280+Math.floor(random(s)*160),17,10),bear:cohorts(110+Math.floor(random(s)*90),29,18)},
        food:35000*b.fertility,water:40000*b.spring,vegetation:.9,disease:.015,fire:0,knowledge:Object.fromEntries(SKILLS.map(k=>[k,0])),shelters:0,tools:0,mages:0,priority:'forage',neighbors:[],seasons:[],losses:{},births:0,arrivals:0,departures:0,discovered:[],weather:{rain:0,thunder:false,lightning:false,temperature:15},foodRatio:1,waterRatio:1});
    });
    for(const r of s.regions)addHerds(s,r);
    // Treat the original regional ecology as weights for one shared population budget.
    // Largest remainders use exact integer arithmetic; ties follow region/species order.
    const population=s.regions.flatMap(r=>[r.people,...Object.values(r.animals)])
      .map((ages,index)=>({ages,index,weight:sum(ages),spread:ages.filter(n=>n>0).length}));
    const weightTotal=sum(population.map(p=>p.weight)),budget=1000000;
    for(const p of population){p.count=Math.floor(p.weight*budget/weightTotal);p.remainder=p.weight*budget%weightTotal;}
    const remaining=budget-sum(population.map(p=>p.count));
    const ranked=[...population].sort((a,b)=>b.remainder-a.remainder||a.index-b.index);
    for(let i=0;i<remaining;i++)ranked[i].count++;
    for(const p of population)p.ages.splice(0,p.ages.length,...cohorts(p.count,p.ages.length,p.spread));
    for(const r of s.regions)r.neighbors=s.regions.filter(n=>Math.max(Math.abs(n.q-r.q),Math.abs(n.v-r.v),Math.abs(n.q+n.v-r.q-r.v))===1).map(n=>n.id);
    event(s,'arrival','One million lives awaken: humans, hares, deer, wolves, bears, cows and horses combined. Humans have no houses, tools or inherited knowledge.');
    record(s);return s;
  }
  // Independent seed mixing keeps old terrain and the saved main RNG untouched.
  function seedValue(seed,a,b){let n=(seed^Math.imul(a+1,0x9e3779b9)^Math.imul(b+1,0x85ebca6b))>>>0;n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);return (n^(n>>>16))>>>0;}
  function addHerds(s,r){
    r.animals.cow=cohorts(2400+seedValue(s.seed,r.id,1)%1200,26,16);
    r.animals.horse=cohorts(1600+seedValue(s.seed,r.id,2)%800,31,20);
  }
  function livingDragons(s){
    const dragons=[];
    for(let born=Math.max(1000,(Math.floor((s.year-10000)/1000)+1)*1000);born<=s.year;born+=1000){
      const lastWake=born+Math.floor((s.year-born)/100)*100;
      dragons.push({id:born/1000,born,region:seedValue(s.seed,born,lastWake)%37,lastAttack:null,nextWake:lastWake+100});
    }
    return dragons;
  }
  function upgradeLegacy(s){
    if(s.version!==1)return s;
    for(const r of s.regions)addHerds(s,r);
    s.additionsYear=s.year;s.dragons=livingDragons(s);s.version=2;
    const t=totals(s);
    for(const h of s.history){h.cow=h.year===s.year?t.cow:0;h.horse=h.year===s.year?t.horse:0;}
    event(s,'introduction',`Cows and horses enter the ecology. ${s.dragons.length} age-correct living dragons are observed asleep; no historical attacks are replayed.`);
    return s;
  }
  function animalDamage(s,r,key,rate,cause='ecology'){
    const dead=kill(s,r.animals[key],rate);
    r.animalLosses??={};r.animalLosses[key]??={};
    r.animalLosses[key][cause]=(r.animalLosses[key][cause]||0)+dead;return dead;
  }
  function kill(s,ages,rate){let dead=0;rate=clamp(rate);for(let i=0;i<ages.length;i++){const d=Math.min(ages[i],rounded(s,ages[i]*rate));ages[i]-=d;dead+=d;}return dead;}
  function damage(s,r,cause,rate){const before=sum(r.people),dead=kill(s,r.people,rate);r.losses[cause]=(r.losses[cause]||0)+dead;if(cause==='conflict'||cause==='dragon')r.mages=rounded(s,r.mages*(1-dead/Math.max(1,before)));return dead;}
  function age(s,ages,life,base){let dead=ages[life];for(let i=life;i>0;i--){const n=ages[i-1],risk=base+Math.pow((i-1)/life,6)*.2;const d=Math.min(n,rounded(s,n*risk));ages[i]=n-d;dead+=d;}ages[0]=0;return dead;}
  function season(s,index){
    const spread=new Set();
    for(const r of s.regions){
      const pop=sum(r.people),k=r.knowledge,oldFire=r.fire;
      const rain=clamp((.1+random(s)*1.05)*[1.2,.55,1,.6][index]*r.spring,0,1.6);
      const thunder=rain>.55 && random(s)<.22,lightning=thunder && random(s)<.5;
      const temperature=[15,29,12,-3][index]-Math.abs(r.v)*1.5+random(s)*8;
      r.weather={rain,thunder,lightning,temperature};r.seasons.push({...r.weather,name:SEASONS[index]});
      if(lightning && r.vegetation>.35 && random(s)<.45){r.fire=Math.max(r.fire,.4);event(s,'lightning',`Lightning ignites ${r.name}.`,r.id);}
      r.fire=clamp(r.fire*(.83-rain*.34)+(r.fire>0?.025:0));if(r.fire<.025)r.fire=0;
      if(Math.max(oldFire,r.fire)>.3)for(const id of r.neighbors)if(random(s)<Math.max(oldFire,r.fire)*.38)spread.add(id);
      r.vegetation=clamp(r.vegetation+(1-r.vegetation)*rain*.2+.025-r.fire*.28,.02,1);
      r.food=clamp(r.food+17000*r.fertility*r.vegetation*[1.2,1,.95,.35][index]-r.fire*12000,0,85000);
      r.water=clamp(r.water*.62+rain*17000+r.spring*4000,0,90000);
      const hare=sum(r.animals.hare),deer=sum(r.animals.deer),wolf=sum(r.animals.wolf),bear=sum(r.animals.bear);
      const grazing=hare*.08+deer*.22+sum(r.animals.cow)*.4+sum(r.animals.horse)*.32;
      const forage=clamp(r.food/Math.max(1,grazing));r.food=Math.max(0,r.food-grazing);
      animalDamage(s,r,'hare',.008+(1-forage)*.22+r.fire*.09);
      animalDamage(s,r,'deer',.004+(1-forage)*.16+r.fire*.065);
      animalDamage(s,r,'cow',.004+(1-forage)*.18+r.fire*.07);
      animalDamage(s,r,'horse',.003+(1-forage)*.16+r.fire*.06);
      r.vegetation=clamp(r.vegetation-grazing/400000,.02,1);
      // Hunting is resource-limited; prey removed here becomes predator or human food.
      const preyNeed=wolf*2.2+bear*1.2;
      const preyAvailable=sum(r.animals.hare)+sum(r.animals.deer)*3;
      const predatorFed=clamp(preyAvailable/Math.max(1,preyNeed*8));
      animalDamage(s,r,'hare',clamp(preyNeed*.6/Math.max(1,sum(r.animals.hare)),0,.3));
      animalDamage(s,r,'deer',clamp(preyNeed*.4/Math.max(1,3*sum(r.animals.deer)),0,.2));
      animalDamage(s,r,'wolf',.005+(1-predatorFed)*.3+r.fire*.05);
      animalDamage(s,r,'bear',.003+(1-predatorFed)*.2+r.fire*.04);
      const hunted=animalDamage(s,r,'deer',clamp(pop*k.hunting*.009/Math.max(1,sum(r.animals.deer)),0,.12));
      r.food+=hunted*4*(1+k.fire*.5);
      const foodNeed=pop*.25*(r.priority==='learn'?1.08:r.priority==='forage'?.9:1);
      r.foodRatio=clamp(r.food/Math.max(1,foodNeed));r.food=Math.max(0,r.food-foodNeed);
      const waterNeed=pop*.25*(temperature>28?1.25:1);
      r.waterRatio=clamp(r.water/Math.max(1,waterNeed));r.water=Math.max(0,r.water-waterNeed);
      const shelter=clamp(r.shelters/Math.max(1,pop));
      const magic=clamp(r.mages/Math.max(1,pop)*200)*k.magic;
      const outbreak=random(s)<.012;
      r.disease=clamp(r.disease*.86+(rain>.9?.009:.002)+pop/6000000+(outbreak?.16:0)-k.fire*.008-magic*.008,0,.8);
      if(outbreak&&pop>0)event(s,'disease',`Fever spreads through the ${r.tribe}.`,r.id);
      damage(s,r,'hunger',(1-r.foodRatio)*.15);
      damage(s,r,'thirst',(1-r.waterRatio)*.22);
      damage(s,r,'disease',r.disease*.035*(1-magic*.4));
      damage(s,r,'exposure',index===3?.013*(1-shelter*.8)*(1-k.fire*.65):.001);
      damage(s,r,'fire',r.fire*.035*(1-shelter*.3));
      damage(s,r,'predation',clamp((wolf+bear)/Math.max(1,pop)*.08,0,.025)*(1-k.fire*.8)*(r.priority==='guard'?.5:1));
      r.shelters=Math.floor(r.shelters*(.99-r.fire*.08));r.tools=Math.floor(r.tools*.98);
      r._animalFood=forage;r._predatorFood=predatorFed;
    }
    for(const id of spread){const r=s.regions[id];if(r.fire<.2){r.fire=.3;event(s,'spread',`Wildfire crosses into ${r.name}.`,id);}}
  }
  function develop(s,r){
    let pop=sum(r.people);const k=r.knowledge;
    if(!pop){r.mages=0;for(const key of SKILLS)k[key]*=.92;return;}
    const wellbeing=Math.min(r.foodRatio,r.waterRatio),learn=(r.priority==='learn'?1.9:1)*Math.min(1,pop/8000)*(0.3+wellbeing*.7);
    // Cumulative practice is inherited; collapse can erase knowledge.
    for(const key of ['hunting','fire','shelter','tools']){
      const prerequisite=key==='tools'?k.hunting>.12:key==='shelter'?k.fire>.08:true;
      const growth=prerequisite?(.003+random(s)*.008)*learn:0;
      k[key]=clamp(k[key]+growth-(pop<800?.006:0));
      if(k[key]>=.2&&!r.discovered.includes(key)){r.discovered.push(key);event(s,'discovery',`${r.tribe} learn ${key}.`,r.id);}
    }
    // A seed-derived onset opens in years 50–90; no extra saved fields or RNG
    // draws are needed to recover it in v1 saves. Opportunities remain open later.
    const onset=50+((Math.imul(s.seed^0x9e3779b9,0x85ebca6b)>>>0)%41);
    r.mages=Math.min(pop,rounded(s,r.mages*.965));
    if(s.year>=onset){
      const available=pop-r.mages;
      const mutations=Math.min(available,r.births,rounded(s,r.births*.000035));
      // Latent talent may awaken in any non-carrier, even without newborns.
      // At most one such awakening per region/year; no population is added.
      const awakened=Math.min(available-mutations,rounded(s,Math.min(.35,(available-mutations)*.00002)));
      if(mutations+awakened>0&&r.mages===0)event(s,'awakening',`Magic awakens among the ${r.tribe}. Living carriers can study it; neighbors may seek their lore or raid for them.`,r.id);
      r.mages+=mutations+awakened;
    }
    if(r.mages>0)k.magic=clamp(k.magic+(.006+random(s)*.012)*learn);
    else k.magic*=.99;
    if(k.magic>=.2&&!r.discovered.includes('magic')){r.discovered.push('magic');event(s,'discovery',`${r.tribe} learn to teach their rare magic users.`,r.id);}
    if(k.shelter>=.2)r.shelters=Math.min(pop,r.shelters+Math.floor(pop*k.shelter*.08));
    if(k.tools>=.2)r.tools=Math.min(pop,r.tools+Math.floor(pop*k.tools*.1));
    // Tools improve future resource access; they are not present at arrival.
    r.food=Math.min(85000,r.food+r.tools*.12);
  }
  function relocate(from,to,count,carriers,sourceAges=from.people){
    // Cohort membership is exact; selected ages approximate the source distribution.
    const total=sum(sourceAges),moved=sourceAges.map(n=>Math.floor(count*n/Math.max(1,total)));
    let left=count-sum(moved);
    for(let age=0;age<moved.length&&left>0;age++){
      const n=Math.min(left,sourceAges[age]-moved[age]);moved[age]+=n;left-=n;
    }
    for(let age=0;age<moved.length;age++){from.people[age]-=moved[age];to.people[age]+=moved[age];}
    from.mages-=carriers;to.mages+=carriers;
    from.departures+=count;to.arrivals+=count;
  }
  function migrate(s){
    // One snapshot: arrivals cannot supply this year's departures or relay knowledge.
    const snapshots=s.regions.map(r=>{
      const pop=sum(r.people),capacity=40000*Math.min(r.fertility,r.spring);
      return {pop,people:[...r.people],mages:r.mages,knowledge:{...r.knowledge},
        stress:pop?1-Math.min(r.foodRatio,r.waterRatio,clamp(capacity/pop)):0,
        slots:Math.floor(Math.max(0,Math.min(capacity-pop,r.food*4,r.water*4))),
        outgoing:0,incoming:0,learning:Object.fromEntries(SKILLS.map(k=>[k,0]))};
    });
    const moves=[];
    // Fixed region order reserves shared destination slots; departure space is not reused.
    for(const r of s.regions){
      const from=snapshots[r.id];if(!from.pop)continue;
      const candidates=r.neighbors.filter(id=>snapshots[id].slots>0&&from.stress-snapshots[id].stress>.05)
        .sort((a,b)=>snapshots[a].stress-snapshots[b].stress||a-b);
      if(!candidates.length)continue;
      const id=candidates[0],to=snapshots[id];
      const count=Math.min(to.slots,Math.floor(from.pop*.02*(from.stress-to.stress)));
      if(!count)continue;
      // Aggregate carriers have no ages. Rounding selects a subset, never invents one.
      const carriers=clamp(Math.round(count*from.mages/from.pop),Math.max(0,from.mages-(from.pop-count)),Math.min(count,from.mages));
      moves.push({from:r.id,to:id,count,carriers});
      from.outgoing=count;to.incoming+=count;to.slots-=count;
      for(const key of SKILLS)to.learning[key]+=count*from.knowledge[key];
    }
    for(const r of s.regions){r.migrationArrivals=0;r.migrationDepartures=0;}
    for(const move of moves){
      const from=s.regions[move.from],to=s.regions[move.to];
      relocate(from,to,move.count,move.carriers,snapshots[move.from].people);
      from.migrationDepartures+=move.count;to.migrationArrivals+=move.count;
    }
    for(const r of s.regions){
      const snap=snapshots[r.id];if(!snap.incoming)continue;
      const remaining=snap.pop-snap.outgoing;
      for(const key of SKILLS)r.knowledge[key]=clamp((remaining*snap.knowledge[key]+snap.learning[key])/(remaining+snap.incoming));
    }
    const moved=sum(moves.map(m=>m.count));
    if(moved)event(s,'migration',`${moved.toLocaleString('en-US')} people migrate to adjacent regions with less food or water stress.`);
  }
  function conflicts(s){
    for(const r of s.regions){
      if(!sum(r.people)||r.priority==='guard')continue;
      const candidates=r.neighbors.map(i=>s.regions[i]).filter(n=>n.mages>0&&sum(n.people)>0);
      if(!candidates.length||random(s)>.055)continue;
      const other=candidates[Math.floor(random(s)*candidates.length)];
      if(r.priority==='learn'){
        const gain=Math.max(0,other.knowledge.magic-r.knowledge.magic)*.08;
        if(gain>0){r.knowledge.magic=clamp(r.knowledge.magic+gain);event(s,'exchange',`${r.tribe} exchange magic lore with ${other.tribe}; no people change allegiance.`,r.id);}
        continue;
      }
      const a=sum(r.people)*(1+r.knowledge.tools+r.knowledge.magic*r.mages*.01);
      const b=sum(other.people)*(1+other.knowledge.tools+(other.priority==='guard'?.7:0)+other.knowledge.magic*other.mages*.01);
      const ra=clamp(b/Math.max(1,a)*.012,.003,.06),rb=clamp(a/Math.max(1,b)*.012,.003,.06);
      damage(s,r,'conflict',ra);damage(s,other,'conflict',rb);
      const winner=a>b?r:other,loser=a>b?other:r;
      const taken=Math.min(loser.mages,Math.max(1,Math.floor(loser.mages*.15)),sum(loser.people));
      relocate(loser,winner,taken,taken);
      if(taken>0)winner.knowledge.magic=Math.max(winner.knowledge.magic,loser.knowledge.magic*.5);
      event(s,'conflict',`${r.tribe} clash with ${other.tribe} over magic. ${taken} magic user${taken===1?'':'s'} change allegiance.`,r.id);
    }
  }
  function dragonState(s,d){return d.lastAttack===s.year?'attacking':'sleeping';}
  function dragonMigration(s,r,rate){
    let remaining=Math.floor(sum(r.people)*rate),moved=0;
    const destinations=r.neighbors.map(id=>s.regions[id]).filter(n=>n.fire<.3)
      .sort((a,b)=>a.fire-b.fire||sum(a.people)-sum(b.people)||a.id-b.id);
    for(const to of destinations){
      const pop=sum(r.people),residents=sum(to.people);
      const slots=Math.floor(Math.max(0,Math.min(40000*Math.min(to.fertility,to.spring)-residents,to.food*4,to.water*4)));
      const count=Math.min(remaining,slots);if(!count)continue;
      const carriers=clamp(Math.round(count*r.mages/pop),Math.max(0,r.mages-(pop-count)),Math.min(count,r.mages));
      for(const key of SKILLS)to.knowledge[key]=clamp((residents*to.knowledge[key]+count*r.knowledge[key])/(residents+count));
      relocate(r,to,count,carriers);
      r.dragonDepartures=(r.dragonDepartures||0)+count;to.dragonArrivals=(to.dragonArrivals||0)+count;
      remaining-=count;moved+=count;
      if(!remaining)break;
    }
    return moved;
  }
  function updateDragons(s){
    // Stable birth order; death is processed before wakes, never an age-10000 attack.
    s.dragons=s.dragons.filter(d=>{
      if(s.year<d.born+10000)return true;
      event(s,'dragon-death',`Dragon ${d.id} dies at age 10000.`,d.region);return false;
    });
    if(s.year>0&&s.year%1000===0&&!s.dragons.some(d=>d.born===s.year)){
      const d={id:s.year/1000,born:s.year,region:0,lastAttack:null,nextWake:s.year};s.dragons.push(d);
      event(s,'dragon-birth',`Dragon ${d.id} is born and wakes.`);
    }
    for(const d of s.dragons){
      if(s.year!==d.nextWake)continue;
      const r=s.regions[Math.floor(random(s)*s.regions.length)],pop=sum(r.people);
      const protection=clamp(r.mages/Math.max(1,pop)*200)*(.25+.75*r.knowledge.magic)*.8;
      const intensity=1-protection;
      const humans=damage(s,r,'dragon',.18*intensity);
      const animals=ANIMALS.map(k=>[k,animalDamage(s,r,k,.22*intensity,'dragon')]);
      r.fire=Math.max(r.fire,.9*intensity);
      r.food*=1-.3*intensity;r.vegetation=Math.max(.02,r.vegetation*(1-.25*intensity));
      r.shelters=Math.floor(r.shelters*(1-.2*intensity));
      const moved=dragonMigration(s,r,.08*intensity);
      d.region=r.id;d.lastAttack=s.year;d.nextWake=s.year+100;
      event(s,'dragon-attack',`Dragon ${d.id} attacks ${r.name}: ${humans} humans and ${sum(animals.map(([,n])=>n))} animals killed; ${moved} survivors migrate to adjacent refuge. Magic reduces damage by ${Math.round(protection*100)}%.`,r.id);
      event(s,'dragon-sleep',`Dragon ${d.id} sleeps in ${r.name} until year ${Math.min(d.nextWake,d.born+10000)}${d.nextWake===d.born+10000?' (end of lifespan)':''}.`,r.id);
    }
  }
  function record(s){
    const t=totals(s);s.history.push({year:s.year,...t,extinctions:Object.keys(s.extinct).length});
    if(s.history.length>300){s.historyStride*=2;s.history=s.history.filter((p,i)=>i===0||p.year%s.historyStride===0||i===s.history.length-1);}
  }
  function step(s){
    s.year++;
    for(const r of s.regions){r.seasons=[];r.losses={};r.births=0;r.arrivals=0;r.departures=0;r.dragonArrivals=0;r.dragonDepartures=0;r.animalBirths={};r.animalLosses=Object.fromEntries(ANIMALS.map(k=>[k,{}]));r._start=sum(r.people);}
    for(let i=0;i<4;i++)season(s,i);
    for(const r of s.regions){
      r.losses.age=age(s,r.people,100,.005);
      const fertile=sum(r.people.slice(18,41));
      const comfort=.35+.65*Math.min(r.foodRatio,r.waterRatio);
      r.births=rounded(s,fertile*.5*.205*comfort*(1-r.disease*.5));r.people[0]=r.births;
      // Existing magic users suffer the region's aggregate mortality before mutation.
      r.mages=Math.min(sum(r.people),rounded(s,r.mages*Math.min(1,(sum(r.people)-r.births)/Math.max(1,r._start))));
      // Save serializers may reorder object keys; RNG assignment uses species order.
      for(const key of ANIMALS){
        const ages=r.animals[key];
        const def=SPECIES[key];r.animalLosses[key].age=age(s,ages,def.life,.006);
        const living=sum(ages),breeders=sum(ages.slice(def.mature,def.fertile+1));
        const capacity=key==='hare'?45000*r.fertility:key==='deer'?18000*r.fertility:key==='cow'?5500*r.fertility:key==='horse'?4000*r.fertility:key==='wolf'?900:330;
        const food=['hare','deer','cow','horse'].includes(key)?r._animalFood:r._predatorFood;
        ages[0]=rounded(s,breeders*.5*def.birth*food*(capacity>0?clamp(1-living/capacity):0));r.animalBirths[key]=ages[0];
      }
      develop(s,r);delete r._animalFood;delete r._predatorFood;delete r._start;
    }
    migrate(s);
    conflicts(s);
    updateDragons(s);
    for(const r of s.regions)r.mages=Math.min(r.mages,sum(r.people));
    const t=totals(s);
    for(const key of Object.keys(SPECIES))if(t[key]===0&&s.extinct[key]===undefined){s.extinct[key]=s.year;event(s,'extinction',`${SPECIES[key].label} are extinct worldwide.`,null,key);}
    // Keep origin and multiresolution history, always ending at the current year.
    if(s.history.length>1&&s.history.at(-1).year%s.historyStride!==0)s.history.pop();
    record(s);return s;
  }
  function summary(s){const t=totals(s),prev=s.history.at(-2),delta=prev?t.human-prev.human:0,migrated=sum(s.regions.map(r=>r.migrationDepartures??0));return `Year ${s.year.toLocaleString('en-US')}: ${t.human.toLocaleString('en-US')} humans survive in ${s.regions.filter(r=>sum(r.people)>0).length} inhabited regions. ${delta>=0?'+':''}${delta.toLocaleString('en-US')} humans since the previous chart sample. ${t.mages.toLocaleString('en-US')} are living magic carriers; ${Object.keys(s.extinct).length} species extinct.${migrated?' '+migrated.toLocaleString('en-US')+' people migrated between adjacent regions this year.':''}`;}
  return {SPECIES,ANIMALS,upgradeLegacy,livingDragons,dragonState,updateDragons,SKILLS,SEASONS,BIOMES,createWorld,step,migrate,totals,sum,summary};
});
