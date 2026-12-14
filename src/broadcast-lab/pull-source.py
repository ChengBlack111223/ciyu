import os,sys,re,time,hashlib,json,urllib.request,urllib.parse,urllib.error
from pathlib import Path
from bs4 import BeautifulSoup
def get(u,out,magic):
    if out.exists() and out.stat().st_size>32768: return True
    for attempt in range(4):
        if attempt:time.sleep(4+attempt*5)
        print("Fetch",out.name,attempt+1,flush=True)
        try:
            req=urllib.request.Request(u,headers={'User-Agent':'CiyuPractice/2.0 (personal English learning; VOA English lessons)'})
            with urllib.request.urlopen(req,timeout=35) as r:
                if r.status!=200: raise ValueError(r.status)
                d=r.read(22*1024*1024)
                if len(d)<32768 or len(d)>=22*1024*1024 or not magic(d): raise ValueError("bad format")
                out.write_bytes(d)
                return True
        except urllib.error.HTTPError as e:
            print("HTTP",e.code,flush=True)
            if e.code==429: time.sleep(min(700,max(30,int(e.headers.get("retry-after","120")))));return False
            if e.code in (403,404,451,410,401):return False
        except Exception as e:print(type(e).__name__,str(e)[:130],flush=True)
    return False

if __name__=='__main__':
    items=json.loads(Path(sys.argv[1]).read_text(encoding='utf8'))
    for item in items:
        number=item['id']
        if not number.isdigit() or not re.fullmatch(r'https://learningenglish\.voanews\.com/a/[a-zA-Z0-9_-]+/[0-9]+\.html',item['link']):continue
        page=Path(number+'.html')
        if not page.exists():
            get(item['link'],page,lambda b:b'article-content' in b)
            time.sleep(4)
        if len(sys.argv)>2 and page.exists() and item.get('audio'):
            url=item['audio']
            if not re.fullmatch(r'https://(?:voa-audio\.voanews\.eu|gdb\.voanews\.com)/[\w/.\-]+\.mp3',url):continue
            mp3=Path(number+'.mp3')
            if not mp3.exists():
                get(url,mp3,lambda b:b[:3]==b'ID3' or b[:1]==b'\xff')
                time.sleep(7)
