import assert from 'node:assert/strict';
import test from 'node:test';
import api from '../../assets/flow/inbound-case.js';

function source(i,positions,week='2026-12-14'){
 const {id,area,shop,pairs}=api.locations[i];
 const rows=[];
 pairs.forEach(([code,engine],k)=>{
  let row=rows.find(r=>r.code===code);
  if(!row){row={code,week,term:'sample',answers:[]};rows.push(row)}
  const names=[1,2,3].map(position=>({position,name:position===positions[k]?shop.replaceAll(' ',''):'식당 '+position}));
  row.answers.push({engine,names:names.reverse()});
 });
 return {id,area,field:'맛집',rows};
}
const base={lang:'en',copy:'default',why:'test',action:'test',web:['','branch','','','','test'],check:'test'};
for(const [i,{id,area}] of api.locations.entries()){
 test(area+' | compare full weeks, including entries, exits, drops and both omitted',()=>{
  const old=api.collect(id,source(i,[2,0]));
  assert.equal(old.previous,null);
  assert.deepEqual(api.build(base,i,old).ranks,[2,0]);
  for(let a=0;a<=3;a++)for(let b=0;b<=3;b++){
   const fresh=source(i,[a,b],'2026-12-21'),now=api.collect(id,fresh,old);
   const r=api.build(base,i,now);
   assert.deepEqual(r.ranks,[a,b]);assert.deepEqual(r.prior,[2,0]);
   assert.equal(r.moves[0],['추천 제외','1단계 상승','유지','1단계 하락'][a]);
   assert.equal(r.moves[1],b?'새로 추천':'유지');
   assert(r.issue&&r.verify&&r.copy&&r.action&&r.why);
   assert.equal(!!r.keep,Boolean(a&&b&&a<=2));
   assert.deepEqual(api.collect(id,fresh,now),now);
  }
 });
 test(area+' | reject partial, duplicate, invalid, older and unrelated data',()=>{
  const old=api.collect(id,source(i,[1,0]));
  for(const edit of [
   s=>s.rows[0].answers[0].names.pop(),
   s=>s.rows[0].answers[0].names[0].position=2,
   s=>s.rows[0].answers[0].names[0].name='식당 2',
   s=>s.rows[0].week='2026-12-07',
   s=>s.rows[0].week='invalid',
   s=>s.rows[0].answers[0].names[0].name='<img>',
   s=>s.rows[0].answers.pop(),
   s=>s.id=99
  ]){const s=source(i,[1,0]);edit(s);assert.throws(()=>api.collect(id,s,old))}
  const s=source(i,[1,0]);s.rows[0].answers[0].names[2].name='다른 지점';
  assert.equal(api.build(base,i,api.collect(id,s)).ranks[0],0);
 });
}
test('Do not merge two markets across different weeks or compare different questions',()=>{
 const d=source(1,[1,2]);d.rows[1].week='2026-12-21';assert.throws(()=>api.collect(20,d));
 d.rows[1].week=d.rows[0].week;d.rows[1].term='different';assert.throws(()=>api.collect(20,d));
 const old=api.collect(26,source(0,[2,1])),newer=source(0,[1,1],'2026-12-21');
 newer.rows[0].term='changed';assert.equal(api.collect(26,newer,old).previous,null);
});
