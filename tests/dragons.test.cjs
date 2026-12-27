const {test}=require('node:test'),assert=require('node:assert/strict');
const S=require('../sim.js'),P=require('../storage.js');
const clone=x=>JSON.parse(JSON.stringify(x));
function at(year,seed=42){const s=S.createWorld(seed);S.step(s);s.year=year;s.history.at(-1).year=year;s.events=[];s.dragons=S.livingDragons(s);for(const d of s.dragons)d.lastAttack=d.nextWake-100;return s;}
function attackWorld(mages=0){const s=at(999);for(const r of s.regions){r.people.fill(0);r.people[30]=10000;r.mages=mages;r.knowledge.magic=1;r.food=r.water=80000;r.fertility=r.spring=1;r.fire=0;r.arrivals=r.departures=0;r.losses={};}s.year=1000;return s;}
test('dragon schedule: exact birth, waking, 100-year sleep and death before age-10000 attack',()=>{
 const s=at(999);assert.equal(s.dragons.length,0);S.step(s);
 assert.equal(s.dragons.length,1);let d=s.dragons[0];assert.equal(d.born,1000);assert.equal(d.lastAttack,1000);assert.equal(d.nextWake,1100);assert.equal(S.dragonState(s,d),'attacking');
 S.step(s);assert.equal(S.dragonState(s,d),'sleeping');
 s.year=1099;S.step(s);assert.equal(d.lastAttack,1100);assert.equal(d.nextWake,1200);
 const late=at(10999);assert.equal(late.dragons.length,10);S.step(late);
 assert.equal(late.dragons.length,10);assert.ok(!late.dragons.some(d=>d.born===1000));assert.equal(late.dragons.at(-1).born,11000);
 assert.equal(late.events.filter(e=>e.kind==='dragon-attack').length,10);
 assert.equal(late.events.filter(e=>e.kind==='dragon-death').length,1);
 assert.ok(late.events.some(e=>e.kind==='dragon-birth'));
});
test('attacks cause bounded actual losses, persistent fire and conserved real migration',()=>{
 const s=attackWorld(),before=clone(s),totals=S.totals(s);S.updateDragons(s);
 const d=s.dragons[0],r=s.regions[d.region];assert.ok(r.fire>0);assert.ok(r.losses.dragon>0);assert.ok(r.dragonDepartures>0);
 assert.equal(S.totals(s).human,totals.human-r.losses.dragon);
 for(const region of s.regions){assert.equal(S.sum(region.people),S.sum(before.regions[region.id].people)-(region.losses.dragon||0)+region.arrivals-region.departures);assert.ok(region.mages<=S.sum(region.people));}
 assert.equal(s.regions.reduce((n,r)=>n+r.arrivals,0),r.departures);
 for(const k of Object.keys(r.animals)){const dead=r.animalLosses[k].dragon;assert.ok(dead>0&&dead<=S.sum(before.regions[r.id].animals[k]));assert.equal(S.totals(s)[k],totals[k]-dead);}
 assert.ok(s.events.some(e=>e.kind==='dragon-attack'&&e.text.includes(String(r.losses.dragon))));
 assert.ok(s.events.some(e=>e.kind==='dragon-sleep'));
});
test('local carriers measurably mitigate human and animal deaths and fire; lore alone cannot',()=>{
 const bare=attackWorld(),warded=attackWorld(100);S.updateDragons(bare);S.updateDragons(warded);
 const a=bare.regions[bare.dragons[0].region],b=warded.regions[warded.dragons[0].region];assert.equal(a.id,b.id);
 assert.ok(b.losses.dragon<a.losses.dragon);assert.ok(b.fire<a.fire);assert.ok(b.dragonDepartures<a.dragonDepartures);
 for(const k of Object.keys(a.animals))assert.ok(b.animalLosses[k].dragon<a.animalLosses[k].dragon);
 const noLore=attackWorld();for(const r of noLore.regions)r.knowledge.magic=0;S.updateDragons(noLore);assert.equal(noLore.regions[a.id].losses.dragon,a.losses.dragon);
});
test('blocked destinations and empty/extinct cohorts never manufacture migration or lives',()=>{
 for(const empty of [false,true]){const s=attackWorld();for(const r of s.regions){r.food=r.water=0;if(empty){r.people.fill(0);r.mages=0;for(const a of Object.values(r.animals))a.fill(0);}}
 S.updateDragons(s);assert.equal(s.regions.reduce((n,r)=>n+r.departures,0),0);
 if(empty)for(const n of Object.values(S.totals(s)))assert.equal(n,0);
 assert.ok(s.regions.every(r=>r.people.every(n=>n>=0)&&r.mages>=0));}
});
test('multiple dragons replay through save/import and interrupted catch-up with exact RNG and debt',()=>{
 const original=at(1998),clock=P.createClock(0);P.accrue(clock,203250);
 let resumed=P.decode(P.encode(original,clock));P.drain(resumed.world,resumed.clock,3);
 resumed=P.decode(P.encode(resumed.world,resumed.clock));
 while(resumed.clock.debt>=1){P.drain(resumed.world,resumed.clock,17);resumed=P.decode(P.encode(resumed.world,resumed.clock));}
 for(let i=0;i<203;i++)S.step(original);
 assert.deepEqual(resumed.world,original);assert.equal(resumed.clock.debt,.25);assert.equal(resumed.world.dragons.length,2);
});
test('annual accounting includes dragon human deaths, animal deaths and actual transfers',()=>{
 const s=at(999);for(let i=0;i<102;i++){
 const before=clone(s.regions);S.step(s);
 for(const r of s.regions){assert.equal(S.sum(r.people),S.sum(before[r.id].people)+r.births-S.sum(Object.values(r.losses))+r.arrivals-r.departures);
 for(const k of Object.keys(r.animals))assert.equal(S.sum(r.animals[k]),S.sum(before[r.id].animals[k])+r.animalBirths[k]-S.sum(Object.values(r.animalLosses[k])));}
 assert.doesNotThrow(()=>P.decode(P.encode(s,P.createClock(0))));}
});
test('each dragon attacks exactly 100 times across its entire lifespan, never between wakes or twice on reload',()=>{
 const s=at(999);for(const r of s.regions){r.people.fill(0);r.mages=0;for(const a of Object.values(r.animals))a.fill(0);}
 let attacks=0,births=0,deaths=0;const territories=new Set();
 for(let year=1000;year<=11000;year++){
 s.year=year;S.updateDragons(s);const events=s.events.filter(e=>e.year===year);
 const first=events.filter(e=>e.kind==='dragon-attack'&&e.text.startsWith('Dragon 1 '));
 if(first.length){attacks++;territories.add(first[0].region);assert.equal((year-1000)%100,0);}
 births+=events.filter(e=>e.kind==='dragon-birth'&&e.text.startsWith('Dragon 1 ')).length;
 deaths+=events.filter(e=>e.kind==='dragon-death'&&e.text.startsWith('Dragon 1 ')).length;
 const before=clone(s);S.updateDragons(s);assert.deepEqual(s,before,'same-year processing must be idempotent');
 }
 assert.equal(attacks,100);assert.equal(births,1);assert.equal(deaths,1);assert.ok(territories.size>20);
});
test('simultaneous dragons use sequential real survivors and reserve destination capacity',()=>{
 const s=at(10999);s.year=11000;
 for(const r of s.regions){r.people.fill(0);r.people[17]=900;r.people[30]=100;r.mages=100;r.food=r.water=10000;r.spring=r.fertility=.026;r.losses={};r.arrivals=r.departures=0;r.dragonArrivals=r.dragonDepartures=0;r.fire=0;r.animalLosses={};}
 const before=clone(s);S.updateDragons(s);assert.equal(s.dragons.length,10);
 for(const r of s.regions){assert.equal(S.sum(r.people),1000-(r.losses.dragon||0)+r.arrivals-r.departures);assert.ok(S.sum(r.people)<=1040);assert.ok(r.mages>=0&&r.mages<=S.sum(r.people));assert.ok(r.people.every(n=>n>=0&&Number.isInteger(n)));
 for(const k of S.ANIMALS)assert.equal(S.sum(r.animals[k]),S.sum(before.regions[r.id].animals[k])-(r.animalLosses[k]?.dragon||0));}
 assert.equal(S.sum(s.regions.map(r=>r.arrivals)),S.sum(s.regions.map(r=>r.departures)));
 assert.ok(s.regions.some(r=>r.arrivals>0));
});
test('dragon fire carries into the next seasons and burns real resources and populations',()=>{
 const s=attackWorld();S.updateDragons(s);const r=s.regions[s.dragons[0].region],unburned=clone(s);unburned.regions[r.id].fire=0;
 S.step(s);S.step(unburned);assert.ok(r.losses.fire>unburned.regions[r.id].losses.fire);assert.ok(r.vegetation<unburned.regions[r.id].vegetation);
});
test('untrained local carriers help, remote carriers do not, and unsafe refuges receive nobody',()=>{
 const bare=attackWorld();S.updateDragons(bare);const id=bare.dragons[0].region;
 const untrained=attackWorld(100);for(const r of untrained.regions)r.knowledge.magic=0;S.updateDragons(untrained);
 assert.ok(untrained.regions[id].losses.dragon<bare.regions[id].losses.dragon);
 const remote=attackWorld();for(const r of remote.regions)if(r.id!==id)r.mages=100;S.updateDragons(remote);
 assert.equal(remote.regions[id].losses.dragon,bare.regions[id].losses.dragon);
 const blocked=attackWorld();for(const n of blocked.regions[id].neighbors)blocked.regions[n].fire=.3;S.updateDragons(blocked);
 assert.equal(blocked.regions[id].departures,0);
});
