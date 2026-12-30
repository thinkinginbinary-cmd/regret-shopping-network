// Makes docs/index.html: the whole show in one file that needs no server.
// Uses recording.json if there is one. Without it, the page says it is a practice version.
import {readFileSync,writeFileSync,existsSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';import {join} from 'node:path';
import {Store,scripted} from '../lib.mjs';import {STINGS} from '../server.mjs';
export function buildReplay({page,mp3,catalog,rec=null}){
  let show;
  if(rec)show=rec;else{const d=mkdtempSync(join(tmpdir(),'replay-'));const s=new Store(d,catalog),L=a=>a.map(t=>({t}));
    show={items:catalog.map(c=>({...s.publicItem(c.id),pitch:L(scripted(s.get(c.id)))})),score:s.score(),log:[],lie:null,tz:'Asia/Karachi',audio:{},stings:Object.fromEntries(Object.entries(STINGS).map(([k,v])=>[k,L(v)]))};rmSync(d,{recursive:true})}
  // "Real" needs a lie that Barry caught, with the dates that prove it. Nothing else earns the word.
  const l=show.lie,real=!!(l&&l.type==='caught'&&l.claimedAt>0&&l.orderedAt>0&&l.modified<=l.orderedAt&&Date.parse(l.at)>=l.claimedAt);
  const R={real,recordedAt:rec?.recordedAt||null,voice:Object.keys(show.audio).length>0,caught:'data:audio/mpeg;base64,'+mp3.toString('base64'),...['items','score','log','tz','stings','audio'].reduce((o,k)=>({...o,[k]:show[k]}),{}),lie:real?l:null};
  const m='/*REPLAY*/null/*END*/';if(!page.includes(m))throw Error('page has no replay slot');
  return{real,html:page.replace(m,()=>JSON.stringify(R).replace(/</g,'\\u003c').replace(/\u2028|\u2029/g,' '))}}
export function nightsText(rec,real){
  if(!real)return'**No real night has happened yet.** The opening scene, the replay and the lie in the video are examples, and each one says so on screen.';
  const f=t=>new Date(t).toLocaleString('en-GB',{timeZone:rec.tz,day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'}),l=rec.lie,p=rec.log.find(x=>x.type==='proved');
  return`**This really happened.** He ordered "${l.title}" on ${f(l.orderedAt)}, clicked "I did it" on ${f(l.claimedAt)}, and Barry caught him on ${f(l.at)}: the file had not been touched since ${f(l.modified)}.`+(p?` Barry confirmed "${p.title}" as touched on ${f(p.at)}.`:'')+' The owner knew Barry would check. Times are his.'}
if(process.argv[1]?.endsWith('build-replay.mjs')){
  const at=p=>new URL('../'+p,import.meta.url),rf=at('recording.json'),rec=existsSync(rf)?JSON.parse(readFileSync(rf,'utf8')):null;
  const {html,real}=buildReplay({page:readFileSync(at('static/index.html'),'utf8'),mp3:readFileSync(at('static/caught.mp3')),catalog:JSON.parse(readFileSync(at('catalog.json'),'utf8')),rec});
  mkdirSync(at('docs'),{recursive:true});writeFileSync(at('docs/index.html'),html);
  const r=readFileSync(at('README.md'),'utf8');writeFileSync(at('README.md'),r.replace(/<!--NIGHTS-->[\s\S]*<!--\/NIGHTS-->/,()=>`<!--NIGHTS-->\n${nightsText(rec,real)}\n<!--/NIGHTS-->`));
  console.log(real?'Replay built from REAL nights.':'Replay built as a PRACTICE version.',Math.round(html.length/1024)+' KB')}
