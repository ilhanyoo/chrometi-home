// Shared validation for the published snapshot and the live result.
(function(root){
 const videoId='HUIhVzjekfo',terms=['강남역 맛집','강남역 데이트 맛집','강남역 화덕피자'];
 const endpoint='https://videoudit.com/api/rank/youtube/chrometi';
 function valid(data){
  const sample=x=>Number.isSafeInteger(x?.at)&&x.at>0&&x.at<=Date.now()+600000&&
   Array.isArray(x.positions)&&x.positions.length===3&&x.positions.every(n=>n===null||(Number.isInteger(n)&&n>=1&&n<=10));
  return data?.videoId===videoId&&Array.isArray(data.terms)&&data.terms.length===3&&
   data.terms.every((t,i)=>t===terms[i])&&sample(data.current)&&
   typeof data.current.title==='string'&&data.current.title.trim().length>0&&data.current.title.length<=130&&
   typeof data.current.excerpt==='string'&&data.current.excerpt.length<=171&&typeof data.pending==='boolean'&&
   (data.previous===null||sample(data.previous)&&data.previous.at<data.current.at);
 }
 const rank=n=>n===null?'상위 10개 미포함':n+'위';
 const time=t=>new Date(t+9*36e5).toISOString().slice(0,16).replace('T',' ').replaceAll('-','.');
 function trend(data,i){
  if(!data.previous)return '';
  const a=data.previous.positions[i],b=data.current.positions[i];
  if(a===b)return '유지';
  if(b===null)return '10위권 이탈';
  if(a===null)return '10위권 진입';
  return Math.abs(a-b)+'단계 '+(a>b?'상승':'하락');
 }
 function build(data){
  if(!valid(data))throw Error('Invalid search snapshot');
  const {current,previous}=data;
  const p=current.positions;
  // Protect existing coverage. When several terms are missing, show the date and food intents separately.
  const missing=p.map((n,i)=>n===null?i:-1).filter(i=>i>=0);
  const drops=p.map((n,i)=>n&&previous?.positions[i]?Math.max(0,n-previous.positions[i]):0);
  const worst=Math.max(...drops)>0?drops.indexOf(Math.max(...drops)):p.indexOf(Math.max(...p.map(n=>n||0)));
  const target=missing.length?missing[0]:worst;
  const intent=missing.includes(1)?1:missing.includes(2)?2:target,menu=missing.includes(2)?2:missing.includes(1)?1:target;
  const status=i=>'‘'+terms[i]+'’ '+rank(p[i])+(trend(data,i)?' · '+trend(data,i):'');
  const detail=i=>status(i)+'. '+(previous?'직전 결과 · '+rank(previous.positions[i])+'. ':'이번이 첫 API 측정입니다. ');
  const maintain=!missing.length;
  const titleGap=['강남역 맛집','데이트','화덕피자'][target];
  const inTitle=current.title.replace(/\s/g,'').includes(titleGap.replace(/\s/g,''));
  const titleCopy=maintain?current.title:missing.includes(0)?
   '강남역 맛집 10곳 | 화덕피자부터 디저트까지, 데이트 코스 고르기':
   missing.length===2?'강남역 맛집 10곳 | 데이트에 좋은 화덕피자부터 카페까지':
   target===1?'강남역 맛집 10곳 | 데이트할 때 가기 좋은 화덕피자와 카페':
   '강남역 맛집 10곳 | 나폴리회관 화덕피자와 까르보나라 후기';
  const title={
   key:'title',name:'제목',source:'현재 제목',time:0,focus:target,before:current.title,
   issue:maintain?status(target)+'.':(target!==0&&p[0]?'‘강남역 맛집’ '+p[0]+'위'+(trend(data,0)?' · '+trend(data,0):'')+'. ':'')+
    (inTitle?'‘'+titleGap+'’ 문구가 있어도 해당 검색어는 10위 밖입니다.':'제목에 ‘'+titleGap+'’ 표현이 없습니다.'),
   why:maintain?(drops[target]?'순위는 내려갔지만 10위 안에 있습니다. 제목을 바꾸기 전 검색 유입과 시청 시간도 함께 줄었는지 확인하세요.':'세 검색어 모두 10위 안에 있습니다. 제목을 유지하고 검색어별 유입과 시청 시간을 비교하세요.'):
    inTitle?'검색어를 반복하기보다 방문 목적과 실제로 주문한 메뉴를 보여주는 제목을 비교해 보세요.':
    target===0?'특정 메뉴보다 지역 전체를 찾는 사람에게는 몇 곳을 다루는지, 어떤 음식이 나오는지가 첫 단서입니다.':
    target===1?'데이트 장소를 고르는 사람에게는 막연한 약속보다 둘이 먹을 메뉴와 방문 목적이 더 구체적인 단서입니다.':
    '화덕피자를 찾는 사람이 결과 목록에서 나폴리회관을 다룬 영상임을 알아볼 수 있게 하세요.',
   action:maintain?'현재 제목':target===0?'지역과 장소 수를 먼저 표시':target===1?'방문 목적과 메뉴를 함께 표시':'검색한 메뉴와 식당 이름을 제목에 표시',
   copy:titleCopy,
   detail:detail(target)+(maintain?'세 검색어가 모두 상위권에 있어 현재 제목을 그대로 제시합니다.':'실제 영상에 나오는 10곳 중 나폴리회관을 예로 들었습니다. 이미 노출되는 검색어의 성과도 함께 확인하세요.')
  };
  const caption={
   key:'captions',name:'자막',source:'자동 자막 발췌',time:292,focus:intent,
   before:'04:52  “강남역 근처 화덕 피자 맛집”\n06:30  “강남역 데이트나 …”',
   issue:status(intent)+'.',
   why:maintain?'이 검색어로 이미 노출됩니다. 04:52에서 시청자가 이탈하는지 확인한 후 재편집 여부를 결정하세요.':
    intent===1?'화덕피자는 04:52, 데이트 추천은 06:30에 나옵니다. 둘이 먹을 메뉴를 장면 첫 문장에서 알려주세요.':
    intent===2?'화덕피자라는 말은 이미 나옵니다. 어떤 피자를 주문할지 고를 수 있게 05:20의 주문 내용을 앞당기세요.':
    '10곳 중 어떤 가게를 보는지 바로 알 수 있도록 장면 첫 문장에 지역과 가게 이름을 붙여 주세요.',
   action:maintain?'이탈이 크면 재편집 검토':'04:52 내레이션과 자막을 함께 수정',
   copy:maintain?'현재 자막을 유지하고 04:52 전후의 시청 지속 시간을 비교하세요.':[
    '강남역 맛집 세 번째는 나폴리회관입니다. 화덕피자와 까르보나라를 맛봤어요.',
    '강남역 데이트 맛집을 찾으세요? 나폴리회관에서 둘이 화덕피자와 까르보나라를 먹어봤어요.',
    '강남역 화덕피자 맛집 나폴리회관에서 반반 피자와 까르보나라를 시켰어요.'
   ][intent],
   detail:detail(intent)+'영상 속 주문은 05:20, 데이트 추천은 06:30에 확인했습니다. 재편집할 때만 내레이션과 자막을 함께 수정하세요. 기존 음성을 유지할 때는 자막을 발화에 맞게 두세요.'
  };
  const description={
   key:'description',name:'설명란',source:'첫 줄과 챕터 발췌',time:292,focus:menu,
   before:current.excerpt||'공개 설명 없음',issue:status(menu)+'.',
   why:maintain?'세 검색어 모두 상위 10개에 들었습니다. 설명을 유지하면서 검색어별 유입과 04:52 구간 시청 시간을 비교하세요.':
    menu===2?'피자집을 찾는 사람은 상호만으로 메뉴를 알기 어렵습니다. 04:52 옆에 실제 주문한 메뉴를 적으세요.':
    menu===1?'데이트에 알맞은 구간을 찾도록 첫 줄에서 방문 목적과 두 사람이 고른 메뉴를 연결하세요.':
    '지역 맛집을 두루 찾는 사람이 영상의 범위를 알도록 첫 줄에 장소 수와 종류를 써 주세요.',
   action:maintain?'현재 설명으로 유입 추적':'첫 줄과 04:52 챕터 수정',
   copy:maintain?(current.excerpt||'설명란을 추가하기 전에 실제 유입을 확인하세요.'):[
    '강남역 맛집과 카페 10곳을 소개합니다.\n04:52 나폴리회관 · 화덕피자와 까르보나라',
    '강남역 데이트 맛집을 찾는다면 이 구간부터 보세요.\n04:52 나폴리회관 · 둘이 먹은 화덕피자와 파스타',
    '강남역 화덕피자 맛집에서 둘이 고른 메뉴를 소개합니다.\n04:52 나폴리회관 · 화덕피자와 까르보나라'
   ][menu],
   detail:detail(menu)+'전체 설명 중 첫 줄과 04:52 챕터만 비교합니다. 00:00 인트로를 비롯한 나머지 챕터는 유지하세요.'
  };
  return {url:'https://www.youtube.com/watch?v='+videoId,channel:'두끼맨',date:'2026.12.14',duration:'17:56',
   parts:[title,caption,description],data};
 }
 const api={endpoint,valid,build,rank,time,trend};
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.chrometiVideoCase=api;
})(globalThis);
