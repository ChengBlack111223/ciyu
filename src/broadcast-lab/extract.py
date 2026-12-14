"""Extract only the first party broadcast script, not embedded media, comments or pictures."""
from pathlib import Path
from bs4 import BeautifulSoup
from urllib.parse import urljoin
import sys,json,re,hashlib
def tidy(s):
    s=s.replace('\u200b','').replace('\ufeff','').replace('\u00ad','').replace('‘',"'").replace('’',"'")
    return re.sub(r'\s+',' ',s).strip()
def parse(item):
    src=Path(item['id']+'.html')
    if not src.exists():return
    raw=src.read_text(encoding='utf8')
    doc=BeautifulSoup(raw,'html.parser')
    elems=doc.select_one('#article-content .wsw')
    if not elems:return
    audios=list(dict.fromkeys(re.findall(r'https://voa-audio\.voanews\.eu/vle/[\w/.\-]+(?<!_hq)\.mp3',raw)))
    date=doc.select_one("time[datetime]")
    if not audios:return
    lines=[]
    byline=''
    others=[]
    for e in elems.find_all(recursive=False):
        if e.name not in ('p','h2','h3','blockquote','ol','ul'):continue
        text=tidy(e.get_text(''))
        if not text:continue
        if re.search(r"^[_\-* ]{3,}|^Words (used )?in (This|The) (Story|Lesson)",text,flags=re.I):break
        if re.search(r'(?:wrote|adapted|produced|edited|reported|prepared|presented|developed) .{0,70}(?:story|lesson|article|report|VOA|program|video)',text,re.I):
            byline=text;break
        if re.search(r'(?i)Reuters|\bAP\b|\bAFP\b|according to|said in|Associated Press|courtesy of|sound bite|a clip|scene from|song by|quote from|(?:in|from|to|a) (?:the )?(?:film|movie|song|book|podcast)\b',text):
            others.append(len(lines))
        lines.append({'tag':e.name,'t':text})
    rest=doc.select('#article-content a[href*="/a/"]')
    related={x.get("href") for x in rest}
    more=sorted({urljoin(item['link'],u) for u in related if u and re.search(r'/a/[\w-]+/\d+\.html$',u)})
    mp3=Path(item['id']+'.mp3')
    meta=dict(**{k:item[k] for k in ['id','link','name']},title=tidy(doc.select_one('h1').get_text(strip=True)) if doc.select_one('h1') else item['title'],date=date['datetime'][:10] if date else item.get('date','')[:16],audio=audios[0],links=more,authors=byline,other=others,lines=lines)
    if mp3.exists():meta['sha256']=hashlib.sha256(mp3.read_bytes()).hexdigest()
    return meta
if __name__=='__main__':
    cat=json.loads(Path(sys.argv[1] if len(sys.argv)>1 else 'catalog.json').read_text(encoding='utf8'))
    items=[out for x in cat if (out:=parse(x))]
    Path('raw.json').write_text(json.dumps(items,ensure_ascii=False,indent=1),encoding='utf8')
    print(len(items),sum(len(x['lines']) for x in items))
