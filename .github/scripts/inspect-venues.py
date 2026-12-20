"""Read public HTML only. No script execution, link following or text sent to a model."""
import json
import re
import sys
from html.parser import HTMLParser
from urllib.parse import urljoin

VOID=set('area base br col embed hr img input link meta param source track wbr'.split())
def clean(text):
    return ' '.join(text.split())

class Page(HTMLParser):
    def __init__(self,html):
        super().__init__()
        self.stack=[]
        self.parts={}
        self.lang=''
        self.links=[]
        self.images=[]
        self.entities=[]
        self.feed(html or '')
        self.close()

    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=='html': self.lang=(a.get('lang') or '').split('-')[0].lower()
        # React streams the visible server tree in a temporary hidden S:n container.
        streamed=tag=='div' and re.fullmatch(r'S:\d+',a.get('id') or '')
        hidden=(self.stack and self.stack[-1][2]) or tag in {'script','style','template','noscript','svg'} or ('hidden' in a and not streamed)
        if not hidden:
            if tag=='a': self.links.append((a.get('href') or '',[x[1] for x in self.stack]))
            if tag=='img': self.images.append((a.get('alt') or '',[x[1] for x in self.stack]))
        if tag not in VOID:
            self.stack.append((tag,a.get('id'),bool(hidden),tag=='script' and a.get('type')=='application/ld+json'))

    def handle_endtag(self,tag):
        for i in range(len(self.stack)-1,-1,-1):
            if self.stack[i][0]==tag:
                del self.stack[i:]
                break

    def handle_data(self,text):
        if not self.stack:return
        if self.stack[-1][3]:
            try:
                data=json.loads(text)
                for obj in data if isinstance(data,list) else [data]:
                    if isinstance(obj,dict):
                        self.entities.extend(x for x in obj.get('@graph',[obj]) if isinstance(x,dict))
            except (TypeError,ValueError): pass
        if not text.strip() or self.stack[-1][2]:return
        for tag,ident,_,_ in self.stack:
            if ident:self.parts.setdefault('#'+ident,[]).append(text)
            if tag in {'title','body','h1','h2','h3'}:self.parts.setdefault(tag,[]).append(text)

    def text(self,key='body'):
        return clean(' '.join(self.parts.get(key,[])))

def schema_type(page,name):
    return [x for x in page.entities if name in ([x.get('@type')] if isinstance(x.get('@type'),str) else x.get('@type') or [])]

def phone(value):
    return re.sub(r'^82','0',re.sub(r'\D','',value)) if isinstance(value,str) else ''

def issue(code,label,problem,why,action,before,copy,lang='en'):
    return dict(code=code,label=label,problem=problem,why=why,action=action,before=before,copy=copy,lang=lang)

def compare_phone(page,section,entity,out):
    visible={phone(x[4:]) for x,parents in page.links if x.startswith('tel:') and (section is None or section in parents)}
    listed=phone(entity.get('telephone'))
    if not listed or len(visible)!=1:return
    value=visible.pop()
    if value!=listed and re.fullmatch(r'0\d{8,11}',value) and re.fullmatch(r'0\d{8,11}',listed):
        out.append(issue('phone','전화번호','전화 버튼과 검색용 전화번호가 다릅니다.',
            '검색 결과에서 전화하면 영문 페이지의 전화 버튼과 다른 번호로 연결될 수 있습니다.',
            '매장 확인 후 두 번호 통일',listed,'전화 버튼의 '+value+' 번호를 매장에 확인하세요.','ko'))

def busan(p):
    page,menu,kr=p['stores'],p['menu'],p['kr']
    branch=page.text('#minrak')
    out=[];pending=[]
    valid=page.lang=='en' and 'Millak Main Branch' in branch and 'Busan' in branch and len(branch)>100
    english=menu.lang=='en' and 'Pork Soup' in menu.text('h2') and 'Pork Neck Soup' in menu.text('h3')
    korean=kr.lang=='ko' and '국밥' in kr.text('title') and '국밥' in kr.text()
    if not valid:pending.append('민락본점 영문 안내')
    if not english:pending.append('영문 메뉴')
    if not korean:pending.append('한국어 메뉴')
    if valid:
        base='https://subyeon.com'
        link=base+'/en/menu'
        nav=any(urljoin(base+'/en/stores',href).rstrip('/')==link for href,_ in page.links)
        stores=[e for e in schema_type(page,'Restaurant') if str(e.get('@id','')).endswith('#minrak') and 'Millak' in str(e.get('name'))]
        if len(stores)!=1:pending.append('민락본점 검색용 정보')
        else:
            store=stores[0]
            compare_phone(page,'minrak',store,out)
            address=store.get('hasMenu')
            if isinstance(address,dict):address=address.get('url') or address.get('@id')
            if address and not isinstance(address,str):pending.append('변경된 메뉴 주소')
            if not address and english and nav:
                out.append(issue('no-menu','검색용 메뉴','민락본점의 검색용 매장 정보에 메뉴 주소가 없습니다.',
                    '영문 메뉴 버튼이 있어도 매장 정보만 읽는 서비스는 어느 메뉴로 연결할지 알기 어렵습니다.',
                    '민락본점 정보에 hasMenu 추가','hasMenu 미지정',link))
            elif isinstance(address,str) and english and nav:
                target=urljoin(base+'/en/stores',address).rstrip('/')
                if target==base+'/menu' and korean:
                    out.append(issue('menu-language','영문 메뉴 연결','버튼과 검색용 메뉴의 언어가 다릅니다.',
                        '영문 메뉴 버튼은 영어 페이지를 열지만 민락본점의 검색용 주소는 한국어 페이지를 엽니다.',
                        '영문 매장 정보의 hasMenu 교체',target,link))
                elif target not in (link,base+'/menu'):pending.append('변경된 메뉴 주소')
        if english and not re.search(r'\bpork\b|돼지|babi',branch,re.I) and re.search(r'pork and rice',menu.text(),re.I):
            out.append(issue('dish','지점 소개','민락본점 소개에 돼지고기라는 설명이 없습니다.',
                '국밥이 낯선 여행객은 지점 안내만 보고 주재료를 알기 어렵습니다. 영문 메뉴에는 돼지고기와 밥이 명시돼 있습니다.',
                '지점명 아래에 주재료 안내 추가','Millak Main Branch','Our dwaeji gukbap is a Busan pork soup served with rice.'))
        if not re.search(r'\b(hours|open|daily|closed)\b|\d:\d\d',branch,re.I):
            out.append(issue('hours','영업시간','민락본점 안내에 영업시간을 찾을 수 없습니다.',
                '다른 지점과 영업시간이 다를 수 있어 방문 가능한 시간대를 판단하기 어렵습니다.',
                '실제 영업시간과 휴무일을 지점별로 표시','영업시간 미표기','영업 시작·종료 시각과 정기 휴무일을 함께 적으세요.','ko'))
    if english and korean:
        sections=[x for e in schema_type(menu,'Menu') if e.get('inLanguage')=='en' for x in e.get('hasMenuSection',[]) if isinstance(x,dict)]
        if not sections:pending.append('영문 메뉴 항목별 주소')
        if any(x.get('url')=='https://subyeon.com/menu#gukbap' for x in sections) and menu.text('#gukbap') and kr.text('#gukbap'):
            out.append(issue('section-language','국밥 메뉴 주소','영문 메뉴의 국밥 항목이 한국어 주소로 등록돼 있습니다.',
                '영문 메뉴의 검색용 국밥 링크를 따라가면 같은 음식의 한국어 설명이 나옵니다.',
                '영문 MenuSection의 국밥 주소 교체','https://subyeon.com/menu#gukbap','https://subyeon.com/en/menu#gukbap'))
    return out,pending

def gangnam(p):
    page,hq,guide=p['sam'],p['hq'],p['visit']
    out=[];pending=[]
    food=page.text('#food');faq=page.text('#faq');info=page.text('#info')
    valid='Samwon Garden' in page.text('h1') and '835' in info and 'Gangnam' in info
    official='삼원가든' in hq.text() and '언주로 835' in hq.text()
    tourism='Samwon Garden' in guide.text('title') and 'yangnyeom galbi' in guide.text().lower()
    if not valid:return [],['삼원가든 본점 영문 안내']
    if not official:pending.append('본사 안내')
    if not tourism:pending.append('한국관광공사 메뉴')
    if not faq:pending.append('주차 FAQ')
    if not food:pending.append('음식 소개')
    parking=re.search(r'Parking\s+발렛\s*([0-9,]{3,7})원\s*/\s*건물 주차 시\s*(\d{1,2})시간 무료',hq.text(),re.I) if official else None
    answers=[q.get('acceptedAnswer') for block in schema_type(page,'FAQPage')
             for q in block.get('mainEntity',[]) if isinstance(q,dict) and 'parking' in str(q.get('name')).lower()]
    structured=' '.join(str(a.get('text','')) for a in answers if isinstance(a,dict))
    def denies_parking(text):
        if re.search(r'(?:free|on.site|valet|complimentary) parking|parking is available|\b(?:but|except|however)\b',text,re.I):return None
        return re.search(r'\b(?:There is no parking available|No parking(?: is)? available|Parking is not available)\s*(?:\.|$|(?=Q\s))',text,re.I)
    visible=denies_parking(faq)
    no=visible or denies_parking(structured)
    if no and parking:
        fee,hours=parking.groups()
        area='영문 FAQ' if visible else '검색용 FAQ'
        which='주차 FAQ' if visible else '검색용 FAQ'
        out.append(issue('parking',area+' 주차 안내',area+'와 본사 주차 안내가 다릅니다.',
            area+'는 주차 불가, 본사는 건물 주차 '+hours+'시간 무료로 안내합니다. 여행자는 차를 가져가도 될지 판단하기 어렵습니다.',
            '본사 조건이 맞다면 '+which+' 수정',no.group(0).strip(),'On-site parking is free for '+hours+' hours. Valet parking costs KRW '+fee+'.'))
    elif no and not parking and official:pending.append('본사 주차 조건')
    if tourism and food and re.search(r'\b(?:samgyeopsal|pork belly)\b',food,re.I) and not re.search(r'galbi|kalbi|beef ribs|갈비',food,re.I):
        first=re.search(r'We offer traditional Korean dishes made with fresh ingredients\.',food)
        out.append(issue('signature','영문 음식 소개','음식 소개에 대표 메뉴인 갈비가 빠져 있습니다.',
            '한국관광공사는 양념갈비를 소개하지만 영문 Our Cuisine에서는 삼겹살을 강조해 갈비를 찾는 여행자가 놓치기 쉽습니다.',
            'Our Cuisine에 지역과 대표 메뉴 표시',first.group() if first else 'Our Cuisine · pork belly',
            'Try yangnyeom galbi (marinated beef ribs) at Samwon Garden in Gangnam, Seoul.'))
    entities=[e for e in schema_type(page,'Restaurant') if 'Samwon Garden' in str(e.get('name'))]
    if len(entities)==1:compare_phone(page,None,entities[0],out)
    if 'Business hours' in info and not re.search(r'\d:\d\d|24 hours|closed|by appointment',info,re.I):
        out.append(issue('hours','영업시간','영업시간 항목에 운영 시각이 없습니다.',
            '영문 지점 안내만으로 점심과 저녁 방문 가능 시간을 알기 어렵습니다.',
            '현재 영업시간을 확인해 표시','Business hours','점심과 저녁의 영업시간과 마지막 주문 시각을 구분해 표시하세요.','ko'))
    if food:
        alts=[a for a,parents in page.images if 'food' in parents]
        mismatch=next((a for a in alts if re.fullmatch(r'Samwon Garden Main Store[ぁ-んァ-ン一-龥 ]{1,25}',a) and re.search('[ぁ-んァ-ン]',a)),None)
        if mismatch:
            out.append(issue('alt','음식 사진 설명','영문 음식 사진의 대체 텍스트가 일본어로 끝납니다.',
              '화면 읽기 프로그램으로 영문 페이지를 듣는 여행객은 사진 설명 중간에 다른 언어를 만나게 됩니다.',
              '사진 내용을 확인해 영어로 설명',mismatch,'Dishes served at Samwon Garden in Gangnam, Seoul.'))
    return out,pending

if __name__=='__main__':
    payload=json.load(sys.stdin)
    pages={k:Page(v) for k,v in payload['pages'].items()}
    findings,pending=(busan if payload['id']==26 else gangnam)(pages)
    print(json.dumps(dict(issues=findings,pending=pending),ensure_ascii=False))
