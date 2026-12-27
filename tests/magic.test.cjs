const {test}=require('node:test');
const assert=require('node:assert/strict');
const S=require('../sim.js'),P=require('../storage.js');
const run=(s,n)=>{for(let i=0;i<n;i++)S.step(s);return s;};

test('first natural magic emerges in years 50–100 across varied seeds, with no initial carriers',()=>{
 const seeds=[0,1,2,17,42,77,91,20261226,2147483648,4294967295,...Array.from({length:14},(_,i)=>(i+1)*7919)];
 const years=[];
 for(const seed of seeds){
  const s=S.createWorld(seed);assert.equal(S.totals(s).mages,0);
  let first;
  for(let year=1;year<=100;year++){
   S.step(s);
   if(S.totals(s).mages){first=year;break;}
  }
  assert.ok(first>=50&&first<=100,`seed ${seed}: first magic ${first}`);years.push(first);
  assert.ok(s.events.some(e=>e.kind==='awakening'));
  assert.ok(S.totals(s).mages<S.totals(s).human*.01);
 }
 assert.ok(new Set(years).size>5,'onset should vary with seed');
});

test('late saves with no births can awaken existing humans and replay interrupted catch-up exactly',()=>{
 for(const seed of [1,42,77]){
  // A late saved state with only elders, hence no eligible births.
  const s=run(S.createWorld(seed),1);s.year=900;s.history.at(-1).year=900;s.events=[];
  for(const r of s.regions){r.people.fill(0);r.people[65]=5000;r.mages=0;r.knowledge.magic=0;}
  const c=P.createClock(0),loaded=P.decode(P.encode(s,c));assert.deepEqual(loaded.world,s);
  P.accrue(loaded.clock,20000);P.drain(loaded.world,loaded.clock,3);
  const resumed=P.decode(P.encode(loaded.world,loaded.clock));
  while(resumed.clock.debt>=1)P.drain(resumed.world,resumed.clock,4);
  run(s,20);assert.deepEqual(resumed.world,s);
  assert.ok(s.events.some(e=>e.kind==='awakening'),`seed ${seed}: elders can awaken, but carriers may die before year 920`);
  assert.equal(s.regions.reduce((n,r)=>n+r.births,0),0);
 }
});

test('awakening never resurrects an extinct human world, even far past the window',()=>{
 const s=S.createWorld(1);s.year=1000;
 for(const r of s.regions){r.people.fill(0);r.mages=0;}
 run(s,100);assert.equal(S.totals(s).human,0);assert.equal(S.totals(s).mages,0);
 assert.ok(!s.events.some(e=>e.kind==='awakening'));
});

test('magic, mortality, migration and raids maintain exact human budgets and bounded carriers',()=>{
 const s=S.createWorld(42);
 for(let y=0;y<160;y++){
  const before=s.regions.map(r=>S.sum(r.people));S.step(s);
  let arrived=0,departed=0;
  for(const r of s.regions){
   const pop=S.sum(r.people);assert.equal(pop,before[r.id]+r.births-S.sum(Object.values(r.losses))+r.arrivals-r.departures);
   assert.ok(Number.isSafeInteger(r.mages)&&r.mages>=0&&r.mages<=pop);
   assert.ok(r.people.every(n=>Number.isSafeInteger(n)&&n>=0));
   arrived+=r.arrivals;departed+=r.departures;
  }
  assert.equal(arrived,departed);
 }
});

test('learning tribes exchange magic lore without capturing people; guarding tribes do not initiate raids',()=>{
 const s=S.createWorld(77);
 for(const r of s.regions){r.priority='learn';r.knowledge.magic=0;}
 const source=s.regions[18];source.mages=200;source.knowledge.magic=.8;source.priority='guard';
 run(s,30);
 assert.ok(s.events.some(e=>e.kind==='exchange'));
 assert.ok(source.neighbors.some(id=>s.regions[id].knowledge.magic>0));
 assert.ok(!s.events.some(e=>e.kind==='conflict'));
 assert.ok(s.regions.every(r=>r.arrivals===(r.migrationArrivals||0)));
});

test('old saves with early carriers retain them before the new awakening window',()=>{
 const s=S.createWorld(77),r=s.regions[18];r.mages=200;r.knowledge.magic=.5;
 const loaded=P.decode(P.encode(s,P.createClock(0)));assert.deepEqual(loaded.world,s);
 run(loaded.world,5);assert.ok(S.totals(loaded.world).mages>0);assert.equal(loaded.world.year,5);
 assert.ok(!loaded.world.events.some(e=>e.kind==='awakening'));
});
