// Juga les 13 missions de la temporada 2 seguides, amb una partida de debò: converses i tauler de l'hangar, acceptar, volar,
// tornar i cobrar (tots.sh, en canvi, prova cada missió sola). El viatge fins al lloc de la missió se'l salta.
// Cal el joc en marxa (`npx vite --port 5199` a vol/, o PORT_JOC). Uns 10 minuts.
//   node temporada.mjs                       des de la primera
//   node temporada.mjs belly save-clouds.json   des d'una, amb la partida desada en acabar la d'abans (a TMPDIR)
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const AQUI=dirname(fileURLToPath(import.meta.url)), S=tmpdir();
const npx=join(homedir(),'.npm/_npx');
const pw=readdirSync(npx).map(d=>join(npx,d,'node_modules/playwright/package.json')).find(existsSync);
const { chromium }=createRequire(pw)('playwright');
const cau=join(homedir(),'.cache/ms-playwright');
const exe=readdirSync(cau).filter(d=>/^chromium-\d+$/.test(d)).sort().reverse().map(d=>join(cau,d,'chrome-linux64/chrome')).find(existsSync);
const b=await chromium.launch({headless:true,executablePath:exe,args:['--mute-audio','--use-angle=gl','--ignore-gpu-blocklist']});
const ctx=await b.newContext({viewport:{width:1280,height:720}});
const T1=['four-years','just-in-case','canisters','sis','rovell','ferrum-beacon','pass','draga','shipyard','maw'];
const SEEN=["callsign", "gift", "patch", "captured", "simulator", "tabs", "beacon-first", "rovell-first", "village-first", "module-first", "announcement", "water", "draga-moved", "keep-cormorant", "license-wasp", "aqua-first", "rorqual-built"];
const from=process.argv[2]||'house';
const ORDER=['house','salt','salt-iron','graveyard-light','convoy','shadow','big-hull','false-bottom','barrier','clouds','belly','rorqual','free-route'];
const saved=process.argv[3]?readFileSync(process.argv[3],'utf8'):null;
await ctx.addInitScript(({T1,saved,SEEN})=>{ if(localStorage.getItem('vesper.season'))return;
 if(saved){const d=JSON.parse(saved);localStorage.setItem('vesper.season',d.season);localStorage.setItem('vesper.state',d.state);return}
 localStorage.setItem('vesper.lang','ca');
 localStorage.setItem('vesper.season',JSON.stringify({next:11,done:T1,merit:20,modules:[],fleet:[{id:'n1',cls:'gull',at:null,modules:[]}],active:'n1',accepted:null,station:'moll7',log:[],finalSeen:true,intro2Seen:true,presented:[],converses:SEEN}));
 localStorage.setItem('vesper.state',JSON.stringify({callsign:'Prova'}));},{T1,saved,SEEN});
const p=await ctx.newPage();
p.on('pageerror',e=>console.log('  PAGEERROR',e.message.slice(0,300)));
p.on('console',m=>{if(['error','warning'].includes(m.type())&&!/GPU stall|ReadPixels|404/.test(m.text()))console.log('  CONSOLE',m.text().slice(0,200))});
await p.goto('http://localhost:'+(process.env.PORT_JOC??5199)+'/?lang=ca');await p.waitForFunction(()=>window.__vesper&&!document.body.classList.contains('carregant'),null,{timeout:60000});
await p.evaluate(()=>{__vesper.start()});await p.evaluate(readFileSync(join(AQUI,'autopilot.js'),'utf8'));
const { writeFileSync }=await import('node:fs');
const T=join(AQUI,'../game/');
const dump=async()=>p.evaluate(()=>JSON.stringify({season:localStorage.getItem('vesper.season'),state:localStorage.getItem('vesper.state')}));
// les converses de l'hangar, fins al final (primera opció)
const talk=()=>p.evaluate(async()=>{const c=__vesper.converses,said=[],used=new Set();for(let i=0;i<600&&c.active;i++){c.endTyping();const t=document.getElementById('hgradio').innerText.replace(/\s+/g,' ').trim();if(t&&!document.querySelector('#hgrops button')&&said.at(-1)!==t)said.push(t);const bs=[...document.querySelectorAll('#hgrops button')];if(bs.length){const b=bs.find(b=>!used.has(b.textContent))??bs.at(-1);used.add(b.textContent);said.push('  > '+b.textContent);b.click()}else c.tap();await new Promise(r=>setTimeout(r,5));}return said;});
const hangar=async(st)=>{await p.evaluate((st)=>{const g=__vesper;g.radio.clear();if(g.atm.inside)g.atm.quit();const e=g.stationsNow().find(x=>x[0]===st);if(!e)throw Error('estació tancada '+st);if(e[1].pads[0])g.landAt(e[1].pads[0]);g.openHangar(st)},st);const s=await talk();for(const l of s)console.log('   ['+st+'] '+l);};
const CONEGUTS=JSON.parse(readFileSync(join(AQUI,'avisos-coneguts.json'),'utf8'));
let fetes=0;
for(const id of ORDER.slice(ORDER.indexOf(from))){
 const def=JSON.parse(readFileSync(T+`missions/${id}.json`));const title=JSON.parse(readFileSync(T+`text/ca/missions/${id}.json`)).title;
 console.log(`\n### ${def.number} ${id} · ${title} (${def.station})`);
 const here=await p.evaluate(()=>__vesper.hangar.isOpen?__vesper.hangar.station:null);
 if(here)for(const l of await talk())console.log('   ['+here+'] '+l);
 if(id==='house')await hangar('moll7');
 if(here!==def.station)await hangar(def.station);
 if(id==='rorqual')console.log('   construir:',await p.evaluate(()=>{const g=__vesper;const tabs=[...document.querySelectorAll('#hangar button')].find(b=>b.textContent.trim()==='Naus');tabs?.click();const act=g.hangar.tp.fleet.find(n=>n.id===g.hangar.tp.active);const b=[...document.querySelectorAll('#hangar button')].filter(b=>/[Ll]liura/.test(b.textContent));const c=JSON.stringify(act.cargo);b[0]?.click();return act.cls+' '+c+' botons:'+b.map(x=>x.textContent)+' flota:'+g.hangar.tp.fleet.map(n=>n.cls+'@'+n.at)}));
 const acc=await p.evaluate((title)=>{const tab=[...document.querySelectorAll('#hangar button')].find(b=>b.textContent.trim().startsWith('Tauler'));tab?.click();const cards=[...document.querySelectorAll('#hangar .hgmission')].filter(c=>c.textContent.includes(title));const c=cards[0];if(!c)return 'NO ÉS AL TAULER';const b=[...c.querySelectorAll('button')].find(b=>/Accepta/.test(b.textContent));if(!b)return 'NO ES POT: '+c.innerText.replace(/\s+/g,' ').slice(-160);b.click();const tp=__vesper.hangar.tp;return 'acceptada='+tp.accepted+' nau='+tp.fleet.find(n=>n.id===tp.active).cls},title);
 console.log('  ',acc);if(/^NO/.test(acc)){await p.screenshot({path:S+`/story-${id}.png`});break;}
 const r=await p.evaluate(async(id)=>{const g=__vesper;g.step(1/30,false);
  g.draw=false;g.closeHangar();if(g.state==='presentation')g.pres.skip();for(let i=0;i<60&&g.state!=='game';i++){g.pres?.skip?.();g.step(.05,false)}
  g.autopilot=g.makePilot();AP.reset();
  if(g.trip){for(let i=0;i<60;i++)g.step(1/30,false);const l=g.trip&&g.world.places[g.meet(g.trip)];if(g.trip&&g.landed){g.landed=null;g.exit=null}if(g.trip&&!g.atm.inside)g.player.place(l.pos.clone(),l.pos.clone().add({x:0,y:0,z:100}));for(let i=0;i<90&&!g.mission;i++)g.step(1/30,false);}
  if(!g.mission)return {d:g.trip&&g.world.places[g.meet(g.trip)].pos.distanceTo(g.player.pos),pl:g.trip&&g.meet(g.trip),alive:g.player.alive,ctl:!!g.control,ride:!!g.ride,landed:g.landed,exit:!!g.exit,err:'no comença',state:g.state,trip:g.trip?.id,inside:g.atm.inside,prompt:document.getElementById('prompt').textContent};
  AP.reset();let back=0;
  for(let t=0;t<900&&g.state!=='end'&&g.state!=='intro';t+=10){AP.corre(10);await new Promise(r=>setTimeout(r,0));
   if(g.completedAt!==null||g.returning){back+=10;if(g.state==='end')break;for(let i=0;i<60&&g.state==='game';i++)g.step(1/30,false);
    if(back===120&&g.returning){const st=g.stationsNow().find(x=>x[0]==='fira')[1];const big=g.cls.size==='large';const pl=big?g.world.places[st.near]:null;if(big)g.player.place(pl.pos.clone(),pl.pos.clone().add({x:0,y:0,z:50}));}}
   if(g.state==='choice')g.closeChoice(0)}
  const s=JSON.parse(AP.estat());return {state:g.state,fase:s.fase,t:s.t,morts:s.morts,minHull:s.minHull,ajudes:s.ajudes.length,returning:g.returning,obj:s.obj,prompt:s.prompt,radio:s.radio.map(x=>x[0]).join(' '),onades:s.onades,perdudes:s.perdudes};},id);
 console.log('  ',JSON.stringify(r));
 // (onades que no han sortit i línies de ràdio perdudes, tret de les que ja se sap que passen: com a resum.py)
 for(const [k,motiu] of r.onades??[])if(!CONEGUTS.onades[`${id}/${k}`])console.log(`   AVÍS onada ${k} no ha sortit (${motiu})`);
 for(const [l,fase,motiu,s] of r.perdudes??[])if(!CONEGUTS.radio[`${id}/${l}`])console.log(`   AVÍS ràdio ${l} (${fase}) perduda (${motiu}, ${s} s)`);
 // (després de l'última, el final de la temporada: el vídeo)
 if(r.state==='intro'&&id===ORDER.at(-1)){fetes++;console.log('   el final de la temporada');break;}
 if(r.state!=='end'){await p.screenshot({path:S+`/story-${id}.png`});break;}
 const e=await p.evaluate(()=>document.getElementById('end').innerText.replace(/\s+/g,' ').slice(0,400));console.log('   FI:',e);
 await p.evaluate(()=>{document.getElementById('next').click()});await new Promise(r=>setTimeout(r,600));
 console.log('   flota:',await p.evaluate(()=>{const tp=__vesper.hangar.tp;return __vesper.state+' @'+tp.station+' '+tp.fleet.map(n=>`${n.cls}@${n.at}${n.id===tp.active?'*':''}${n.cargo&&Object.keys(n.cargo).length?JSON.stringify(n.cargo):''}${n.own?' OWN':''}`).join(' ')+' noto:'+JSON.stringify(tp.notoriety)+' boarded:'+JSON.stringify(tp.boarded)}));
 fetes++;
 writeFileSync(S+`/save-${id}.json`,await dump());
}
const volia=ORDER.length-ORDER.indexOf(from);console.log(`\n${fetes} de ${volia} missions`);await b.close();process.exit(fetes===volia?0:1);
