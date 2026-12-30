import http from 'node:http';
import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'node:fs';
import {randomBytes,timingSafeEqual,createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {join,dirname} from 'node:path';
import {Store,Gateway,Voice,Budget,spoken,scripted,writePitch,shipOrder} from './lib.mjs';
const here=dirname(fileURLToPath(import.meta.url));
const h=s=>createHash('sha256').update(String(s)).digest();
export const STINGS={"sold": ["SOLD! To the only bidder! It's his! It was ALWAYS his!"], "close": ["He closed the box! That box saw the outside world for ONE MOMENT and it LIKED it!"], "claimed": ["He SAYS he did it! I'm not a suspicious man! But tonight, at bedtime, I'm checking the FILE!"], "done": ["He DID it?! Quick, somebody find out what we do NEXT! Play the music!"], "caught": ["UNTOUCHED! You LIED! To ME! In my own SWEATER!"], "dodge": ["NOT TODAY?! You did this! And look what you did to my SWEATER!", "NOT TODAY?! Fine! I'm knitting its NAME into my SWEATER! It ITCHES!", "Back on the shelf! The other files just started a SLOW CLAP!", "The price goes UP! My blood pressure goes UP! Your file goes NOWHERE!"]};
async function body(q,max=1e5){let b='';for await(const c of q){b+=c;if(b.length>max)throw Object.assign(Error('too big'),{code:413})}try{return JSON.parse(b)}catch{throw Object.assign(Error('bad json'),{code:400})}}
export function makeServer({dir=join(here,'data'),catalog=JSON.parse(readFileSync(join(here,'catalog.json'),'utf8')),ask=null,voice=null}={}){
  mkdirSync(dir,{recursive:true});
  const secret=n=>{const f=join(dir,n);if(!existsSync(f))writeFileSync(f,randomBytes(18).toString('base64url'),{mode:0o600});return readFileSync(f,'utf8').trim()};
  // The import key can add file names and nothing else, so the Google script never holds the owner key.
  const key=secret('owner.key'),importKey=secret('import.key'),store=new Store(dir,catalog),pitches=new Map(),locks=new Set(),lines=new Map(),aiDay=new Budget(join(dir,'ai-budget.json'),60);
  const think=ask&&((...a)=>{if(!aiDay.take(1))throw Error('AI budget spent');return ask(...a)});
  // Only lines Barry has really been given can be spoken, so nobody can make him say something else.
  const lineId=t=>{const k=h(t).toString('hex').slice(0,16);lines.set(k,t);if(lines.size>2000)lines.delete(lines.keys().next().value);return k};
  const stings=Object.fromEntries(Object.entries(STINGS).map(([k,v])=>[k,v.map(t=>({t,v:h(t).toString('hex').slice(0,16)}))])),fixed=new Map(Object.values(stings).flat().map(x=>[x.v,x.t]));
  const isOwner=q=>timingSafeEqual(h(q.headers['x-owner-key']||''),h(key));
  // Never keep a viewer waiting: the scripted pitch airs now, the AI one takes over when it is ready.
  const pitch=id=>{const i=store.get(id),k=id+':'+i.dodges+':'+i.facts.join();let e=pitches.get(k);
    if(!e){e={lines:scripted(i),retry:0};pitches.set(k,e);if(pitches.size>300)pitches.delete(pitches.keys().next().value)}
    if(think&&!e.ai&&!e.busy&&Date.now()>e.retry){e.busy=true;writePitch(i,think).then(x=>{if(x.by==='ai'){e.lines=x.lines;e.ai=true}}).finally(()=>{e.busy=false;e.retry=Date.now()+6e5})}
    return e.lines};
  const view=id=>{const l=pitch(id);return{...store.publicItem(id),pitch:l.map(t=>({t,v:lineId(t)}))}};
  const srv=http.createServer(async(q,r)=>{
    const send=(c,b,t='application/json')=>{r.writeHead(c,{'content-type':t+'; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});r.end(t==='application/json'?JSON.stringify(b):b)};
    try{
      const p=new URL(q.url,'http://x').pathname;
      if((q.method==='GET'||q.method==='HEAD')&&p==='/')return send(200,readFileSync(join(here,'static/index.html'),'utf8'),'text/html');
      if(q.method==='GET'&&p==='/api/voice'){const k=new URL(q.url,'http://x').searchParams.get('l'),line=fixed.get(k)||lines.get(k);if(!voice||!line)return send(404,{error:'no such line'});
        const b=await voice.say(spoken(line));r.writeHead(200,{'content-type':'audio/mpeg','cache-control':'public,max-age=86400'});return r.end(b)}
      if(p==='/api/import'){if(q.method!=='POST')return send(405,{error:'POST only'});if(!timingSafeEqual(h(q.headers['x-import-key']||''),h(importKey)))return send(403,{error:'no'});
        const {files}=await body(q);if(!Array.isArray(files))return send(400,{error:'bad list'});const res=store.importFiles(files,Date.now(),id=>locks.has(id));res.repossessed=store.nightly().length;return send(200,res)}
      const w=p.match(/^\/api\/(approve|reject)\/(f-[a-f0-9]{10})$/);
      if(p==='/api/pending'||w){if(!isOwner(q))return send(403,{error:'Backstage is closed.'});if(w){if(q.method!=='POST')return send(405,{error:'POST only'});if(!store[w[1]](w[2]))return send(404,{error:'not found'})}return send(200,{pending:store.pending()})}
      if(q.method==='GET'&&p==='/caught.mp3'){r.writeHead(200,{'content-type':'audio/mpeg','cache-control':'public,max-age=86400'});return r.end(readFileSync(join(here,'static/caught.mp3')))}
      if(q.method==='GET'&&p==='/api/log')return send(200,{log:store.publicLog(500)});
      if(q.method==='GET'&&p==='/health')return send(200,{ok:true});
      if(q.method==='GET'&&p==='/api/show'){store.nightly();const o=isOwner(q);
        return send(200,{owner:o,score:store.score(),log:store.publicLog(),lie:store.lie(),tz:process.env.OWNER_TZ||'Asia/Karachi',stings,voice:!!voice,items:store.catalog.map(c=>view(c.id)),...(o?{pending:store.pending()}:{})})}
      const m=p.match(/^\/api\/(dodge|order|finish|draft)\/([a-z0-9-]+)$/);
      if(!m||!store.get(m[2]))return send(404,{error:'not found'});
      if(!isOwner(q))return send(403,{error:'Only the owner can buy his own regrets.'});
      const [,act,id]=m;
      if(act==='draft')return q.method==='GET'?send(200,{draft:store.get(id).draft}):send(405,{error:'GET only'});
      if(q.method!=='POST')return send(405,{error:'POST only'});
      if(store.get(id).status!==(act==='finish'?'ordered':'on_air'))return send(409,{error:'Not possible right now',item:view(id)});
      if(act==='dodge'){if(locks.has(id))return send(409,{error:'Already packing it',item:view(id)});store.dodge(id)}
      if(act==='order'){if(locks.has(id))return send(409,{error:'Already packing it',item:view(id)});locks.add(id);try{store.order(id,await shipOrder(store.get(id),think))}finally{locks.delete(id)}}
      if(act==='finish')store.finish(id);
      send(200,{item:view(id),score:store.score(),log:store.publicLog(),...(act==='order'?{draft:store.get(id).draft}:{})});
    }catch(e){if(r.headersSent)return r.end();if(e.message==='bad list')e.code=400;if(Number.isInteger(e.code))return send(e.code,{error:e.message});send(e.message==='not on air'||e.message==='not ordered'?409:500,{error:'Technical difficulties'})}
  });
  return{srv,store,key,importKey};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const c=process.env.OPENROUTER_CONNECTION,g=new Gateway(process.env.GATEWAY);
  const v=process.env.DEEPGRAM_CONNECTION;
  const {srv}=makeServer({voice:v?new Voice({base:process.env.GATEWAY,connection:v,model:process.env.VOICE_MODEL,dir:join(here,'data/voice')}):null,ask:c&&process.env.MODEL?(s,u)=>g.llm(c,process.env.MODEL,s,u):null});
  srv.listen(process.env.PORT||8080,'0.0.0.0',()=>console.log('RSN on air. Owner key is in data/owner.key'));
}
