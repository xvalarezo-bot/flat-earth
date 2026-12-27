const {test}=require('node:test');const assert=require('node:assert/strict');
const S=require('../sim.js'),P=require('../storage.js');
const advance=(s,n)=>{for(let i=0;i<n;i++)S.step(s);};
test('save/restore preserves exact future RNG, model and runtime',()=>{
 const s=S.createWorld(4);advance(s,12);const clock=P.createClock(1000);
 clock.debt=12.5;clock.speed=5;const copy=P.decode(P.encode(s,clock));
 assert.deepEqual(copy,{world:s,clock});advance(copy.world,20);advance(s,20);assert.deepEqual(copy.world,s);
});
test('offline catch-up equals uninterrupted simulation and yields in bounded chunks',()=>{
 const a=S.createWorld(8),clock=P.createClock(1000);P.accrue(clock,11250);
 assert.equal(clock.debt,10.25);let calls=0;while(clock.debt>=1){const n=P.drain(a,clock,3);assert.ok(n<=3);calls++;}
 const b=S.createWorld(8);advance(b,10);assert.deepEqual(a,b);assert.equal(calls,4);assert.equal(clock.debt,.25);
});
test('pause, speed changes and rollback never double count elapsed time',()=>{
 const c=P.createClock(1000);P.accrue(c,1500);assert.equal(c.debt,.5);
 c.speed=5;P.accrue(c,2500);assert.equal(c.debt,5.5);
 c.paused=true;P.accrue(c,9000);assert.equal(c.debt,5.5);
 c.paused=false;P.accrue(c,8000);P.accrue(c,10000);assert.equal(c.debt,10.5);
 const s=S.createWorld();c.paused=true;assert.equal(P.drain(s,c,10),0);assert.equal(s.year,0);
});
test('interrupted catch-up saves outstanding debt, preserving all elapsed years',()=>{
 const s=S.createWorld(1),c=P.createClock(0);P.accrue(c,20000);P.drain(s,c,3);
 const restored=P.decode(P.encode(s,c));P.accrue(restored.clock,25000);
 while(restored.clock.debt>=1)P.drain(restored.world,restored.clock,7);
 const b=S.createWorld(1);advance(b,25);assert.deepEqual(restored.world,b);
});
test('invalid, oversized, nonfinite and structurally corrupt saves are rejected',()=>{
 assert.throws(()=>P.decode('{'));assert.throws(()=>P.decode('{}'));
 for(const corrupt of [x=>x.world.regions[0].people[1]=-1,x=>x.world.regions[0].neighbors=[900],x=>x.world.rng='bad',x=>x.clock.debt=1e100,x=>x.world.regions[0].knowledge.fire=9,x=>x.world.regions[0].name='<script>',x=>x.world.regions[0].animals.hare=[],x=>x.world.history[0].human=null]){
  const x=JSON.parse(P.encode(S.createWorld(),P.createClock(0)));corrupt(x);assert.throws(()=>P.decode(JSON.stringify(x)));
 }
 assert.throws(()=>P.decode(' '.repeat(5000001)));
});
test('year and backlog boundaries prevent unsafe integer overflow',()=>{
 const s=S.createWorld(),c=P.createClock(0);c.debt=1;assert.throws(()=>P.drain(s,c,Infinity));
 P.accrue(c,Number.NaN);assert.equal(c.lastWall,0);assert.equal(c.debt,1);
});
test('fractional elapsed time and saved speed survive repeated save/restore cycles',()=>{
 let s=S.createWorld(42),c=P.createClock(0);c.speed=5;
 for(let i=1;i<=20;i++){P.accrue(c,i*150);P.drain(s,c,2);const data=P.decode(P.encode(s,c));s=data.world;c=data.clock;}
 assert.equal(s.year,15);assert.equal(c.debt,0);const expected=S.createWorld(42);advance(expected,15);assert.deepEqual(s,expected);
});
test('large offline gaps preserve debt while respecting the numeric safety ceiling',()=>{
 const s=S.createWorld(),c=P.createClock(0);P.accrue(c,Number.MAX_SAFE_INTEGER);
 assert.equal(c.debt,P.MAX_YEARS);assert.equal(P.drain(s,c,4),4);assert.equal(c.debt,P.MAX_YEARS-4);
 s.year=P.MAX_YEARS-1;c.debt=100;assert.equal(P.drain(s,c,4),1);assert.equal(c.paused,true);assert.equal(s.year,P.MAX_YEARS);
});

test('normal-speed year boundaries are independent of 100 ms frame cadence',()=>{
 const a=S.createWorld(42),b=S.createWorld(42),ac=P.createClock(0),bc=P.createClock(0);
 for(let second=1;second<=5;second++){
  P.accrue(ac,second*1000);P.drain(a,ac);
  for(let frame=1;frame<=10;frame++){P.accrue(bc,(second-1)*1000+frame*100);P.drain(b,bc);}
  assert.equal(b.year,second,'ten tenths must complete one year');assert.equal(bc.debt,0);
 }
 assert.deepEqual(b,a);
});
test('JSON object key order does not change seeded animal demography after import',()=>{
 const s=S.createWorld(42);advance(s,12);const raw=JSON.parse(P.encode(s,P.createClock(0)));
 for(const r of raw.world.regions)r.animals=Object.fromEntries(Object.entries(r.animals).reverse());
 const reordered=P.decode(JSON.stringify(raw)).world;advance(s,3);advance(reordered,3);
 assert.deepEqual(reordered,s);
});
