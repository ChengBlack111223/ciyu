import json,re,bz2
data=json.load(open('lexicon.json',encoding='utf8'))
d=data['dict']
target=set(k for b in data['books'] for k in b['words'] if not d[k][5] and len(k)>2)
words=re.compile("[a-z]+(?:'[a-z]+)?")
bad=re.compile(r'fuck|blood|jerk|noob|idiot|homo|whore|terror|dagger|death|rape|slave|gun|shot|scum|kill|die[ds]|arm(y|ed|s)|murder|hang |stab|massacre|pedo|poison|jew|threat|god|suicid|boob|loli|shit|porn|stupid|bleed|slut|assault|assassin|shoot|hate|ugly|naked|sex|violence|drug|bitch|nude|breast|disease|abuse|crime|politic|racism|racist|jesus|homeless|genital|prison|military|president|police|knife|insult|depress|bomb|dead|soldier|cancer|victim|idiot|mutilat|overdose|weapon|execution|drunk|nazi|marijuana|war\b')
odd=re.compile(r"^[A-Z][a-zA-Z' ,.-]{19,89}[?.!]$")
ex={}
scores={}
for row in bz2.open('eng_sentences_detailed.bz2','rt',encoding='utf8'):
 sid,_,s,a,*_=row.split('\t')
 if a==r'\N' or not a or not odd.match(s):continue
 txt=s.lower()
 wl=words.findall(txt)
 if not 5<=len(wl)<=15:continue
 hit=target.intersection(wl)
 if not hit or bad.search(txt):continue
 rank=abs(len(wl)-9)+abs(len(s)-51)*.04+(6 if re.search('Tom|Mary|Boston|French|Japan|John|Tatoeba|Jack|America',s) else 0)+int(sid)%100*.001
 for w in hit:
  if scores.get(w,100)<=rank:continue
  scores[w]=rank
  ex[w]=[s,'',sid,a]
print(len(target),len(ex))
json.dump(ex,open('engex.json','w',encoding='utf8'),ensure_ascii=False)
