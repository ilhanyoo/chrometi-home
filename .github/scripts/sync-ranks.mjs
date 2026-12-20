import {inspect} from './venue-pages.mjs';
import dining from '../../assets/flow/inbound-case.js';
import videoCase from '../../assets/flow/video-case.js';
// Pull only the public fields used on chrometi.com. Never query a search provider.
import {readFile, writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const topics = [['air-purifier','공기청정기'],['sunscreen','선크림'],['coffee-beans','커피 원두'],
  ['plastic-surgery','성형외과',['강남','서면','창원']],
  ['lawyer','변호사',['수원','청주','울산']],
  ['english-kindergarten','영어유치원',['송도','울산','청주']]];
const regulated=id=>['plastic-surgery','lawyer'].includes(id);
const markets=[[26,'부산','맛집'],[20,'서울 강남','맛집'],[2,'서울 명동','맛집'],[8,'서울 성수','맛집'],[50,'한국 전체','성형외과']];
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
    assert(c && c.name===name && Boolean(c.regulated)===regulated(id) && c.top.length>=3,'Missing AI category');
    const counts=engines.map(e=>integer(c.byEngine[e],1));
    const answers=integer(c.answers,1);
    assert.equal(counts.reduce((s,n)=>s+n,0),answers);
    const top=c.top.slice(0,3);
    return {id,name,local:c.kind==="local",regulated:regulated(id),answers,counts,brands:top.map(b=>requiredString(b.name,128)),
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
  const categories=topics.map(([id,name,areas])=>{
    const c=cats.find(x=>x.id===id);
    assert(c && c.name===name && Boolean(c.sensitive)===regulated(id),'Missing video category');

    const terms=areas?areas.map(area=>area+' '+name):['추천','후기','가성비 추천'].map(q=>name+' '+q);
    const options=terms.map(term=>{
      const videos=c.kws.find(x=>x.kw===term)?.v;
      assert(videos?.length>=3,'Incomplete video results');
      return videos.slice(0,3).map(row=>{
        const [id,title,channel,,,,length]=row;
        assert(typeof id==='string' && /^[a-zA-Z0-9_-]{11}$/.test(id),'Invalid YouTube ID');
        return [id,requiredString(title,300),requiredString(channel,160),String(length??'').slice(0,12)];
      });
    });
    return {name,terms,options};
  });
  return {measured,categories};
}
// Store only the public market summary. No store lookups or private reports.
export function marketRank(data,[id,area,field]){
  const {end,rows,status}=data;
  assert(data.id===id&&data.area===area&&data.field===field&&status==='ready','Missing tourism topic');
  assert(/^\d{4}-(0[1-9]|1[0-2])$/.test(end),'Missing measurement period');
  const top=rows.filter(r=>r.status==='ready'&&r.rank).sort((a,b)=>a.rank-b.rank).slice(0,3);
  assert(top.length===3 && new Set(top.map(r=>r.country)).size===3,'Incomplete market results');
  return {id,area,field,end,total:integer(rows.length,3,100),top:top.map(r=>({
    country:requiredString(r.country,40),term:requiredString(r.term,150),
    rank:integer(r.rank,1,3),week:r.week&&/^\d{4}-\d\d-\d\d$/.test(r.week)?r.week:null,
    common:r.ai==='ready'&&r.common!=null?integer(r.common,0,3):null,
    review:r.ai==='review'
  }))};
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
    videoExample:async()=>{
      const data=JSON.parse(await load(videoCase.endpoint));
      assert(videoCase.valid(data),'Incomplete video example');
      return data;
    },
    ai:async()=>aiRank(JSON.parse(await load('https://aioudit.com/api/rank/overview'))),
    video:async()=>videoRank(await load('https://videoudit.com/rank'))
  };
  for(const market of markets){
    const id=market[0];
    sources['market'+id]=async()=>marketRank(JSON.parse(await load('https://aioudit.com/api/rank/inbound-markets?topic='+id)),market);
  }
  for(const {id} of dining.locations){
    const key='dining'+id;
    sources[key]=async()=>dining.collect(id,JSON.parse(await load(dining.endpoint(id))),old[key]);
  }
  for(const {id} of dining.locations){
    sources['pages'+id]=async()=>{
      const audit=await inspect(id,load);
      assert(dining.validAudit(audit,id),'Invalid venue inspection');
      return audit;
    };
  }
  const failed=[];
  await Promise.all(Object.entries(sources).map(async ([key,read])=>{
    try{
      const data=await read();
      if(key.startsWith('pages')){
        console.log(key,'findings',data.issues.map(x=>x.code),'pending',data.pending);
        next[key]=data;
        if(data.pending.includes('민락본점 영문 안내')||data.pending.includes('삼원가든 본점 영문 안내'))failed.push(key);
        return;
      }
      if(old[key]&&!key.startsWith('dining')){
        if(key==='ai')assert(data.dates.every((x,i)=>x>=old.ai.dates[i]),'Older AI result');
        else if(key.startsWith('market'))assert(data.end>=old[key].end,'Older tourism result');
        else if(key==='videoExample')assert(data.current.at>=old.videoExample.current.at,'Older video example');
        else assert(data.measured>=old.video.measured,'Older video result');
      }
      next[key]=data;
      console.log(key, data.current?.week||data.current?.at||data.end||data.measured||data.dates.join(', '));
    }catch(error){
      console.warn(key+' refresh failed, keeping previous snapshot:',error.message.slice(0,140));
      if(key.startsWith('dining')&&old[key])next[key]={...old[key],pending:true};
      if(key.startsWith('pages'))next[key]={id:Number(key.slice(5)),at:Date.now(),issues:[],pending:['매장 페이지 분석']};
      failed.push(key);
    }
  }));
  assert(dining.locations.every(({id})=>dining.valid(next['dining'+id],id)&&dining.validAudit(next['pages'+id],id)) && videoCase.valid(next.videoExample) && next.ai?.categories.length===topics.length && next.video?.categories.length===topics.length && markets.every(([id])=>next['market'+id]),'No complete rank snapshot available');
  const content=JSON.stringify(Object.fromEntries(Object.keys(sources).map(k=>[k,next[k]])),null,2).replaceAll('<','\\u003c');
  await writeFile(destination,prefix+content+'\n');
  return failed;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if((await refresh()).length)process.exitCode=1;
}
