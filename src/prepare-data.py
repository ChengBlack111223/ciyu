"""Optional vocabulary refresh. Normal app builds use the included lexicon.json.
Run from the source directory. Downloads may reflect newer public exports.
"""
import bz2
import collections
import csv
import json
import os
import re
import subprocess
import urllib.request
from pathlib import Path

def get(name, url):
    if not Path(name).exists():
        print('Fetching', name)
        with urllib.request.urlopen(url, timeout=180) as r:
            data=r.read()
        Path(name).write_bytes(data)

def save(name, data):
    Path(name).write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")

def run(*args):
    # Keep optional data generation in the same terminal-free background process.
    subprocess.run(list(args), check=True, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))

get('ecdict.csv','https://raw.githubusercontent.com/skywind3000/ECDICT/master/ecdict.csv')
get('en_US.txt','https://raw.githubusercontent.com/open-dict-data/ipa-dict/master/data/en_US.txt')
for lang, name in [('eng','eng-cmn_links'), ('eng','eng_sentences_detailed'),('cmn','cmn_sentences_detailed')]:
    get(name+'.bz2','https://downloads.tatoeba.org/exports/per_language/'+lang+'/'+name+'.tsv.bz2')

with bz2.open('eng-cmn_links.bz2','rt',encoding='utf8') as f:
    links=[s.strip().split('\t') for s in f]

def sentences(lang,ids):
    with bz2.open(lang+'_sentences_detailed.bz2','rt',encoding='utf8') as f:
        return {r[0]:r[2:4] for r in (line.split('\t') for line in f) if r[0] in ids}

eng=sentences('eng',set(x for x,y in links))
cn=sentences('cmn',set(y for x,y in links))
pairs=[[eng[x][0],cn[y][0],x,eng[x][1],y,cn[y][1]] for x,y in links if x in eng and y in cn]
save('ex.json', pairs)
words={}
with open('ecdict.csv',encoding='utf-8-sig') as f:
    for r in csv.DictReader(f):
        if not r['translation'] or not re.fullmatch("[a-zA-Z][a-zA-Z' -]*",r['word']):
            continue
        if r['tag'] or r['oxford'] or 0<int(r['frq'] or 0)<45000 or 0<int(r['bnc'] or 0)<=36000 or r['word'] in ['serendipity','lighthouse','seagull']:
            words[r['word'].lower()]=[r[k] for k in ['word','phonetic','translation','tag','oxford','frq','bnc','exchange','definition','collins']]
save('dict.json', words)
save('engex.json', {})
run('node', 'data.cjs')
run('python', '-X', 'utf8', 'more.py')
run('node', 'data.cjs')
