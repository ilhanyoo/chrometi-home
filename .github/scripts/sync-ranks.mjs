// Pull only the public fields used on chrometi.com. Never query a search provider.
import {readFile, writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const topics = [['air-purifier','공기청정기'],['sunscreen','선크림'],['coffee-beans','커피 원두']];
const engines = ['openai','gemini','claude','naver','google'];
const prefix = 'window.chrometiRanks = ';
const out = new URL('../../assets/flow/ranks.js', import.meta.url);
const requiredString = (s,max) => {
  assert(typeof s==='string' && s.trim() && s.length<=max,'Invalid text field');
  return s.trim();
};
const integer = (x,min=0,max=1e6) => {
  assert(Number.isInteger(x) && x>=min && x<=max,'Invalid rank value');
  return x;
};
function isoDay(unixSeconds){
  return new Date(integer(unixSeconds,1,5e9)*1000+9*3600e3).toISOString().slice(0,10);
}
export function aiRank(data){
  const board=data.board;
  const dates=engines.map(id=>isoDay(board.engines.find(e=>e.engine===id).last));
  const categories=topics.map(([id,name])=>{
    const c=board.categories.find(x=>x.id===id);
    assert(c && c.name===name && !c.regulated && c.top.length>=3,'Missing AI category');
    const counts=engines.map(e=>integer(c.byEngine[e],1));
    const answers=integer(c.answers,1);
    assert.equal(counts.reduce((s,n)=>s+n,0),answers);
    const top=c.top.slice(0,3);
    return {name,answers,counts,brands:top.map(b=>requiredString(b.name,128)),
      positions:top.map(b=>integer(b.rank,1,3)),tied:top.map(b=>b.tied===true),
      pct:top.map(b=>{
        assert(Number.isFinite(b.rate)&&b.rate>=0&&b.rate<=1);
        return Math.round(100*b.rate);
      }),
      rates:top.map(b=>engines.map(e=>integer(b.engines[e],0,100)))};
  });
  return {dates,categories};
}
export function videoRank(html){
  const match=html.match(/<script\b[^>]*\bid=["']rank-data["'][^>]*>([\s\S]*?)<\/script>/i);
  assert(match,'Missing public VIDEOudit JSON');
  const {measured,cats}=JSON.parse(match[1]);
  assert(/^\d{4}-\d\d-\d\d(?: \d\d:\d\d)?$/.test(measured)&&Number.isFinite(Date.parse(measured.replace(' ','T'))));
  const categories=topics.map(([id,name])=>{
    const c=cats.find(x=>x.id===id);
    assert(c && c.name===name && !c.sensitive,'Missing video category');
    const options=['추천','후기','가성비 추천'].map(term=>{
      const videos=c.kws.find(x=>x.kw===name+' '+term)?.v;
      assert(videos?.length>=3,'Incomplete video results');
      return videos.slice(0,3).map(row=>{
        const [id,title,channel,,,,length]=row;
        assert(typeof id==='string' && /^[a-zA-Z0-9_-]{11}$/.test(id),'Invalid YouTube ID');
        return [id,requiredString(title,300),requiredString(channel,160),String(length??'').slice(0,12)];
      });
    });
    return {name,options};
  });
  return {measured,categories};
}
async function get(url){
  let err;
  for(let i=0;i<3;i++){
    try{
      const res=await fetch(url,{signal:AbortSignal.timeout(30000),redirect:'error',headers:{'User-Agent':'CHROMETI rank sync (+https://chrometi.com/)'}});
      assert(res.ok,'HTTP '+res.status);
      const body=await res.text();
      assert(body.length<6000000,'Unexpected payload size');
      return body;
    }catch(e){err=e;if(i<2)await new Promise(r=>setTimeout(r,1500*(i+1)))}
  }
  throw err;
}
export async function refresh(load=get,destination=out){
  let old={};
  try{
    const raw=await readFile(destination,'utf8');
    assert(raw.startsWith(prefix));
    old=JSON.parse(raw.slice(prefix.length));
  }catch(e){if(e.code!=='ENOENT')throw e}
  const next={...old};
  const sources={
    ai:async()=>aiRank(JSON.parse(await load('https://aioudit.com/api/rank/overview'))),
    video:async()=>videoRank(await load('https://videoudit.com/rank'))
  };
  const failed=[];
  await Promise.all(Object.entries(sources).map(async ([key,read])=>{
    try{
      const data=await read();
      if(old[key]){
        if(key==='ai')assert(data.dates.every((x,i)=>x>=old.ai.dates[i]),'Older AI result');
        else assert(data.measured>=old.video.measured,'Older video result');
      }
      next[key]=data;
      console.log(key, data.measured||data.dates.join(', '));
    }catch(error){
      console.warn(key+' refresh failed, keeping previous snapshot:',error.message.slice(0,140));
      failed.push(key);
    }
  }));
  assert(next.ai && next.video,'No complete rank snapshot available');
  const content=JSON.stringify({ai:next.ai,video:next.video},null,2).replaceAll('<','\\u003c');
  await writeFile(destination,prefix+content+'\n');
  return failed;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if((await refresh()).length)process.exitCode=1;
}
