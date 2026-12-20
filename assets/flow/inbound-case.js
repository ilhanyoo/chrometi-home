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
 function build(base,i,data){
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
  const r={...base,shop,ranks,prior,moves,week,previousWeek:previous?.week,pending,focus,
   scope:(busan?'인도네시아':'Gemini')+' · '+term,
   proof:labels.map((label,k)=>[label,lists[k]]),
   detail:busan?'인도네시아 시장에서 “'+term+'”으로 ChatGPT와 Gemini에 식당 세 곳을 요청했습니다.':
    '미국과 필리핀 시장에서 Gemini에 같은 질문 “'+term+'”으로 식당 세 곳을 요청했습니다.'};
  if(extra){
   const p=place(extra.names,shop);
   r.detail+=' 같은 주 ChatGPT의 “'+extra.term+'” 답변'+(p?'에서는 '+p+'번째였습니다.':'에는 해당 지점이 없었습니다.');
  }
  if(missing===2){
   r.issue='두 답변에서 모두 본점 이름이 빠졌습니다. 지점명과 대표 메뉴를 한 문장에 묶어 보세요.';
   r.why=busan?'지점명만 읽으면 여행자가 돼지고기와 밥이 들어간 음식인지 알기 어렵습니다.':'한식이라는 소개만으로는 지역과 양념갈비를 함께 찾는 여행자가 본점을 고르기 어렵습니다.';
   r.action=busan?'영문 지점명 아래에 인도네시아어 설명 추가':'영문 첫 문장에 본점명과 지역·대표 메뉴 표시';
   r.before=busan?base.web[1]:base.before;
   r.copy=busan?base.web[5]:'Samwon Garden in Gangnam, Seoul, serves yangnyeom galbi (marinated beef ribs).';
   r.lang=busan?'id':'en';
   r.verify='다음 주 같은 질문으로 '+both+'의 본점 표기를 다시 확인하세요.';
  }else if(missing===1){
   r.issue=metric+(busan?' 답변':' 대상 답변')+(lost>=0?'에서 이번에 본점이 빠졌습니다. ':'에 본점이 없습니다. ')+(busan?'영문 메뉴 버튼과 등록 주소가 다릅니다.':'영문 음식 소개는 갈비보다 삼겹살을 강조합니다.');
   r.verify=(busan?'영문 메뉴 연결을 확인하고 ':'영문 메뉴 표기도 맞춘 뒤 ')+metric+(busan?' 응답을':' 시장을')+' 다시 비교하세요.';
  }else if(down>=0){
   r.issue=metric+' 답변에서 '+prior[focus]+'번째였던 본점이 '+ranks[focus]+'번째로 내려갔습니다. '+(busan?'메뉴 연결을 점검하세요.':'대표 메뉴 표기를 점검하세요.');
   r.verify=metric+'의 다음 응답과 같은 기간 예약 유입을 비교하세요.';
  }else{
   r.keep=true;
   r.issue=gained>=0?metric+' 답변에 본점이 새로 포함됐습니다.':both+'에서 본점이 추천됐습니다. 현재 표기를 유지하세요.';
   r.why='추천 목록에 올라도 여행자가 메뉴를 읽고 예약했는지는 알 수 없습니다. 같은 기간의 방문과 예약 기록을 함께 보세요.';
   r.action='현재 표기 유지 · 다음 측정에서 재확인';
   r.before=shop;
   r.copy=busan?'인도네시아 방문자의 메뉴 열람률과 예약률':'미국과 필리핀 방문자의 예약 완료율';
   r.lang='ko';
   r.verify='다음 측정에도 '+both+'에서 같은 지점이 나오는지 확인하세요.';
  }
  // If only the already-visible result moves, reflect that change in the next action too.
  if(missing===1&&prior){
   const other=1-focus;
   if(prior[other]>ranks[other]||!prior[other]){
    r.verify=labels[other]+'의 추천은 유지되는지, '+metric+'에 새로 나오는지 확인하세요.';
   }else if(prior[other]<ranks[other]){
    r.verify=labels[other]+'에서도 순서가 낮아졌습니다. '+both+' 모두 다시 비교하세요.';
   }
  }
  if(missing===2&&prior?.some(Boolean))r.verify='직전 추천에 쓰인 지점명과 현재 매장 표기를 먼저 대조하세요.';
  r.check=r.verify+' '+base.check;
  return r;
 }
 const api={locations,endpoint,collect,valid,build,position,date,key};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.chrometiDining=api;
})(globalThis);
