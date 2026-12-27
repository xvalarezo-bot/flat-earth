const {test}=require('node:test'),assert=require('node:assert/strict');
const S=require('../sim.js');
const V=require('../region-view.js');
const freeze=o=>{Object.freeze(o);for(const v of Object.values(o))if(v&&typeof v==='object'&&!Object.isFrozen(v))freeze(v);return o;};

test('region view is a bounded, read-only sample with exact totals and carriers inside the human sample',()=>{
 const s=S.createWorld(42),r=s.regions[18];r.mages=7;r.knowledge.hunting=.5;
 const before=JSON.stringify(s),model=V.sampleRegion(freeze(s),18);
 assert.deepEqual(model.counts,{human:S.sum(r.people),...Object.fromEntries(Object.entries(r.animals).map(([k,a])=>[k,S.sum(a)]))});
 assert.equal(model.carriers,7);assert.ok(model.representatives.length<=60);
 for(const key of Object.keys(S.SPECIES))assert.ok(model.representatives.filter(p=>p.species===key).length<=model.counts[key]);
 const magic=model.representatives.filter(p=>p.mage);assert.ok(magic.length>0&&magic.length<=7);
 assert.ok(magic.every(p=>p.species==='human'));
 const first=V.frame(model,0),later=V.frame(model,2);
 assert.deepEqual(V.frame(model,0),first);assert.notDeepEqual(first,later);assert.ok(first.some(p=>p.activity==='hunting'));assert.ok(first.some(p=>p.activity==='fleeing'));
 for(let t=0;t<100;t+=.7)for(const p of V.frame(model,t)){assert.ok(p.x>=20&&p.x<=780);assert.ok(p.y>=80&&p.y<=470);}
 assert.equal(JSON.stringify(s),before,'sampling/frames must not write world or RNG');
});

test('samples never invent extinct species, non-carriers, or prey to hunt',()=>{
 const s=S.createWorld(42),r=s.regions[0];
 r.people.fill(0);r.people[30]=2;r.mages=2;r.animals.hare.fill(0);r.animals.deer.fill(0);
 const m=V.sampleRegion(s,0);
 assert.equal(m.representatives.filter(p=>p.species==='human').length,2);
 assert.equal(m.representatives.filter(p=>p.mage).length,2);
 assert.ok(!m.representatives.some(p=>['hare','deer'].includes(p.species)));
 assert.ok(!V.frame(m,2).some(p=>p.activity==='hunting'));
 for(const ages of [r.people,...Object.values(r.animals)])ages.fill(0);r.mages=0;
 assert.equal(V.sampleRegion(s,0).representatives.length,0);
});

test('weather and fire derive from latest simulated region; fire makes living samples flee',()=>{
 const s=S.createWorld(42),r=s.regions[0];r.fire=.7;r.weather={rain:1.2,thunder:true,lightning:true,temperature:15};
 const m=V.sampleRegion(s,0);assert.equal(m.fire,.7);assert.equal(m.rain,1.2);assert.equal(m.lightning,true);
 assert.ok(V.frame(m,1).every(p=>p.activity==='fleeing'));
 r.fire=0;r.weather.rain=0;r.weather.lightning=false;
 const dry=V.sampleRegion(s,0);assert.equal(dry.fire,0);assert.equal(dry.rain,0);
});

test('hunters sharing sampled prey remain individually visible instead of occupying identical positions',()=>{
 const s=S.createWorld(42);s.regions[18].knowledge.hunting=.5;
 const poses=V.frame(V.sampleRegion(s,18),2).filter(p=>p.activity==='hunting');
 assert.ok(poses.length>16,'include humans, wolves and bears sharing prey');
 assert.equal(new Set(poses.map(p=>`${p.x},${p.y}`)).size,poses.length);
});
