const {test}=require('node:test');
const assert=require('node:assert/strict');
const S=require('../sim.js'),P=require('../storage.js');

function fixture(){
 const s=S.createWorld(42);
 for(const r of s.regions){
  r.people.fill(0);r.mages=0;r.fertility=0;r.spring=0;r.food=0;r.water=0;
  r.foodRatio=r.waterRatio=1;
 }
 return s;
}
function inhabit(r,count,{stress=0,capacity=40000,mages=0}={}){
 r.people.fill(0);r.people[30]=count;r.mages=mages;
 r.fertility=r.spring=capacity/40000;r.food=r.water=10000;
 r.foodRatio=r.waterRatio=1-stress;
 return r;
}
const ages=s=>Array.from({length:101},(_,i)=>s.regions.reduce((n,r)=>n+r.people[i],0));
const stationary=s=>s.regions.map(({fire,tools,shelters,animals,food,water})=>({fire,tools,shelters,animals,food,water}));
const clone=x=>JSON.parse(JSON.stringify(x));

test('migration moves existing adjacent cohorts and carriers exactly, leaving assets and RNG in place',()=>{
 const s=fixture(),a=inhabit(s.regions[0],1000,{stress:1,mages:300}),b=inhabit(s.regions[1],100);
 a.people.fill(0);a.people[0]=200;a.people[30]=600;a.people[100]=200;
 a.fire=.8;a.tools=123;a.shelters=456;
 const before=clone(s),ageTotals=ages(s);
 S.migrate(s);
 assert.equal(a.departures,20);assert.equal(b.arrivals,20);
 assert.deepEqual([b.people[0],b.people[30],b.people[100]],[4,112,4]);
 assert.equal(a.mages,294);assert.equal(b.mages,6);
 assert.deepEqual(ages(s),ageTotals);assert.deepEqual(S.totals(s),S.totals(before));
 assert.deepEqual(stationary(s),stationary(before));assert.equal(s.rng,before.rng);
 assert.equal(a.migrationDepartures,20);assert.equal(b.migrationArrivals,20);
 assert.ok(s.events.some(e=>e.kind==='migration'));
});

test('food or water stress drives movement toward relief, never equal or worse conditions or non-neighbors',()=>{
 for(const resource of ['foodRatio','waterRatio']){
  const s=fixture(),a=inhabit(s.regions[0],1000),b=inhabit(s.regions[1],1000);
  a[resource]=0;inhabit(s.regions[36],1000);
  S.migrate(s);assert.equal(a.departures,20);assert.equal(b.arrivals,20);assert.equal(s.regions[36].arrivals,0);
  assert.equal(b.departures,0);
 }
 for(const stress of [0,.5,1]){
  const s=fixture();inhabit(s.regions[0],1000,{stress});inhabit(s.regions[1],1000,{stress});
  const before=ages(s);S.migrate(s);assert.deepEqual(ages(s),before);
  assert.equal(s.regions.reduce((n,r)=>n+r.departures,0),0);
 }
 const s=fixture();inhabit(s.regions[0],1000,{capacity:500});inhabit(s.regions[1],1000);
 S.migrate(s);assert.ok(s.regions[0].departures>0,'crowding also creates resource pressure');
});

test('destination slots bound competing arrivals by ecological capacity and by both reserves',()=>{
 for(const limit of ['capacity','food','water']){
  const s=fixture(),target=inhabit(s.regions[1],100,{capacity:limit==='capacity'?103:40000});
  if(limit!=='capacity')target[limit]=.75;
  const sources=target.neighbors.slice(0,2).map(id=>inhabit(s.regions[id],1000,{stress:1}));
  S.migrate(s);
  assert.equal(target.arrivals,3,limit);assert.equal(S.sum(target.people),103);
  assert.equal(sources.reduce((n,r)=>n+r.departures,0),3);
  assert.ok(sources.every(r=>r.departures<=20));
 }
});

test('empty regions can be settled only with real migrants and positive capacity and reserves',()=>{
 for(const blocked of [null,'fertility','spring','food','water']){
  const s=fixture(),a=inhabit(s.regions[0],1000,{stress:1}),b=inhabit(s.regions[1],0);
  if(blocked)b[blocked]=0;
  S.migrate(s);assert.equal(S.sum(b.people),blocked?0:20,blocked||'habitable');
  assert.equal(S.sum(a.people)+S.sum(b.people),1000);
 }
 const s=fixture();for(const r of s.regions)inhabit(r,0);
 const before=clone(s);S.migrate(s);assert.deepEqual(S.totals(s),S.totals(before));
 assert.ok(s.regions.every(r=>r.arrivals===0&&r.departures===0));
});

test('tiny populations and fractional slots do not manufacture rounded-up migrants',()=>{
 for(const [count,slots] of [[1,100],[49,100],[1000,.9]]){
  const s=fixture();inhabit(s.regions[0],count,{stress:1,mages:count});
  const b=inhabit(s.regions[1],0);b.food=slots*.25;
  S.migrate(s);assert.equal(b.arrivals,0);assert.equal(S.totals(s).human,count);assert.equal(S.totals(s).mages,count);
 }
});

test('snapshot transfers cannot relay incoming people or knowledge in the same year',()=>{
 const s=fixture(),a=inhabit(s.regions[0],1000,{stress:1,mages:1000}),b=inhabit(s.regions[1],1000,{stress:.5}),c=inhabit(s.regions[2],1000);
 a.people.fill(0);a.people[10]=1000;b.people.fill(0);b.people[70]=1000;
 a.knowledge.fire=1;
 const before=ages(s);S.migrate(s);
 assert.equal(a.departures,10);assert.equal(b.departures,10);assert.equal(c.arrivals,10);
 assert.equal(c.people[10],0);assert.equal(c.people[70],10);assert.equal(c.mages,0);
 assert.equal(c.knowledge.fire,0);assert.equal(b.knowledge.fire,.01);assert.deepEqual(ages(s),before);
});

test('migration chooses the least stressed eligible neighbor with stable ties',()=>{
 const s=fixture(),a=inhabit(s.regions[0],1000,{stress:1});
 const [first,second,third]=a.neighbors;
 inhabit(s.regions[first],49,{stress:.6}); // Too small to send its own migrants.
 inhabit(s.regions[second],1000,{stress:.2});
 inhabit(s.regions[third],1000,{stress:.2});
 S.migrate(s);
 assert.equal(a.departures,16);assert.equal(s.regions[second].migrationArrivals,16);
 assert.equal(s.regions[third].migrationArrivals,0);
});

test('a clash with no captives cannot transfer the losing tribe\'s magic knowledge',()=>{
 const s=S.createWorld(0); // Triggers a zero-captive clash with the seven-species RNG sequence.
 for(const r of s.regions){r.people.fill(0);r.mages=0;}
 const a=s.regions[0],b=s.regions[1];
 a.people[60]=500;a.knowledge.magic=1;
 b.people[60]=20000;b.mages=1000;b.knowledge.magic=.01;
 S.step(s);
 assert.ok(s.events.some(e=>e.kind==='conflict'),'fixture must exercise a clash');
 assert.equal(b.arrivals,0);
 assert.ok(b.knowledge.magic<.1,'only local practice can increase knowledge without arrivals');
});

test('knowledge mixes only with actual migrants and stays between resident and migrant values',()=>{
 const s=fixture(),a=inhabit(s.regions[0],1000,{stress:1}),b=inhabit(s.regions[1],100);
 for(const key of S.SKILLS){a.knowledge[key]=1;b.knowledge[key]=.25;}
 const untouched=clone(s.regions[2].knowledge);
 S.migrate(s);
 for(const key of S.SKILLS){assert.equal(a.knowledge[key],1);assert.equal(b.knowledge[key],.375);}
 assert.deepEqual(s.regions[2].knowledge,untouched);
 const empty=fixture(),source=inhabit(empty.regions[0],1000,{stress:1}),target=inhabit(empty.regions[1],0);
 source.knowledge.fire=.2;target.knowledge.fire=1;S.migrate(empty);
 assert.equal(target.knowledge.fire,.2,'abandoned knowledge has no resident weight');
 const blocked=fixture();inhabit(blocked.regions[0],1000,{stress:1}).knowledge.fire=1;
 inhabit(blocked.regions[1],100).food=0;S.migrate(blocked);
 assert.equal(blocked.regions[1].knowledge.fire,0);
});

test('proportional integer transfers conserve every age and carrier at extreme carrier shares',()=>{
 for(const mages of [0,1,499,999,1000]){
  const s=fixture(),a=inhabit(s.regions[0],1000,{stress:1,mages}),b=inhabit(s.regions[1],100,{mages:100});
  a.people.fill(0);a.people[2]=1;a.people[17]=499;a.people[99]=500;b.food=.75;
  const before=ages(s);S.migrate(s);
  assert.equal(b.arrivals,3);assert.deepEqual(ages(s),before);assert.equal(S.totals(s).mages,mages+100);
  for(const r of [a,b]){
   assert.ok(Number.isSafeInteger(r.mages)&&r.mages>=0&&r.mages<=S.sum(r.people));
   assert.ok(r.people.every(n=>Number.isSafeInteger(n)&&n>=0));
  }
 }
});

test('annual migration runs after demography and balances births, deaths and all movements for 120 years',()=>{
 const s=S.createWorld(77);
 s.regions[0].spring=0;s.regions[0].water=0;
 s.regions[1].mages=100;s.regions[1].knowledge.magic=.8;
 let migrated=0,combats=0;
 for(let year=0;year<120;year++){
  const populations=s.regions.map(r=>S.sum(r.people)),total=S.totals(s).human;
  S.step(s);
  let births=0,deaths=0,arrivals=0,departures=0;
  for(const r of s.regions){
   const lost=Object.values(r.losses).reduce((n,v)=>n+v,0);
   assert.equal(S.sum(r.people),populations[r.id]+r.births-lost+r.arrivals-r.departures);
   births+=r.births;deaths+=lost;arrivals+=r.arrivals;departures+=r.departures;
   migrated+=r.migrationDepartures;combats+=r.losses.conflict||0;
   assert.ok(r.migrationDepartures>=0&&r.migrationDepartures<=r.departures);
   assert.ok(Number.isSafeInteger(r.mages)&&r.mages>=0&&r.mages<=S.sum(r.people));
   assert.ok(r.people.every(n=>Number.isSafeInteger(n)&&n>=0));
   assert.ok(Object.values(r.knowledge).every(n=>Number.isFinite(n)&&n>=0&&n<=1));
  }
  assert.equal(arrivals,departures);assert.equal(S.totals(s).human,total+births-deaths);
  assert.doesNotThrow(()=>P.decode(P.encode(s,P.createClock(0))));
 }
 assert.ok(migrated>0);assert.ok(combats>0);
});

test('global human extinction remains absorbing through migration, save and multi-year replay',()=>{
 const s=fixture();for(const r of s.regions)inhabit(r,0);
 S.step(s);assert.equal(s.extinct.human,1);
 const restored=P.decode(P.encode(s,P.createClock(0))).world;
 for(let i=0;i<30;i++){S.step(s);S.step(restored);}
 assert.deepEqual(restored,s);assert.equal(S.totals(s).human,0);assert.equal(S.totals(s).mages,0);
 assert.ok(s.regions.every(r=>r.arrivals===0&&r.departures===0));
 assert.equal(s.events.filter(e=>e.kind==='extinction'&&e.species==='human').length,1);
});

test('saves without optional migration counters retain exact state through interrupted catch-up',()=>{
 const s=S.createWorld(12);s.regions[0].spring=0;s.regions[0].water=0;
 // Published v1 shape has only combined transfer counters, including captives.
 for(const r of s.regions){delete r.migrationArrivals;delete r.migrationDepartures;}
 s.regions[0].arrivals=7;s.regions[1].departures=7;
 const clock=P.createClock(0),saved=P.encode(s,clock),copy=P.decode(saved);
 assert.deepEqual(copy.world,s);assert.equal(copy.world.regions[0].arrivals,7);
 P.accrue(copy.clock,60250);assert.equal(P.drain(copy.world,copy.clock,1),1);
 assert.ok(copy.world.regions.some(r=>r.migrationDepartures>0));
 let resumed=P.decode(P.encode(copy.world,copy.clock));
 while(resumed.clock.debt>=1){P.drain(resumed.world,resumed.clock,7);resumed=P.decode(P.encode(resumed.world,resumed.clock));}
 for(let i=0;i<60;i++)S.step(s);
 assert.deepEqual(resumed.world,s);assert.equal(resumed.clock.debt,.25);
});

test('invalid optional migration counters are rejected without requiring them in legacy saves',()=>{
 const raw=P.encode(S.createWorld(),P.createClock(0));
 for(const key of ['migrationArrivals','migrationDepartures'])for(const bad of [-1,.5,null,'1',1]){
  const x=JSON.parse(raw);x.world.regions[0][key]=bad;
  assert.throws(()=>P.decode(JSON.stringify(x)),`${key}: ${bad}`);
 }
});
