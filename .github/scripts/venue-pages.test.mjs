import assert from 'node:assert/strict';
import test from 'node:test';
import {inspect} from './venue-pages.mjs';
import dining from '../../assets/flow/inbound-case.js';

const html=(body,lang='en')=>'<html lang="'+lang+'"><body>'+body+'</body></html>';
const schema=entity=>'<script type="application/ld+json">'+JSON.stringify({'@graph':[entity]})+'</script>';
const codes=a=>a.issues.map(i=>i.code);
const busan=({address='/menu',dish='',section='/menu',tel='+82 51 111 1111',unavailable=false}={})=>inspect(26,async url=>{
 if(url.endsWith('/stores'))return html('<a href="/en/menu">Menu</a><article id="minrak">Millak Main Branch, Busan. Our restaurant is a short walk from the waterfront. Open daily from 9:00 to 18:00. '+dish+'<a href="tel:0511111111">Call</a></article><article>Pork</article>'+
 schema({'@type':'Restaurant','@id':'https://subyeon.com/stores#minrak',name:'Millak',hasMenu:address,telephone:tel}));
 if(url.endsWith('/en/menu'))return html('<section id="gukbap"><h2>Pork Soup</h2><h3>Pork Neck Soup</h3>pork and rice</section>'+
 schema({'@type':'Menu',inLanguage:'en',hasMenuSection:[{url:'https://subyeon.com'+section+'#gukbap'}]}));
 if(unavailable)throw Error('timeout');
 return html('<title>국밥</title><section id="gukbap">돼지국밥</section>','ko');
});
test('Busan | remove individual corrections, detect new mismatches, match only the right branch',async()=>{
 assert.deepEqual(codes(await busan()),['menu-language','dish','section-language']);
 const address='/en/menu',section='/en/menu',dish='Pork and rice';
 assert.deepEqual(codes(await busan({address})),['dish','section-language']);
 assert.deepEqual(codes(await busan({address,dish,section})),[]);
 assert.deepEqual(codes(await busan({address,dish,section,tel:'0512222222'})),['phone']);
 assert.deepEqual(codes(await busan({address:null,dish,section})),['no-menu']);
 const missing=await busan({unavailable:true});
 assert.deepEqual(codes(missing),['dish']);
 assert.deepEqual(missing.pending,['한국어 메뉴']);
});
const gangnam=({faq='There is no parking available.',food='pork belly',alt='Samwon Garden Main Storeのお料理',hq='5,000원 / 건물 주차 시 3시간 무료',info='835 Gangnam',guide=true,answer=''}={})=>inspect(20,async url=>{
 if(url.includes('orwst'))return html('<div hidden id="S:0"><h1>Samwon Garden</h1><section id="info">'+info+'</section><div id="faq">'+faq+'</div><div id="food">'+food+'<img alt="'+alt+'"></div></div><script>yangnyeom galbi</script>'+schema({'@type':'FAQPage',mainEntity:[{name:'Parking?',acceptedAnswer:{text:answer}}]}));
 if(url.includes('sgdinehill'))return html('삼원가든 언주로 835 Parking 발렛 '+hq,'ko');
 return guide?html('<title>Samwon Garden</title>Yangnyeom galbi'):'';
});
test('Gangnam | current conditions, corrections and missing evidence',async()=>{
 const first=await gangnam();
 assert.deepEqual(codes(first),['parking','signature','alt']);
 assert.match(first.issues[0].copy,/3 hours.*5,000/);
 const faq='Parking is available.',food='pork belly and kalbi',alt='Grilled beef';
 assert.deepEqual(codes(await gangnam({faq})),['signature','alt']);
 const leftover=await gangnam({faq,food,alt,answer:'No parking available.'});
 assert.equal(leftover.issues.length,1);assert.match(leftover.issues[0].label,/검색용/);
 const fixed=await gangnam({faq,food,alt});
 assert.deepEqual(fixed.issues,[]);assert.deepEqual(fixed.pending,[]);
 assert.deepEqual(codes(await gangnam({info:'other branch'})),[]);
 const partial=await gangnam({guide:false,hq:'updated'});
 assert.deepEqual(codes(partial),['alt']);assert.equal(partial.pending.length,2);
});
test('Do not present stale, wrong-branch or unreadable findings as current',async()=>{
 const a=await busan();
 assert.equal(dining.auditFor(0,a,a.at).issues.length,3);
 for(const audit of [dining.auditFor(1,a),dining.auditFor(0,a,a.at+36*3600000),dining.auditFor(0,null)]){
  assert.equal(audit.issues.length,0);assert.equal(audit.main.label,'확인 대기');
 }
});
