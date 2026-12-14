"""Optional corpus refresh: short, self-contained examples from open Wikimedia extracts.
Run after morph-build.cjs. Ordinary builds already contain the derived dictionary."""
import sys, re, json, collections, gzip, time
from pathlib import Path
sys.path.insert(0,'.pytools')
import duckdb
rd=lambda s: json.loads(Path(s).read_text(encoding='utf8'))
lex=rd('lexicon.json')
D=lex['dict']
books=lex['books']
seen=rd('usage.json')['examples']
primary=rd('example-first.json')
in_books=set(k for b in books for k in b['words'])
targets={}
for k in sorted(in_books):
    row=D[k]
    existing=([row[5] or primary.get(k)] if row[5] or k in primary else [])+seen.get(k,[])
    existing=[a for a in existing if len(a)<4 or a[3]!='Wikipedia']
    # Aim for three independent uses. Avoid tiny tokens, proper names and dubious forms.
    if len(existing)>=3 or k in {'colloquy','cession','coagulation','corpuscle','canto','diagnosis'} or len(k)<4 or not re.fullmatch('[a-z]+',k) or k[0]!=row[0][0]:continue
    targets[k]=[a[0] for a in existing]
keys=collections.defaultdict(list)
for k in targets:
    keys[k].append(k)
    for f in D[k][4].split('/'):
        if re.fullmatch('[pdi3s]:[a-z]{5,}',f) and f[2:].startswith(k[:max(4,len(k)-2)]):keys[f[2:]].append(k)
reWords=re.compile("[a-z]+(?:'[a-z]+)?")
avoid=re.compile(r"victim|jerk|slav|police|terror|massacre|afghanistan|alcohol|\brifle|offensive|racis|rac(e|ial)|nazis?|bloody|politic|nuclear|corpse|genital|member of parliament|naked|idiot|suicid|dead|died|assassin|torture|politic|spying|suicidal|proxy|remote control|cyber|cruel|explosi|rocket|missile|gay\b|lesbia|hang up|\bshot|drugs|medicine|dose|treatment|cure|drunk|marijuana|murder|mutilat|securit|drinking|war\b|embryo|nude|naked|slur|sexual|disease|fangs|horror|prostitute|trump|cancer|hate|destroy|stabbed|weapons?|assault|kill|sword|gun|grenade|knife|porn|soldiers?|breast|army|marines?|communis|ammunition|crime|nigger|annihilat|bitch|shit|fuck|hates|jesus|suck|military|invasion|slaughter|injection|bacteri|illegal|casualt|nazis?|homosexual|satan|homicide|police|bullet|suicide|covid|death|bomb|politician|prison|militia|attack|violent|violen|genocide|church|troops?|battle|vulgar|orgasm|syndrome|abuse|british empire|allah|detention|arms\b|slaughter|ukraine|palestine|russia|israel|weapon|theft|navy|combat|pregnan|addiction|chronic|bully|crime|doctors?|virus|slur|racial|reproduction|sexual|penis|vagina|medical|asshole|abortion|terrorism|innocent|steroid|breeding|drugs|jewish|cultivat|al-qaeda|rebel|fascist|controvers|homicid|erotic|destroy|extermination|masturb|explos|vaccine|religio|prostitut|infection|\brape|heroin|examiner|patien|president|shoot|poison|genome|nervous system|conspirac|sex|pathogen|hazardous|disputed|civilian|\bmine\b|presidential|crime|injur",re.I)
referring=re.compile(r'^(?:I|There|She|We|They|You|His|Her|Him|He|When he|Their|It|Its|However|But|And|Though|This|That|Along|Under his|Instead|In the end|During this|According to|Thus|Also|Later|Like other|Although|As a result|Others|After|Following|For example|Now|Then|Since then|Today|All of|These|Before|From this|At that|At this|Those|Here|Below|As mentioned|Several of|On the|In this|In addition|In contrast|So|For this|With the|Because|Both|Each of|Another|Despite|Finally|Note|Recently|One of|Moreover|Most of|A number of)\b')
past=re.compile(r'\b(were|was|became|would|had|wrote|made|played|had|himself|herself|he|his|she|her|you|we|itself|they|their|this|these|those|now|earlier|latter|former|above|both|because|mentioned|later|its|here|therefore|also|furthermore|them|us|such a|other|often known as)\b')
sentence=re.compile(r"(?:(?<=[.?!]) +|(?:^|\n))([A-Z][a-zA-Z' ,-]{26,122}\.)($|(?=\s))",re.M)
names=re.compile(r'\b[A-Z][a-z]{2,}\b')
verb=re.compile(r'\b(is|are|can|will|may|has|have|must|does|do|could|should|tends|refers|make|consists|describe|allows|gives|contains|occurs|means|requires|produces|includes|uses|represents|provides|forms|serves|becomes|helps|comes|generates|plays|applies|involves|shows|often|usually|makes|affects|remains)\b')
collect=collections.defaultdict(list)
common={'a','the','in','is','are','as','that','of','with','by','to','and','on','from','for','an','or'}
def tokens(s):
    return set(reWords.findall(s.lower()))-common
def read_data(lang,fn):
    con=duckdb.connect(':memory:',config={'threads':2,'memory_limit':'430MB'})
    # Exact term check first to avoid sentence processing on irrelevant articles.
    q=con.execute('select id,title,text from read_parquet(?)',[fn])
    i=0
    while rows:=q.fetchmany(1500):
        for id,title,text in rows:
            i+=1
            if not str(id).isdigit() or len(title)>95 or avoid.search(title) or title.startswith(('Timeline ','List of ','History of ','Category:')):continue
            text=text[:27000]
            if not any(w in keys for w in text.lower().split()):continue
            for m in sentence.finditer(text):
                s=m[1]
                if '  ' in s or ' , ' in s or ' - ' in s:continue
                t=s.lower().split()
                if not 6<=len(t)<=20:continue
                hits={w.strip('.,') for w in t}&keys.keys()
                if not hits:continue
                if re.search(r'\b(?:or is supposed to be|platelet|bruising|blood|the web|the software|a free|some people|leaderboard|movie|album|film|video game|comic book|television series|player character|drug|tumor|symptom|disorder|cancer|doctor|hormone|enzyme|stem cell|laboratory|antibody|microbe|detector|smoking|chemotherapy|blast|marching|cartridge|targeting|cannon|armour|accident|pedophile|chemicals|surgery|clinical|musical band)\b',s,re.I):continue
                if re.search(r'^(?:Such|Some are|Others|Their|Many of|Recently|Other |Additionally|Typically|He |She |Afterwards)|\b(?:weaponry|rudder|designed by|is depicted|of nature but|said to be the|shooting|standpipes|postulated|by many|was born|its own|these|in modern times|same|the above|former|previous|extraordinary cases|in terms of the|the former|the latter|several of|some of the|his or|no longer|still more|of bigger|for trading in wine|consequently)\b',s,re.I):continue
                if referring.search(s) or past.search(s) or avoid.search(s) or not verb.search(s):continue
                if names.search(s[1:]) or re.search('[A-Z]{2}|-\\.|[a-z][A-Z]',s):continue
                if s.count(',')>1:continue
                for hit in hits:
                    for k in keys[hit]:
                        if hit!=k and not hit.startswith(k[:-1]):continue
                        if s.lower().startswith(hit+' ') and not re.fullmatch('[a-zA-Z ,-]{3,50}', title): continue
                        score=abs(11-len(t))*.6+abs(69-len(s))*.03+int(k!=hit)*2.4+int(lang!='simple')*.5+int(title.lower()==k)*.8
                        c=collect[k]
                        if len(c)>=18 and c[-1][0]<score:continue
                        e=[s,'','','Wikipedia',lang+'-'+str(id),title,hit]
                        if all(v[1][0]!=s for v in c):c.append((score,e));c.sort()
                        if len(c)>18:c.pop()
        if i%30000==0:print(fn,i,len(collect),flush=True)
    print(fn,i,'pages',len(collect),'words',flush=True)
    con.close()
def output():
    out={};used=set()
    for k in sorted(collect,key=lambda x:(len(targets[x]),len(collect[x]),x)):
        compare=[tokens(e) for e in targets[k]]
        for score,e in collect[k]:
            if len(compare)>=3:break
            if e[4] in used:continue
            t=tokens(e[0])
            if any(len(t&s)/max(1,len(t|s))>.5 for s in compare):continue
            used.add(e[4]);compare.append(t)
            out.setdefault(k,[]).append(e)
    Path('context-plus.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    print('extracted for',len(out),'words',sum(map(len,out.values())),'sentences',flush=True)
if __name__=='__main__':
    for file in (sys.argv[1:] or ('reading-simple.parquet','reading-en.parquet')):
        read_data('simple' if 'simple' in file else 'en',file)
        output()
