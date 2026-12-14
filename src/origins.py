# Condense entry-level etymologies from Wiktionary/Wiktextract to an optional,
# self-contained first sentence. This is not a parser for historical relationships.
# Do not infer a sequence of descent from the languages mentioned in a passage.
import re, json, collections
from pathlib import Path
load=lambda f:json.loads(Path(f+'.json').read_text(encoding='utf8'))
src=load('origins-stage')
book={w for b in load('lexicon')['books'] for w in b['words']}
langs={'Anglo-Norman':'盎格鲁诺曼语','Middle English':'中古英语','Old English':'古英语','Old Norse':'古诺尔斯语','Old French':'古法语','Middle French':'中古法语','Anglo-French':'盎格鲁法语','Proto-Indo-European':'原始印欧语','Proto-West Germanic':'原始西日耳曼语','Proto-Germanic':'原始日耳曼语','Ancient Greek':'古希腊语','Late Latin':'晚期拉丁语','Medieval Latin':'中世纪拉丁语','New Latin':'新拉丁语','Vulgar Latin':'通俗拉丁语','Latin':'拉丁语','Greek':'希腊语','French':'法语','Chinese':'汉语','Japanese':'日语','Spanish':'西班牙语','Arabic':'阿拉伯语','German':'德语','Italian':'意大利语','Portuguese':'葡萄牙语','Russian':'俄语','Dutch':'荷兰语','Sanskrit':'梵语','Persian':'波斯语','Hindi':'印地语','Hebrew':'希伯来语','Turkish':'土耳其语','Malay':'马来语','Swedish':'瑞典语','Danish':'丹麦语','Gaulish':'高卢语'}
lex=re.compile(r'\b(?:'+'|'.join(map(re.escape,langs))+r')\b')
intro=re.compile(r'^(?:From |Inherited from |Borrowed from |Originally from |Learned borrowing (?:from|of) |Derived from |A (?:compound|borrowing) of |Compound of |Acronym of |Abbreviation of |Contraction of |Clipping of |Shortening of |Blend of |Formed (?:from|as) |Calque of |Suffixed form of |Diminutive of |Back-formation from |Past (?:tense|participle) of |Coined (?:in|by) |Probably from |Possibly from |Perhaps from |Likely from |Alteration of |First attested |First coined |Partial calque of |A shortened form of |Univerbation of |Gerund of )')
bad=re.compile(r'[\x00-\x1f\x7f{}\[\]|<>]|&\w+;|\?|\.\.\.|…|https?:|Etymology |(?<!\w)English \w+(?:bor|der)\.|(?:\w)(?:der|bor)\.$|(?: above| below|above\.|below\.|same as |see there|as follows|Sense \d|sense \d|further reading|see also|quotations?|citation needed|disputed|etymology request|please add|see the |unattested sense|vulgar slur|racis|nigg|sexual|vulva|penis|porn|fuck|shit|bitch|semen|vagina|suicide|weapon|grenade|ammunition|cartridge|pistol|revolver|bullet|rifle)\b',re.I)
def first(line):
    if not intro.match(line):return
    count=0
    for m in re.finditer(r'[().]',line):
        c=m[0];i=m.end()
        if c=='(':count+=1
        if c==')':count-=1
        if c!='.' or count!=0 or (i<len(line) and not line[i].isspace()):continue
        s=line[:i]
        if re.search(r'\b(?:[a-zA-Z]|cf|St|Dr|approx|etc|gen|lit|orig|ca|ed|cent)\.$',s):continue
        if len(s)<14 or len(s)>380 or bad.search(s):return
        if ('“' in s or '”' in s) and s.count('“')!=s.count('”'):return
        names=list(dict.fromkeys(langs[n] for n in lex.findall(s)))[:3]
        if not names and ' + ' not in s and '“' not in s and len(s)<26:return
        if not names and s.startswith(('First attested','First coined')):continue
        return [s,names]
def pick(rows):
    for text,_ in rows:
        lines=[s.strip() for s in text.splitlines() if intro.match(s.strip())]
        if not lines:continue
        result=first(lines[0])
        if result:return result
data={k:s for k in sorted(src) if len(k)>2 and k in book and (s:=pick(src[k]))}
Path('origins.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf8')
print(len(data),len([1 for s,names in data.values() if names]),'first language mentions')
print(collections.Counter(s.split()[0] for s,n in data.values()).most_common(25))
