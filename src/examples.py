"""Make the reproducible English usage supplement from the Tatoeba exports.
Input folder (argument 1) is the corpus folder produced by prepare-data.py.
Only attribution metadata is stored for recordings, never the audio itself.
"""
import sys, bz2, re, json, os, math, collections, urllib.request
from pathlib import Path
corpus = Path(sys.argv[1]) if len(sys.argv)>1 else Path('.')
audio_file=Path('eng_sentences_with_audio.tsv.bz2')
if not audio_file.exists():
    urllib.request.urlretrieve('https://downloads.tatoeba.org/exports/per_language/eng/'+audio_file.name,audio_file)
lex=json.loads(Path('lexicon.json').read_text(encoding='utf8'))
D=lex['dict']
focus={k for b in lex['books'] for k in b['words']} | set(lex['feature'])
bases=collections.defaultdict(set)
for k,v in D.items():
    if not re.fullmatch("[a-z]+(?:[-'][a-z]+)*",k): continue
    bases[k].add(k)
    if k not in focus: continue
    for f in v[4].split('/'):
        if re.fullmatch('[pdi3s]:[a-z]{3,}',f) and f[2:] not in {'saw','found','fell','lay','left','rose','led','wound','born','bound','does','did','has','was','were','went','gone','shot','mine','set','better','sunk','met','spent','thought','will','felt','fair','like','have','made','ate','been','lost','seen'}:
            bases[f[2:]].add(k)
audios={}
for row in bz2.open(audio_file,'rt',encoding='utf8'):
    sid,aid,name,lic,ref,*_=row.rstrip('\r\n').split('\t')+['','']
    if name in ('CK','Auride','rul','Them') and lic in {'CC BY-NC-ND 3.0','CC BY 4.0','CC BY-SA 4.0'}:
        audios[sid]=[aid,name,lic,ref]
pairs={}
for e,c,id,a,ci,ca in json.loads((corpus/'ex.json').read_text(encoding='utf8')):
    if not a or not ca or a==r'\N' or ca==r'\N' or not re.fullmatch(r'[^<>\\a-zA-Z]{3,58}[。！？]',c) or not re.search('[\u4e00-\u9fff]',c): continue
    if re.search('女奴|打死|杀|殺|屁股|妓|死|仇|毒品|烟|下流|强奸|裸體|共產|恐怖|淫|自殘|混蛋|毒药|打架|軍事|战斗|屌|傻|笨蛋|白痴|种族|滚开|自杀|性行为|吸煙|色狼|血|枪|血腥|武器|肥胖|操你|恨你',c): continue
    pairs[id]=(c,ci,ca)
blocked=re.compile(r'fuck|blood|jerk|noob|idiot|\bhomo(?:s|sexual)?\b|whore|terror|dagger|death|\brape|slave|\bgun|\bshot|scum|\bkill|\bdie[ds]?\b|army|\barmed|murder|\bhang (?:him|her|them)|\bstab(?:bed|bing|s)?\b|massacre|\bpedo|poison|\bjew(?:ish|s)?\b|threat|\bgod\b|suicid|boob|loli|shit|porn|stupid|bleed|slut|\bassault|assassin|shoot|\bhate|ugly|naked|sex|violen|drug|bitch|nude|breast|disease|abuse|crime|politic|racis|jesus|\bhomeless|genital|prison|military|president|police|knife|insult|depress|bomb|\bdead\b|soldier|cancer|victim|mutilat|overdose|weapon|execution|drunk|nazi|marijuana|\bwar\b|kiss|pregnan|religio|smok(e|ing)|divorc|hang(ed)? himself|\bdie\b|\bfat\b|stole|moron|\bfool|piss|alcohol|crazy|damn|pathetic|coward|\bdumb\b|\bracial|fraud|sick|suicide|corpse|shut up|masturb|erotic|bastard|drown|tatoeba|prostitut|\bstink|torture|evil|vagina|penis|vulgar|\bhell\b|addict|divorce|seduc|dynasty|\bgay\b|knife|insane|nuclear|nightmare|arrest|violat|bore[ds]? me|body odor|\brape\b|methamphetamine|ridiculous|handicap|explos|attack|bully|horrible|hit you|punch|bed with|insan|nuisance|bullets?|illegal|\bdrinks?\b.*wine')
named=re.compile(r'\b(Tom|Mary|Japan|Australian?|United States|Boston|French|English|Alice|John|Jack|Smith|America|Canada|German|London|Turkey|Canadian|Maria|Paris|Bill|New York|Italy|Korea|China|Filipino|Arabic|Spain|Italian|Russia|Spanish|Asia|Brazil|Ken|Japanese|Hawaii|Berber|Irish|Islam|India|Europe|Africa|Sami|Layla|France|Tokyo|Africa|Germany|Europe|Chinese|Australian|Algeria|Finland|Easter|Roman|Romans)\b')
okay=re.compile(r"^[A-Z][a-zA-Z' ,.-]{14,124}[.!?]$")
words=re.compile("[a-z]+(?:[-'][a-z]+)*")
ranked=collections.defaultdict(list)
for row in bz2.open(corpus/'eng_sentences_detailed.bz2','rt',encoding='utf8'):
    sid,_,en,a,*_=row.split('\t')
    if not a or a==r'\N' or not okay.fullmatch(en) or '..' in en or '  ' in en: continue
    low=en.lower()
    wl=words.findall(low)
    if not 4<=len(wl)<=21 or blocked.search(low):continue
    zh,zid,author=pairs.get(sid,('','',''))
    rank=(0 if zh else 6.3) + (0 if sid in audios else 3.5) + abs(len(wl)-9)*.36 + abs(len(en)-52)*.03 + (3.9 if named.search(en) else 0)+int(sid)%187*.001
    if zh:rank+=abs(len(wl)*1.75-len(zh))*.13
    for w in set(wl):
        if w not in bases:continue
        for k in bases[w]:
            if k not in focus and not zh: continue
            if D[k][5] and en.lower()==D[k][5][0].lower():continue
            q=rank+(0 if w==k else 1.6)
            vec=ranked[k]
            if len(vec)>=14 and vec[-1][0]<=q:continue
            vec.append((q,[en,zh,sid,a,zid,author,w]))
            vec.sort()
            if len(vec)>14:vec.pop()
def tokens(t):
    return set(words.findall(t.lower()))
chosen={}
records={}
for k,row in D.items():
    first=row[5]
    vec=ranked.get(k,[])
    new=[]
    seen=[tokens(first[0])] if first else []
    needed=5 if k in focus else 2
    while vec and len(new)<needed:
        usable=[]
        for rank,ex in vec:
            terms=tokens(ex[0])
            similar=max((len(s&terms)/len(s|terms) for s in seen),default=0)
            if similar>.72:continue
            bonus= -6 if not any(e[2] in audios for e in new) and ex[2] in audios else 0
            if ex[1] and len([e for e in new if e[1]])<2:bonus-=5
            usable.append((rank+bonus+5*similar,rank,ex))
        if not usable:break
        _,q,x=min(usable)
        vec.remove((q,x))
        new.append(x)
        seen.append(tokens(x[0]))
    if new:chosen[k]=new
    for ex in ([first] if first else [])+new:
        if len(ex)>2 and ex[2] in audios:records[ex[2]]=audios[ex[2]]
print('Additional examples',len(chosen), sum(map(len,chosen.values())), 'recordings',len(records))
Path('usage-stage.json').write_text(json.dumps({'examples':chosen,'recordings':records},ensure_ascii=False,separators=(',',':')),encoding='utf8')
