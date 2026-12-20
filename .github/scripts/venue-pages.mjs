import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {strict as assert} from 'node:assert';
const script=fileURLToPath(new URL('./inspect-venues.py',import.meta.url));
const sources={
  26:{stores:'https://subyeon.com/en/stores',menu:'https://subyeon.com/en/menu',kr:'https://subyeon.com/menu'},
  20:{sam:'https://samwongarden.orwst.com/en',hq:'https://sgdinehill.co.kr/samwon-garden/overview/',visit:'https://english.visitkorea.or.kr/svc/contents/contentsView.do?menuSn=352&vcontsId=100105'}
};
// Only these URLs are fetched. Never follow a URL found in the page under inspection.
export async function inspect(id,load,now=Date.now()){
  const pages={};
  await Promise.all(Object.entries(sources[id]).map(async ([key,url])=>{
    try{pages[key]=await load(url)}
    catch{pages[key]='';console.warn('Unavailable venue reference:',key)}
  }));
  const run=spawnSync('python3',[script],{input:JSON.stringify({id,pages}),encoding:'utf8',timeout:15000,maxBuffer:65536});
  assert.equal(run.status,0,'Venue parser unavailable');
  const {issues,pending}=JSON.parse(run.stdout);
  assert(Array.isArray(issues)&&Array.isArray(pending));
  return {id,at:now,issues,pending};
}
