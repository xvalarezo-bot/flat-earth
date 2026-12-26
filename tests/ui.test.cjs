// Local integration harness: executes the actual browser scripts and event handlers.
// Minimal DOM/storage/clock doubles; no browser binary, packages, or network required.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const S=require('../sim.js'),P=require('../storage.js');
const root=path.join(__dirname,'..');
class Element {
 constructor(tag='DIV'){this.tagName=tag.toUpperCase();this.attrs={};this.children=[];this.listeners={};this.value='';this.textContent='';this.innerHTML='';this.open=false;this.files=[];this.classList={toggle(){},add(){},remove(){}};}
 setAttribute(k,v){this.attrs[k]=String(v);}appendChild(e){this.children.push(e);e.parent=this;return e;}replaceChildren(){this.children=[];}
 addEventListener(k,fn){(this.listeners[k]??=[]).push(fn);}async fire(k,props={}){for(const fn of this.listeners[k]||[])await fn({target:this,preventDefault(){},stopPropagation(){},...props});}
 closest(){return null;}focus(){}showModal(){this.open=true;}close(){this.open=false;}remove(){}click(){return this.fire('click');}getBoundingClientRect(){return {width:800,height:690};}setPointerCapture(){}
}
function boot(saved=null,{unavailable=false}={}){
 let now=100000,raf;
 const ids=new Map(),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 for(const m of html.matchAll(/<([a-z][\w-]*)\b[^>]*\bid="([^"]+)"[^>]*>/g)){const e=new Element(m[1]);ids.set(m[2],e);}
 ids.get('chart-mode').value='human';ids.get('layer').value='biome';ids.get('speed').value='1';ids.get('seed').value='20261226';
 const document=new Element('document');document.body=new Element('body');document.getElementById=id=>{assert.ok(ids.has(id),'Unknown HTML id: '+id);return ids.get(id);};document.createElementNS=(_,tag)=>new Element(tag);document.createElement=tag=>new Element(tag);
 const map=new Map(saved?[['earthfall.autosave.v1',saved]]:[]),window=new Element('window');
 const localStorage={getItem(k){if(unavailable)throw Error('Blocked');return map.get(k)||null;},setItem(k,v){if(unavailable)throw Error('Blocked');map.set(k,v);}};
 const context=vm.createContext({document,window,localStorage,console,Date:{now:()=>now},performance:{now:()=>0},requestAnimationFrame:f=>raf=f,setTimeout:f=>{f();return 1;},Blob,URL,confirm:()=>true});
 for(const name of ['sim.js','storage.js','app.js'])vm.runInContext(fs.readFileSync(path.join(root,name),'utf8'),context,{filename:name});
 return {ids,map,document,window,async frame(ms){now+=ms;raf(now);},click:id=>ids.get(id).fire('click'),get saved(){return P.decode(map.get('earthfall.autosave.v1'));}};
}
test('page boots at exactly one million combined, runs, pauses and manually steps',async()=>{
 const ui=boot(),counts=[...ui.ids.get('census').innerHTML.matchAll(/class="stat-number">([\d,]+)/g)].map(m=>Number(m[1].replaceAll(',','')));
 assert.equal(counts.length,5);assert.ok(counts.every(n=>n>0));assert.equal(counts.reduce((a,b)=>a+b,0),1000000);assert.equal(ui.ids.get('year').textContent,'0');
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
