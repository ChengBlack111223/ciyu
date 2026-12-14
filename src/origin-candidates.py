from pathlib import Path
import gzip, re, json, collections
db=json.loads(Path('lexicon.json').read_text(encoding='utf8'))
book={k for b in db['books'] for k in b['words']}
wanted=set(db['dict'])
p=re.compile(rb'"word":\s?"([a-z\047-]+)"')
found = collections.defaultdict(list)
for ln in gzip.open('full-english.jsonl.gz','rb'):
    if not any(w.decode() in wanted for w in p.findall(ln)):continue
    d=json.loads(ln)
    k=d.get('word','')
    if k not in wanted or d.get('lang_code')!='en' or d.get('pos') not in {'verb','noun','adj','adv','num','prep','conj','pron','det','intj'}:continue
    text=d.get('etymology_text','')
    if not text:continue
    if len(found[k])>=5 or any(t[0]==text for t in found[k]):continue
    found[k].append([text,[s.get('expansion','') for s in d.get('etymology_templates',[]) if s.get('name') in {'inh','der','l','m','bor','com','compound','prefix','suf','af','suffix'}]])
Path('origins-stage.json').write_text(json.dumps(found,ensure_ascii=False),encoding='utf8')
print(len(found),len(book&set(found)))
