const api='https://chrometi-portfolio.ilhanyoo.workers.dev'
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)]
const node=(tag,parent,text,cls)=>{
 const n=document.createElement(tag)
 if(cls)n.className=cls
 if(text!=null)n.textContent=text
 parent.append(n)
 return n
}
const btn=(p,label,action,cls)=>{const b=node('button',p,label,cls);b.type='button';b.onclick=action;return b}
const link=(p,label,url)=>{const a=node('a',p,label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a}
const fmt=n=>Number.isFinite(n)?n.toLocaleString('ko-KR',{maximumFractionDigits:1}):'—'
const pct=(a,n=1)=>Number.isFinite(a)&&n>0?fmt(100*a/n)+'%':'—'
const total=xs=>xs.some(Number.isFinite)?xs.reduce((a,b)=>a+(Number.isFinite(b)?b:0),0):null
const kst=ms=>new Date(ms+32400000).toISOString().slice(0,16).replace('T',' ')
const range=r=>r?.start&&r.end?r.start+' ~ '+r.end+(r.stale?' · 이전 수집분':''):'자료 대기'
const hue=i=>'c'+i%6
const kinds=['browser','search','ai','deploy','test','other']
const steps={start:'진단 시작',finish:'진단 완료',signup:'가입',channel:'채널 연결',checkout:'결제 시도',paid:'결제 완료',article:'글 열람',save:'저장',map:'지도',store:'매장',product:'상품',compare:'비교',buy:'구매처'}
const goals=['진단 완료, 가입, 결제','진단 완료, 가입, 채널 연결, 결제','저장, 지도, 매장 클릭','상품 비교, 구매처 클릭']
let session='',model=null,days=1,view='traffic',selected='',epoch=0,timer,tableRows=[],fileRows=[]
const errText=e=>({401:'아이디와 비밀번호를 확인하세요.',403:'공식 관리자 주소에서 다시 접속하세요.',409:'이미 등록된 도메인입니다.',400:'사이트 이름과 도메인을 확인하세요.',422:'사이트 등록 한도에 도달했습니다.',429:'로그인 시도가 많습니다. 10분 뒤에 다시 시도하세요.'})[e.status]||'통계 서버에 연결하지 못했습니다. 잠시 후 다시 시도하세요.'
async function call(op,body={}){
 const key=session
 const res=await fetch(api+'/'+op,{method:'POST',headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',redirect:'error',body:JSON.stringify(body),signal:AbortSignal.timeout(23000)})
 if(res.status===401&&key&&key===session)lock('로그인이 만료되었습니다. 다시 로그인하세요.')
 if(!res.ok)throw Object.assign(new Error(),{status:res.status})
 return res.json()
}
function lock(msg=''){
 epoch++;clearTimeout(timer);session='';model=null;fileRows=[];tableRows=[];selected=''
 if($('#sites').open)$('#sites').close()
 for(const id of ['numbers','matrix','detail','added','pick','share','chart','hover','alert','stamp','legend','site-note'])$('#'+id).replaceChildren()
 $('#register').reset();$('#login').reset();$('#notice').textContent=msg
 $('#app').hidden=true;$('#report').hidden=true;$('#auth').hidden=false
}
if(window.top!==window.self)throw Error('Frame disabled')
lock()
$('#login').onsubmit=async e=>{
 e.preventDefault()
 const b=$('#submit');b.disabled=true;b.textContent='확인 중';$('#notice').textContent=''
 try{
  const r=await call('login',{id:$('#id').value.trim(),password:$('#password').value})
  session=r.key;timer=setTimeout(()=>lock('로그인이 만료되었습니다.'),Math.max(1,Math.min(14400000,r.expires-Date.now())))
  $('#auth').hidden=true;$('#app').hidden=false;$('#login').reset()
  await load(days)
 }catch(e){$('#notice').textContent=errText(e);$('#password').value='';$('#password').focus()}
 finally{b.disabled=false;b.textContent='로그인'}
}
$('#logout').onclick=async()=>{
 const pending=call('logout')
 lock('로그아웃했습니다.')
 try{await pending}catch{if(!session)$('#notice').textContent='이 화면의 로그인을 종료했습니다. 서버 세션 종료를 확인하지 못했습니다.'}
}
window.addEventListener('pagehide',()=>{if(session)lock()})
async function load(period){
 const rev=++epoch
 $('#refresh').disabled=true
 $('#stamp').textContent='통계를 불러오고 있습니다.'
 $('#alert').textContent=''
 try{
  const b=await call('board',{days:period})
  if(!session||epoch!==rev)return
  if(!Array.isArray(b.rows)||b.days!==period)throw Error()
  model=b;days=period
  for(const el of all('[data-days]'))el.setAttribute('aria-pressed',+el.dataset.days===days)
  const start=kst(b.at-(days-1)*864e5).slice(0,10)
  $('#stamp').textContent=b.rows.length+'개 사이트 · '+(days>1?start+' ~ ':'')+kst(b.at)+' KST 기준'
  const failed=b.rows.filter(r=>r.error).map(r=>r.name)
  if(failed.length)$('#alert').textContent=failed.join(', ')+' 통계를 읽지 못했습니다. 확인된 수치만 합산합니다.'
  $('#report').hidden=false
  if(!b.rows.some(r=>r.site===selected))selected=b.rows[0].site
  const pick=$('#pick');pick.replaceChildren()
  b.rows.forEach(r=>{node('option',pick,r.name).value=r.site})
  render();if($('#sites').open)manageList()
 }catch(e){
  if(epoch===rev){$('#alert').textContent=errText(e);$('#stamp').textContent=model?'이전 자료 · '+kst(model.at)+' KST':'새로고침으로 다시 조회하세요.'}
 }finally{if(epoch===rev||!session)$('#refresh').disabled=false}
}
all('[data-days]').forEach(b=>b.onclick=()=>load(+b.dataset.days))
$('#refresh').onclick=()=>load(days)
all('[data-view]').forEach(b=>b.onclick=()=>{view=b.dataset.view;compare()})
$('#pick').onchange=e=>choose(e.target.value,false)
$('#series').onchange=draw
const value=(r,key)=>key==='pages'?r.edge?.totals.browser?.pages:r.edge?.totals[key]?.requests
function choose(site,scroll=true){
 selected=site;compare();detail()
 if(scroll)$('#focus').scrollIntoView({block:'start'})
}
function render(){
 const n=$('#numbers');n.replaceChildren()
 const rows=model.rows
 const sum=(fn)=>total(rows.map(fn))
 const num=(label,val,info)=>{
  const d=node('div',n);node('span',d,label);node('strong',d,val);node('small',d,info)
 }
 num('브라우저 열람',fmt(sum(r=>value(r,'pages'))),rows.filter(r=>r.edge).length+'곳 · 중복 포함')
 num('검색 봇 요청',fmt(sum(r=>value(r,'search'))),'검색엔진 크롤링')
 num('AI 봇 요청',fmt(sum(r=>value(r,'ai'))),'AI 수집·조회')
 num('AI 유입',fmt(sum(r=>r.traffic?.visits)),rows.filter(r=>r.traffic).length+'곳 동의 방문')
 const c=sum(r=>r.traffic?.converted),v=sum(r=>r.traffic?.visits)
 num('AI 전환',fmt(c),v?'전환율 '+pct(c,v):'목표 달성 방문')
 draw();compare();detail()
}
function draw(){
 if(!model||$('#report').hidden)return
 const key=$('#series').value,chart=$('#chart'),share=$('#share'),rows=model.rows
 share.replaceChildren();chart.replaceChildren()
 node('h3',share,'사이트별 '+$('#series').selectedOptions[0].textContent)
 const sum=total(rows.map(r=>value(r,key)))
 for(const [i,r] of rows.entries()){
  const n=value(r,key),b=btn(share,null,()=>choose(r.site),hue(i)),line=node('div',b,null,'shareline')
  node('i',line);node('span',line,r.name);node('strong',line,fmt(n))
  if(Number.isFinite(n)){const m=node('meter',b);m.min=0;m.max=sum||1;m.value=n;m.setAttribute('aria-label',r.name+' '+pct(n,sum))}
 }
 const count=days===1?+kst(model.at).slice(11,13)+1:days
 const keys=Array.from({length:count},(_,i)=>{
  const dt=kst(model.at-(count-i-1)*(days===1?36e5:864e5))
  return days===1?dt.slice(0,13)+':00':dt.slice(0,10)
 })
 const col=key==='pages'?7:1+kinds.indexOf(key)
 const series=keys.map(label=>rows.map(r=>r.edge?.rows.find(x=>x[0]===label)?.[col]??null))
 const sums=series.map(total)
 const w=Math.max(chart.clientWidth,210),h=192,base=h-24,x0=45,dx=(w-x0)/count
 const max=Math.max(1,...sums.map(n=>n||0))
 const step=10**Math.floor(Math.log10(max))
 const ceiling=Math.ceil(max/step)*step
 const svg=(tag,parent,attrs,text)=>{
  const s=document.createElementNS('http://www.w3.org/2000/svg',tag);parent.append(s)
  for(const [k,v] of Object.entries(attrs))s.setAttribute(k,v)
  if(text!=null)s.textContent=text
  return s
 }
 const root=svg('svg',chart,{viewBox:'0 0 '+w+' '+h,role:'group','aria-label':'사이트별 '+$('#series').selectedOptions[0].textContent+' 추이'})
 for(const part of [0,.5,1]){
  const y=base-(base-12)*part,n=ceiling*part
  svg('line',root,{x1:x0,x2:w,y1:y,y2:y,stroke:'#dfe5ee','stroke-dasharray':part?'4 4':'none'})
  svg('text',root,{x:x0-6,y:y+4,'text-anchor':'end'},n>=10000?fmt(n/10000)+'만':fmt(n))
 }
 const describe=i=>{
  const p=$('#hover');p.replaceChildren()
  node('b',p,(days===1?keys[i].slice(-5):keys[i].slice(5))+' · '+fmt(sums[i]))
  rows.forEach((r,j)=>{const s=node('span',p,null,hue(j));node('i',s);s.append(r.name+' '+fmt(series[i][j]))})
 }
 const skip=Math.max(1,Math.ceil(49/dx))
 keys.forEach((label,i)=>{
  const mid=x0+dx*(i+.5),width=Math.min(dx*.7,46)
  let y=base
  series[i].forEach((v,j)=>{
   if(!v)return
   const bar=v/ceiling*(base-12);y-=bar
   svg('rect',root,{x:mid-width/2,y,width,height:bar,class:hue(j),rx:Math.min(3,bar/3)})
  })
  if(sums[i]===null)svg('text',root,{x:mid,y:base-6,'text-anchor':'middle'},'–')
  if((count-1-i)%skip===0)svg('text',root,{x:Math.min(mid,w-16),y:h-5,'text-anchor':'middle'},days===1?label.slice(-5,-3)+'시':label.slice(5).replace('-','/'))
  const hit=svg('rect',root,{x:mid-dx/2,y:0,width:dx,height:base,class:'hit',tabindex:0,role:'button','aria-label':label+' '+fmt(sums[i])})
  hit.onpointerenter=hit.onfocus=hit.onclick=()=>describe(i)
 })
 describe(count-1)
}
let oldWidth=0
new ResizeObserver(([entry])=>{const width=entry.contentRect.width;if(width!==oldWidth){oldWidth=width;if(width>0)draw()}}).observe($('#chart'))
function table(where,titles,lines,kind=false){
 const table=node('table',where),tr=node('tr',node('thead',table))
 for(const t of titles)node('th',tr,t).scope='col'
 const body=node('tbody',table)
 lines.forEach((line,i)=>{
  const r=node('tr',body)
  if(kind&&model.rows[i].site===selected)r.className='current'
  line.forEach((v,j)=>{
   const cell=node(j?'td':'th',r)
   if(!j)cell.scope='row'
   if(typeof v==='function')v(cell)
   else cell.textContent=typeof v==='string'?v:fmt(v)
  })
 })
}
const groupCols={
 traffic:['브라우저 열람','GA4 활성 사용자','세션','검색 봇','AI 봇','기간 내 첫 집계'],
 search:['자사 인용 답변','Bing 인용','Google AI 노출','AI 검색 클릭','일반 검색 노출','일반 검색 클릭','개선 적용'],
 goals:['현재 회원','신규 가입','진단 완료','결제 건수','AI 유입','전환 방문','전환율']
}
function values(r){
 const t=r.traffic,f=r.figures,g=r.extra?.ga,s=r.extra?.web,a=r.search?.google,p=r.probe
 return {
 traffic:[value(r,'pages'),g?.users,g?.sessions,value(r,'search'),value(r,'ai'),r.edge?.first?.slice(5)??(r.custom?(r.enabled?'코드 수신 대기':'집계 중지'):'자료 대기')],
 search:[p?p.owned+' / '+p.linked:null,r.search?.bing?.count,a?.impressions,a?.clicks,s?.impressions,s?.clicks,r.progress?.applied],
 goals:[f?.members,f?.signups,f?.audits,f?.payments,t?.visits,t?.converted,pct(t?.converted,t?.visits)]
 }
}
function compare(){
 all('[data-view]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.view===view))
 const box=$('#matrix');box.replaceChildren()
 tableRows=model.rows.map((r,i)=>[cell=>{
  const b=btn(cell,null,()=>choose(r.site),hue(i));node('i',b);b.append(r.name+(r.error?' · 연결 확인':r.custom&&!r.enabled?' · 중지':''))
 },...values(r)[view]])
 table(box,['사이트',...groupCols[view]],tableRows,true)
 fileRows=[['사이트','도메인','조회 시각 KST','조회 일수',...Object.values(groupCols).flat(),'주간 인용 기준','Google AI 시작','Google AI 끝','일반 검색 시작','일반 검색 끝','GA4 시작','GA4 끝'],
 ...model.rows.map(r=>[r.name,r.site,kst(model.at),days,...Object.values(values(r)).flat(),r.probe?.week,r.search?.google?.start,r.search?.google?.end,r.extra?.web?.start,r.extra?.web?.end,r.extra?.ga?.start,r.extra?.ga?.end])]
 $('#legend').textContent=({traffic:'집계를 시작한 시각이 사이트마다 다릅니다. 열람에는 재방문이 포함되며 봇과 테스트 요청은 제외됩니다.',search:'인용은 주간 질문, Bing은 가져온 보고서, Google AI와 개선 적용은 28일 기준입니다. 일반 검색에는 선택한 기간이 적용됩니다.',goals:'회원은 현재 기준이며 나머지 수치는 선택한 기간 기준입니다. 전환은 사이트별 목표를 달성한 AI 유입 방문입니다.'})[view]+' 사이트 이름을 선택하면 세부 내역을 볼 수 있습니다.'
}


function detail(){
 $('#pick').value=selected
 const i=model.rows.findIndex(r=>r.site===selected),r=model.rows[i],f=r.figures,t=r.traffic,g=r.extra?.ga,s=r.extra?.web,z=r.extra?.cloud
 const box=$('#detail');box.replaceChildren()
 const top=node('div',box,null,'introline')
 node('span',top,r.name+' · '+r.site)
 if(r.admin)link(top,'개별 관리자 열기',r.admin)
 if(r.error){node('p',box,'이 사이트의 연결을 확인한 뒤 새로고침하세요.');return}
 const block=(title,items,caption)=>{
  const section=node('section',box,null,'block');node('h3',section,title)
  if(items.length){
   const strip=node('div',section,null,'stats')
   for(const [label,n] of items){
    const stat=node('div',strip,null,'stat')
    node('span',stat,label);node('strong',stat,typeof n==='string'?n:fmt(n))
   }
  }
  if(caption)node('p',section,caption,'foot')
  return section
 }
 const ranks=(parent,lists)=>{
  const sub=node('div',parent,null,'sub')
  lists.forEach(([label,items,col=1])=>{
   if(!items?.length)return
   const exp=node('details',sub)
   node('summary',exp,label)
   for(const item of items.slice(0,12)){
    const line=node('div',exp,null,'rank')
    node('span',line,item[0]);node('b',line,fmt(item[col]))
   }
  })
 }
 if(r.custom){
  const l={direct:'직접·미확인',internal:'내부 이동',ai:'AI 링크',search:'검색 링크',external:'기타 외부 링크'}
  block('추가 사이트 열람',[['전체 열람',value(r,'pages')],...Object.entries(r.sources).map(([k,n])=>[l[k],r.edge?n:null])],
   (r.enabled?'집계 허용':'집계 중지')+' · 등록 '+kst(r.started)+' KST. 브라우저에서 수신한 열람만 셉니다. 회원, 서버 봇, 인용과 전환은 별도 서비스 연동이 필요합니다.')
  return
 }
 const edge=r.edge
 const sec=block('브라우저와 자동 요청',[['브라우저 열람',value(r,'pages')],...['브라우저 요청','검색 봇','AI 봇','배포 검사','테스트','기타 요청'].map((label,j)=>[label,value(r,kinds[j])])],
  edge?.first?'기간 내 첫 서버 집계 '+edge.first+' KST · 열람은 브라우저 요청에 포함됩니다.':'아직 집계된 서버 요청이 없습니다.')
 if(edge?.rows.length){
  const d=node('details',sec,null,'manual');node('summary',d,'시간대별 요청 내역')
  table(node('div',d,null,'scroll'),[days===1?'시간':'날짜','브라우저','검색 봇','AI 봇','배포','테스트','기타','열람'],edge.rows)
 }
 if(f)block('회원과 서비스 이용',[['현재 회원',f.members],['기간 내 가입',f.signups],...(i<2?[['진단 완료',f.audits],['진단 실패',f.failed],['결제 건수',f.payments]]:[])])
 const ga=block('Google 애널리틱스',g?[['활성 사용자',g.users],['신규 사용자',g.newUsers],['세션',g.sessions],['화면 조회',g.views],['참여율',pct(g.engagement)],['평균 세션',g.duration==null?null:fmt(g.duration)+'초']]:[],
  g?range(g)+' · 동의 기반 GA4 집계':i<2?'이 사이트는 통합 화면에 GA4를 연결하지 않았습니다.':'선택한 기간의 활성 사용자 보고서를 기다리고 있습니다.')
 if(g)ranks(ga,[['채널별 세션',g.channels,2],['국가별 활성 사용자',g.countries],['기기별 활성 사용자',g.devices],['인기 페이지 조회',g.pages,2],['이벤트 수',g.events]])
 if(z){
  const [requests,pages,bytes,cachedBytes,cached,threats]=z.totals
  const q=block('Cloudflare 영역 집계',[['전체 요청',requests],['페이지뷰',pages],['전송량',fmt(bytes/1e9)+' GB'],['캐시 응답',cached],['캐시 비율',pct(cachedBytes,bytes)],['위협 요청',threats]],range(z)+' UTC · 배포와 테스트도 포함된 별도 집계입니다.')
  ranks(q,[['국가별 요청',z.countries],['응답 코드별 요청',z.responses]])
 }
 if(s){
  const search=block('Google 일반 검색',[['노출',s.impressions],['클릭',s.clicks],['클릭률',pct(s.clicks,s.impressions)],['평균 게재 순위',s.position]],range(s)+' · 미국 태평양 시간')
  ranks(search,[['페이지별 노출',s.pages],['페이지별 클릭',s.pages,2]])
 }
 const probe=r.probe,bing=r.search?.bing,a=r.search?.google,progress=r.progress
 const cite=block('AI 인용과 검색 노출',[
  ['자사 인용 답변',probe?probe.owned+' / '+probe.linked:null],...(probe?.byEngine||[]).map(e=>[e.engine==='openai'?'ChatGPT':'Claude',e.owned+' / '+e.linked]),
  ['Bing 인용',bing?.count],['Google AI 노출',a?.impressions],['Google AI 클릭',a?.clicks]],
  '주간 질문 '+(probe?.week||'대기')+' · Bing '+range(bing)+' · Google 생성형 AI '+range(a))
 if(probe&&!probe.active)node('p',cite,'주간 자동 측정이 중지되어 있습니다.','foot')
 const convert=block('AI 서비스별 유입과 전환',[['AI 유입',t?.visits],['목표 달성 방문',t?.converted],['전환율',pct(t?.converted,t?.visits)],['캠페인 표시',t?.tagged]],'목표에 포함하는 행동은 '+goals[i]+'입니다.')
 if(r.bySource?.length){
  const keys=Object.keys(r.bySource[0].steps)
  table(node('div',convert,null,'scroll'),['AI 서비스','유입','전환','전환율',...keys.map(k=>steps[k])],r.bySource.map(src=>[src.name,src.visits,src.goals,pct(src.goals,src.visits),...keys.map(k=>src.steps[k])]))
 }
 const content=block('콘텐츠 개선 성과',[['이번 주 추천',probe?.ideas],['28일 적용',progress?.applied],['후속 비교',progress?.compared],['새 인용',progress?.gained]],'아래는 최근 90일 적용 기록입니다. 노출은 페이지별 Google 생성형 AI 검색 28일 기준입니다. 같은 경로는 중복 합산하지 않습니다.')
 if(progress?.history?.length){
  table(node('div',content,null,'scroll'),['적용한 콘텐츠','적용일 KST','인용 전','인용 후','노출 전','노출 후','증감'],progress.history.map(h=>{
   const n=h.checks.length,hits=h.checks.filter(x=>x[2]===true).length
   const before=h.before?.full?.page,after=h.after?.full?.page
   return [h.href?cell=>link(cell,h.headline,h.href):h.headline,kst(h.at).slice(0,10),'0 / '+n,h.outcome===null?'대기':hits+' / '+n,h.newArticle?'신규':before??'행 없음',h.after?.full?after??'행 없음':'대기',!h.newArticle&&Number.isFinite(before)&&Number.isFinite(after)?(after>before?'+':'')+fmt(after-before):null]
  }))
 }
}
$('#export').onclick=()=>{
 const safe=x=>{
  const s=String(x??'')
  return '"'+(/^[=+@\-\t\r]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'
 }
 const csv=fileRows.map(r=>r.map(safe).join(',')).join('\r\n')
 const href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}))
 const a=document.createElement('a');a.href=href;a.download='chrometi-'+kst(model.at).slice(0,10)+'-'+days+'d.csv';a.click()
 setTimeout(()=>URL.revokeObjectURL(href),5000)
}
const modal=$('#sites')
$('#manage').onclick=()=>{
 $('#site-note').textContent='';$('#snippet').value='<script defer src="'+api+'/track.js"></script>'
 manageList();modal.showModal()
}
$('#close').onclick=()=>modal.close()
$('#copy').onclick=async()=>{
 try{await navigator.clipboard.writeText($('#snippet').value);$('#site-note').textContent='집계 코드를 복사했습니다.'}
 catch{$('#snippet').select();$('#site-note').textContent='선택한 코드를 복사하세요.'}
}
function manageList(){
 const where=$('#added');where.replaceChildren()
 const list=model?.rows.filter(r=>r.custom)||[]
 for(const r of list){
  const line=node('div',where,null,'line')
  node('span',line,r.name+' · '+r.site+(r.enabled?(r.edge?' · 수신 확인':' · 수신 대기'):' · 중지'))
  const b=btn(line,r.enabled?'집계 중지':'집계 재개',async()=>{
   if(r.enabled&&!confirm(r.name+'의 새 열람 집계를 중지할까요? 기존 집계는 보존됩니다.'))return
   b.disabled=true
   try{await call('toggle',{host:r.site,enabled:!r.enabled});$('#site-note').textContent='집계 설정을 변경했습니다.';await load(days)}
   catch(e){$('#site-note').textContent=errText(e)}
   finally{b.disabled=false}
  })
 }
}
$('#register').onsubmit=async e=>{
 e.preventDefault()
 const b=$('#register button')
 b.disabled=true
 try{
  await call('register',{host:$('#new-host').value.trim(),name:$('#new-name').value.trim()})
  $('#register').reset();$('#site-note').textContent='등록했습니다. 아래 코드를 설치하면 열람을 집계합니다.'
  await load(days)
 }catch(e){$('#site-note').textContent=errText(e)}
 finally{b.disabled=false}
}
