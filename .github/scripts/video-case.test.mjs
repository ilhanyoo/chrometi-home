import test from 'node:test';
import assert from 'node:assert/strict';
import api from '../../assets/flow/video-case.js';
const at=Date.now()-60000;
const sample=(positions,prior)=>({videoId:'HUIhVzjekfo',terms:['강남역 맛집','강남역 데이트 맛집','강남역 화덕피자'],
 current:{at,positions,title:'강남역 맛집 10곳',excerpt:'04:52 나폴리회관'},previous:prior?{at:at-86400000,positions:prior}:null,pending:false});
test('differentiate an unranked query, a new entry, a drop and a stable top ten',()=>{
 const d=sample([1,null,null]);
 assert.equal(api.trend(d,0),'');
 assert.equal(api.build(d).parts[1].focus,1);
 assert.equal(api.build(d).parts[2].focus,2);
 const a=sample([1,4,null],[1,null,7]);
 assert.equal(api.trend(a,1),'10위권 진입');assert.equal(api.trend(a,2),'10위권 이탈');
 assert.equal(api.build(a).parts[0].focus,2);
 const b=sample([3,1,8],[1,6,8]);
 assert.equal(api.trend(b,0),'2단계 하락');assert.equal(api.trend(b,1),'5단계 상승');
 assert.equal(api.trend(b,2),'유지');
 assert.equal(api.build(b).parts[0].copy,b.current.title);
 assert.match(api.build(b).parts[0].why,/내려갔/);
});
test('guard against broken, mismatched and out-of-order snapshots',()=>{
 const d=sample([1,null,null]);
 for(const p of [[0,1,2],[11,3,8],[1,2],[1,'2',null]])assert(!api.valid(sample(p)));
 assert(!api.valid({...d,terms:[...d.terms].reverse()}));
 assert(!api.valid({...d,previous:d.current}));
 assert(!api.valid({...d,videoId:'not-matched'}));
});
test('all coverage patterns choose a missing intent or protect current coverage',()=>{
 for(const a of [1,null,9])for(const b of [1,null,9])for(const c of [1,null,9]){
  const pos=[a,b,c],d=sample(pos,[2,3,4]),{parts}=api.build(d);
  assert(parts.every(p=>p.copy&&p.issue&&p.why&&p.action));
  if(pos.includes(null))assert(parts.every(p=>pos[p.focus]===null));
  else assert.equal(parts[0].copy,d.current.title);
 }
});
