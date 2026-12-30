// Barry's back office. Plain rules live here so the AI never decides prices or facts.
import {readFileSync,writeFileSync,renameSync,existsSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
export const BASE=5, STEP=3;
export const price=i=>BASE+STEP*i.dodges;
const DAY=864e5;
export class Store{
  constructor(dir,catalog){
    mkdirSync(dir,{recursive:true});this.file=join(dir,'state.json');
    this.s=this.load()||{items:{},ledger:[]};this.s.found??=[];this.s.rejected??=[];this.seed=catalog;
    for(const c of [...catalog,...this.s.found])this.fresh(c.id);
  }
  load(){for(const f of [this.file,this.file+'.bak'])if(existsSync(f))try{const o=JSON.parse(readFileSync(f,'utf8'));if(o?.items&&Array.isArray(o.ledger))return o}catch{try{renameSync(f,f+'.broken')}catch{}}}
  fresh(id){this.s.items[id]??={dodges:0,status:'on_air',orderedAt:0,draft:null}}
  save(){const j=JSON.stringify(this.s,null,1);for(const f of [this.file+'.bak',this.file]){writeFileSync(f+'.tmp',j,{mode:0o600});renameSync(f+'.tmp',f)}}
  // Found files wait backstage until the owner lets that exact title on air.
  get catalog(){return[...this.seed,...this.s.found.filter(f=>f.approved)]}
  pending(){return this.s.found.filter(f=>!f.approved).map(({id,title,facts})=>({id,title,facts}))}
  approve(id,now=Date.now()){const f=this.s.found.find(f=>f.id===id&&!f.approved);if(!f)return false;f.approved=true;this.log('on_air',id,now);return true}
  reject(id,now=Date.now()){const f=this.s.found.find(f=>f.id===id&&!f.approved);if(!f)return false;this.drop(id);this.s.rejected.push(id);this.log('banned',id,now);return true}
  drop(id){this.s.found=this.s.found.filter(f=>f.id!==id);delete this.s.items[id]}
  // The nightly list. Barry checks his orders against it: a file edited after it was ordered counts as proof.
  importFiles(list,now=Date.now(),busy=()=>false){
    const picks=pickRegrets(list,now),by=new Map(picks.map(f=>[f.id,f])),edited=new Map(list.filter(f=>f?.id||f?.name).map(f=>[fileId(f),T(f.modified)]));
    const out={found:0,proved:0,removed:0};
    // Seed items are matched by file name, so Barry can check those too.
    const named=new Map(list.filter(f=>f?.name).map(f=>[f.name,T(f.modified)]));out.caught=0;
    const check=(id,when)=>{const i=this.s.items[id];if(!Number.isFinite(when))return;i.seen=true;
      if(!['ordered','claimed'].includes(i.status))return;
      const proof={orderedAt:i.orderedAt,claimedAt:i.claimedAt||0,modified:when};
      if(when>i.orderedAt){i.status='done';i.proved=true;out.proved++;this.push('proved',id,now,proof)}
      else if(i.status==='claimed'){i.status='on_air';i.dodges+=2;i.draft=null;out.caught++;this.push('caught',id,now,{price:price(i),...proof});i.claimedAt=0}};
    for(const c of this.seed)if(c.file&&!busy(c.id))check(c.id,named.get(c.file));
    for(const f of [...this.s.found]){const i=this.s.items[f.id];if(busy(f.id))continue;
      if(!edited.has(f.id)){this.drop(f.id);out.removed++;continue}
      check(f.id,edited.get(f.id));
      if(i.status==='on_air'&&!by.has(f.id)){this.drop(f.id);out.removed++}
      else if(i.status==='on_air'){const {approved}=f;Object.assign(f,by.get(f.id),{approved})}}
    this.push('checked','',now,{n:list.length});
    const have=new Set([...this.s.found.map(f=>f.id),...this.s.rejected]);let room=6-this.s.found.filter(f=>this.s.items[f.id].status==='on_air').length;
    const seeds=new Set(this.seed.map(c=>c.file));
    for(const f of picks){if(room<=0)break;if(have.has(f.id)||seeds.has(f.title)||/^Untitled/.test(f.title))continue;this.s.found.push({...f,approved:false});this.fresh(f.id);this.push('discovered',f.id,now);out.found++;room--}
    this.save();return out}
  get(id){const c=this.catalog.find(c=>c.id===id);return c&&{...c,...this.s.items[id]}}
  push(type,id,now,extra={}){this.s.ledger.push({at:new Date(now).toISOString(),type,id,...extra})}
  log(...a){this.push(...a);this.save()}
  dodge(id,now=Date.now()){const i=this.s.items[id];if(i.status!=='on_air')throw Error('not on air');i.dodges++;this.log('dodged',id,now,{price:price(i)});return this.get(id)}
  order(id,draft,now=Date.now()){const i=this.s.items[id];if(i.status!=='on_air')throw Error('not on air');Object.assign(i,{status:'ordered',orderedAt:now,draft});this.log('ordered',id,now);return this.get(id)}
  finish(id,now=Date.now()){const i=this.s.items[id];if(i.status!=='ordered')throw Error('not ordered');if(i.seen){i.status='claimed';i.claimedAt=now;this.log('claimed',id,now)}else{i.status='done';this.log('done',id,now)};return this.get(id)}
  // Ordered but not finished within a day: Barry takes it back and the price goes up.
  nightly(now=Date.now()){const back=[];for(const [id,i] of Object.entries(this.s.items))if(i.status==='ordered'&&now-i.orderedAt>DAY){i.status='on_air';i.dodges++;i.draft=null;back.push(id);this.push('repossessed',id,now,{price:price(i)})}
    if(back.length)this.save();return back}
  score(){const n=(...t)=>this.s.ledger.filter(l=>t.includes(l.type)).length;return{dodged:n('dodged'),sold:n('ordered'),done:n('done','proved'),proved:n('proved'),repossessed:n('repossessed'),caught:n('caught')}}
  // Barry's public log. Files that are not on air never show up in it, not even by name.
  publicLog(max=12){const t=new Map(this.catalog.map(c=>[c.id,c.title]));return this.s.ledger.filter(l=>l.type==='checked'||(t.has(l.id)&&l.type!=='discovered')).slice(-max).reverse().map(l=>({at:l.at,type:l.type,title:t.get(l.id)||'',n:l.n,price:l.price,orderedAt:l.orderedAt,claimedAt:l.claimedAt,modified:l.modified}))}
  // The newest real lie. Null until one has really happened, and then the page stops showing the example.
  lie(){return this.publicLog(1e4).find(l=>l.type==='caught')||null}
  // What strangers may see. Drafts never leave through here.
  publicItem(id){const i=this.get(id);return{id:i.id,title:i.title,emo:i.emo,inHead:i.inHead,facts:i.facts,firstStep:i.firstStep,more:i.more||[],dodges:i.dodges,status:i.status,proved:!!i.proved,price:price(i)}}
}
const T=v=>Date.parse(v);
export const fileId=f=>'f-'+createHash('sha256').update(String(f.id||f.name)).digest('hex').slice(0,10);
// A word list can never catch everything, so the owner still approves each title. This just saves him the obvious ones.
export const PRIVATE=/diar|dairy|journ|jurnal|personal|private|secret|pass?word|passport|medical|medicine|health|blood|pregnan|therap|bank|salary|cnic|divorce|\blove\b|letter to|testament|zaati|khufia|tankhwah|ilaj|tagebuch|íntimo|intimo|ڈائری|ذاتی|خفیہ|تنخواہ|علاج|عشق/i;
export function pickRegrets(list,now=Date.now()){
  if(!Array.isArray(list))throw Error('bad list');
  return list.slice(0,200).flatMap(f=>{
    const title=String(f?.name??'').replace(/[\u0000-\u001f<>]/g,'').trim().slice(0,80),c=T(f?.created),m=T(f?.modified);
    if(!title||PRIVATE.test(title)||!(c>0)||!(m>=c)||m>now+DAY)return[];
    const idle=Math.floor((now-m)/DAY),mins=Math.max(0,Math.round((m-c)/6e4));if(idle<3)return[];
    const score=Math.min(idle,400)+(mins<5?150:mins<60?80:0);
    const facts=[`The file is called ${title}.`,`Nobody has touched it for ${idle} days.`,mins<1440?`The last edit came ${mins} minutes after it was created.`:`Work on it stopped ${Math.round(mins/1440)} days after it started.`];
    return[{id:fileId(f),title,emo:'🗂️',inHead:'ALMOST DONE',facts,score,found:true,
      firstStep:`Open "${title}" and add one line. Any line.`,more:['Add a second line. It can be bad.','Write what the very next step is, so tomorrow is easier.'],
      pitch:[`FRESH off the truck! My people found this one LAST NIGHT! "${title}"!`,`Untouched for ${idle} days! The dust has applied for its own FOLDER!`,
       mins<5?`He made it, he looked at it, he LEFT! I've had LONGER relationships with a VENDING MACHINE!`:mins<1440?`He gave it ${mins} minutes! Then something shiny went past the WINDOW!`:`He started it! He came back to it! Then he heard a door close, and the file is STILL listening!`,
       `One more line! That's all it needs! It's sitting there in the DARK, folks!`]}]}).sort((a,b)=>b.score-a.score)}
const nums=s=>(String(s).match(/\d[\d,.]*/g)||[]).map(n=>n.replace(/,/g,'').replace(/\.+$/,''));
export function honest(lines,item){const ok=new Set(nums([...item.facts,item.title,price(item),item.dodges].join(' ')));return lines.every(l=>nums(l).every(n=>ok.has(n)))}
// The AI never writes a number. It writes {1}, {2} or {price} and this code reads out the real fact.
const COUNT=/\d|\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|dozens?|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundreds?|thousands?|millions?|billions?|twice|double|triple|half)\b/i;
export function fillIn(lines,item){
  if(!Array.isArray(lines)||lines.length<3||lines.length>7)return null;const out=[];
  for(const l of lines){if(typeof l!=='string'||l.length>240)return null;if(COUNT.test(l.replace(/\{(\d|price)\}/g,'')))return null;
    let bad=false;const t=l.replace(/\{(\d|price)\}/g,(_,k)=>{if(k==='price')return price(item)+' minutes';const f=item.facts[k-1];if(!f)bad=true;return f});if(bad||/[{}]/.test(t))return null;out.push(t)}
  return out}
export class Gateway{
  constructor(base='http://sprite.internal/v1/gateway',f=fetch){this.base=base;this.f=f}
  async llm(connection,model,system,user){
    const r=await this.f(`${this.base}/openrouter/${connection}/api/v1/chat/completions`,{method:'POST',headers:{'content-type':'application/json'},signal:AbortSignal.timeout(25000),
      body:JSON.stringify({model,max_tokens:700,messages:[{role:'system',content:system},{role:'user',content:user}]})});
    if(!r.ok)throw Error('gateway '+r.status);return (await r.json()).choices[0].message.content}
}
  // Daily spending cap that survives restarts.
export class Budget{constructor(file,max){this.file=file;this.max=max;try{this.b=JSON.parse(readFileSync(file,'utf8'))}catch{this.b={day:'',used:0}}}
  take(n){const day=new Date().toISOString().slice(0,10);if(this.b.day!==day)this.b={day,used:0};if(this.b.used+n>this.max)return false;this.b.used+=n;writeFileSync(this.file,JSON.stringify(this.b));return true}}
// Deepgram text to speech through the connector. No key ever reaches this machine.
export class Voice{
  constructor({base='http://sprite.internal/v1/gateway',connection,model='aura-2-arcas-en',dir,f=fetch,dailyChars=20000}){Object.assign(this,{base,connection,model,dir,f,dailyChars});this.busy=new Map();mkdirSync(dir,{recursive:true});this.budget=new Budget(join(dir,'budget.json'),dailyChars)}
  say(text){const n=createHash('sha256').update(this.model+text).digest('hex').slice(0,24),file=join(this.dir,n+'.mp3');
    if(existsSync(file))return Promise.resolve(readFileSync(file));
    if(!this.busy.has(n))this.busy.set(n,this.make(text,file).finally(()=>this.busy.delete(n)));return this.busy.get(n)}
  async make(text,file){if(!this.budget.take(text.length))throw Error('voice budget spent');
    const r=await this.f(`${this.base}/deepgram/${this.connection}/v1/speak?model=${this.model}&encoding=mp3`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({text}),signal:AbortSignal.timeout(30000)});
    if(!r.ok)throw Error('voice '+r.status);const b=Buffer.from(await r.arrayBuffer());writeFileSync(file,b);return b}
}
// Shouting reads well on screen but text to speech spells some capitals out, so speak it in normal case.
export const spoken=t=>t.replace(/\b[A-Z]{2,}(?:'[A-Z]+)?\b/g,w=>w==='RSN'?'R S N':w.toLowerCase());
export async function writePitch(item,ask){
  if(ask)try{
    const raw=await ask('You are Barry Regret, a sweating late-night TV shopping host in a terrible sweater. You sell one viewer his own unfinished work. Loud, warm, absurd, never cruel. Joke about the file, never about his life, body, family or money. Never write any number or number word. To state a fact, put its placeholder on its own as a full sentence: {1} for the first fact, {2} for the second, and so on. Use {price} for the price. Reply with a JSON array of 5 short strings.',
      JSON.stringify({title:item.title,facts:item.facts,timesDodged:item.dodges,priceMinutes:price(item)}));
    const l=fillIn(JSON.parse(raw.slice(raw.indexOf('['),raw.lastIndexOf(']')+1)),item);
    if(l)return{lines:l,by:'ai'};
  }catch{}
  return{lines:scripted(item),by:'script'}}
export function scripted(item){
  const l=[...item.pitch];if(item.dodges)l.splice(1,0,`He has said "not today" ${item.dodges} ${item.dodges===1?'time':'times'}! So tonight it's ${price(item)} minutes! That's INFLATION, and it's his FAULT!`);
  return l}
export async function shipOrder(item,ask){
  if(ask)try{const t=await ask('Do the first five minutes of this unfinished job so the owner only has to continue. Be concrete and plain. Under 150 words. Do not invent facts about him.',JSON.stringify({title:item.title,facts:item.facts,firstStep:item.firstStep}));if(t?.trim())return t.trim().slice(0,2000)}catch{}
  return homework(item)}
// A bigger price buys a bigger first step.
export const homework=i=>{const n=price(i),k=n<=5?1:n<=11?2:3;return `YOUR FIRST ${n} MINUTES\n`+[i.firstStep,...(i.more||[])].slice(0,k).map((t,j)=>`${j+1}. ${t}`).join('\n')}
