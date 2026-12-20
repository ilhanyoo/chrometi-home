// AIOudit's public store comparison uses the printed branch name, not a brand-wide match.
(function(root){
 const locations=[
  {id:26,area:'부산',shop:'수변최고돼지국밥 민락본점',labels:['ChatGPT','Gemini'],pairs:[['id','openai'],['id','gemini']]},
  {id:20,area:'서울 강남',shop:'삼원가든 본점',labels:['미국','필리핀'],pairs:[['us','gemini'],['ph','gemini']]}
 ];
 const endpoint=id=>'https://aioudit.com/api/rank/inbound-venues?topic='+id;
 const key=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
 const text=s=>typeof s==='string'&&s.trim().length>0&&s.length<=100&&!/[<>\x00-\x1F]/.test(s);
 const validNames=names=>Array.isArray(names)&&names.length===3&&names.every(text)&&new Set(names.map(key)).size===3;
 const validWeek=w=>typeof w==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(w)&&Number.isFinite(Date.parse(w))&&new Date(w).toISOString().slice(0,10)===w;
 const sample=s=>validWeek(s?.week)&&text(s.term)&&Array.isArray(s.lists)&&s.lists.length===2&&s.lists.every(validNames)&&
  (!s.extra||text(s.extra.term)&&validNames(s.extra.names));
 function valid(d,id){
  return d?.id===id&&sample(d.current)&&typeof d.pending==='boolean'&&
   (d.previous===null||sample(d.previous)&&d.previous.week<d.current.week&&d.previous.term===d.current.term);
 }
 function required(ok){if(!ok)throw Error('Incomplete or mismatched public dining results')}
 function list(row,engine){
  const answers=row?.answers?.filter(a=>a.engine===engine);
  required(answers?.length===1&&Array.isArray(answers[0].names));
  const ordered=[...answers[0].names].sort((a,b)=>a.position-b.position);
  const names=ordered.map(x=>x.name);
  required(validNames(names)&&ordered.every((x,i)=>x.position===i+1));
  return names;
 }
 function collect(id,source,old){
  const config=locations.find(c=>c.id===id);
  required(config&&source?.id===id&&source.area===config.area&&source.field==='맛집'&&Array.isArray(source.rows));
  const rows=config.pairs.map(([code])=>{
   const matches=source.rows.filter(r=>r.code===code);
   required(matches.length===1);
   return matches[0];
  });
  const {week,term}=rows[0];
  required(validWeek(week)&&text(term)&&rows.every(r=>r.week===week&&r.term===term));
  const lists=config.pairs.map(([,engine],i)=>list(rows[i],engine));
  const current={week,term,lists};
  // A supplementary question is optional, and always belongs to the same weekly edition.
  const alt=rows[0].alternate;
  if(id===26&&rows[0].comparable===true&&alt?.week===week&&text(alt.term)&&alt.term!==term){
   try{current.extra={term:alt.term,names:list(alt,'openai')}}catch{/* no usable second question */}
  }
  let previous=null;
  if(old){
   required(valid(old,id)&&week>=old.current.week);
   if(old.current.term===term)previous=week===old.current.week?old.previous:old.current;
  }
  return {id,current,previous,pending:false};
 }
 const place=(names,name)=>names.findIndex(n=>key(n)===key(name))+1;
 const position=n=>n?n+'번째':'미포함';
 const date=week=>week.replaceAll('-','.');
 function change(before,now){
  if(before===undefined)return '';
  if(before===now)return '유지';
  if(!before)return '새로 추천';
  if(!now)return '추천 제외';
  return Math.abs(before-now)+'단계 '+(before>now?'상승':'하락');
 }
 // The website check and the AI ranking have independent observation times.
 const references=[
  [['영문 매장 안내 · 민락본점','https://subyeon.com/en/stores#minrak'],['한국어 메뉴','https://subyeon.com/menu'],['영문 메뉴','https://subyeon.com/en/menu']],
  [['영문 매장 안내와 FAQ','https://samwongarden.orwst.com/en'],['본사 매장 안내','https://sgdinehill.co.kr/samwon-garden/overview/'],['한국관광공사 · 대표 메뉴','https://english.visitkorea.or.kr/svc/contents/contentsView.do?menuSn=352&vcontsId=100105']]
 ];
 function validAudit(a,id){
  return a?.id===id&&Number.isSafeInteger(a.at)&&a.at>0&&a.at<8640000000000000-32400000&&Array.isArray(a.pending)&&a.pending.every(text)&&
   Array.isArray(a.issues)&&a.issues.length<=12&&a.issues.every(x=>['en','ko','id'].includes(x?.lang)&&
    ['code','label','problem','why','action','before','copy'].every(k=>text(x[k])));
 }
 function auditFor(i,raw,now=Date.now()){
  const id=locations[i].id;
  const known=validAudit(raw,id);
  const usable=known&&now-raw.at<36*3600000&&raw.at<now+600000;
  const issues=usable?raw.issues:[];
  const pending=usable?raw.pending:['새 점검 결과'];
  const stamp=known?new Date(raw.at+9*3600000).toISOString().slice(0,16).replace('T',' ').replaceAll('-','.')+' KST':'';
  const empty=pending.length?
   {label:'확인 대기',problem:'확인이 끝나지 않은 항목은 진단에서 제외했습니다.',why:'페이지를 읽지 못했거나 비교할 자료가 부족해 수정 여부를 판단할 수 없습니다.',
    action:'다음 자동 점검에서 재확인',before:'확인 대기',copy:'확인할 수 없는 항목의 수정안을 보류합니다.',lang:'ko'}:
   {label:'점검 완료',problem:'이번 점검 범위에서 수정할 항목을 찾지 못했습니다.',why:'매장 안내와 AI 추천 결과는 별도로 점검합니다.',
    action:'현재 내용 유지',before:'추가 지적 없음',copy:'이번 점검에서는 수정할 내용이 없습니다.',lang:'ko'};
  return {issues,pending,stamp,usable,main:issues[0]||empty,web:issues[1]||issues[0]||empty};
 }
 function build(raw,i,data){
  const {id,shop,labels}=locations[i],busan=id===26;
  required(valid(data,id));
  const {current,previous,pending}=data,{week,term,lists,extra}=current;
  const ranks=lists.map(list=>place(list,shop));
  const prior=previous?.lists.map(list=>place(list,shop));
  const moves=ranks.map((n,k)=>change(prior?.[k],n));
  const missing=ranks.filter(n=>!n).length;
  const lost=prior?ranks.findIndex((n,k)=>!n&&prior[k]):-1;
  const down=prior?ranks.findIndex((n,k)=>n&&prior[k]&&n>prior[k]):-1;
  const gained=prior?ranks.findIndex((n,k)=>n&&!prior[k]):-1;
  const focus=lost>=0?lost:missing?ranks.indexOf(0):down>=0?down:gained>=0?gained:ranks[1]>ranks[0]?1:0;
  const metric=labels[focus],both=busan?'두 AI':'두 시장';
  const r={shop,ranks,prior,moves,week,previousWeek:previous?.week,pending,focus,
   scope:(busan?'인도네시아':'Gemini')+' · '+term,
   proof:labels.map((label,k)=>[label,lists[k]]),
   detail:busan?'인도네시아 시장에서 “'+term+'”으로 ChatGPT와 Gemini에 식당 세 곳을 요청했습니다.':
    '미국과 필리핀 시장에서 Gemini에 같은 질문 “'+term+'”으로 식당 세 곳을 요청했습니다.'};
  if(extra){
   const p=place(extra.names,shop);
   r.detail+=' 같은 주 ChatGPT의 “'+extra.term+'” 답변'+(p?'에서는 '+p+'번째였습니다.':'에는 해당 지점이 없었습니다.');
  }
  const audit=auditFor(i,raw);
  const {main,web,issues}=audit;
  const keep=!missing&&down<0;
  const city=busan?'부산':'강남';
  const stamp=audit.stamp.slice(5,10);
  const summary=issues.length?issues.length+'건 확인':audit.pending.length?'확인 대기':'추가 지적 없음';
  const rankNote=missing===2?'두 답변에 본점이 없습니다.':
    missing===1?metric+(busan?' 답변':' 대상 답변')+(lost>=0?'에서 본점이 빠졌습니다.':'에 본점이 없습니다.'):
    down>=0?metric+' 추천 순서가 '+prior[focus]+'번째에서 '+ranks[focus]+'번째로 내려갔습니다.':
    gained>=0?metric+' 답변에 새로 포함됐습니다.':both+'에 본점이 나옵니다.';
  const verify=missing===2?'다음 주 두 답변에서 본점 표기를 다시 확인하세요.':
   missing===1?metric+(busan?' 응답':' 대상 응답')+'을 다음 측정과 비교하세요.':
   down>=0?metric+'의 다음 추천 순서와 예약 유입을 비교하세요.':
   '추천 유지 여부와 실제 예약 유입을 함께 확인하세요.';
  Object.assign(r,{
   keep,city:city+' 맛집',audit,summary,sources:references[i],
   issue:rankNote+' '+main.problem,why:main.why,action:main.action,before:main.before,
   copy:main.copy,lang:main.lang,verify,
   web:[city+' · '+(stamp?stamp+' · ':'')+summary,web.before,web.problem,web.why,web.action,web.copy]
  });
  return r;
 }
 const api={auditFor,validAudit,locations,endpoint,collect,valid,build,position,date,key};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.chrometiDining=api;
})(globalThis);
