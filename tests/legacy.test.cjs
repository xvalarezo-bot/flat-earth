const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),{execFileSync}=require('node:child_process');
const S=require('../sim.js'),P=require('../storage.js');
// Execute the actual published model from local git; no remote or fixture reconstruction.
const context=vm.createContext({});vm.runInContext(execFileSync('git',['show','9cb0dec:sim.js'],{encoding:'utf8'}),context);
const old=context.FlatSim,plain=x=>JSON.parse(JSON.stringify(x));
function legacy(year){const s=old.createWorld(42);if(year){old.step(s);s.year=year;s.history.at(-1).year=year;}return plain(s);}
test('original public 9cb0dec saves migrate once with original cohorts, year, RNG and extinction intact',()=>{
 for(const year of [0,999,1000,1001,10999,11000,1000000000]){
 const s=legacy(year);if(year){for(const r of s.regions)r.animals.wolf.fill(0);s.extinct.wolf=1;}
 assert.ok(s.regions.every(r=>r.migrationDepartures===undefined));
 const loaded=P.decode(P.encode(s,P.createClock(100))),w=loaded.world;
 assert.equal(w.version,2);assert.equal(w.additionsYear,year);assert.equal(w.year,s.year);assert.equal(w.rng,s.rng);assert.equal(w.seed,s.seed);assert.deepEqual(w.extinct,s.extinct);
 for(const r of s.regions){const n=w.regions[r.id];for(const key of Object.keys(r)){if(key!=='animals')assert.deepEqual(n[key],r[key],key);}
 for(const k of Object.keys(r.animals))assert.deepEqual(n.animals[k],r.animals[k]);assert.ok(S.sum(n.animals.cow)>0&&S.sum(n.animals.horse)>0);}
 assert.equal(w.dragons.length,Math.min(10,Math.floor(year/1000)));assert.ok(w.dragons.every(d=>d.born<=year&&d.born+10000>year&&d.nextWake>year&&d.lastAttack===null));
 assert.ok(!w.events.some(e=>e.kind==='dragon-attack'));assert.ok(w.events.some(e=>e.kind==='introduction'));
 for(let i=0;i<s.history.length;i++)for(const k of Object.keys(s.history[i]))assert.equal(w.history[i][k],s.history[i][k]);
 assert.equal(w.history.at(-1).cow,S.totals(w).cow);assert.equal(w.history.at(-1).horse,S.totals(w).horse);
 assert.deepEqual(P.decode(P.encode(w,loaded.clock)),loaded);
 assert.deepEqual(P.decode(P.encode(s,P.createClock(100))),loaded);
 }
});
test('legacy late load then boundary catch-up equals uninterrupted replay, including resaved debt',()=>{
 const c=P.createClock(0),a=P.decode(P.encode(legacy(10998),c));const b=P.decode(P.encode(legacy(10998),c));
 P.accrue(a.clock,104250);P.drain(a.world,a.clock,3);let resumed=P.decode(P.encode(a.world,a.clock));
 while(resumed.clock.debt>=1){P.drain(resumed.world,resumed.clock,9);resumed=P.decode(P.encode(resumed.world,resumed.clock));}
 for(let i=0;i<104;i++)S.step(b.world);assert.deepEqual(resumed.world,b.world);assert.equal(resumed.clock.debt,.25);
});
test('legacy extinction remains absorbing and new herds are not reintroduced on reload',()=>{
 const s=legacy(12000);for(const r of s.regions){r.people.fill(0);r.mages=0;for(const a of Object.values(r.animals))a.fill(0);}s.extinct={human:1,hare:1,deer:1,wolf:1,bear:1};
 let w=P.decode(P.encode(s,P.createClock(0))).world;for(const r of w.regions){r.animals.cow.fill(0);r.animals.horse.fill(0);}S.step(w);
 for(let i=0;i<3;i++){w=P.decode(P.encode(w,P.createClock(0))).world;S.step(w);}
 for(const k of Object.keys(S.SPECIES))assert.equal(S.totals(w)[k],0);assert.equal(Object.keys(w.extinct).length,7);
});
test('untrusted saves reject invalid new cohorts, dragon schedules, ledgers and prototype keys',()=>{
 const w=P.decode(P.encode(legacy(11000),P.createClock(0))).world;
 for(const corrupt of [x=>x.dragons.push(x.dragons[0]),x=>x.dragons.pop(),x=>x.dragons[0].nextWake++,x=>x.dragons[0].born=0,x=>x.dragons[0].region=37,x=>x.dragons[0].lastAttack=11001,x=>x.additionsYear=11001,x=>x.regions[0].animals.cow[0]=-1,x=>x.regions[0].animals.horse=[],x=>x.history[0].horse='bad',x=>x.extinct.cow=1,x=>x.regions[0].dragonDepartures=1,x=>x.regions[0].animalLosses={cow:{dragon:-1}}]){
 const x=plain(w);corrupt(x);assert.throws(()=>P.decode(P.encode(x,P.createClock(0))));}
 const raw=P.encode(w,P.createClock(0));assert.throws(()=>P.decode(raw.replace('"extinct":{}','"extinct":{"__proto__":1}')));
 const old=legacy(1000);old.regions[0].animals.cow=[1];assert.throws(()=>P.decode(P.encode(old,P.createClock(0))));
});
test('direct public saves also receive later magic and migration behavior without prerequisite upgrades',()=>{
 const s=legacy(900);s.events=[];
 for(const r of s.regions){r.people.fill(0);r.people[65]=5000;r.mages=0;r.knowledge.magic=0;}
 s.regions[18].spring=0;s.regions[18].water=0;
 const w=P.decode(P.encode(s,P.createClock(0))).world;S.step(w);
 assert.ok(w.regions[18].migrationDepartures>0);assert.ok(S.totals(w).mages>0);
 assert.equal(S.sum(w.regions.map(r=>r.births)),0);assert.ok(w.events.some(e=>e.kind==='awakening'));
});
test('history cannot place introduced animals or their extinction before introduction',()=>{
 const w=P.decode(P.encode(legacy(1000),P.createClock(0))).world;
 const history=plain(w);history.history[0].cow=1;assert.throws(()=>P.decode(P.encode(history,P.createClock(0))));
 const extinct=plain(w);for(const r of extinct.regions)r.animals.cow.fill(0);extinct.extinct.cow=999;assert.throws(()=>P.decode(P.encode(extinct,P.createClock(0))));
});
