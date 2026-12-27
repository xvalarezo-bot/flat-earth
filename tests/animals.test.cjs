const {test}=require('node:test'),assert=require('node:assert/strict');
const S=require('../sim.js'),P=require('../storage.js'),V=require('../region-view.js');
test('one million total humans and six living animal species start across varied seeds',()=>{
 for(const seed of [0,1,42,20261226,4294967295]){const s=S.createWorld(seed),t=S.totals(s);assert.equal(Object.keys(S.SPECIES).reduce((n,k)=>n+t[k],0),1000000);assert.equal(Object.keys(S.SPECIES).reduce((n,k)=>n+s.history[0][k],0),1000000);assert.ok(t.human>300000&&t.human<600000);
 for(const r of s.regions)for(const k of ['cow','horse']){assert.equal(r.animals[k].length,S.SPECIES[k].life+1);assert.ok(S.sum(r.animals[k])>0);assert.equal(V.sampleRegion(s,r.id).representatives.filter(p=>p.species===k).length,8);}
 assert.deepEqual(P.decode(P.encode(s,P.createClock(0))).world,s);}
});
test('cows and horses breed, age, graze, suffer fire and remain extinct after save/reload',()=>{
 for(const k of ['cow','horse']){const a=S.createWorld(42),b=S.createWorld(42),initial=S.sum(a.regions[0].animals[k]);
 for(const r of b.regions)r.animals[k].fill(0);
 S.step(a);S.step(b);assert.ok(a.regions.some(r=>r.animals[k][0]>0));assert.ok(S.sum(a.regions[0].animals[k])!==initial);assert.ok(a.regions[0].vegetation<b.regions[0].vegetation);assert.ok(a.regions[0].animalLosses[k].ecology>0);assert.equal(b.extinct[k],1);
 const loaded=P.decode(P.encode(b,P.createClock(0))).world;for(let i=0;i<20;i++)S.step(loaded);assert.equal(S.totals(loaded)[k],0);assert.equal(loaded.extinct[k],1);
 const fire=S.createWorld(42);fire.regions[0].fire=1;S.step(fire);assert.ok(fire.regions[0].animalLosses[k].ecology>a.regions[0].animalLosses[k].ecology);
 const elders=S.createWorld(42);for(const r of elders.regions){r.animals[k].fill(0);r.animals[k][S.SPECIES[k].life]=100;}S.step(elders);assert.equal(S.totals(elders)[k],0);}
});
