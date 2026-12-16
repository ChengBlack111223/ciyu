"""Build short bilingual glosses for online synonyms not in a local wordbook.
Usage: python compile-synonyms.py ecdict.csv
The normal build only needs the generated JSON. Data: ECDICT (MIT).
"""
import csv
import json
import re
import sys
from pathlib import Path

home = Path(__file__).resolve().parent
known = set(json.loads((home / 'lexicon.json').read_text(encoding='utf-8'))['dict'])
for line in (home / 'reading-terms.txt').read_text(encoding='utf-8').splitlines():
    if '|' in line and not line.startswith('#'):
        known.add(line.split('|', 1)[0].lower())
word = re.compile(r"[a-z]{2,22}(?:[ -][a-z]{1,16}){0,2}")
pos = re.compile(r'^(?:(?:n|v|vi|vt|adv|adj|prep|int|interj|conj|pron|art|a|pl)\.\s*)+')
blocked = re.compile(r'网络|人名|地名|姓氏|俚语|方言|粗俗|侮辱|歧视|粗话|蔑称|贬义|译音|音译|的复数|的过去|的现在|分词|参见|见下|同上|缩写|又作|淫|色情|性欲|强奸|自杀|阴[茎道]|屌|[a-zA-Z@=<>\[\]【】]|^[…～.]')
restricted = re.compile(r'\b(?:fuck\w*|shit\w*|porn\w*|asshole\w*|bitch\w*|sex\w*|nigger\w*|rape\w*|vagina\w*|penis|cum|suicide|kill\w*|bomb\w*|slut\w*|whore\w*|bullshit|cock\w*|tits|dick\w*)\b')
glossary = {}
with open(sys.argv[1], encoding='utf-8-sig', newline='') as src:
    for row in csv.DictReader(src):
        key = row['word'].strip()
        if key in known or not word.fullmatch(key) or restricted.search(key):
            continue
        line = row['translation'].split('\\n')[0].strip()
        if not pos.match(line):
            continue
        line = re.sub(r'<[^<>]{1,10}>', '', pos.sub('', line))
        # Keep a compact primary gloss. Keep parentheses if they give a sense
        # boundary such as 河(湖)中的小岛. Exclude redirects and partial forms.
        first = re.split('[;；,，、]', line)[0].strip().replace('(', '（').replace(')', '）')
        if blocked.search(first) or not re.search('[一-龥]', first) or not 1 <= len(first) <= 16:
            continue
        if first.count('（') != first.count('）') or first in {'的', '等', '是', '或'}:
            continue
        glossary[key] = first
entries = dict(sorted(glossary.items()))
(home / 'synonym-glosses.json').write_text(
    json.dumps(entries, separators=(',', ':'), ensure_ascii=False) + '\n', encoding='utf-8')
print('Additional bilingual glosses:', len(entries))
