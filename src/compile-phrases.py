"""Rebuild collocations.json from a local ECDICT CSV (MIT).
Optional second argument is a Tatoeba eng_sentences_detailed.bz2 export.
Only frequency counts are used from the latter. No corpus text is copied.
The normal app build uses the checked-in JSON and needs neither download.
"""
import bz2
import csv
import collections
import json
import math
import pathlib
import re
import sys

here = pathlib.Path(__file__).resolve().parent
lex = json.loads((here / 'lexicon.json').read_text(encoding='utf-8'))
keys = set(lex['dict'])
deck = set(w for b in lex['books'] for w in b['words'])
for line in (here / 'reading-terms.txt').read_text(encoding='utf-8').splitlines():
    if '|' in line and not line.startswith('#'):
        keys.add(line.split('|', 1)[0].lower())
stop = set('a an and or the that this her him his its for from to of in on be it my your you one as with at is do by are have sth sb who which was out over about'.split())
bad = re.compile(r'\b(?:fuck\w*|shit\w*|porn\w*|asshole\w*|bitch\w*|sex\w*|nigger\w*|rape\w*|vagina\w*|penis|cum|suicide|kill\w*|bomb\w*|slut\w*|whore\w*|bullshit|cock\w*|tits|dick\w*)\b')
zh_bad = re.compile(r'(?:网络|俚语|蔑称|粗俗|强奸|淫|色情|性欲|屌|自杀|炸弹|杀死|歧视|性交|阴[茎道]|贬义|^\s*参见|又作|见下|同上|同义|缩写|译为|全称|®|@|[=【\[\]<>])')
entries = {}
for row in csv.DictReader(open(sys.argv[1], encoding='utf-8-sig', newline='')):
    p = row['word'].strip()
    if not re.fullmatch(r"[a-z]+(?: [a-z]+(?:['-][a-z]+)?){1,5}", p) or bad.search(p):
        continue
    parts = p.split()
    if (parts[0] in {'a','an','the'} and len(parts) == 2) or not (set(parts) & keys):
        continue
    meaning = row['translation'].split('\\n')[0].strip()
    if zh_bad.search(meaning) or not re.search('[一-龥]', meaning):
        continue
    meaning = re.sub(r'^(?:[a-z]{1,5}\. )+', '', meaning)
    meaning = re.sub(r'[;；,，]\s*', '，', meaning.replace('...', '…')).split('，')[0]
    if len(meaning) < 2 or len(meaning) > 22 or meaning.count('(') != meaning.count(')') or re.search('[a-z]{4,}',meaning):
        continue
    entries[p] = meaning

freq = collections.Counter()
pair = collections.Counter()
# Exact phrases and inflected variants are stronger evidence than isolated
# adjacent words. A frequent pair in "a mean fellow" does not prove that the
# whole phrase is useful to a learner of "fellow".
base = {}
for word, item in lex["dict"].items():
    for form in item[4].split('/'):
        if ':' not in form:
            continue
        kind, text = form.split(':', 1)
        if kind == '0':
            base[word] = text.lower()
        elif kind in {'s','p','i','d','3'} and text not in keys and re.fullmatch('[a-z]+',text):
            base.setdefault(text,word)
base.update({v:'be' for v in 'am is are was were being been'.split()})
base.update({v:'have' for v in 'has having had'.split()})
def variant(words):
    return tuple(base.get(w,w) for w in words)
forms = {k:variant(k.split()) for k in entries}
spans = collections.defaultdict(set)
for phrase in set(forms.values()):
    spans[phrase[:2]].add(len(phrase))
valid_pairs = {a+' '+b for p in entries for a,b in zip(p.split(),p.split()[1:])}
known_forms = set(forms.values())
observed = collections.Counter()
exact = collections.Counter()
bad_entries = {'the mixture as before','identical twin','acknowledge the corn','at the receipt of custom',
               'war in the third dimension','tongue in cheek','under the wire','angle of extinction',
               'a boy of remarkable aptitude','personnel with no party affiliation','no end of a good fellow',
               'deplete of','drivel away','deposit box','have a pipe','brilliant cut','be false to','lower the flag'}
def count(line):
    words = re.findall("[a-z]+(?:['-][a-z]+)?", line.lower())
    freq.update(words)
    tokens=variant(words)
    for i in range(len(words)-1):
        bigram = words[i]+' '+words[i+1]
        if bigram in valid_pairs:
            pair[bigram]+=1
        for n in spans.get(tokens[i:i+2], ()):
            if i+n > len(words):
                continue
            phrase=tokens[i:i+n]
            if phrase in known_forms:
                observed[phrase]+=1
                exact[' '.join(words[i:i+n])]+=1
if len(sys.argv) > 2:
    with bz2.open(sys.argv[2], 'rt', encoding='utf-8') as f:
        for line in f:
            count(line.split('\t')[2])
else:
    for rec in lex['dict'].values():
        if rec[5]:
            count(rec[5][0])

out = {}
for p,zh in entries.items():
    parts = p.split()
    if p in bad_entries or (len(parts) > 4 and not all(pair[x+' '+y] for x,y in zip(parts,parts[1:]))):
        continue
    hits=observed[forms[p]]
    pairs = [pair[a+' '+b] for a,b in zip(parts,parts[1:])]
    average = sum(math.log1p(min(f,2000)) for f in pairs)/len(pairs)
    seen = min(pairs)
    functional = any(w in stop for w in parts)
    for w in set(parts) & keys:
        if w in stop and (not seen or len(parts)<3):
            continue
        if w in deck and not hits:
            # Each built-in book word can instead use a real, attributed
            # example. Avoid rare literary, specialist and dated idioms.
            continue
        rest = [x for x in parts if x!=w]
        if not rest:
            continue
        simple = sum(math.log1p(min(freq[x],1200)) for x in rest)/len(rest)
        priority = average * 1.8 + math.log1p(seen)*2 + simple*.8 + (len(parts)==3)*1.2
        priority += math.log1p(hits)*3.1 + math.log1p(exact[p])*1.8 + (hits>0)*4
        priority += min(3, len(zh)) - len(zh)*.15 + functional*1.4
        priority += (parts[0]==w and w not in stop)*.75 + all(x in deck for x in rest)*2
        priority -= sum(4 for x in rest if x not in keys and x not in {'sth','sb','oneself'})
        if priority < 2:
            continue
        if w not in out or priority>out[w][0]:
            en = re.sub(r"\b(sth|sb)\b",r"\1.",p)
            out[w] = [priority, en, zh]

results = {k:out[k][1:] for k in sorted(out)}
(here / 'collocations.json').write_text(json.dumps(results,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
print('Phrases:',len(results),'Deck coverage:',len(deck & results.keys()))
