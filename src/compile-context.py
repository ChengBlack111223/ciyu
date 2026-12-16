"""Optional context refresh from a local Tatoeba export and Wiktextract examples.
Usage: python compile-context.py <export-directory> [wiki-stage.json]
The regular build embeds the generated JSON, without accessing the Internet.
"""
import json
import sys
import bz2
import pathlib
import re
from pathlib import Path

home = Path(__file__).resolve().parent
corpus = Path(sys.argv[1])
read = lambda f: json.loads((home / f).read_text(encoding='utf-8'))
db = read("lexicon.json")['dict']
used = set(read('usage.json')['examples']) | set(read('collocations.json')) | set(read('example-first.json'))
wanted = {k for k, r in db.items() if not r[5] and not r[6] and k not in used and re.fullmatch(r"[a-z][a-z'-]{2,}",k)}
skip = re.compile(r"\b(?:fuc\w*|shit\w*|crap|idiot\w*|porn\w*|ass\w{0,5}|bitch\w*|naked|sex\w*|drunk\w*|damn\w*|hate\w*|die[ds]?|dead|death|gun\w*|shot|knife|stabb\w*|threat\w*|murder\w*|slave\w*|hitler|nigg\w*|rape\w*|vagina\w*|penis|cum|suicide|kill\w*|bomb\w*|slut\w*|whore\w*|bullshit|cock\w*|tits|dick\w*|piss\w*|stupid|moron\w*|christ|allah|cocaine|abuse\w*|liar|religio\w*|damned|nazi\w*|bastard\w*|violence|blood\w*|hell|drug\w*|poison\w*)\b",re.I)
def ok(s):
    return (re.fullmatch(r"[A-Z][a-zA-Z' ,.-]{17,98}[.?]",s)
            and not skip.search(s) and 5<=len(s.split())<=17 and '..' not in s and '  ' not in s)
def load(f):
    with bz2.open(corpus/(f+'.bz2'),'rt',encoding='utf-8') as file:
        for line in file:
            yield line.strip().split('\t')
ctext = {}
for line in load('cmn_sentences_detailed'):
    if len(line)<4:
        continue
    i,_,ch,name=line[:4]
    if name!='\\N' and re.fullmatch(r'[\u4e00-\u9fa5，。！？、：；]{4,64}',ch) and not re.search('杀|死|傻|笨蛋|毒品|暴力|讨厌|操你',ch):
        ctext[i] = [ch,name]
links = {i:j for i,j in load('eng-cmn_links') if j in ctext}
sels = {}
def put(key,ex):
    if key not in wanted or not re.search(r"(?<![\w'-])"+re.escape(key)+r"(?![\w'-])",ex[0].lower()):
        return
    score = (75 if ex[1] else 0) + (8 if ex[3]=='Wiktionary' else 0) - abs(48-len(ex[0])) - len(re.findall('[A-Z]',ex[0]))*5
    if key not in sels or score>sels[key][0]:
        sels[key]=[score,ex]
if len(sys.argv)>2:
    wiki=json.loads(Path(sys.argv[2]).read_text(encoding='utf-8'))
    for k in wanted & wiki.keys():
        for s,lang in wiki[k]['ex']:
            if ok(s):
                put(k,[s,'','','Wiktionary',lang,k,k])
for line in load('eng_sentences_detailed'):
    if len(line)<4:
        continue
    i,_,en,name=line[:4]
    if not name or name=='\\N' or len(name)>50 or not ok(en):
        continue
    words = set(re.findall("[a-z'-]+",en.lower())) & wanted
    if not words:
        continue
    j=links.get(i,'')
    ch,cn=ctext.get(j,['',''])
    for k in words:
        put(k,[en,ch,i,name,j,cn,k])
result = {k:sels[k][1] for k in sorted(sels)}
(home/'usage-context.json').write_text(json.dumps(result,separators=(',',':'),ensure_ascii=False)+'\n',encoding='utf-8')
print('Supplementary examples:',len(result),'with translation:',sum(1 for ex in result.values() if ex[1]))
