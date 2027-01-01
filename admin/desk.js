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
let page='overview',ops=null,editing=null,opsEpoch=0,clock
let session='',model=null,days=1,view='unique',selected='',epoch=0,timer,tableRows=[],fileRows=[]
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
 clearTimeout(clock);opsEpoch++;ops=null;editing=null;page='overview';$('#resources').replaceChildren();$('#ops-status').textContent='';$('#switch').replaceChildren();$('#operations').hidden=true;$('#payment').close();$('#bill').reset()
 if($('#sites').open)$('#sites').close()
 for(const id of ['numbers','matrix','detail','added','pick','share','chart','hover','alert','stamp','legend','site-note'])$('#'+id).replaceChildren()
 $('#register').reset();$('#login').reset();$('#notice').textContent=msg
 $('.top h1').textContent='사이트 통계';$('.period').hidden=false;$('#app').hidden=true;$('#report').hidden=true;$('#auth').hidden=false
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
function schedule(){
 clearTimeout(clock)
 if(!session||!$('#auto').checked)return
 clock=setTimeout(()=>{if(document.hidden||!session||document.querySelector('dialog[open]')||$('#refresh').disabled)return schedule();refresh(false)},120000)
}
function refresh(force){return page==='ops'?loadOps(force):load(days,force)}
function switchPage(next){
 page=next
 all('[data-page]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.page===page))
 $('#report').hidden=page==='ops'||!model
 $('#operations').hidden=page!=='ops'
 if(page!=='ops')$('#ops-status').textContent=''
 for(const el of all('.overview,.comparison'))el.hidden=page!=='overview'
 $('.period').hidden=page==='ops'
 $('.top h1').textContent=page==='ops'?'API와 갱신':page==='site'?'사이트별 상세':'사이트 통계'
 if(page==='ops'){$('#stamp').textContent='계정 및 집계 상태';return}
 if(model){$('#stamp').textContent=model.stamp;draw()}
}
all('[data-page]').forEach(b=>b.onclick=()=>{
 if(!session)return
 switchPage(b.dataset.page)
 if(page==='ops')loadOps()
 else if(!model)load(days)
 else schedule()
})
$('#auto').onchange=schedule
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&session&&$('#auto').checked&&!$('#refresh').disabled&&!document.querySelector('dialog[open]')&&Date.now()-(page==='ops'?ops?.at:model?.at)>120000)refresh(false)})
async function load(period,force=false){
 const rev=++epoch
 $('#refresh').disabled=true
 $('#stamp').textContent='통계를 불러오고 있습니다.'
 $('#alert').textContent=''
 try{
  const [b,metrics]=await Promise.all([call('board',{days:period}),call('metrics',{days:period,force}).catch(()=>null)])
  for(const row of b.rows){
   if(row.custom)continue
   const ext=metrics?.[row.site]
   row.extra=ext||{}
  }
  if(!session||epoch!==rev)return
  if(!Array.isArray(b.rows)||b.days!==period)throw Error()
  model=b;days=period
  for(const el of all('[data-days]'))el.setAttribute('aria-pressed',+el.dataset.days===days)
  const start=kst(b.at-(days-1)*864e5).slice(0,10)
  b.stamp=b.rows.length+'개 사이트 · '+(days>1?start+' ~ ':'')+kst(b.at)+' KST 기준'
  const failed=b.rows.filter(r=>r.error).map(r=>r.name)
  if(failed.length)$('#alert').textContent=failed.join(', ')+' 통계를 읽지 못했습니다. 확인된 수치만 합산합니다.'
  switchPage(page)
  if(!b.rows.some(r=>r.site===selected))selected=b.rows[0].site
  const pick=$('#pick');pick.replaceChildren()
  b.rows.forEach(r=>{node('option',pick,r.name).value=r.site})
  if(!metrics)$('#alert').textContent='외부 트래픽 보고서를 불러오지 못했습니다. 새로고침으로 다시 시도하세요.'
  const expanded=all('#detail details[open]').map(x=>x.querySelector('summary')?.textContent)
  render()
  for(const el of all('#detail details'))if(expanded.includes(el.querySelector('summary')?.textContent))el.open=true
  if($('#sites').open)manageList()
 }catch(e){
  if(epoch===rev){$('#alert').textContent=errText(e);$('#stamp').textContent=model?'이전 자료 · '+kst(model.at)+' KST':'새로고침으로 다시 조회하세요.'}
 }finally{if(epoch===rev||!session){$('#refresh').disabled=false;schedule()}}
}
all('[data-days]').forEach(b=>b.onclick=()=>load(+b.dataset.days))
$('#refresh').onclick=()=>refresh(true)
all('[data-view]').forEach(b=>b.onclick=()=>{view=b.dataset.view;compare()})
$('#pick').onchange=e=>choose(e.target.value,false)
$('#series').onchange=draw
const external={people:['ga',7],zone:['cloud',1],zoneViews:['cloud',2],active:['ga',1],web:['web',1],clicks:['web',2]}
const value=(r,key)=>key==='unique'||key==='server'?r.edge?.[key]?.people:key==='entry'?r.edge?.navigation?.entries:external[key]?({people:r.extra?.ga?.totalUsers,zone:r.extra?.cloud?.totals?.[0],zoneViews:r.extra?.cloud?.totals?.[1],active:r.extra?.ga?.users,web:r.extra?.web?.impressions,clicks:r.extra?.web?.clicks})[key]:key==='pages'?r.edge?.totals.browser?.pages:r.edge?.totals[key]?.requests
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
 num('Cloudflare 요청',fmt(sum(r=>value(r,'zone'))),rows.filter(r=>r.extra?.cloud?.totals).length+'곳 · 영역 전체 UTC')
 const starts=rows.map(r=>r.edge?.navigation?.first).filter(Boolean).sort()
 num('직접·외부 진입',fmt(sum(r=>value(r,'entry'))),starts.length?starts.length+'곳 · '+starts[0].slice(5)+'부터':'집계 대기')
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
 if(key==='unique'||key==='server')node('small',share,'차트는 일별, 아래는 선택 기간 전체입니다. 사이트 간에는 중복될 수 있습니다.')
 const sum=total(rows.map(r=>value(r,key)))
 for(const [i,r] of rows.entries()){
  const n=value(r,key),b=btn(share,null,()=>choose(r.site),hue(i)),line=node('div',b,null,'shareline')
  node('i',line);node('span',line,r.name);node('strong',line,fmt(n))
  if(Number.isFinite(n)){const m=node('meter',b);m.min=0;m.max=sum||1;m.value=n;m.setAttribute('aria-label',r.name+' '+pct(n,sum))}
 }
 const ext=external[key]
 const hourly=key!=='unique'&&key!=='server'&&!ext&&days===1
 const count=hourly?+kst(model.at).slice(11,13)+1:days
 const end=ext&&rows.find(r=>r.extra?.[ext[0]]?.end)?.extra[ext[0]].end
 const keys=Array.from({length:count},(_,i)=>{
  if(end)return new Date(Date.parse(end)-(count-i-1)*864e5).toISOString().slice(0,10)
  const dt=kst(model.at-(count-i-1)*(hourly?36e5:864e5))
  return hourly?dt.slice(0,13)+':00':dt.slice(0,10)
 })
 const col=key==='pages'?7:1+kinds.indexOf(key)
 const series=keys.map(label=>rows.map(r=>key==='unique'||key==='server'?r.edge?.[key]?.daily?.find(x=>x[0]===label)?.[1]??null:key==='entry'?r.edge?.navigation?.rows.find(x=>x[0]===label)?.[3]??null:ext?r.extra?.[ext[0]]?.daily?.find(x=>x[0]===label)?.[ext[1]]??null:r.edge?.rows.find(x=>x[0]===label)?.[col]??null))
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
  node('b',p,(hourly?keys[i].slice(-5):keys[i].slice(5)+(ext?.[0]==='cloud'?' UTC':ext?.[0]==='web'?' PT':' KST'))+' · '+fmt(sums[i]))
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
  if((count-1-i)%skip===0)svg('text',root,{x:Math.min(mid,w-16),y:h-5,'text-anchor':'middle'},hourly?label.slice(-5,-3)+'시':label.slice(5).replace('-','/'))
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
const perPerson=(views,people)=>Number.isFinite(views)&&people>0?Math.round(100*views/people)/100:null
const groupCols={
 unique:['화면 확인 ≈','서버 추정 ≈','초기 조작 ≈','확인 열람','1인당 열람','GA4 전체','집계 범위','화면 측정 시작 KST','서버 측정 시작 KST'],
 traffic:['화면 확인 순방문자','Cloudflare 요청','브라우저 열람','직접·외부 진입','GA4 전체','GA4 활성','세션','검색 클릭','검색 봇','AI 봇','기간 내 첫 집계'],
 visitors:['GA4 전체 사용자','GA4 활성 사용자','직접·외부 진입','사용자 동작 열람','일반 문서 열람','Cloudflare 페이지뷰','다른 호스트 ≈','확인된 봇 ≈','자동화 추정 ≈','본사이트 브라우저 ≈','브라우저 진입 ≈','진입 집계 시작 KST'],
 cloud:['전체 요청','페이지뷰','전송량 (GB)','캐시 응답','캐시 적중률','캐시 전송 (GB)','위협 요청','UTC 기준일'],
 ga:['최근 30분','활성 사용자','어제 활성','해외 활성','신규 사용자','세션','화면 조회','참여율','평균 세션 (초)'],
 web:['노출','클릭','클릭률','평균 순위','시작일 PT','종료일 PT','최근 자료'],
 search:['자사 인용 답변','Bing 인용','Google AI 노출','AI 검색 클릭','일반 검색 노출','일반 검색 클릭','개선 적용'],
 goals:['현재 회원','신규 가입','진단 완료','결제 건수','AI 유입','전환 방문','전환율']
}
function values(r){
 const u=r.edge?.unique,n=r.edge?.server
 const t=r.traffic,f=r.figures,g=r.extra?.ga,s=r.extra?.web,a=r.search?.google,p=r.probe
 return {
 unique:[u?.people,n?.people,u?.engaged,u?.views,perPerson(u?.views,u?.people),g?.totalUsers,u&&n?(u.partial||n.partial?'부분 집계':'전체 기간'):(r.custom?'연동 필요':'확인 대기'),u?kst(u.since):null,n?kst(n.since):null],
 traffic:[value(r,'unique'),value(r,'zone'),value(r,'pages'),value(r,'entry'),g?.totalUsers,g?.users,g?.sessions,s?.clicks,value(r,'search'),value(r,'ai'),r.edge?.first?.slice(5)??(r.custom?(r.enabled?'코드 수신 대기':'집계 중지'):'자료 대기')],
 visitors:[g?.totalUsers,g?.users,value(r,'entry'),r.edge?.navigation?.activated,r.edge?.navigation?.pages,r.extra?.cloud?.totals?.[1],...['sub','verified','automated','browser','entries'].map(key=>r.extra?.cloud?.split?.[key]),r.edge?.navigation?.first],
 cloud:cloudValues(r.extra?.cloud),
 ga:[r.extra?.live?.users,g?.users,g?.yesterday,g?.overseas,g?.newUsers,g?.sessions,g?.views,pct(g?.engagement),g?.duration],
 web:[s?.impressions,s?.clicks,pct(s?.clicks,s?.impressions),s?.position,s?.start,s?.end,s?.through],
 search:[p?p.owned+' / '+p.linked:null,r.search?.bing?.count,a?.impressions,a?.clicks,s?.impressions,s?.clicks,r.progress?.applied],
 goals:[f?.members,f?.signups,f?.audits,f?.payments,t?.visits,t?.converted,pct(t?.converted,t?.visits)]
 }
}
function cloudValues(z){
 const [requests,pages,bytes,cachedBytes,cached,threats]=z?.totals||[]
 const gb=v=>Number.isFinite(v)?(v/1e9).toFixed(3):null
 return [requests,pages,gb(bytes),cached,pct(cached,requests),gb(cachedBytes),threats,z?.end]
}
function compare(){
 all('[data-view]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.view===view))
 const box=$('#matrix');box.replaceChildren()
 box.classList.toggle('uniques',view==='unique')
 tableRows=model.rows.map((r,i)=>[cell=>{
  const b=btn(cell,null,()=>choose(r.site),hue(i));node('i',b);b.append(r.name+(r.error?' · 연결 확인':r.custom&&!r.enabled?' · 중지':''))
 },...values(r)[view]])
 if(view==='visitors'){
  const fields=[0,1,2,5,6,7,8,10,11]
  const titles=['GA4 전체','GA4 활성','직접·외부 진입','영역 페이지뷰','다른 호스트 ≈','확인된 봇 ≈','자동화 ≈','브라우저 진입 ≈','집계 시작 KST']
  table(box,['사이트',...titles],tableRows.map(row=>[row[0],...fields.map(i=>row[i+1])]),true)
 }else table(box,['사이트',...groupCols[view]],tableRows,true)
 fileRows=[['사이트','도메인','조회 시각 KST','조회 일수',...Object.values(groupCols).flat(),'주간 인용 기준','Google AI 시작','Google AI 끝','일반 검색 시작','일반 검색 끝','GA4 시작','GA4 끝','Cloudflare 시작','Cloudflare 끝','Cloudflare 수집 KST','GA4 수집 KST','일반 검색 수집 KST','조회 상태'],
 ...model.rows.map(r=>[r.name,r.site,kst(model.at),days,...Object.values(values(r)).flat(),r.probe?.week,r.search?.google?.start,r.search?.google?.end,r.extra?.web?.start,r.extra?.web?.end,r.extra?.ga?.start,r.extra?.ga?.end,r.extra?.cloud?.start,r.extra?.cloud?.end,...['cloud','ga','web'].map(k=>r.extra?.[k]?.at?kst(r.extra[k].at):''),warning(r)])]
 $('#legend').textContent=({unique:'≈ 열은 선택 기간 전체의 순방문자 추정치입니다. 화면 확인은 페이지를 2초 이상 보거나 그 전에 조작한 경우입니다. 서버 추정에는 빠른 이탈과 스크립트 차단 환경도 포함될 수 있습니다. 두 값은 합산하지 않습니다. 측정 전 날짜는 제외합니다.',visitors:'GA4 전체는 동의 후 이벤트가 측정된 사용자입니다. 직접·외부 진입은 사용자 동작이 확인된 횟수입니다. ≈ 열은 Cloudflare의 별도 HTML 표본 추정치입니다. 직접·외부 진입은 새 집계 시작 이후만, 브라우저 진입은 선택 기간 전체를 다룹니다.',cloud:'Cloudflare 영역 전체 · UTC 기준. 정적 파일, 봇, 하위 도메인도 포함합니다. 적중률은 요청 건수 기준입니다.',ga:'GA4 · 동의한 공개 사이트 방문 기준입니다. 30분은 속성 전체, 어제와 선택 기간은 한국 시간입니다.',web:'Search Console · 미국 태평양 시간 이틀 전까지의 확정 웹 검색 실적입니다. 자료가 없는 날은 대시입니다.',traffic:'Cloudflare는 영역 전체 요청(UTC), 브라우저 열람은 정상 HTML 응답(KST)입니다. 직접·외부 진입은 사용자 동작을 확인한 횟수로 새 집계가 시작된 이후만 포함합니다. GA4는 동의 기준이며 0이어도 실제 방문이 있을 수 있습니다.',search:'인용은 주간 질문, Bing은 가져온 보고서, Google AI와 개선 적용은 28일 기준입니다. 일반 검색에는 선택한 기간이 적용됩니다.',goals:'회원은 현재 기준이며 나머지 수치는 선택한 기간 기준입니다. 전환은 사이트별 목표를 달성한 AI 유입 방문입니다.'})[view]+' 사이트 이름을 선택하면 세부 내역을 볼 수 있습니다.'
 const issues=model.rows.map(r=>warning(r)?r.name+' '+warning(r):'').filter(Boolean)
 if(issues.length)node('span',$('#legend'),issues.join(' · '),'warning')
}


function detail(){
 $('#pick').value=selected
 const sw=$('#switch');sw.replaceChildren()
 for(const [index,x] of model.rows.entries()){
  const b=btn(sw,null,()=>choose(x.site,false),hue(index))
  node('i',b);b.append(x.name);b.setAttribute('aria-pressed',x.site===selected)
 }
 const i=model.rows.findIndex(r=>r.site===selected),r=model.rows[i],f=r.figures,t=r.traffic,g=r.extra?.ga,s=r.extra?.web,z=r.extra?.cloud
 const box=$('#detail');box.replaceChildren()
 const top=node('div',box,null,'introline')
 node('span',top,r.name+' · '+r.site)
 if(r.admin)link(top,'개별 관리자 열기',r.admin)
 if(!r.custom){
  const id=['559482398','559514767','571447721','571681384'][i]
  link(top,'GA4 보고서','https://analytics.google.com/analytics/web/#/p'+id+'/reports/intelligenthome')
  link(top,'Search Console','https://search.google.com/search-console/performance/search-analytics?resource_id='+encodeURIComponent('sc-domain:'+r.site))
  link(top,'Cloudflare','https://dash.cloudflare.com/?to=/:account/'+r.site+'/analytics/traffic')
 }
 if(r.error)node('p',box,'이 사이트의 자체 통계에 연결할 수 없습니다. 외부 통계는 별도로 조회했습니다.')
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
 if(r.custom){
  const l={direct:'직접·미확인',internal:'내부 이동',ai:'AI 링크',search:'검색 링크',external:'기타 외부 링크'}
  block('추가 사이트 열람',[['전체 열람',value(r,'pages')],...Object.entries(r.sources).map(([k,n])=>[l[k],r.edge?n:null])],
   (r.enabled?'집계 허용':'집계 중지')+' · 등록 '+kst(r.started)+' KST. 브라우저에서 수신한 열람만 셉니다. 회원, 서버 봇, 인용과 전환은 별도 서비스 연동이 필요합니다.')
  return
 }
 reportsUI(r,block)
 const edge=r.edge
 const sec=block('브라우저와 자동 요청',[['브라우저 열람',value(r,'pages')],...['브라우저 요청','검색 봇','AI 봇','배포 검사','테스트','기타 요청'].map((label,j)=>[label,value(r,kinds[j])])],
  edge?.first?'기간 내 첫 서버 집계 '+edge.first+' KST · 열람은 브라우저 요청에 포함됩니다.':'아직 집계된 서버 요청이 없습니다.')
 if(edge?.rows.length){
  const d=node('details',sec,null,'manual');node('summary',d,'시간대별 요청 내역')
  table(node('div',d,null,'scroll'),[days===1?'시간':'날짜','브라우저','검색 봇','AI 봇','배포','테스트','기타','열람'],edge.rows)
 }
 if(f)block('회원과 서비스 이용',[['현재 회원',f.members],['기간 내 가입',f.signups],...(i<2?[['진단 완료',f.audits],['진단 실패',f.failed],['결제 건수',f.payments]]:[])])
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

const labels={ga:'GA4',live:'30분',web:'Google 검색',cloud:'Cloudflare'}
function warning(row){
 if(row.custom)return ''
 return Object.entries(labels).filter(([k])=>!row.extra?.[k]||row.extra[k].error).map(([k,n])=>n+(row.extra?.[k]?.stale?' 이전 수집분':' 조회 대기')).join(', ')
}
function state(r){
 const desc={permission:'읽기 권한 확인 필요',quota:'조회 한도 도달',conditions:'집계 조건 확인 필요',shape:'보고서 형식 확인 필요',waiting:'첫 자료 대기',authorize:'권한 연결 필요'}
 if(!r)return '보고서 조회 대기'
 const time=r.at?kst(r.at)+' KST 수집':''
 const msg=r.error?desc[r.error]||'조회 지연':''
 return [time,msg,r.partial?'상위 항목 또는 개인정보 제한 적용 가능':'',r.missing?.length?'일부 세부 항목 미수신':''].filter(Boolean).join(' · ')
}
function breakdown(parent,title,cols,rows,initial=false){
 if(!rows?.length)return
 const d=node('details',parent,null,'breakdown')
 d.open=initial
 const summary=node('summary',d,title)
 node('small',summary,rows.length+'행')
 const wrap=node('div',d,null,'scroll')
 wrap.tabIndex=0;table(wrap,cols,rows)
}
const readable=n=>n==null?'—':n>=1e9?fmt(n/1e9)+' GB':n>=1e6?fmt(n/1e6)+' MB':fmt(n/1e3)+' KB'
const countryNames=new Intl.DisplayNames('ko',{type:'region'})
const country=s=>/^[A-Z]{2}$/.test(s)?countryNames.of(s)||s:s
function reportsUI(r,block){
 const {ga:g,cloud:z,web:w,live:l}=r.extra||{}
 const nav=r.edge?.navigation, split=z?.split, u=r.edge?.unique, n=r.edge?.server
 const people=block('순방문자 추정',[
  ['화면 확인 순방문자',u?.people],['서버 추정 순방문자',n?.people],['확인 열람',u?.views],['1인당 열람',perPerson(u?.views,u?.people)],['초기 조작 인원',u?.engaged],['GA4 전체 사용자',g?.totalUsers],['GA4 활성 사용자',g?.users]
 ],u?(u.partial||n?.partial?'부분 집계 · ':'전체 기간 · ')+'화면 확인 시작 '+kst(u.since)+' KST · 서버 추정 시작 '+(n?kst(n.since)+' KST':'대기 중')+' · 선택 기간 전체에서 중복을 줄입니다.':'순방문자 집계를 아직 확인하지 못했습니다. 수신 전까지 대시로 표시합니다.')
 node('p',people,'서버 추정은 브라우저가 요청한 정상 공개 문서 기준입니다. 빠른 이탈과 스크립트가 차단된 방문도 포함될 수 있습니다. 화면 확인은 브라우저의 통계 거부 설정과 자동화 여부를 추가 확인합니다. 두 값의 차이만으로 봇 수나 이탈 수를 확정할 수 없습니다.','foot')
 node('p',people,'봇과 테스트를 걸러낸 뒤 페이지가 2초간 보이거나 그 전에 사용자가 조작하면 열람 1회로 셉니다. 초기 조작 인원은 첫 2초 안에 터치·클릭·키 입력·휠 동작이 확인된 순방문자 추정치입니다.','foot')
 node('p',people,'IP와 운영체제·브라우저 종류를 순간적으로 비교해 합산합니다. 통계에 원본 IP나 방문자별 식별값은 저장하지 않습니다. 공용 네트워크에서는 인원이 적게, 기기·브라우저나 네트워크가 바뀌면 많게 잡힐 수 있습니다. 추적 거부, 차단 설정과 위장 봇도 결과에 영향을 줍니다.','foot')
 breakdown(people,'일별 순방문자와 열람',['날짜 KST','화면 확인 ≈','서버 추정 ≈','확인 열람','1인당 열람','초기 조작 ≈'],u?.daily?.map(([date,c,a,v])=>[date,c,n?.daily?.find(x=>x[0]===date)?.[1],v,perPerson(v,c),a]),true)
 const audience=block('방문자와 실제 진입 구분',[
  ['GA4 전체 사용자',g?.totalUsers],['GA4 활성 사용자',g?.users],['직접·외부 진입',nav?.entries],['사용자 동작 열람',nav?.activated],['일반 문서 열람',nav?.pages],['Cloudflare 페이지뷰',z?.totals?.[1]]
 ],nav?'기간 내 첫 진입 집계 '+nav.first+' KST · 집계 전 날짜는 제외했습니다.':'새 서버 집계 대기 중입니다. 집계 전 기간은 대시로 표시합니다.')
 if(g?.empty)node('p',audience,'GA4가 이 기간에 측정한 행이 없습니다. 실제 방문자가 0명이라는 뜻은 아닙니다. 통계 동의 여부, 차단 설정과 보고 지연이 영향을 줍니다.','notice')
 node('p',audience,'일반 문서 열람은 본사이트의 정상 페이지 중 자동화·봇·테스트·미리 읽기·추적 거부 등을 걸러낸 횟수입니다. 이 중 브라우저가 사용자 동작을 알린 경우를 따로 세고, 주소를 직접 열거나 다른 사이트에서 이동한 경우를 직접·외부 진입으로 셉니다. 일부 브라우저는 이 신호를 보내지 않으며 반복 진입이나 위장 봇도 있을 수 있습니다.','foot')
 breakdown(audience,'사용자 동작별 진입 내역',[days===1?'시간 KST':'날짜 KST','일반 문서 열람','사용자 동작 열람','직접·외부 진입'],nav?.rows)
 const ga=block('방문자와 유입 경로',[
 ['최근 30분',l?.users],['전체 사용자',g?.totalUsers],['참여 세션',g?.engagedSessions],['활성 사용자',g?.users],['어제 활성',g?.yesterday],['해외 활성',g?.overseas],['신규 사용자',g?.newUsers],['세션',g?.sessions],['화면 조회',g?.views],['참여율',pct(g?.engagement)],['평균 세션',g?.duration==null?null:fmt(g.duration)+'초']
 ],'GA4 · '+range(g)+' KST · '+state(g))
 node('p',ga,'최근 30분은 속성 전체 기준입니다. '+state(l)+' · 해외 활성은 국가가 확인된 해외 사용자입니다. 여러 경로를 거친 방문자는 중복될 수 있습니다.','foot')
 breakdown(ga,'최근 30분 국가',['국가','활성 사용자'],l?.countries)
 breakdown(ga,'국가별 유입 경로',['국가','세션 소스 / 매체','활성 사용자','세션'],g?.sources,true)
 for(const [key,title,head] of [['countries','국가별 사용자','국가'],['channels','채널별 방문','채널'],['devices','기기별 방문','기기']])breakdown(ga,title,[head,'활성 사용자','세션','화면 조회'],g?.[key])
 breakdown(ga,'인기 페이지',['경로','활성 사용자','조회'],g?.pages)
 breakdown(ga,'이벤트',['이벤트 이름','횟수'],g?.events)
 breakdown(ga,'날짜별 GA4 실적',['날짜 KST','전체','활성','세션','참여 세션','조회','신규','참여율','평균 시간 (초)'],g?.daily?.map(([d,u,s,v,n,e,t,p,h])=>[d,p,u,s,h,v,n,pct(e),t]))
 if(['aioudit.com','videoudit.com'].includes(r.site))node('p',ga,'통계를 허용한 방문만 측정합니다. 2027년 1월 1일부터 기존 동의가 있는 공개 RANK와 딧 페이지도 포함합니다. 별도 블로그는 제외합니다.','foot')
 const [requests,views,bytes,cacheBytes,cached,threats]=z?.totals||[]
 const cf=block('Cloudflare 영역 트래픽',[['전체 요청',requests],['페이지뷰',views],['전송량',readable(bytes)],['캐시 응답',cached],['요청 적중률',pct(cached,requests)],['캐시 전송량',readable(cacheBytes)],['대역폭 절감률',pct(cacheBytes,bytes)],['위협 요청',threats]],range(z)+' UTC · '+state(z))
 node('p',cf,'영역 전체에 들어온 요청입니다. 하위 도메인, 봇, 파일 요청 등이 포함됩니다. 고유 IP 추정치는 사람 수와 다르며 날짜별로만 표시합니다.','foot')
 if(split){
  node('h4',cf,'어떤 요청이 페이지뷰에 섞여 있나요?')
  const parts=[['다른 호스트 · 하위 도메인 포함',split.sub],['본사이트 · 확인된 봇',split.verified],['본사이트 · 추가 자동화 추정',split.automated],['본사이트 · 판별 보류',split.other],['본사이트 · 브라우저 추정',split.browser]]
  const n=total(parts.map(x=>x[1]))
  table(node('div',cf,null,'scroll'),['Cloudflare HTML 표본','요청 추정','표본 내 비중'],parts.map(([name,x])=>[name,x,pct(x,n)]))
  node('p',cf,'이 중 본사이트 브라우저의 직접·다른 호스트 진입은 약 '+fmt(split.entries)+'회입니다. 같은 사용자가 다시 방문하면 중복될 수 있습니다.','foot')
  node('p',cf,(split.partial?'상위 요청 그룹만 표시합니다. ':'')+'선택 기간 UTC의 GET 200 HTML 표본입니다. 전체 페이지뷰와 별도 집계이므로 합계가 다를 수 있습니다. 본사이트는 기본 도메인과 www입니다. 브라우저 추정에는 반복 열람과 구별되지 않은 봇이 포함될 수 있습니다.','foot')
 }else node('p',cf,'이 기간의 HTML 표본을 확인할 수 없습니다.','foot')
 breakdown(cf,'날짜별 Cloudflare 지표',['날짜 UTC','전체 요청','페이지뷰','고유 IP 추정','전송량','캐시 전송량','캐시 응답','위협 요청'],z?.daily?.map(([d,n,v,b,c,h,t,u])=>[d,n,v,u,readable(b),readable(c),h,t]),true)
 breakdown(cf,'요청 국가와 전송량',['국가','요청','비중','전송량'],z?.countries?.map(([c,n,b])=>[country(c),n,pct(n,requests),readable(b)]))
 breakdown(cf,'HTTP 응답 코드',['상태 코드','요청','비중'],z?.responses?.map(([c,n])=>[c,n,pct(n,requests)]))
 const sc=block('Google 검색 실적',[['노출',w?.impressions],['클릭',w?.clicks],['클릭률',pct(w?.clicks,w?.impressions)],['평균 게재 순위',w?.position],['마지막 자료',w?.through]],'Search Console · '+range(w)+' PT · '+state(w))
 node('p',sc,'확정 웹 검색 실적입니다. 검색어와 페이지는 민감한 항목을 제외한 상위 결과로, 합계와 다를 수 있습니다.','foot')
 for(const [key,title,col] of [['daily','날짜별 검색 실적','날짜 PT'],['queries','상위 검색어','검색어'],['pages','검색 유입 페이지','경로'],['countries','국가별 검색','국가'],['devices','기기별 검색','기기']]){
  breakdown(sc,title,[col,'노출','클릭','클릭률','평균 순위'],w?.[key]?.map(([v,n,c,p])=>[v,n,c,pct(c,n),p]))
 }
}

const catalog=[
 ['keywordtool','Keyword Tool','https://keywordtool.io/user/subscription'],['serpapi','SerpApi','https://serpapi.com/plan'],
 ['openai','OpenAI · GPT','https://platform.openai.com/usage'],['claude','Anthropic · Claude','https://platform.claude.com/settings/billing'],
 ['gemini','Google · Gemini','https://aistudio.google.com/billing'],['grok','xAI · Grok','https://console.x.ai/'],
 ['youtube','YouTube Data API','https://console.cloud.google.com/apis/api/youtube.googleapis.com/quotas'],
 ['ytanalytics','YouTube Analytics','https://videoudit.com/admin#search-insights'],
 ['naver','네이버 검색광고','https://ads.naver.com/'],['naverhub','네이버 API Hub','https://console.ncloud.com/'],
 ['google','Google Ads','https://ads.google.com/aw/billing/summary'],['pagespeed','PageSpeed Insights','https://console.cloud.google.com/apis/api/pagespeedonline.googleapis.com/quotas'],
 ['ga','Google 애널리틱스','https://analytics.google.com/analytics/web/'],['web','Search Console','https://search.google.com/search-console/'],
 ['cloudflare','Cloudflare','https://dash.cloudflare.com/?to=/:account/billing/subscriptions'],['bing','Bing Webmaster Tools','https://www.bing.com/webmasters/'],
 ['ebay','eBay','https://developer.ebay.com/'],['polar','Polar','https://polar.sh/'],['turnstile','Cloudflare Turnstile','https://dash.cloudflare.com/'],
 ['github','GitHub Pages','https://github.com/ilhanyoo/chrometi-home'],['gmail','Gmail','https://mail.google.com/']
]
const resources=Object.fromEntries(catalog.map(([k,v])=>[k,v]))
const units={USD:'USD',KRW:'KRW',calls:'회',credits:'크레딧',tokens:'토큰'}
const amount=(v,u)=>Number.isFinite(v)?v.toLocaleString('ko-KR',{maximumFractionDigits:u==='USD'?2:4})+' '+(units[u]||''):'—'
const stamp=v=>Number.isFinite(v)?kst(v*1000):'—'
const record=id=>ops.records.find(r=>r.id===id)||ops.aio?.records?.find(r=>r.id===id)
function due(val,now){
 if(!val)return null
 const n=(Date.parse(val)-Date.parse(kst(now).slice(0,10)))/86400000
 return n===0?'오늘':n<0?'확인 필요':n+'일 후'
}
function editAccount(id){
 const current=record(id)
 const form=$('#bill')
 form.reset()
 editing={id,version:current?.version||0}
 $('#billing-title').textContent=resources[id]+' 관리'
 $('#bill-state').textContent=''
 for(const field of form.elements)if(field.name&&current?.[field.name]!=null)field.value=current[field.name]
 $('#payment').showModal()
}
$('#cancel').onclick=()=>$('#payment').close()
$('#bill').onsubmit=async e=>{
 e.preventDefault()
 if(!editing||!ops)return
 const values=Object.fromEntries(new FormData(e.target))
 for(const k of ['balance','limit','amount'])values[k]=values[k]===''?null:Number(values[k])
 const rev=opsEpoch
 $('#bill-save').disabled=true
 try{
  await call('billing',{...editing,...values})
  if(rev!==opsEpoch||!session)return
  $('#payment').close()
  await loadOps()
  if(session)$('#ops-status').textContent='통합 관리자 기록을 저장했습니다.'
 }catch(e){
  $('#bill-state').textContent=e.status===409?'다른 화면에서 변경됐습니다. 닫고 새로고침해 주세요.':e.status===400?'결제일, 갱신일과 금액을 확인해 주세요.':errText(e)
 }finally{$('#bill-save').disabled=false}
}
async function loadOps(force=false){
 const rev=++opsEpoch
 $('#refresh').disabled=true;$('#ops-status').textContent='공급사 한도와 사용 기록을 조회 중입니다.'
 $('#alert').textContent=''
 try{
  const [data,latest]=await Promise.all([call('operations',{force}),model?call('metrics',{days,force}).catch(()=>null):null])
  if(!session||rev!==opsEpoch)return
  ops=data
  if(latest&&model){for(const r of model.rows)if(!r.custom&&latest[r.site])r.extra=latest[r.site];render()}
  if(page==='ops')$('#stamp').textContent=kst(ops.at)+' KST 조회 · 원본 시각은 항목별 표시'
  $('#ops-status').textContent=[data.aio?.error?'AIOudit 사용 기록 지연':'',data.video?.error?'VIDEOudit 사용 기록 지연':''].filter(Boolean).join(' · ')
  showOps()
 }catch(e){if(session&&rev===opsEpoch)$('#ops-status').textContent=errText(e)+(ops?' 이전 조회 결과를 유지합니다.':'')}
 finally{if(!session||rev===opsEpoch){$('#refresh').disabled=false;schedule()}}
}
function showOps(){
 const where=$('#resources');where.replaceChildren()
 const {aio:a,video:v,at,meter}=ops
 const area=(title,caption)=>{
  const sec=node('section',where,null,'sheet')
  node('h2',sec,title,'title')
  if(caption)node('p',sec,caption,'description')
  return sec
 }
 const grid=(dest,headers,data)=>{
  const box=node('div',dest,null,'scroll');box.tabIndex=0;table(box,headers,data)
 }
 const limits=area('공급사 잔여량과 수집 예산','공급사 조회 '+(a?.at?kst(a.at)+' KST':'대기')+' · 검색을 실행하지 않고 한도만 확인합니다. RANK 예산은 내부 기준입니다.')
 const quotas=node('div',limits,null,'quotas')
 const quota=(title,x,unit,detail)=>{
  const p=node('div',quotas)
  node('h3',p,title)
  node('strong',p,x?.remaining==null?'조회 대기':amount(x.remaining,unit)+' 남음')
  if(x?.limit>0&&Number.isFinite(x.used)){
   const m=node('meter',p);m.max=x.limit;m.value=x.used;m.setAttribute('aria-label',title+' 사용률 '+pct(x.used,x.limit))
   m.className=x.remaining/x.limit<.1?'c5':'c0'
   node('p',p,amount(x.used,unit)+' / '+amount(x.limit,unit)+' 사용 · '+pct(x.used,x.limit))
  }
  node('small',p,detail)
 }
 const kt=a?.keywordtool,sp=a?.serpapi,b=a?.charges
 quota('Keyword Tool · 일일',kt?.daily,'calls','분당 잔여 '+fmt(kt?.minute?.remaining)+'회'+(kt?.monthly?' · 월 잔여 '+fmt(kt.monthly.remaining)+'회':''))
 quota('SerpApi · 결제월',sp?.plan,'calls','최근 1시간 '+fmt(sp?.hour?.used)+' / '+fmt(sp?.hour?.limit)+'회')
 quota('RANK · '+(b?.month||'월간'),b&&{used:b.spent,remaining:b.left,limit:b.cap},'USD','AI·검색 수집용 내부 예산')
 const bills=area('계정과 갱신 일정','공급사 이름을 누르면 해당 계정 페이지가 열립니다. 직접 기록한 한도와 잔액은 자동 조회값과 별도로 보관합니다. 키나 비밀번호는 입력하지 마세요.')
 const days=val=>val?Date.parse(val):Infinity
 const sorted=[...catalog].sort(([x],[y])=>days(record(x)?.next)-days(record(y)?.next))
 const linked={ga:'GA4 보고서',web:'검색 보고서',cloudflare:'영역 통계 · 읽기',bing:'CSV 가져오기',github:'관리자 화면',ytanalytics:'채널별 연결',gmail:'포털 메일'}
 const pending=sorted.filter(([id])=>record(id)?.next&&Date.parse(record(id).next)-Date.parse(kst(at).slice(0,10))<=30*86400000)
 if(pending.length)node('p',bills,'30일 내 갱신과 확인할 일정  ·  '+pending.map(([id,name])=>name+' '+record(id).next.slice(5).replace('-','/')+' ('+due(record(id).next,at)+')').join('  ·  '),'description')
 grid(bills,['공급사 / 계정','연동 범위','최근 결제','금액','다음 갱신','잔액 / 한도','기록 출처','수정'],sorted.map(([id,name,url])=>{
  const bill=record(id),when=due(bill?.next,at)
  const configured=linked[id]||[a?.configured?.[id]?'AIOudit':'',v?.configured?.[id]?'VIDEOudit':''].filter(Boolean).join(' · ')||'연결 확인'
  return [cell=>link(cell,name,url),configured,bill?.paid||null,amount(bill?.amount,bill?.currency),
   el=>{node('span',el,bill?.next||'미등록');if(when)node('small',el,when,'due')},
   id==='keywordtool'&&kt?.daily?fmt(kt.daily.remaining)+' / '+fmt(kt.daily.limit)+'회 (일)':id==='serpapi'&&sp?.plan?fmt(sp.plan.remaining)+' / '+fmt(sp.plan.limit)+'회 (월)':bill?.limit!=null||bill?.balance!=null?[amount(bill.balance,bill.unit),amount(bill.limit,bill.unit)].join(' / '):null,
   bill?(bill.version?'통합 관리자':'AIOudit')+' · '+stamp(bill.stamp).slice(5,10):'—',cell=>btn(cell,bill?'수정':'등록',()=>editAccount(id))]
 }))
 node('p',bills,'Cloudflare 갱신일은 계정의 Workers, R2, Images Stream, Teams와 Observability 구독 기준입니다. 영역 통계 읽기 토큰은 만료일을 설정하지 않았습니다.','description')
 const use=area('서비스별 API 사용 기록','최근 30일간 두 진단 서비스에 저장된 호출과 토큰입니다. 외부 계정 전체 사용량과 다를 수 있습니다. 기록이 없는 공급사는 잔여량을 추정하지 않습니다.')
 const logs=[]
 for(const [name,d] of [['AIOudit',a],['VIDEOudit',v]])for(const x of d?.logs||[])logs.push([resources[x.idp]||({marketing:'마케팅',other:'기타'})[x.idp],name,x.today,x.n,x.issues,x.input,x.output,x.tokens,stamp(x.stamp)])
 grid(use,['공급사','서비스','오늘','30일','오류 기록','입력 토큰','출력 토큰','합계 토큰','최근 기록 KST'],logs)
 const rank=area('RANK와 YouTube 수집','최근 30일 RANK 작업입니다. 검색 엔진은 수집 대상으로 표시하며 실제 공급사 차감량과 다를 수 있습니다.')
 grid(rank,['대상','처리','유효','시도','내부 비용','최근 기록 KST'],(a?.rank||[]).map(x=>[({google:'Google 검색',naver:'네이버 검색'})[x.idp]||resources[x.idp],x.n,x.valid,x.attempts,amount(x.cost,'USD'),stamp(x.stamp)]))
 node('p',rank,'오늘 키워드 라이브러리 차감 기록 '+fmt(a?.charged?.n)+'건 · YouTube 순위 갱신 '+fmt(v?.rank?.n)+'개 · 뷰티 영상 확인 예약 '+fmt(v?.beauty)+' / 24건(PT)','description')
 const source=area('트래픽 분석 계정','마지막으로 조회한 '+(model?.days||'—')+'일 보고서입니다. GA4 한도는 해당 속성의 일반 보고서 잔여 토큰입니다. 최근 30분과 별도입니다.')
 grid(source,['사이트','GA4 수집 KST','일 잔여','시간 잔여','프로젝트 시간 잔여','검색 최신일 PT','Cloudflare 수집 KST','Bing 종료일','상태'],(model?.rows||[]).filter(r=>!r.custom).map(r=>{
  const g=r.extra?.ga,q=g?.quota,z=r.extra?.cloud
  return [r.name,g?.at?kst(g.at):null,q?.day,q?.hour,q?.project,r.extra?.web?.through,z?.at?kst(z.at):null,r.search?.bing?.end,warning(r)||'조회 완료']
 }))
 const usage=['ga','web','cloudflare'].map(id=>resources[id]+' '+fmt(meter[id]?.day===kst(at).slice(0,10)?meter[id].n:null)+'회')
 node('p',source,'오늘 이 관리자의 조회 요청 · '+usage.join(' · ')+' (KST). 일괄 요청은 HTTP 한 건으로 기록합니다.','description')
}
