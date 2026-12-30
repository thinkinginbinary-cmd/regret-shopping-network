// Saves what a stranger can see on the live page, so the replay can never contain more than that.
// Usage: node tools/record.mjs https://your-barry.sprites.app
import {writeFileSync} from 'node:fs';
const base=(process.argv[2]||'').replace(/\/$/,'');if(!/^https?:\/\//.test(base)){console.error('Give the address of the live page.');process.exit(1)}
const get=async p=>{const r=await fetch(base+p,{signal:AbortSignal.timeout(40000)});if(!r.ok)throw Error(p+' answered '+r.status);return r};
const show=await(await get('/api/show')).json(),{log}=await(await get('/api/log')).json();
if(show.owner||show.pending)throw Error('This is the owner view. Record as a stranger.');
const audio={};if(show.voice)for(const v of new Set([...show.items.flatMap(i=>i.pitch),...Object.values(show.stings).flat()].map(l=>l.v)))
  try{audio[v]='data:audio/mpeg;base64,'+Buffer.from(await(await get('/api/voice?l='+v)).arrayBuffer()).toString('base64')}catch(e){console.warn('no voice for one line:',e.message)}
writeFileSync(new URL('../recording.json',import.meta.url),JSON.stringify({recordedAt:new Date().toISOString(),items:show.items,score:show.score,stings:show.stings,lie:show.lie,tz:show.tz,log,audio}));
console.log(`Recorded ${log.length} log lines and ${Object.keys(audio).length} voice clips.\nReal lie: ${show.lie?show.lie.title+' at '+show.lie.at:'none yet'}\nNames that will be public:\n`+show.items.map(i=>'  '+i.title).join('\n'));
