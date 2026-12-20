/* Reuse the home page's validated public rank snapshots; no invented values. */
(function(){
 const d=window.chrometiRanks;if(!d)return;
 const make=(tag,value,cls)=>{const n=document.createElement(tag);if(value!=null)n.textContent=value;if(cls)n.className=cls;return n};
 function render(type,title,rows,note,isVideo){
  const el=document.querySelector('[data-rank-preview="'+type+'"]');if(!el||!rows.length)return;
  const list=make('ol',null,'latest-list'+(isVideo?' is-video':''));
  rows.forEach(([pos,name,detail])=>{const li=make('li');li.append(make('span',pos),make('b',name),make('small',detail));list.append(li)});
  const h=el.querySelector('h3'),p=el.querySelector('.latest-note');if(!h||!p)return;
  h.textContent=title;p.textContent=note;el.insertBefore(list,p);
 }
 const ai=d.ai,c=ai?.categories?.find(x=>x.id==='air-purifier');
 if(c?.brands?.length&&c.positions?.length===c.brands.length&&c.pct?.length===c.brands.length&&ai.dates?.length){
  const dates=ai.dates.filter(x=>typeof x==='string').sort();
  render('ai',c.name+' TOP 3',c.brands.slice(0,3).map((b,i)=>[c.positions[i]+'위',b,c.pct[i]+'% 언급']),dates[0]+' ~ '+dates[dates.length-1]+' · '+c.answers+'개 답변 · 언급 비율과 순서를 함께 반영한 관측 예시');
 }
 const market=d.market26;if(market?.top?.length){
  render('inbound',market.area+' '+market.field+' · 시장별 수요',market.top.slice(0,3).map(x=>[x.rank+'위',x.country,x.term]),'검색량 자료 기준 '+market.end+' · '+market.total+'개 출발 시장 비교 · AI 추천 순위와 별개');
 }
 const v=d.video,vc=v?.categories?.find(x=>x.name==='공기청정기');
 if(vc?.terms?.length&&vc.options?.[0]?.length&&v.measured){
  render('video',vc.terms[0],vc.options[0].slice(0,3).map((x,i)=>[(i+1)+'위',x[1],x[2]]),'관측 시점 '+v.measured+' · 공개 검색 결과 예시 · 개인별 검색 화면과 다를 수 있어요.',true);
 }
})();
