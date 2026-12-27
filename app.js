(function(){
 'use strict';
 const S=FlatSim,P=FlatSave,V=FlatRegionView,$=id=>document.getElementById(id),NS='http://www.w3.org/2000/svg';
 const AUTO='earthfall.autosave.v1',MANUAL='earthfall.checkpoint.v1';
 const fmt=n=>Math.round(n).toLocaleString('en-US'),compact=n=>n>=1e6?(n/1e6).toFixed(2)+'m':n>=1000?(n/1000).toFixed(n>=100000?0:1)+'k':fmt(n),pct=n=>Math.round(n*100)+'%';
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let world=S.createWorld(),clock=P.createClock(Date.now()),selected=18,layer='biome',zoom=1,pan={x:0,y:0},drag=null,suppressClick=false;
 let lastRender=-1,lastSave=Date.now(),lastFrame=0,backlogPeak=0,storageBlocked=false,protectAutosave=false;
 const regionNodes=[];
 const reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)');
 let regionOpen=false,motionEnabled=!reducedMotion?.matches,visualSeconds=0,lastVisualFrame=null,sceneModel=null;
 const sampleNodes=new Map(),rainNodes=[],fireNodes=[];
 function status(text,error=false){if(!error&&storageBlocked){text+=' · Browser storage unavailable/full. Export to keep this world.';error=true;}else if(!error&&protectAutosave){text+=' · Unsaved: autosave is protected. Export to keep this world.';error=true;}$('save-status').textContent=text;$('save-status').classList.toggle('error',error);}
 try{const raw=localStorage.getItem(AUTO);if(raw){const data=P.decode(raw);world=data.world;clock=data.clock;status('Local world restored');}}
 catch(e){protectAutosave=true;status('Saved world could not be read. Autosave protected; import a backup or start a new world.',true);}
 P.accrue(clock,Date.now());backlogPeak=clock.debt;
 function persist(manual=false){
  P.accrue(clock,Date.now());
  if(protectAutosave&&!manual)return false;
  try{const data=P.encode(world,clock);localStorage.setItem(AUTO,data);if(manual)localStorage.setItem(MANUAL,data);storageBlocked=false;protectAutosave=false;lastSave=Date.now();if(manual)status('Checkpoint saved · year '+fmt(world.year));else status('Autosaved locally · year '+fmt(world.year));return true;}
  catch(e){storageBlocked=true;status('Browser storage unavailable/full. Export to keep this world.',true);return false;}
 }
 function svgEl(tag,attrs={},parent){const el=document.createElementNS(NS,tag);for(const[k,v]of Object.entries(attrs))el.setAttribute(k,v);if(parent)parent.appendChild(el);return el;}
 function textEl(parent,x,y,value,attrs={}){const t=svgEl('text',{x,y,...attrs},parent);t.textContent=value;return t;}
 const point=r=>({x:400+Math.sqrt(3)*39*(r.q+r.v/2),y:345+58.5*r.v});
 const hexPoints=Array.from({length:6},(_,i)=>{const a=(i*60-30)*Math.PI/180;return [Math.cos(a)*38,Math.sin(a)*38].join(',');}).join(' ');
 function terrain(r,g){
  const b=r.biome,ink='#c4d2b9';
  if(b===1){for(const[x,y]of[[-14,-15],[0,-22],[13,-12]]){svgEl('path',{d:`M${x} ${y-10}l-7 14h14z`,fill:'#183e34',opacity:.8},g);svgEl('path',{d:`M${x} ${y+4}v5`,stroke:ink,'stroke-width':1,opacity:.4},g);}}
  else if(b===3){svgEl('path',{d:'M-24 -8l13 -20 12 20m-5 0l15 -25 17 25',fill:'#344d4e',stroke:'#b0c5b5','stroke-width':1,opacity:.8},g);svgEl('path',{d:'M-15 -22l4 -6 4 6m10 -3l6 -8 5 8',fill:'#c0cdbd',opacity:.65},g);}
  else if(b===4){svgEl('path',{d:'M-29 -19Q-3 -31 1 -17T29 -14M-26 -12Q-4 -24 2 -10T26 -7',fill:'none',stroke:'#8bc1bc','stroke-width':2,opacity:.6},g);}
  else if(b===2){svgEl('path',{d:'M-25 -11Q-10 -29 5 -14M-5 -9Q10 -29 26 -13',fill:'none',stroke:'#c8ba86','stroke-width':1.5,opacity:.55},g);}
  else for(const[x,y]of[[-16,-14],[0,-23],[16,-15]])svgEl('path',{d:`M${x} ${y+3}v-7m0 5l-4 -3m4 3l4 -3`,stroke:ink,'stroke-width':1,opacity:.6},g);
 }
 let mapLayer,sun,moon;
 function buildMap(){
  const svg=$('map');svg.replaceChildren();regionNodes.length=0;
  const defs=svgEl('defs',{},svg),glow=svgEl('radialGradient',{id:'oceanGlow'},defs);
  svgEl('stop',{offset:'0%','stop-color':'#345352'},glow);svgEl('stop',{offset:'100%','stop-color':'#183338'},glow);
  svgEl('circle',{cx:400,cy:345,r:308,fill:'none',stroke:'#496660','stroke-width':1,'stroke-dasharray':'2 10',opacity:.5},svg);
  svgEl('circle',{cx:400,cy:345,r:291,fill:'none',stroke:'#496660','stroke-width':1,opacity:.4},svg);
  for(let i=0;i<60;i++){const a=i*Math.PI/30,r=i%5===0?298:302;svgEl('line',{x1:400+Math.cos(a)*r,y1:345+Math.sin(a)*r,x2:400+Math.cos(a)*306,y2:345+Math.sin(a)*306,stroke:'#789084','stroke-width':1,opacity:i%5===0?.6:.25},svg);}
  textEl(svg,400,24,'THE RIM OF THE WORLD',{'text-anchor':'middle',fill:'#8caaa0','font-size':8,'letter-spacing':3});
  textEl(svg,400,671,'BEYOND THE EDGE, ONLY THE UNKNOWN',{'text-anchor':'middle',fill:'#68837b','font-size':8,'letter-spacing':2.5});
  mapLayer=svgEl('g',{id:'map-land'},svg);
  svgEl('circle',{cx:400,cy:345,r:272,fill:'url(#oceanGlow)',stroke:'#6a8277','stroke-width':2},mapLayer);
  svgEl('circle',{cx:400,cy:349,r:269,fill:'none',stroke:'#b1c6b0','stroke-width':7,opacity:.12},mapLayer);
  // Small islands and tidal marks are decorative, not additional simulated regions.
  for(let i=0;i<26;i++){const a=i*2.399,r=242+(i%4)*4;svgEl('path',{d:`M${400+Math.cos(a)*r} ${345+Math.sin(a)*r}l5 -2 4 3 -6 2z`,fill:'#a2b7a0',opacity:.2},mapLayer);}
  for(const r of world.regions){const p=point(r),g=svgEl('g',{class:'region',transform:`translate(${p.x},${p.y})`,role:'button',tabindex:r.id===selected?0:-1,'data-region':r.id},mapLayer);
   const title=svgEl('title',{},g),hex=svgEl('polygon',{class:'hex',points:hexPoints,fill:S.BIOMES[r.biome].color},g);
   const art=svgEl('g',{class:'terrain'},g);terrain(r,art);
   const name=textEl(g,0,7,r.name.split(' ')[0],{'text-anchor':'middle',fill:'#f4efd9','font-size':8,'font-family':'Georgia,serif'});
   const count=textEl(g,0,20,'',{'text-anchor':'middle',fill:'#d4e2cc','font-size':7});
   const indicator=textEl(g,24,-12,'',{'text-anchor':'middle',fill:'#ffdea0','font-size':12});
   const dragons=svgEl('g',{'pointer-events':'none',transform:'translate(-11 -19)'},g);
   g.addEventListener('click',()=>{if(!suppressClick)selectRegion(r.id);});
   g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();selectRegion(r.id);if(e.key==='Enter')setRegionView(true);}});
   regionNodes.push({g,title,hex,art,name,count,indicator,dragons});
  }
  const orbit=svgEl('g',{'aria-hidden':'true'},svg);sun=svgEl('g',{},orbit);
  svgEl('circle',{r:17,fill:'#e9c885',opacity:.08},sun);svgEl('circle',{r:8,fill:'#efd092'},sun);
  for(let i=0;i<8;i++){const a=i*Math.PI/4;svgEl('line',{x1:Math.cos(a)*11,y1:Math.sin(a)*11,x2:Math.cos(a)*15,y2:Math.sin(a)*15,stroke:'#efd092','stroke-width':1},sun);}
  moon=svgEl('g',{},orbit);svgEl('circle',{r:9,fill:'#cedcd1'},moon);svgEl('circle',{cx:4,cy:-3,r:8,fill:'#172c30'},moon);
  transformMap();
 }
 function selectRegion(id,focus=false){selected=(id+37)%37;renderMap();renderRegion();renderEvents();if(focus)regionNodes[selected].g.focus();}
 function transformMap(){mapLayer.setAttribute('transform',`translate(${pan.x} ${pan.y}) translate(400 345) scale(${zoom}) translate(-400 -345)`);$('map').classList.toggle('zoomed',zoom>1);}
 function setZoom(value){zoom=Math.max(1,Math.min(2.8,value));if(zoom===1)pan={x:0,y:0};transformMap();}
 function dragonDescription(d){return `Dragon ${d.id} · ${S.dragonState(world,d)} · age ${fmt(world.year-d.born)} · ${d.nextWake<d.born+10000?'wakes '+fmt(d.nextWake):'dies '+fmt(d.born+10000)}`;}
 function renderMap(){
  const attacking=world.dragons.filter(d=>S.dragonState(world,d)==='attacking').length;
  $('dragon-status').textContent=`${world.dragons.length} living dragon${world.dragons.length===1?'':'s'} · ${attacking} attacking / ${world.dragons.length-attacking} sleeping. Wing marker: ! attack year, z sleep. First birth: year 1,000.`;
  for(const r of world.regions){const n=regionNodes[r.id],pop=S.sum(r.people),k=(r.knowledge.hunting+r.knowledge.fire+r.knowledge.shelter+r.knowledge.tools)/4;
   let fill=S.BIOMES[r.biome].color;
   if(layer==='population')fill=`hsl(151 23% ${18+Math.min(1,pop/45000)*36}%)`;
   if(layer==='knowledge')fill=`hsl(43 ${20+k*25}% ${18+k*35}%)`;
   if(layer==='magic')fill=`hsl(275 25% ${18+Math.min(1,r.mages/15)*32}%)`;
   if(layer==='fire')fill=`hsl(${30-r.fire*22} ${20+r.fire*55}% ${17+r.fire*35}%)`;
   if(r.fire>.15&&layer==='biome')fill='#9c654b';
   n.hex.setAttribute('fill',fill);n.art.setAttribute('opacity',layer==='biome'?1:.3);
   n.g.classList.toggle('selected',r.id===selected);n.g.setAttribute('tabindex',r.id===selected?0:-1);n.g.setAttribute('aria-pressed',r.id===selected);
   const localDragons=world.dragons.filter(d=>d.region===r.id),attacks=localDragons.filter(d=>S.dragonState(world,d)==='attacking').length;
   n.dragons.replaceChildren();n.dragons.setAttribute('data-dragon-count',localDragons.length);
   if(localDragons.length){
    const color=attacks?'#ffd18c':'#d6b9ef';
    svgEl('path',{d:'M-5 2L-20 -6l3 11 10 -1 -4 6 9 -5 8 1 4 -5 -6 -2 2 -5 -7 3 -1 -7 -7 9Z',fill:color,stroke:'#17282b','stroke-width':1},n.dragons);
    textEl(n.dragons,10,6,`${localDragons.length} ${attacks?'!':''}${attacks<localDragons.length?'z':''}`,{fill:color,'font-size':10,'font-weight':'bold'});
   }
   const label=`${r.name}, ${S.BIOMES[r.biome].name}, ${fmt(pop)} humans, ${r.mages} magic users${r.fire>.1?', burning':''}${localDragons.length?'; '+localDragons.map(dragonDescription).join('; '):''}`;
   n.g.setAttribute('aria-label',label);n.title.textContent=label;
   n.count.textContent=layer==='knowledge'?pct(k):layer==='magic'?fmt(r.mages)+' magic':layer==='fire'?pct(r.fire)+' fire':compact(pop)+' souls';
   n.indicator.textContent=[r.fire>.15?'♨':'',r.mages>0?'✧':'',pop===0?'†':''].filter(Boolean).join(' ');
   n.indicator.setAttribute('x',r.fire>.15&&r.mages>0?17:24);
  }
 }
 function bar(label,value,display,danger=false){return `<div><div class="resource-label">${label}<b>${display}</b></div><div class="meter"><span class="${danger?'danger':''}" style="width:${Math.max(0,Math.min(100,value*100))}%"></span></div></div>`;}
 function renderRegion(){const r=world.regions[selected],pop=S.sum(r.people);
  $('region-name').textContent=r.name;$('region-biome').textContent=`REGION ${String(r.id+1).padStart(2,'0')} · ${S.BIOMES[r.biome].name.toUpperCase()}`;
  $('tribe-name').textContent=r.tribe+' · '+(pop?'a people learning to belong':'the land outlived its people');
  $('region-pop').textContent=fmt(pop);$('region-mages').textContent=fmt(r.mages)+' magic users';
  $('resources').innerHTML=bar('Food met',r.foodRatio,pct(r.foodRatio))+bar('Water met',r.waterRatio,pct(r.waterRatio))+bar('Disease',r.disease,pct(r.disease),true)+bar('Fire',r.fire,pct(r.fire),true);
  $('knowledge').innerHTML=S.SKILLS.map(k=>`<div class="skill"><span class="skill-name">${k}</span><div class="meter" role="meter" aria-label="${k} knowledge" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(r.knowledge[k]*100)}"><span style="width:${r.knowledge[k]*100}%"></span></div><span>${pct(r.knowledge[k])}</span></div>`).join('');
  $('equipment').textContent=`Shelter capacity: ${fmt(r.shelters)} · Tool sets: ${fmt(r.tools)}. Practical skills unlock at 20%.`;
  $('priority').value=r.priority;$('priority').disabled=pop===0;
  const migrationArrivals=r.migrationArrivals??0,migrationDepartures=r.migrationDepartures??0,dragonArrivals=r.dragonArrivals??0,dragonDepartures=r.dragonDepartures??0;
  const ages=[['Children · 0–17',S.sum(r.people.slice(0,18))],['Adults · 18–54',S.sum(r.people.slice(18,55))],['Elders · 55–100',S.sum(r.people.slice(55))]];
  $('region-detail').innerHTML=`<p>${fmt(r.births)} births last year. Migration: ${fmt(migrationArrivals)} arrived, ${fmt(migrationDepartures)} departed. Dragon flight: ${fmt(dragonArrivals)} arrived, ${fmt(dragonDepartures)} departed. Captives: ${fmt(r.arrivals-migrationArrivals-dragonArrivals)} arrived, ${fmt(r.departures-migrationDepartures-dragonDepartures)} departed. Food reserve: ${fmt(r.food)} units; water: ${fmt(r.water)} units. Green cover: ${pct(r.vegetation)}.</p><p>${world.dragons.filter(d=>d.region===r.id).map(dragonDescription).join("<br>")||"No living dragons here."}</p><table class="mini-table"><caption>Age cohorts</caption><tbody>${ages.map(([k,n])=>`<tr><th>${k}</th><td>${fmt(n)}</td></tr>`).join('')}</tbody></table><table class="mini-table"><caption>Deaths last year (sequential causes)</caption><tbody>${Object.entries(r.losses).map(([k,n])=>`<tr><th>${esc(k)}</th><td>${fmt(n)}</td></tr>`).join('')||'<tr><td>No year completed yet</td></tr>'}</tbody></table><table class="mini-table"><caption>Regional wildlife · annual accounting</caption><thead><tr><th>Species</th><th>Living</th><th>Born</th><th>Deaths</th><th>By dragon</th></tr></thead><tbody>${Object.entries(r.animals).map(([k,a])=>`<tr><th>${S.SPECIES[k].label}</th><td>${fmt(S.sum(a))}</td><td>${r.animalBirths?fmt(r.animalBirths[k]):"—"}</td><td>${r.animalLosses?fmt(S.sum(Object.values(r.animalLosses[k]))):"—"}</td><td>${r.animalLosses?fmt(r.animalLosses[k].dragon||0):"—"}</td></tr>`).join('')}</tbody></table><table class="mini-table"><caption>Last simulated year · weather</caption><thead><tr><th>Season</th><th>°C</th><th>Rain index</th><th>Sky</th></tr></thead><tbody>${r.seasons.map(w=>`<tr><th>${w.name}</th><td>${Math.round(w.temperature)}</td><td>${w.rain.toFixed(2)}</td><td>${w.lightning?'Lightning':w.thunder?'Thunder':w.rain>.5?'Rain':'Dry'}</td></tr>`).join('')||'<tr><td colspan="4">Awaiting the first spring</td></tr>'}</tbody></table>`;
  $('enter-region').textContent='Enter '+r.name+' ↗';
  if(regionOpen)renderScene();
 }
 function setRegionView(open,focus=true){
  regionOpen=open;$('atlas-view').hidden=open;$('region-view').hidden=!open;$('enter-region').hidden=open;
  $('enter-region').setAttribute('aria-expanded',open);
  drag=null;
  if(open)renderScene();
  else{sceneModel=null;sampleNodes.clear();rainNodes.length=0;fireNodes.length=0;$('region-scene').replaceChildren();}
  if(focus)$(open?'back-atlas':'enter-region').focus();
 }
 function drawRepresentative(p,g){
  const color=S.SPECIES[p.species].color;
  svgEl('ellipse',{cx:0,cy:9,rx:p.species==='human'?8:13,ry:3,fill:'#0b2628',opacity:.35},g);
  if(p.mage){svgEl('circle',{cx:0,cy:-6,r:17,fill:'#ba89e9',opacity:.18,stroke:'#deb6ff','stroke-width':2},g);textEl(g,0,-27,'✧',{'text-anchor':'middle',fill:'#edcaff','font-size':17});}
  if(p.species==='human'){
   svgEl('circle',{cx:0,cy:-17,r:4,fill:color},g);
   svgEl('path',{d:'M0 -11v12m0 -8l-7 6m7 -6l7 6M0 1l-5 9m5 -9l5 9',fill:'none',stroke:color,'stroke-width':3,'stroke-linecap':'round'},g);
   if(p.mage)svgEl('path',{d:'M-2 -10l-8 14h18L2 -10',fill:'#bb92e2'},g);
  }else{
   const small=p.species==='hare',bear=p.species==='bear';
   svgEl('ellipse',{cx:0,cy:0,rx:small?8:bear?15:13,ry:small?5:bear?9:7,fill:color},g);
   svgEl('circle',{cx:small?7:12,cy:-6,r:small?4:5,fill:color},g);
   svgEl('path',{d:small?'M6 -8l-2 -10m6 10l2 -9':p.species==='deer'?'M13 -9l-3 -11m2 5l-5 -3m7 5l5 -7':p.species==='wolf'?'M9 -9l1 -7 5 6M-11 -1l-9 -7':p.species==='cow'?'M10 -10l-4 -6m8 6l5 -6M-12 0l-7 7':p.species==='horse'?'M8 -3l2 -14 8 4 -2 8M-11 -3l-10 10': 'M9 -9v-4m7 4v-4',stroke:color,'stroke-width':3,fill:'none','stroke-linecap':'round'},g);
   svgEl('path',{d:small?'M-4 3l-4 5M5 3l3 5':'M-8 3v8m6 -8v8m9 -8v8m5 -8v8',stroke:color,'stroke-width':2,fill:'none'},g);
  }
 }
 function renderScene(){
  const r=world.regions[selected],svg=$('region-scene');sceneModel=V.sampleRegion(world,selected);
  svg.replaceChildren();sampleNodes.clear();rainNodes.length=0;fireNodes.length=0;
  $('region-view-title').textContent=r.name+' · '+S.BIOMES[r.biome].name;
  $('sample-note').textContent='Visual samples of aggregate cohorts, not additional simulated beings. Exact living counts below; magic users are included in humans.';
  $('region-census').innerHTML=Object.entries(sceneModel.counts).map(([k,n])=>`<div style="--species:${S.SPECIES[k].color}"><dt>${S.SPECIES[k].label} · exact</dt><dd>${fmt(n)}<small>${sceneModel.representatives.filter(p=>p.species===k).length} samples shown</small></dd></div>`).join('')+`<div style="--species:#c5a4ec"><dt>Carriers · included in humans</dt><dd>${fmt(r.mages)}<small>magic users · purple halos</small></dd></div>`;
  $('magic-reaction').textContent=sceneModel.reaction;
  $('scene-weather').textContent=`${world.year?'Year '+fmt(world.year)+' · latest conditions (winter)':'Arrival conditions'} · Rain ${r.weather.rain.toFixed(2)} · Fire ${pct(r.fire)}${r.weather.lightning?' · Lightning recorded':''}`;
  const activity=V.frame(sceneModel,visualSeconds),hunting=activity.some(p=>p.activity==='hunting');
  $('scene-summary').textContent=(sceneModel.representatives.length?`${sceneModel.representatives.length} visual samples. ${r.fire>.1?'Fleeing fire.':hunting?'Hunting and fleeing loops.':'Roaming and foraging.'} `:'No living humans or animals in this region. ')+ 'Illustrative motion, not individual encounters or kills. Sample sizes are capped, not population proportions. Counts change only on simulated years.';
  svg.setAttribute('aria-label',`${r.name}: ${Object.entries(sceneModel.counts).map(([k,n])=>fmt(n)+' '+S.SPECIES[k].label.toLowerCase()).join(', ')}; ${fmt(r.mages)} magic users included in humans. Visual samples only.`);
  svgEl('rect',{width:800,height:500,fill:S.BIOMES[r.biome].color},svg);
  svgEl('path',{d:'M0 90Q170 20 370 100T800 60V0H0Z',fill:'#1c3b3c',opacity:.6},svg);
  svgEl('path',{d:'M0 430Q130 380 300 440T800 410V500H0Z',fill:'#153c3c',opacity:.4},svg);
  // Fixed terrain marks are decoration, unrelated to simulated inventory.
  for(let i=0;i<12;i++){const x=30+(i*137)%740,y=90+(i*89)%360;
   if(r.biome===1)svgEl('path',{d:`M${x} ${y}l-12 25h24z`,fill:'#224d40',opacity:.65},svg);
   else svgEl('path',{d:`M${x} ${y}l4 -9m-4 9l-5 -5`,stroke:'#c6d3a4','stroke-width':2,opacity:.3},svg);
  }
  for(const p of sceneModel.representatives){
   const g=svgEl('g',{'data-sample':p.id,'data-mage':p.mage,'aria-hidden':'true'},svg);drawRepresentative(p,g);
   const title=svgEl('title',{},g);title.textContent=S.SPECIES[p.species].label+(p.mage?' · sampled magic carrier':'')+' · visual sample';
   const label=textEl(g,0,24,'',{'text-anchor':'middle',fill:'#fff0cf','font-size':9});sampleNodes.set(p.id,{g,label});
  }
  if(r.fire>0)for(let i=0;i<Math.ceil(r.fire*12);i++){
   const g=svgEl('g',{'data-effect':'fire','aria-hidden':'true'},svg);
   svgEl('path',{d:'M-10 5Q-17 -9 0 -30Q-4 -12 9 -18Q21 9 -10 5',fill:'#f4a34e',opacity:.8},g);
   svgEl('path',{d:'M-4 4Q-9 -4 2 -16Q12 7 -4 4',fill:'#ffe1a0'},g);fireNodes.push(g);
  }
  if(r.weather.rain>.05)for(let i=0;i<Math.ceil(r.weather.rain*25);i++)rainNodes.push(svgEl('path',{'data-effect':'rain',d:'M0 0l-5 15',stroke:'#c7e4ed','stroke-width':1.5,opacity:.5,'aria-hidden':'true'},svg));
  // A static bolt indicates recorded lightning without introducing flashes.
  if(r.weather.lightning)svgEl('path',{d:'M727 15l-16 23h12l-13 24 29 -31h-13l14 -16Z',fill:'#f6dfab','aria-hidden':'true'},svg);
  animateScene();
 }
 function animateScene(){
  if(!regionOpen||!sceneModel)return;
  for(const p of V.frame(sceneModel,visualSeconds)){const n=sampleNodes.get(p.id);n.g.setAttribute('transform',`translate(${p.x.toFixed(2)} ${p.y.toFixed(2)})`);n.g.setAttribute('data-activity',p.activity);n.label.textContent=p.activity==='hunting'?'hunt':p.activity==='fleeing'?'flee':'';}
  rainNodes.forEach((n,i)=>n.setAttribute('transform',`translate(${20+(i*67)%780} ${(i*97+visualSeconds*150)%500})`));
  fireNodes.forEach((n,i)=>n.setAttribute('transform',`translate(${50+(i*193)%700} ${120+(i*83)%340}) scale(1 ${1+Math.sin(visualSeconds*6+i)*.15})`));
 }
 function renderCensus(){const t=S.totals(world),first=world.history[0];
  $('census').innerHTML=Object.entries(S.SPECIES).map(([k,d])=>`<article class="stat" style="--species:${d.color}"><div class="stat-label">${d.label}<span aria-hidden="true">${k==='human'?'◈':'◇'}</span></div><span class="stat-number">${fmt(t[k])}</span><span class="stat-note">${world.extinct[k]!==undefined?'Extinct · year '+fmt(world.extinct[k]):(world.additionsYear>0&&['cow','horse'].includes(k)?'Introduced · year '+fmt(world.additionsYear):(t[k]>=first[k]?'+':'')+pct((t[k]-first[k])/Math.max(1,first[k]))+' since arrival')}</span></article>`).join('');
 }
 function renderChart(){const mode=$('chart-mode').value,h=world.history,keys=mode==='human'?['human']:mode==='animals'?S.ANIMALS:['extinctions'];
  const colors=k=>k==='extinctions'?'#dc8873':S.SPECIES[k].color,label=k=>k==='extinctions'?'Extinct species':S.SPECIES[k].label;
  $('chart-legend').innerHTML=keys.map(k=>`<span><i style="background:${colors(k)}"></i>${label(k)}</span>`).join('');
  const svg=$('chart');svg.replaceChildren();
  const max=mode==='extinct'?Object.keys(S.SPECIES).length:Math.max(1,...h.flatMap(p=>keys.map(k=>p[k])))*1.08;
  const x=y=>56+y/Math.max(1,world.year)*602,y=n=>180-n/max*154;
  for(let i=0;i<=4;i++){const val=max*i/4,py=y(val);svgEl('line',{x1:56,y1:py,x2:658,y2:py,stroke:'#354644','stroke-width':1,'stroke-dasharray':i?'3 5':'none'},svg);textEl(svg,46,py+3,mode==='extinct'?val.toFixed(val%1?1:0):compact(val),{'text-anchor':'end',fill:'#9bad9f','font-size':9});}
  for(const k of keys){const samples=world.additionsYear>0&&['cow','horse'].includes(k)?h.filter(p=>p.year>=world.additionsYear):h;const d=samples.map((p,i)=>`${i?'L':'M'}${x(p.year).toFixed(2)} ${y(p[k]).toFixed(2)}`).join(' ');
   if(keys.length===1&&h.length>1)svgEl('path',{d:d+` L${x(world.year)} 180 L56 180Z`,fill:colors(k),opacity:.07},svg);
   svgEl('path',{d,fill:'none',stroke:colors(k),'stroke-width':2,'stroke-linejoin':'round'},svg);
   const end=h.at(-1);svgEl('circle',{cx:x(end.year),cy:y(end[k]),r:3,fill:colors(k)},svg);
  }
  textEl(svg,56,205,'ARRIVAL',{'text-anchor':'start',fill:'#9bad9f','font-size':8,'letter-spacing':1});textEl(svg,658,205,`YEAR ${fmt(world.year)}`,{'text-anchor':'end',fill:'#9bad9f','font-size':8,'letter-spacing':1});
  svg.setAttribute('aria-label',`${keys.map(k=>label(k)+': '+fmt(h.at(-1)[k])).join(', ')} in year ${world.year}. Linear scale. Data table follows.`);
  $('chart-caption').textContent=`Linear scale · ${h.length} samples · ${world.historyStride>1?'older history thinned to every '+fmt(world.historyStride)+' years':'yearly history'} · seed ${world.seed}${world.additionsYear>0?' · Cows/horses introduced in year '+fmt(world.additionsYear)+'; earlier zero counts mean not yet introduced.':''}`;
  const ext=Object.entries(world.extinct);
  $('history-data').innerHTML=`<p>${ext.length?ext.map(([k,y])=>`${S.SPECIES[k].label}: extinct in year ${fmt(y)}`).join(' · '):'No recorded global extinctions.'}</p><table class="mini-table"><caption>Latest 20 chart samples</caption><thead><tr><th>Year</th>${keys.map(k=>`<th>${label(k)}</th>`).join('')}</tr></thead><tbody>${h.slice(-20).reverse().map(p=>`<tr><th>${fmt(p.year)}</th>${keys.map(k=>`<td>${fmt(p[k])}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
 }
 function renderEvents(){const filter=$('local-events').checked;const events=world.events.filter(e=>!filter||e.region===selected||e.kind==='extinction').slice(-24).reverse();
  $('events').innerHTML=events.map(e=>`<li><time>Y ${fmt(e.year)}</time><div><span class="event-kind">${esc(e.kind)}</span>${esc(e.text)}</div></li>`).join('')||'<li>No recent events in this region.</li>';
 }
 function renderControls(){
  $('pause').textContent=clock.paused?'▶ Resume':'Ⅱ Pause';$('pause').setAttribute('aria-pressed',clock.paused);$('step').disabled=!clock.paused||world.year>=P.MAX_YEARS;$('speed').value=String(clock.speed);
  $('runtime-status').textContent=clock.paused?'Paused · time away will not accrue':`Running locally · ${clock.speed} simulated year${clock.speed===1?'':'s'} / real second`;
  $('motion-toggle').setAttribute('aria-pressed',motionEnabled);
  $('motion-toggle').textContent=motionEnabled?'Pause illustration':'Animate samples';
  const pending=Math.floor(clock.debt);$('catchup').hidden=pending<2;
  if(pending>=2){backlogPeak=Math.max(backlogPeak,clock.debt);$('catchup-title').textContent=clock.paused?'Local catch-up paused':'Replaying elapsed time locally';$('catchup-detail').textContent=fmt(pending)+' years remain. '+(clock.paused?'Resume when ready.':'You can pause at any time.');$('catchup-progress').value=Math.min(100,Math.max(0,(1-clock.debt/Math.max(1,backlogPeak))*100));}
  else backlogPeak=0;
 }
 function render(){lastRender=world.year;$('year').textContent=fmt(world.year);$('era').textContent=world.year===0?'The first breath':world.year<25?'The unremembered years':world.year<100?'The first generations':'The long inheritance';renderCensus();renderMap();renderRegion();renderChart();renderEvents();$('snapshot').textContent=S.summary(world);renderControls();}
 function togglePause(){P.accrue(clock,Date.now());clock.paused=!clock.paused;persist();renderControls();}
 function replaceWorld(data){setRegionView(false,false);visualSeconds=0;world=data.world;clock=data.clock;P.accrue(clock,Date.now());backlogPeak=clock.debt;protectAutosave=false;buildMap();render();persist();}
 $('enter-region').addEventListener('click',()=>setRegionView(true));
 $('back-atlas').addEventListener('click',()=>setRegionView(false));
 $('region-prev').addEventListener('click',()=>selectRegion(selected-1));
 $('region-next').addEventListener('click',()=>selectRegion(selected+1));
 $('motion-toggle').addEventListener('click',()=>{motionEnabled=!motionEnabled;renderControls();});
 reducedMotion?.addEventListener('change',e=>{motionEnabled=!e.matches;renderControls();});
 $('pause').addEventListener('click',togglePause);
 $('speed').addEventListener('change',()=>{P.accrue(clock,Date.now());clock.speed=Number($('speed').value);persist();renderControls();});
 $('step').addEventListener('click',()=>{if(!clock.paused||world.year>=P.MAX_YEARS)return;S.step(world);clock.debt=Math.max(0,clock.debt-1);persist();render();});
 $('priority').addEventListener('change',()=>{world.regions[selected].priority=$('priority').value;persist();renderRegion();status('Priority changed · '+world.regions[selected].tribe+' · year '+fmt(world.year));});
 $('layer').addEventListener('change',()=>{layer=$('layer').value;renderMap();});
 $('chart-mode').addEventListener('change',renderChart);$('local-events').addEventListener('change',renderEvents);
 $('save').addEventListener('click',()=>{if(protectAutosave&&!confirm('Replace the unreadable autosave with this world?'))return;persist(true);});
 $('restore').addEventListener('click',()=>{try{const raw=localStorage.getItem(MANUAL);if(!raw){status('No manual checkpoint yet. Use Save to create one.');return;}const data=P.decode(raw);if(confirm(`Restore the year ${data.world.year} checkpoint? Current progress will be replaced, and elapsed time since the checkpoint will be replayed unless it was paused.`)){replaceWorld(data);status('Manual checkpoint restored');}}catch(e){status('Checkpoint could not be restored: '+e.message,true);}});
 $('export').addEventListener('click',()=>{P.accrue(clock,Date.now());const blob=new Blob([P.encode(world,clock)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`earthfall-${world.seed}-year-${world.year}.json`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);status('Save exported · includes pending elapsed time');});
 $('import').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>5000000)throw Error('5 MB maximum');const data=P.decode(await file.text());if(confirm(`Import seed ${data.world.seed}, year ${data.world.year}? This replaces your active world and catches up elapsed time.`)){replaceWorld(data);status('World imported successfully');}}catch(err){status('Import rejected: '+err.message,true);}finally{e.target.value='';}});
 $('new-world').addEventListener('click',()=>$('new-dialog').showModal());$('new-cancel').addEventListener('click',()=>$('new-dialog').close());
 $('new-form').addEventListener('submit',e=>{e.preventDefault();const seed=Number($('seed').value);if(!Number.isInteger(seed)||seed<0||seed>4294967295)return;replaceWorld({world:S.createWorld(seed),clock:P.createClock(Date.now())});$('new-dialog').close();status('One million humans and animals combined · seed '+seed);});
 $('help-open').addEventListener('click',()=>$('help').showModal());$('help-close').addEventListener('click',()=>$('help').close());
 $('zoom-in').addEventListener('click',()=>setZoom(zoom+.3));$('zoom-out').addEventListener('click',()=>setZoom(zoom-.3));$('zoom-reset').addEventListener('click',()=>setZoom(1));
 $('map').addEventListener('keydown',e=>{let handled=true;if(e.key==='ArrowRight'||e.key==='ArrowDown')selectRegion(selected+1,true);else if(e.key==='ArrowLeft'||e.key==='ArrowUp')selectRegion(selected-1,true);else if(e.key==='Enter')setRegionView(true);else if(e.key==='+')setZoom(zoom+.3);else if(e.key==='-')setZoom(zoom-.3);else handled=false;if(handled)e.preventDefault();});
 $('map').addEventListener('pointerdown',e=>{if(zoom<=1)return;drag={x:e.clientX,y:e.clientY,panX:pan.x,panY:pan.y,id:e.pointerId,moved:false};});
 $('map').addEventListener('pointermove',e=>{if(!drag)return;const rect=$('map').getBoundingClientRect(),scale=800/rect.width,dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>5){drag.moved=true;$('map').setPointerCapture(e.pointerId);$('map').classList.add('dragging');}if(drag.moved){pan={x:Math.max(-400,Math.min(400,drag.panX+dx*scale)),y:Math.max(-345,Math.min(345,drag.panY+dy*scale))};transformMap();}});
 function endDrag(){if(!drag)return;suppressClick=drag.moved;drag=null;$('map').classList.remove('dragging');setTimeout(()=>{suppressClick=false;},0);}
 $('map').addEventListener('pointerup',endDrag);$('map').addEventListener('pointercancel',endDrag);
 document.addEventListener('keydown',e=>{if(e.code==='Space'&&!e.repeat&&!['INPUT','SELECT','BUTTON','TEXTAREA','SUMMARY','A'].includes(e.target.tagName)&&!e.target.closest('[role="button"]')&&!$('help').open&&!$('new-dialog').open){e.preventDefault();togglePause();}});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&regionOpen&&!$('help').open&&!$('new-dialog').open){e.preventDefault();setRegionView(false);}});
 window.addEventListener('pagehide',()=>persist());document.addEventListener('visibilitychange',()=>{if(document.hidden)persist();else{P.accrue(clock,Date.now());backlogPeak=Math.max(backlogPeak,clock.debt);}});
 window.addEventListener('storage',e=>{if(e.key===AUTO){clock.paused=true;protectAutosave=true;status('Another tab changed this world. This tab paused; close it or export before continuing.',true);renderControls();}});
 setRegionView(false,false);buildMap();render();
 function tick(now){
  const elapsed=lastVisualFrame===null?0:Math.max(0,Math.min(.1,(now-lastVisualFrame)/1000));lastVisualFrame=now;
  if(regionOpen&&motionEnabled&&!clock.paused&&!document.hidden)visualSeconds+=elapsed;
  P.accrue(clock,Date.now());
  // 12 years AND an ~8 ms budget; yields to input and paint between batches.
  const start=performance.now();let years=0;
  while(!clock.paused&&clock.debt>=1&&years<12&&performance.now()-start<8){const n=P.drain(world,clock,1);if(!n)break;years+=n;}
  if(now-lastFrame>180){if(lastRender!==world.year)render();else renderControls();lastFrame=now;}
  const angle=(world.year+(clock.paused?0:clock.debt%1))*.6;
  sun.setAttribute('transform',`translate(${400+Math.cos(angle)*291},${345+Math.sin(angle)*291})`);moon.setAttribute('transform',`translate(${400-Math.cos(angle)*291},${345-Math.sin(angle)*291})`);
  animateScene();
  if(Date.now()-lastSave>=5000&&!storageBlocked){persist();lastSave=Date.now();}
  requestAnimationFrame(tick);
 }
 requestAnimationFrame(tick);
})();
