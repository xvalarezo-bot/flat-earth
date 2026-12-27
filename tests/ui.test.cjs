// Local integration harness: executes the actual browser scripts and event handlers.
// Minimal DOM/storage/clock doubles; no browser binary, packages, or network required.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const S=require('../sim.js'),P=require('../storage.js');
const root=path.join(__dirname,'..');
class Element {
 constructor(tag='DIV'){this.tagName=tag.toUpperCase();this.attrs={};this.children=[];this.listeners={};this.value='';this.textContent='';this.innerHTML='';this.open=false;this.files=[];this.classList={toggle(){},add(){},remove(){}};}
 setAttribute(k,v){this.attrs[k]=String(v);}appendChild(e){this.children.push(e);e.parent=this;return e;}replaceChildren(){this.children=[];}
 addEventListener(k,fn){(this.listeners[k]??=[]).push(fn);}async fire(k,props={}){for(const fn of this.listeners[k]||[])await fn({target:this,preventDefault(){},stopPropagation(){},...props});}
 closest(){return null;}focus(){this.focused=true;}showModal(){this.open=true;}close(){this.open=false;}remove(){}click(){return this.fire('click');}getBoundingClientRect(){return {width:800,height:690};}setPointerCapture(){}
}
function boot(saved=null,{unavailable=false,reducedMotion=false}={}){
 let now=100000,raf;
 const ids=new Map(),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 for(const m of html.matchAll(/<([a-z][\w-]*)\b[^>]*\bid="([^"]+)"[^>]*>/g)){const e=new Element(m[1]);ids.set(m[2],e);}
 ids.get('chart-mode').value='human';ids.get('layer').value='biome';ids.get('speed').value='1';ids.get('seed').value='20261226';
 const document=new Element('document');document.body=new Element('body');document.getElementById=id=>{assert.ok(ids.has(id),'Unknown HTML id: '+id);return ids.get(id);};document.createElementNS=(_,tag)=>new Element(tag);document.createElement=tag=>new Element(tag);
 const map=new Map(saved?[['earthfall.autosave.v1',saved]]:[]),window=new Element('window');
 const localStorage={getItem(k){if(unavailable)throw Error('Blocked');return map.get(k)||null;},setItem(k,v){if(unavailable)throw Error('Blocked');map.set(k,v);}};
 window.matchMedia=()=>({matches:reducedMotion,addEventListener(){}});
 const context=vm.createContext({document,window,localStorage,console,Date:{now:()=>now},performance:{now:()=>0},requestAnimationFrame:f=>raf=f,setTimeout:f=>{f();return 1;},Blob,URL,confirm:()=>true});
 for(const name of ['sim.js','storage.js','region-view.js','app.js'])vm.runInContext(fs.readFileSync(path.join(root,name),'utf8'),context,{filename:name});
 return {ids,map,document,window,async frame(ms){now+=ms;raf(now);},click:id=>ids.get(id).fire('click'),get saved(){return P.decode(map.get('earthfall.autosave.v1'));}};
}
test('page boots at exactly one million combined, runs, pauses and manually steps',async()=>{
 const ui=boot(),counts=[...ui.ids.get('census').innerHTML.matchAll(/class="stat-number">([\d,]+)/g)].map(m=>Number(m[1].replaceAll(',','')));
 assert.equal(counts.length,7);assert.ok(counts.every(n=>n>0));assert.equal(counts.reduce((a,b)=>a+b,0),1000000);assert.equal(ui.ids.get('year').textContent,'0');
 await ui.frame(1000);assert.equal(ui.ids.get('year').textContent,'1');await ui.click('pause');
 await ui.frame(10000);assert.equal(ui.ids.get('year').textContent,'1');await ui.click('step');assert.equal(ui.ids.get('year').textContent,'2');
 assert.equal(ui.saved.clock.paused,true);assert.equal(ui.saved.world.year,2);
});
test('actual UI restores elapsed years in bounded frames and can pause backlog',async()=>{
 const s=S.createWorld(5),c=P.createClock(0),ui=boot(P.encode(s,c));
 assert.equal(ui.ids.get('catchup').hidden,false);await ui.frame(0);assert.equal(Number(ui.ids.get('year').textContent),12);
 await ui.click('pause');await ui.frame(5000);assert.equal(ui.saved.world.year,12);assert.equal(ui.saved.clock.debt,88);
 await ui.click('pause');for(let i=0;i<8;i++)await ui.frame(200);
 assert.ok(ui.saved.world.year>=12);
 await ui.click('save');const expected=S.createWorld(5);for(let i=0;i<ui.saved.world.year;i++)S.step(expected);assert.deepEqual(ui.saved.world,expected);
});
test('map keyboard selection and priority controls change the inspected tribe',async()=>{
 const ui=boot();await ui.click('pause');const prior=ui.ids.get('region-name').textContent;
 await ui.ids.get('map').fire('keydown',{key:'ArrowRight'});assert.notEqual(ui.ids.get('region-name').textContent,prior);
 ui.ids.get('priority').value='learn';await ui.ids.get('priority').fire('change');assert.equal(ui.saved.world.regions[19].priority,'learn');
 ui.ids.get('layer').value='magic';await ui.ids.get('layer').fire('change');
 assert.match(ui.ids.get('snapshot').textContent,/Year 0/);assert.match(ui.ids.get('region-detail').innerHTML,/Age cohorts/);
});
test('manual checkpoint is separate from autosave and restores paused state',async()=>{
 const ui=boot();await ui.click('pause');await ui.click('save');await ui.click('step');assert.equal(ui.saved.world.year,1);
 await ui.click('restore');assert.equal(ui.saved.world.year,0);assert.equal(ui.saved.clock.paused,true);
});
test('bad autosaves are protected, rejected imports preserve the active world',async()=>{
 const ui=boot('broken');await ui.frame(6000);assert.equal(ui.map.get('earthfall.autosave.v1'),'broken');
 assert.match(ui.ids.get('save-status').textContent,/protected/);
 ui.ids.get('import').files=[{size:2,text:async()=>'{}'}];await ui.ids.get('import').fire('change');assert.match(ui.ids.get('save-status').textContent,/rejected/);assert.equal(ui.map.get('earthfall.autosave.v1'),'broken');
});
test('storage errors remain visible while simulation remains playable',async()=>{
 const ui=boot(null,{unavailable:true});await ui.click('save');assert.match(ui.ids.get('save-status').textContent,/storage unavailable/);
 await ui.frame(1000);assert.equal(ui.ids.get('year').textContent,'1');
});
test('new seed resets all technology and combined population; chart modes render real data',async()=>{
 const ui=boot();await ui.frame(1000);ui.ids.get('seed').value='17';await ui.ids.get('new-form').fire('submit');
 assert.equal(ui.saved.world.seed,17);const totals=S.totals(ui.saved.world);
 assert.equal(Object.keys(S.SPECIES).reduce((n,k)=>n+totals[k],0),1000000);assert.equal(ui.saved.world.year,0);
 for(const r of ui.saved.world.regions){assert.ok(Object.values(r.knowledge).every(n=>n===0));assert.equal(r.shelters,0);assert.equal(r.tools,0);assert.equal(r.mages,0);}
 ui.ids.get('chart-mode').value='animals';await ui.ids.get('chart-mode').fire('change');assert.match(ui.ids.get('chart').attrs['aria-label'],/Wolves/);
 ui.ids.get('chart-mode').value='extinct';await ui.ids.get('chart-mode').fire('change');assert.match(ui.ids.get('chart').attrs['aria-label'],/Extinct species: 0/);
});
test('new world, priority and import never hide a failed persistence warning',async()=>{
 const ui=boot(null,{unavailable:true});ui.ids.get('priority').value='learn';await ui.ids.get('priority').fire('change');
 assert.match(ui.ids.get('save-status').textContent,/storage unavailable|unsaved/i);
 ui.ids.get('seed').value='123';await ui.ids.get('new-form').fire('submit');assert.match(ui.ids.get('save-status').textContent,/storage unavailable|unsaved/i);
 const raw=P.encode(S.createWorld(66),P.createClock(100000));ui.ids.get('import').files=[{size:raw.length,text:async()=>raw}];await ui.ids.get('import').fire('change');
 assert.match(ui.ids.get('save-status').textContent,/storage unavailable|unsaved/i);
 assert.match(ui.ids.get('chart-caption').textContent,/seed 66/);
});
test('yearly snapshot and regional details show ordinary migration separately from captives',async()=>{
 const s=S.createWorld(42);s.regions[18].spring=0;s.regions[18].water=0;
 const c=P.createClock(100000);c.paused=true;
 const ui=boot(P.encode(s,c));await ui.click('step');
 const r=ui.saved.world.regions[18];assert.ok(r.migrationDepartures>0);
 assert.match(ui.ids.get('region-detail').innerHTML,new RegExp(`Migration: 0 arrived, ${r.migrationDepartures.toLocaleString('en-US')} departed`));
 assert.match(ui.ids.get('region-detail').innerHTML,/Captives: 0 arrived, 0 departed/);
 const moved=ui.saved.world.regions.reduce((n,r)=>n+r.migrationDepartures,0);
 assert.ok(ui.ids.get('snapshot').textContent.includes(`${moved.toLocaleString('en-US')} people migrated`));
 assert.match(ui.ids.get('events').innerHTML,/migration/);
});
test('legacy transfer counts render as captives without NaN or fictional migration',()=>{
 const s=S.createWorld(42);s.regions[18].arrivals=7;s.regions[18].departures=3;
 const c=P.createClock(100000);c.paused=true;
 const ui=boot(P.encode(s,c)),detail=ui.ids.get('region-detail').innerHTML;
 assert.match(detail,/Migration: 0 arrived, 0 departed/);
 assert.match(detail,/Captives: 7 arrived, 3 departed/);
 assert.doesNotMatch(detail,/NaN|undefined/);assert.doesNotMatch(ui.ids.get('snapshot').textContent,/people migrated/);
});

const descendants=e=>[e,...e.children.flatMap(descendants)];
const samples=ui=>descendants(ui.ids.get('region-scene')).filter(e=>e.attrs['data-sample']);
test('region entry, animation and exit are read-only and keep the exact regional census visible',async()=>{
 const ui=boot();await ui.click('pause');await ui.click('save');const before=ui.saved.world;
 await ui.click('enter-region');assert.equal(ui.ids.get('atlas-view').hidden,true);assert.equal(ui.ids.get('region-view').hidden,false);
 assert.ok(ui.ids.get('back-atlas').focused);assert.match(ui.ids.get('sample-note').textContent,/sample/i);
 assert.ok(samples(ui).length>0&&samples(ui).length<=60);
 const r=before.regions[18],census=ui.ids.get('region-census').innerHTML;
 for(const n of [S.sum(r.people),...Object.values(r.animals).map(S.sum)])assert.ok(census.includes(n.toLocaleString('en-US')));
 const paused=samples(ui).map(e=>e.attrs.transform);await ui.frame(400);assert.deepEqual(samples(ui).map(e=>e.attrs.transform),paused);
 await ui.click('save');assert.deepEqual(ui.saved.world,before);
 await ui.click('pause');await ui.frame(100);const a=samples(ui).map(e=>e.attrs.transform);await ui.frame(100);assert.notDeepEqual(samples(ui).map(e=>e.attrs.transform),a);
 await ui.click('save');assert.deepEqual(ui.saved.world,before,'sub-year animation must not advance or mutate simulation');
 await ui.document.fire('keydown',{key:'Escape'});assert.equal(ui.ids.get('atlas-view').hidden,false);assert.ok(ui.ids.get('enter-region').focused);
});

test('touch-compatible buttons navigate regions, retain pause/step controls and reset on new world',async()=>{
 const ui=boot();await ui.click('enter-region');const name=ui.ids.get('region-view-title').textContent;
 await ui.click('region-next');assert.notEqual(ui.ids.get('region-view-title').textContent,name);
 await ui.click('region-prev');assert.equal(ui.ids.get('region-view-title').textContent,name);
 await ui.frame(1000);assert.equal(ui.ids.get('year').textContent,'1');
 await ui.click('pause');await ui.click('step');assert.equal(ui.ids.get('year').textContent,'2');
 await ui.click('back-atlas');assert.equal(ui.ids.get('region-view').hidden,true);
 await ui.ids.get('map').fire('keydown',{key:'Enter'});assert.equal(ui.ids.get('region-view').hidden,false);
 ui.ids.get('seed').value='123';await ui.ids.get('new-form').fire('submit');assert.equal(ui.ids.get('region-view').hidden,true);
});

test('legacy empty regions show no ghosts and weather effects follow stored state',async()=>{
 const s=S.createWorld(42),r=s.regions[18];
 for(const ages of [r.people,...Object.values(r.animals)])ages.fill(0);
 r.fire=.6;r.weather.rain=1.1;r.weather.lightning=true;
 const c=P.createClock(100000);c.paused=true;
 const ui=boot(P.encode(s,c));await ui.click('enter-region');assert.equal(samples(ui).length,0);
 assert.match(ui.ids.get('scene-summary').textContent,/No living/i);
 assert.ok(descendants(ui.ids.get('region-scene')).some(e=>e.attrs['data-effect']==='fire'));
 assert.ok(descendants(ui.ids.get('region-scene')).some(e=>e.attrs['data-effect']==='rain'));
 assert.doesNotMatch(ui.ids.get('region-census').innerHTML,/NaN|undefined/);
 await ui.click('region-next');assert.ok(samples(ui).length>0);
 assert.ok(!descendants(ui.ids.get('region-scene')).some(e=>e.attrs['data-effect']));
});

test('magic stays visible on a burning atlas region and sampled carriers are labeled in region view',async()=>{
 const s=S.createWorld(42),r=s.regions[18];r.mages=3;r.knowledge.magic=.5;r.fire=.5;r.priority='guard';
 const c=P.createClock(100000);c.paused=true;const ui=boot(P.encode(s,c));
 const hex=descendants(ui.ids.get('map')).find(e=>e.attrs['data-region']==='18');
 assert.ok(descendants(hex).some(e=>e.textContent.includes('✧')),'fire must not hide magic indicator');
 await ui.click('enter-region');assert.equal(samples(ui).filter(e=>e.attrs['data-mage']==='true').length,3);
 assert.match(ui.ids.get('region-census').innerHTML,/3.*magic/s);assert.match(ui.ids.get('magic-reaction').textContent,/defen|protect/i);
 ui.ids.get('priority').value='learn';await ui.ids.get('priority').fire('change');assert.match(ui.ids.get('magic-reaction').textContent,/peaceful|lore/i);
});

test('reduced motion and the motion toggle freeze samples without changing the year rate',async()=>{
 const ui=boot(null,{reducedMotion:true});await ui.click('enter-region');const a=samples(ui).map(e=>e.attrs.transform);
 await ui.frame(300);assert.deepEqual(samples(ui).map(e=>e.attrs.transform),a);assert.equal(ui.ids.get('motion-toggle').attrs['aria-pressed'],'false');
 await ui.click('motion-toggle');await ui.frame(200);assert.notDeepEqual(samples(ui).map(e=>e.attrs.transform),a);
 await ui.click('motion-toggle');const b=samples(ui).map(e=>e.attrs.transform);await ui.frame(100);assert.deepEqual(samples(ui).map(e=>e.attrs.transform),b);
 await ui.frame(400);assert.equal(ui.ids.get('year').textContent,'1');
});

test('view navigation and animation cadence leave multi-year replay identical to atlas-only play',async()=>{
 const s=S.createWorld(42);for(let i=0;i<75;i++)S.step(s);
 const c=P.createClock(100000),raw=P.encode(s,c),atlas=boot(raw),region=boot(raw);
 await region.click('enter-region');
 for(let year=0;year<5;year++){
  await atlas.frame(1000);
  for(let frame=0;frame<10;frame++)await region.frame(100);
  await region.click('region-next');
 }
 await atlas.click('save');await region.click('save');assert.deepEqual(region.saved.world,atlas.saved.world);
 const expected=structuredClone(s);for(let i=0;i<5;i++)S.step(expected);assert.deepEqual(region.saved.world,expected);
 const restored=P.encode(S.createWorld(17),P.createClock(105000));
 region.ids.get('import').files=[{size:restored.length,text:async()=>restored}];await region.ids.get('import').fire('change');
 assert.equal(region.ids.get('region-view').hidden,true);assert.equal(samples(region).length,0);
 await region.click('enter-region');assert.match(region.ids.get('scene-weather').textContent,/Arrival/);
});

test('cows and horses appear in census, history charts and distinct regional samples',async()=>{
 const ui=boot();await ui.click('pause');await ui.click('enter-region');
 for(const [key,label] of [['cow','Cows'],['horse','Horses']]){
 assert.match(ui.ids.get('census').innerHTML,new RegExp(label));assert.match(ui.ids.get('region-census').innerHTML,new RegExp(label));
 assert.equal(samples(ui).filter(e=>e.attrs['data-sample'].startsWith(key+'-')).length,8);
 }
 ui.ids.get('chart-mode').value='animals';await ui.ids.get('chart-mode').fire('change');
 assert.match(ui.ids.get('chart').attrs['aria-label'],/Cows: .*Horses:/);assert.match(ui.ids.get('history-data').innerHTML,/Cows.*Horses/s);
 assert.doesNotMatch(ui.ids.get('history-data').innerHTML,/NaN|undefined/);
});
test('living dragons are visible on every atlas overlay with sleep/attack state and chronicles',async()=>{
 const s=S.createWorld(42);S.step(s);s.year=999;s.history.at(-1).year=999;
 const c=P.createClock(100000);c.paused=true;const ui=boot(P.encode(s,c));await ui.click('step');
 const d=ui.saved.world.dragons[0],hex=descendants(ui.ids.get('map')).find(e=>e.attrs['data-region']===String(d.region));
 assert.match(hex.attrs['aria-label'],/Dragon 1.*attacking/);assert.ok(descendants(hex).some(e=>e.attrs['data-dragon-count']==='1'));
 assert.match(ui.ids.get('events').innerHTML,/dragon-attack/);assert.match(ui.ids.get('dragon-status').textContent,/1 living dragon/);
 for(const layer of ['population','magic','fire','knowledge','biome']){ui.ids.get('layer').value=layer;await ui.ids.get('layer').fire('change');assert.match(hex.attrs['aria-label'],/Dragon 1/);}
 await hex.fire('click');assert.match(ui.ids.get('region-detail').innerHTML,/Dragon 1.*attacking/s);assert.match(ui.ids.get('region-detail').innerHTML,/Dragon flight:/);
 await ui.click('step');assert.match(hex.attrs['aria-label'],/sleeping/);assert.match(ui.ids.get('region-detail').innerHTML,/1,100/);
});
test('public 9cb0dec browser autosave and file import migrate identically without duplicate herds',async()=>{
 const {execFileSync}=require('node:child_process'),ctx=vm.createContext({});vm.runInContext(execFileSync('git',['show','9cb0dec:sim.js'],{encoding:'utf8'}),ctx);
 const s=ctx.FlatSim.createWorld(42);ctx.FlatSim.step(s);s.year=10999;s.history.at(-1).year=s.year;
 const c=P.createClock(100000);c.paused=true;const raw=P.encode(s,c),browser=boot(raw),imported=boot();
 imported.ids.get('import').files=[{size:raw.length,text:async()=>raw}];await imported.ids.get('import').fire('change');await browser.click('save');
 assert.deepEqual(browser.saved.world,imported.saved.world);assert.equal(browser.saved.world.dragons.length,10);
 const reloaded=boot(P.encode(browser.saved.world,browser.saved.clock));await reloaded.click('save');assert.deepEqual(reloaded.saved.world,browser.saved.world);
 assert.doesNotMatch(imported.ids.get('region-detail').innerHTML,/NaN|undefined/);
 await imported.click('step');assert.equal(imported.saved.world.year,11000);assert.ok(!imported.saved.world.dragons.some(d=>d.id===1));
});
