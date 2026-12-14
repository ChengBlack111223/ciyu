"""Merge conservative lexical supplements. No source audio is copied."""
from pathlib import Path
from collections import Counter
import json, re
read=lambda f: json.loads(Path(f).read_text(encoding='utf-8'))
lex=read('lexicon.json')
D=lex['dict']
wanted={k for b in lex['books'] for k in b['words']}
existing=read('usage-stage.json')['examples']
wiki=read('wiki-stage.json')
samples={}; ipa_map={}; units={}; origins=Counter()
wordre=re.compile(r"[a-z]+(?:[-'][a-z]+)*")
def tokens(t):
    return set(wordre.findall(t.lower()))
# Prefer short, self-contained modern examples appropriate in a general study app.
reject=re.compile(r"fuck|\bshit|stupid|idiot|bitch|fool|damn|nude|naked|dick|\bass\b|sex|porn|slut|racist|nigg|vulgar|terrorist|torture|murder|suicid|overdose|genital|penis|prostitut|rape\b|shot|poison|attack|\bkill|hang him|gun|weapon|sword|abuse|bomb|shoot|knife|firing|explode|underwear|slave|assault|pedophile|cocaine|addict|president|trump|politician|communis|hitler|nazi|conquer|islam|muslim|china|russia|bible|god\b|assassin|taliban|wikipedia|wiktionary|breast|disease|cancer|marijuana|\bhate|ugly|arrest|fatal|corpse|army|militar|asshole|jerk\b|\bxxx|war\b|methamphetamine|cruel|hell\b|piss|psycho|stink|lesbian|homo\b|drunk|jew\b|\bsucks|slang|vagina|faggot|\bgay\b|obese|\bsemen|\bperiodic table|\bgonna\b|\bain't\b|\bwanna\b|blood|profanity|orgasm|divorce|sperm|abortion|beat you|screw you|condom|erection|bastard|wank|tits\b|masturb|cunt|alcohol|erotic|drug|anal\b|prison|negro|spank|explosive|bikini|steroid|making love|slavery|cigar|vomit|pregnan|fetish|heroin|seduce|genocide|anatomy|\bdie[s]?\b|dying|died|coronavirus|covid|stabbed|\barms\b|troops|dynamite|shut up|nationality|depressed|gambling|hateful|deaths?\b|alcohol|armed\b|dead\b|execution|racis|dumb\b|idiocy|horrible|rape\b|disgust|\bpussy\b|\bcondemned|footnote|tatoeba|\bthereof\b|thee\b",re.I)
for k in sorted(wanted):
    w=wiki.get(k)
    if not w or not re.fullmatch(r"[a-z]+(?:-[a-z]+)*",k):continue
    row=D[k]
    candidates=w['ipa']
    def accent(primary,secondary,existing):
        def clean(ipa):
            return ipa.replace('.','').replace('͡','').replace('ɹ','r').replace('ɡ','g')
        for flag in [primary,secondary]:
            for ipa,tags in candidates:
                if flag in tags and 'obsolete' not in tags and 'dated' not in tags and re.fullmatch(r"[ˈˌɑæaɒɪəɜɚɝʌɔʊɛʃθðŋɹɡʒʔːjɛʍ͡.a-z]+",ipa):
                    return clean(ipa)
        for ipa,tags in candidates:
            if not tags and not existing and re.fullmatch(r"[ˈˌɑæaɒɪəɜɚɝʌɔʊɛʃθðŋɹɡʒʔːjɛʍ͡.a-z]+",ipa):return clean(ipa)
        return ''
    # Preserve curated and usable dictionary transcriptions; repair missing,
    # explicitly malformed and pre-IPA ECDICT entries with tagged variants.
    us=accent('General-American','US',row[1]) if not row[1] or re.search('[0-9!?_#\\[\\]\u4e00-\u9fff]',row[1]) else ''
    uk=accent('Received-Pronunciation','UK',row[2]) if not row[2] or re.search('[0-9!?_#\\[\\]\u4e00-\u9fff]|[iaueo]:|[:\\x27]|[aeiou]{3}',row[2]) else ''
    if us or uk:ipa_map[k]=[us,uk]
    if len(w['morph'])==1:
        u=w['morph'][0]
        if ''.join(u).replace('-','')==k and len(u)==2 and (u[0].endswith('-')!=u[1].startswith('-')) and all(len(x)>=2 for x in u):units[k]=u
    pool=existing.get(k,[])+([row[5]] if row[5] else [])
    if len(pool)>=4:continue
    forms=[k]+[s[2:] for s in row[4].split('/') if re.fullmatch(r'[pdi3s]:[a-z]{3,}',s) and (s[2:].startswith(k[:max(len(k)-2,3)]))]
    used=[tokens(e[0]) for e in pool]
    def score(it):
        t,lang=it
        return abs(len(t.split())-10)+abs(len(t)-52)*0.04+(2 if lang=='en' else 0)
    for t,lang in sorted(w['ex'],key=score):
        if reject.search(t) or re.search(r"[^ ]-[. ]|[,.] [a-z]\.|[.,']{2}|'[.!?]|^\w+:",t):continue
        wds=tokens(t)
        hit=next((x for x in forms if x in wds),'')
        if not hit or any(len(wds&s)/len(wds|s)>.66 for s in used):continue
        samples.setdefault(k,[]).append([t,'','','Wiktionary',lang,k,hit])
        origins[lang]+=1
        used.append(wds)
        if len(used)>=4:break
print('Usage',len(samples),origins,'IPA',len(ipa_map),'Candidate morphemes',len(units))
Path('wiki-plus.json').write_text(json.dumps({'examples':samples,'transcriptions':ipa_map,'parts':units},ensure_ascii=False,separators=(',',':')),encoding='utf-8')
