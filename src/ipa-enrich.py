"""Normalize broad, learner-friendly IPA. Uses English Wiktionary via Wiktextract.
Read before the hand-checked supplemental list phonetics.txt which takes priority.
Generates ipa-plus.json; regular builds do not need any external data dumps.
"""
from pathlib import Path
from collections import Counter
import json,re
load=lambda f:json.loads(Path(f+'.json').read_text(encoding='utf8'))
db=load('lexicon')
D=db['dict']
wiki=load('wiki-stage')
first=load('wiki-plus')['transcriptions']
decks=sorted({w for b in db['books'] for w in b['words']})
manual={l.split('|')[0] for l in Path('phonetics.txt').read_text(encoding='utf8').splitlines() if '|' in l}
vowel=re.compile(r'aɪ|aʊ|əʊ|oʊ|eɪ|ɔɪ|[aɑʌæɔɒeiɛɪəɚɜɝʊu]ː?')
sense=Counter()
def norm(s,us,ec=False):
    nuclei=len(vowel.findall(s))
    s=re.sub(r'([nlm])̩',r'ə\1',s)
    s=s.replace('ɹ','r').replace('ɡ','g').replace('͡','').replace('̩','').replace('ʍ','w')
    if ec and not us:
        s=s.replace('əj','əʊ').replace('aj','aʊ').replace('ɔj','ɔɪ').replace('ɒj','ɔɪ')
        s=s.replace('ou','əʊ').replace('c','k')
        s=re.sub(r'i(?!ː|$|[əaɑæeɜɪɒɔuo])','ɪ',s)
        s=re.sub(r'(?<!a)u(?!ː|ə|[aieɪ])','ʊ',s)
        s=s.replace('iə','ɪə').replace('uə','ʊə').replace('ɒɪ','ɔɪ').replace('ɒi','ɔɪ')
        if '.' in s and 'ˈ' in s and s.find('.')<s.find('ˈ'):s=s.replace('.','ˌ',1)
    s=s.replace('.','').replace('ɛ','e').replace('əː','ə').replace('hw','w')
    if s.count('ˈ')>1:s=s.replace('ˈ','ˌ',s.count('ˈ')-1)
    if len(vowel.findall(s))==1:s=re.sub(r'i$', 'iː',s);s=re.sub(r'u$', 'uː',s)
    if us:s=s.replace('ɜːr','ɝ').replace('ɜr','ɝ').replace('ɝː','ɝ')
    else:s=s.replace('ɚ','ə')
    # Primary-stress schwa and unstressed rhotic vowels in the CMUdict-IPA
    # transliteration need different symbols for a learner's broad transcription.
    if us:
        def stressed(m):
            prev=s[:m.start()]
            accented=bool(re.search(r'[ˈˌ][^ɑʌæɔɒeaiɛɪəɚɜɝʊuo ]*$',prev))
            if m[0] in ('ɝ','ɚ'):return 'ɝ' if accented or nuclei==1 else 'ɚ'
            if ec and m[0]=='ə' and accented and not s.startswith('əʊ',m.start()):return 'ʌ'
            return m[0]
        s=re.sub('[ɝɚə]',stressed,s)
        s=re.sub(r'(?<!a)u(?!ː|ə|[aiɪ])','uː',s)
        s=re.sub(r'i(?!ː|$|[aeəɪu])','iː',s)
        s=re.sub(r'([ɑɔɝ])(?![ːɪ])',r'\1ː',s)
        s=re.sub(r'(ˈ[^aeiouɑʌæɔɒɪəɚɜɝʊ ]*)i$',r'\1iː',s)
    if ' ' not in s and len(vowel.findall(s))==1:
        s=s.replace('ˈ','').replace('ˌ','')
    return s
def signature(s):
    return re.sub('[ːˈˌ()]','',s).replace('ʊ','u').replace('ɪ','i').replace('ʌ','ə').replace('ɝ','ər').replace('ɚ','ər')
def align(s,t):
    a=signature(s);b=signature(t)
    if a==b:return 0
    if len(a)>len(b):a,b=b,a
    if len(b)-len(a)>4:return 9
    v=list(range(len(a)+1))
    for i,c in enumerate(b):
        row=[i+1]
        for j,w in enumerate(a):
            row.append(min(v[j+1]+1,row[-1]+1,v[j]+(c!=w)))
        v=row
    return v[-1]
def prefer(k,us,old):
    rows=wiki.get(k,{}).get('ipa',[])
    orig=norm(old,us,True)
    choices=[]
    for idx,(a,t) in enumerate(rows):
        if not re.fullmatch(r'[ˈˌɑæaɒɪəɜɚɝʌɔʊɛʃθðŋɹɡʒːjɛʍ̩͡.abdefghijklmnoprstuvwyz]+',a) or not vowel.search(a):continue
        if any(x.lower() in ('archaic','rare','obsolete','dated','nonstandard','dialectal','sometimes','weak','reduced','unstressed','historical','informal','proscribed','colloquial','nonstandard','rapid','early') for x in t):continue
        exact=('General-American' if us else 'Received-Pronunciation') in t
        general=('US' if us else 'UK') in t and all(x in {'US','UK','Canada','American','General-American','Received-Pronunciation','British'} for x in t)
        if not exact and not general and t:continue
        if re.search(r'eː|ɛː|aj|əj|ɑj|ɔj|aw|ow|ʌʊ|ɒɪ|əː',a):continue
        if us and re.search(r'[ɒ]|əʊ|ɜː(?![ɹr])',a):continue
        if not us and re.search(r'[ɚɝ]|oʊ|[ɑiɔəɪɛɜeʊ]ː?[ɹr]$',a):continue
        if re.search('(?<![eo])o(?!ʊ)',a):continue
        s=norm(a,us)
        n=len(vowel.findall(s))
        if n>=2 and not re.search('[ˈˌ]',s) and ('ˈ' in orig or len(k)>5):continue
        if n>1 and s.count('ˈ')!=1:continue
        if n==1 and re.search(r'ə(?!ʊ)',s) and not re.search(r'ə(?!ʊ)',orig):continue
        if n==1 and 'ʌ' in s and 'æ' in orig:continue
        d=align(s,orig)
        if d>max(2,len(k)*.4) and not (exact and '.' in old):continue
        if not t and d>min(2,len(k)//5):continue
        if not t and 'æ' in s and 'æ' not in orig:continue
        if not t and us and re.search(r'[əɑɔ]r|ɚ|ɝ',orig) and not re.search(r'[rɝɚ]',s):continue
        if not t and us and re.search('ɑ|ɒ|əʊ|ː$',s) and d and not re.search('ɑ|ɒ|əʊ|ː$',orig):continue
        if not t and not us and 'æ' in s and 'ɑː' in orig:continue
        choices.append((0 if exact else 1 if general else 2,d*.44+idx*.38,s))
    if choices:
        mode,score,answer=min(choices)
        sense[('US' if us else 'UK')+' tagged' if mode<=1 else 'shared transcription']+=1
        return answer,True
    sense['format']+=1
    return orig,False
out={}; review={}
for w in decks:
    if w in manual:continue
    a,b=D[w][1:3]
    if w in first:
        x,y=first[w];a=x or a;b=y or b
    if not re.fullmatch(r'[a-z]+(?:-[a-z]+)*',w) or D[w][0].isupper():continue
    us,usWiki=prefer(w,True,a)
    uk,ukWiki=prefer(w,False,b)
    if re.search(r'[. (]|c|o',b) and not ukWiki:review[w]=(us,uk,a,b)
    if us!=a or uk!=b:out[w]=[us,uk,int(usWiki)+2*int(ukWiki)]
Path('ipa-plus.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':')),encoding='utf8')
print('changed',len(out),'uncertain',len(review),sense)
for w,items in review.items():print(w,' | '.join(items))
