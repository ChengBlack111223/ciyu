"""Extract examples and pronunciation candidates from two Wiktextract exports.
This is an optional dictionary refresh. Ordinary program builds use the shipped JSON.
"""
import re, json, gzip, collections, sys
from pathlib import Path
D = json.loads(Path('lexicon.json').read_text(encoding='utf-8'))['dict']
wanted = {k for k in D if re.fullmatch("[a-z'-]+", k)}
item = re.compile(rb'"word":\s?"([a-z\047-]+)"')
result = collections.defaultdict(lambda: {'ex': [],'ipa': [],'morph': []})
for lang,fn in [('simple','simple.jsonl'),('en','full-english.jsonl.gz')]:
    f = gzip.open(fn,'rb') if fn.endswith('.gz') else open(fn,'rb')
    for ln in f:
        if not any(w.decode() in wanted for w in item.findall(ln)): continue
        d=json.loads(ln)
        k=d.get('word','')
        if k not in wanted or d.get('lang_code')!='en' or d.get('pos') in ('name','symbol','abbrev','prefix','suffix','romanization'):continue
        entry=result[k]
        for s in d.get('senses',[]):
            if set(s.get('tags',[])) & {'archaic','obsolete','vulgar','offensive','slur','pejorative','dated','rare','derogatory','transitive-and-intransitive','proscribed','eye-dialect','figuratively','historical','slang','misspelling','abbreviation'}:continue
            for ex in s.get('examples',[]):
                if (lang=='en' and ex.get('type')!='example') or ex.get('type')=='quote' or ex.get('ref') or ex.get('tags') or ex.get('english') or ex.get('translation'):continue
                t=ex.get('text','').replace('’',"'").strip()
                if not re.fullmatch(r"[A-Z][a-zA-Z' ,.-]{14,120}[.!?]",t) or '  ' in t or '..' in t:continue
                if not 5<=len(t.split())<=20:continue
                if [t,lang] not in entry['ex'] and len(entry['ex'])<30:entry['ex'].append([t,lang])
        if lang!='en':continue
        for u in d.get('sounds',[]):
            ipa=u.get('ipa','')
            if not re.fullmatch(r'/[^/()\[\]{}0-9]{1,40}/',ipa):continue
            val=[ipa[1:-1],u.get('tags',[])]
            if val not in entry['ipa']:entry['ipa'].append(val)
        for tmp in d.get('etymology_templates',[]):
            name=tmp.get('name','')
            args=tmp.get('args',{})
            if name not in ['af','affix','compound','com','suf','suffix','pre','prefix','confix','affixusex'] or args.get('1')!='en':continue
            if any(i.startswith(('lang','pos','id','t','alt','tr')) for i in args):continue
            parts=[args[str(i)] for i in range(2,8) if str(i) in args]
            if not 2<=len(parts)<=4 or any(not re.fullmatch(r'-?[a-z]{1,16}-?',p) for p in parts):continue
            if name in ('suf','suffix'):parts[1:]=['-'+p.lstrip('-') for p in parts[1:]]
            if name in ('pre','prefix'):parts[0]=parts[0].rstrip('-')+'-'
            if parts not in entry['morph']:entry['morph'].append(parts)
    f.close()
    print(lang,len(result),sum(len(x['ex']) for x in result.values()),flush=True)
Path('wiki-stage.json').write_text(json.dumps(result,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
