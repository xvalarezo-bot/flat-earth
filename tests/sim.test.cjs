const {test} = require('node:test');
const assert = require('node:assert/strict');
const S = require('../sim.js');
const run = (s,n) => { for(let i=0;i<n;i++) S.step(s); return s; };

const species=Object.keys(S.SPECIES);
const combined=s=>species.reduce((n,k)=>n+S.totals(s)[k],0);
const seeds=[...new Set([0,1,17,42,20261226,2147483648,4294967295,...Array.from({length:100},(_,i)=>i*7919)])];

test('every sampled seed starts with exactly one million across all seven species and no technology', () => {
 for(const seed of seeds){
  const s=S.createWorld(seed);
  assert.equal(combined(s),1000000,`seed ${seed}`);
  assert.ok(S.totals(s).human>300000&&S.totals(s).human<600000,`human share for seed ${seed}`);
  assert.equal(species.reduce((n,k)=>n+s.history[0][k],0),1000000);
  assert.equal(s.year,0);
  assert.equal(s.regions.length,37);
  for(const r of s.regions){
    assert.equal(r.people.length,101);
    assert.ok(r.people.slice(18,40).some(n=>n>0));
    for(const ages of [r.people,...Object.values(r.animals)]){
      assert.ok(S.sum(ages)>0);
      assert.ok(ages.every(n=>Number.isSafeInteger(n)&&n>=0));
    }
    assert.ok(r.people.slice(56).every(n=>n===0));
    assert.ok(Object.values(r.knowledge).every(n=>n===0));
    assert.equal(r.shelters,0); assert.equal(r.tools,0); assert.equal(r.mages,0);
  }
 }
});
test('initial allocation is deterministic across seeds and retains ecological proportions',()=>{
 for(const seed of seeds)assert.deepEqual(S.createWorld(seed),S.createWorld(seed));
 assert.notDeepEqual(S.createWorld(17),S.createWorld(18));
 // Original ecology weights for seed 42, before the shared population budget.
 const weights={human:1000000,hare:822635,deer:411263,wolf:13466,bear:5626,cow:109903,horse:74681};
 const total=Object.values(weights).reduce((a,b)=>a+b,0),s=S.createWorld(42),t=S.totals(s);
 for(const key of species)assert.ok(Math.abs(t[key]-weights[key]*1000000/total)<37,key);
 for(const [id,counts] of [[0,[27028,22482,12409,387,125]],[36,[27027,22501,9586,378,182]]]){
   const r=s.regions[id],actual=[S.sum(r.people),...Object.values(r.animals).map(S.sum)];
   counts.forEach((weight,i)=>assert.ok(Math.abs(actual[i]-weight*1000000/total)<1,`region ${id}, ${species[i]}`));
 }
});
test('100-year trajectory replays exactly with valid populations at every year',()=>{
 const a=S.createWorld(),b=S.createWorld();
 assert.equal(combined(a),1000000);
 for(let year=1;year<=100;year++){
   S.step(a);S.step(b);assert.deepEqual(a,b);assert.equal(a.year,year);
   for(const r of a.regions){
     for(const n of [...r.people,...Object.values(r.animals).flat()])assert.ok(Number.isSafeInteger(n)&&n>=0);
     assert.ok(r.mages<=S.sum(r.people));
     for(const n of [r.food,r.water,...Object.values(r.knowledge)])assert.ok(Number.isFinite(n)&&n>=0);
   }
 }
 assert.ok(S.totals(a).human>0);
 assert.ok(a.regions.some(r=>r.shelters>0&&r.tools>0));
});
test('same seed and actions replay exactly; different seeds diverge',()=>{
  const a=S.createWorld(17),b=S.createWorld(17),c=S.createWorld(18);
  a.regions[0].priority=b.regions[0].priority='learn';
  run(a,80);run(b,80);run(c,80);
  assert.deepEqual(a,b);assert.notDeepEqual(a,c);
});
test('extinct species cannot spontaneously return and are logged once',()=>{
  const s=S.createWorld(5);
  for(const r of s.regions) r.animals.wolf.fill(0);
  S.step(s);
  assert.equal(s.extinct.wolf,1);
  assert.equal(s.events.filter(e=>e.kind==='extinction' && e.species==='wolf').length,1);
  run(s,30);assert.equal(S.totals(s).wolf,0);assert.equal(s.extinct.wolf,1);
  assert.ok(!s.events.some(e=>e.kind==='extinction' && e.species==='wolf' && e.year!==1));
});
test('ages advance, oldest cohort dies and newborns need breeding adults',()=>{
  const s=S.createWorld(2);
  for(const r of s.regions){r.people.fill(0);r.animals.wolf.fill(0);r.animals.bear.fill(0);}
  s.regions[0].people[100]=100;
  S.step(s);assert.equal(S.totals(s).human,0);
  const b=S.createWorld(2);S.step(b);
  assert.ok(b.regions.some(r=>r.people[0]>0));
});
test('water scarcity and disease kill more than a healthy resource-rich world',()=>{
  const a=S.createWorld(91),b=S.createWorld(91);
  // Near-zero food supply keeps wildlife carrying capacities positive.
  for(const r of a.regions){r.fertility=.001;r.spring=0;r.water=0;r.food=0;r.disease=.8;}
  run(a,5);run(b,5);
  assert.ok(S.totals(a).human<S.totals(b).human*.6);
  assert.ok(a.regions.some(r=>r.losses.thirst>0));
});
test('knowledge emerges from zero and enables crafted shelter and tools',()=>{
  const s=run(S.createWorld(8),100);
  assert.ok(s.regions.some(r=>r.knowledge.hunting>0));
  assert.ok(s.regions.some(r=>r.shelters>0 && r.tools>0));
  assert.ok(s.regions.some(r=>r.discovered.includes('tools')));
});
test('wildlife feeds, breeds and predators consume prey',()=>{
  const a=S.createWorld(12),b=S.createWorld(12);
  for(const r of b.regions){r.animals.wolf.fill(0);r.animals.bear.fill(0);}
  S.step(a); S.step(b);
  assert.ok(a.regions.some(r=>r.animals.hare[0]>0));
  assert.ok(a.regions.some(r=>r.losses.predation>0));
  assert.ok(S.totals(a).deer<S.totals(b).deer);
});
test('seasonal weather and fire alter resources, with fire reaching neighbors',()=>{
  const s=S.createWorld(44);s.regions[0].fire=1;
  const before=s.regions[0].vegetation;S.step(s);
  assert.equal(s.regions[0].seasons.length,4);
  assert.ok(s.regions[0].vegetation<before);
  assert.ok(s.regions.some(r=>r.losses.fire>0));
  assert.ok(s.events.some(e=>e.kind==='spread'));
});
test('magic is rare, learnable and provokes conflict between neighboring tribes',()=>{
  const s=S.createWorld(77),r=s.regions[0];
  r.mages=200;r.knowledge.magic=.5;
  for(const n of r.neighbors) s.regions[n].knowledge.magic=.8;
  run(s,25);
  assert.ok(s.events.some(e=>e.kind==='conflict'));
  assert.ok(s.regions.some(r=>r.knowledge.magic>0));
  const natural=run(S.createWorld(1),100);
  assert.ok(natural.regions.some(r=>r.mages>0));
  assert.ok(S.totals(natural).mages<S.totals(natural).human*.01);
});
test('long runs keep finite nonnegative populations and bounded histories',()=>{
  const s=run(S.createWorld(37),1000);
  for(const r of s.regions){
    for(const n of [...r.people,...Object.values(r.animals).flat()]) assert.ok(Number.isSafeInteger(n)&&n>=0);
    for(const n of [r.food,r.water,r.disease,r.fire,r.vegetation,...Object.values(r.knowledge)]) assert.ok(Number.isFinite(n)&&n>=0);
  }
  assert.ok(s.history.length<=300);assert.ok(s.events.length<=120);
  assert.equal(s.history[0].year,0);
  assert.equal(s.history.at(-1).year,1000);
});
test('magic carriers receive their share of combat mortality',()=>{
 const s=S.createWorld(77);
 for(const r of s.regions){r.people.fill(0);r.people[30]=100000;r.mages=10000;r.knowledge.magic=1;}
 S.step(s);
 const combat=s.regions.reduce((n,r)=>n+(r.losses.conflict||0),0);
 assert.ok(combat>1000,'fixture must exercise large battles');
 const births=s.regions.reduce((n,r)=>n+r.births,0),t=S.totals(s);
 // Before combat, 10% of adults were carriers; carrier attrition leaves ~9.65%.
 // Rounding across 37 cohorts/regions is allowed, war immunity is not.
 assert.ok(t.mages<=(t.human-births)*.0965+100,`${t.mages} carriers survived despite ${combat} combat deaths`);
});
test('disease alone increases disease deaths under otherwise equal starting resources',()=>{
 const healthy=S.createWorld(91),sick=S.createWorld(91);
 for(const r of healthy.regions)r.disease=0;for(const r of sick.regions)r.disease=.8;
 S.step(healthy);S.step(sick);
 const diseaseDeaths=s=>s.regions.reduce((n,r)=>n+r.losses.disease,0);
 assert.ok(diseaseDeaths(sick)>diseaseDeaths(healthy)*4);
 assert.ok(S.totals(sick).human<S.totals(healthy).human);
});
test('an empty human world loses knowledge and never regrows humans or magic',()=>{
 const s=S.createWorld(3);for(const r of s.regions){r.people.fill(0);r.mages=0;r.knowledge.fire=.5;}
 run(s,20);assert.equal(S.totals(s).human,0);assert.equal(S.totals(s).mages,0);
 assert.equal(s.extinct.human,1);assert.ok(s.regions.every(r=>r.knowledge.fire<.2));
});
test('captured magic users move human age cohorts without creating or losing people',()=>{
 const s=S.createWorld(77),before=[];
 for(const r of s.regions){r.people.fill(0);r.people[30]=100000;r.mages=10000;r.knowledge.magic=1;before.push(S.sum(r.people));}
 S.step(s);
 const arrivals=s.regions.reduce((n,r)=>n+r.arrivals,0),departures=s.regions.reduce((n,r)=>n+r.departures,0);
 assert.ok(arrivals>0);assert.equal(arrivals,departures);
 for(const r of s.regions)assert.equal(S.sum(r.people),before[r.id]+r.births-Object.values(r.losses).reduce((a,b)=>a+b,0)+r.arrivals-r.departures);
});
test('zero capacity remains finite through save and restore', () => { const P = require('../storage.js'); const s = S.createWorld(42); const r = s.regions[0]; r.fertility = 0; r.animals.hare.fill(0); r.animals.deer.fill(0); S.step(s); for (const ages of Object.values(r.animals)) assert.ok(ages.every(Number.isFinite)); assert.doesNotThrow(() => P.decode(P.encode(s, P.createClock(1000)))); });
