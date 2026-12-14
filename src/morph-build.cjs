// Build a modern morphology/family index; never split a word on substring length alone.
const fs = require('fs');
const text = (f) => fs.readFileSync(f, 'utf8').trim(),
  data = (f) => JSON.parse(text(f)),
  lines = (f) =>
    text(f)
      .split(/\r?\n/)
      .filter((l) => l && !l.startsWith('#'));
const { dict: D, books } = data('lexicon.json'),
  usage = data('usage-stage.json'),
  morph = data('morph-stage.json'),
  keyset = new Set(books.flatMap((b) => b.words));
const map = () => Object.create(null);
const af = Object.fromEntries(lines('affixes.txt').map((line) => line.split('|')));
for (const o of [D, usage.examples, usage.recordings, morph, af]) Object.setPrototypeOf(o, null);
const forms = map(),
  families = map(),
  guides = map(),
  notes = map(),
  related = map();
const directWords = new Set(
  'port cap leg here miss son quest path press sign sent ply focus pose form quest join fit ten fin labor vent'.split(
    ' ',
  ),
);
const sense = (k) =>
  D[k]?.[3]
    ?.split('\n')[0]
    .replace(/^[a-z]+[.]\s*/i, '')
    .split(/[，；、（(【]/)[0]
    .slice(0, 9)
    .trim() || '';
const gloss = Object.assign(map(), Object.fromEntries(lines('root-meanings.txt').map((l) => l.split('|'))));
const opaque = new Set(
  'brandish buffer dilemma evening forecast remember repine reprove secondary stocking tamper property offspring bearing ambivalence mannered recreation offspring decant nevertheless nonetheless repair impair irreparable reparation reparable repairs knowledge acknowledge knowledgeable foreknowledge ledger college witness maximum minimum vacuum impress false peculiar manufacture remove prayer impulse excellent necessary very hospital morning feelings property underwear frequently angle triangle knowledge honestly lovely arithmetic appetite origin medicine legislature valley officer scientific mathematics person decent sonny control steam universal lord special ordinary pressure determine reside education resume youth behavior officer early business absence nothing weather gentleman growth degree reckon awareness ridiculous professor deadline less landlord neither permission literature outside whatsoever holiday background thirty fallacy union salad'.split(
    ' ',
  ),
);
// Some bound forms vary with the suffix. Use the written allomorph where helpful.
function contextualMeaning(k, x, compound) {
  if (x === 'pot') return k.includes('poten') ? '能力、力量' : '壶、罐';
  if (x === 'pol') return /monopol/.test(k) ? '售卖' : /politan|polis/.test(k) ? '城市' : '修饰、整理';
  if (x === 'tent') return /retent/.test(k) ? '持有、保持' : '伸展、指向';
  if (x === 'path' && /sympath|empath|apath|antipath|pathet/.test(k)) return '感受、情感';
  if (x === 'patho' && !k.includes('patho')) return '感受、情感';
  if (x === 'mean' && /^mean(?:time|while)$/.test(k)) return '中间的';
  if (x === 'state' && k === 'statesman') return '国家、政治';
  if (x === 'comment') return '评论';
  if (x === 'man') return '人、男子';
  if (x === 'grand' && k.startsWith('grand') && /father|mother|child|daughter|son|parent/.test(k)) return '隔一代的';
  if (x === 'log' && /ology|ological|ologist|ologic|ologies/.test(k)) return '学科、研究';
  if (x === 'post' && k === 'poster') return '张贴';
  if (x === 'port' && k === 'portfolio') return '携带';
  if (x === 'port' && compound) return '港口';
  if (x === 'wood' && compound) return '木头、树林';
  if (x === 'serve' && /preserv|conserv/.test(k)) return '保持、守护';
  if (x === 'bio' && k === 'biography') return '生平、生命';
  if (x === 'verse' && /poem|poet|verselet/.test(k)) return '诗行';
  if (x === '-y' && /(ology|ography|nomy|metry|cracy|tomy|sophy|scopy)$/.test(k)) return '名词，学科或领域';
  if (x === '-ed' && /horned|tattered|mannered|winged|striped|colored|haired/.test(k)) return '有……的';
  if (x === '-ing' && /charming|concerning|flattering|daunting|touching|revealing|exciting/.test(k))
    return '有……特征的';
  if (x.includes('-')) return af[x];
  if (Object.hasOwn(gloss, x)) return gloss[x];
  if (compound && directWords.has(x)) return sense(x);
  return af[x] || sense(x);
}
function distance(s, t) {
  let costs = Array.from({ length: t.length + 1 }, (_, i) => i);
  for (let i = 0; i < s.length; i++) {
    const prev = costs;
    costs = [i + 1];
    for (let j = 0; j < t.length; j++)
      costs[j + 1] = Math.min(costs[j] + 1, prev[j + 1] + 1, prev[j] + Number(s[i] !== t[j]));
  }
  return costs.at(-1);
}
function fixUnits(k, units) {
  if (k.endsWith('ly') && units.at(-1) === '-y') units[units.length - 1] = '-ly';
  if (k.endsWith('ary') && units.at(-1) === '-ory') units[units.length - 1] = '-ary';
  if (k.includes('path') && /footpath|pathway/.test(k) && units.includes('patho'))
    units[units.indexOf('patho')] = 'path';
  if (units.includes('typo') && k.includes('type')) units[units.indexOf('typo')] = 'type';
  if (units.includes('typo') && k.includes('typic')) units.splice(units.indexOf('typo'), 1, 'typ', '-ic');
  if (units.includes('tech') && k.startsWith('techno')) units[units.indexOf('tech')] = 'techno';
  if (units.includes('patho') && !k.includes('patho') && k.includes('path')) units[units.indexOf('patho')] = 'path';
  if (k === 'footpath' || k === 'pathway') return k === 'footpath' ? ['foot', 'path'] : ['path', 'way'];
  if (k === 'annual') return ['annu', '-al'];
  if (k === 'annually') return ['annual', '-ly'];
  if (k === 'meaningful') return ['meaning', '-ful'];
  if (k === 'meaningless') return ['meaning', '-less'];

  const pref = units[0];
  if (pref === 'im-' && !k.startsWith('im')) units[0] = k.startsWith('il') ? 'il-' : k.startsWith('ir') ? 'ir-' : 'in-';
  if (pref === 'co-')
    for (let u of ['col', 'cor', 'con', 'com'])
      if (k.startsWith(u)) {
        units[0] = u + '-';
        break;
      }
  if (pref === 'en-' && k.startsWith('em')) units[0] = 'em-';
  if (units.at(-1) === '-ious' && k.endsWith('ous') && !k.endsWith('ious')) units[units.length - 1] = '-ous';
  if (units.at(-1) === '-ant' && k.endsWith('ent')) units[units.length - 1] = '-ent';
  if (units.at(-1) === '-ance' && k.endsWith('ence')) units[units.length - 1] = '-ence';
  if (k.endsWith('ily') && units.at(-1) === '-y') units[units.length - 1] = '-ly';
  const endings = {
    '-ant': ['ent'],
    '-ance': ['ence'],
    '-ious': ['ous'],
    '-able': ['ible'],
    '-ize': ['ise'],
    '-ancy': ['ency'],
    '-er': ['or'],
    '-ion': ['tion', 'ation', 'sion'],
    '-y': ['ity'],
  };
  const candidates = endings[units.at(-1)];
  if (candidates)
    for (const v of candidates) {
      if (k.endsWith(v) && units.slice(0, -1).join('').replaceAll('-', '') === k.slice(0, -v.length)) {
        units[units.length - 1] = '-' + v;
        break;
      }
    }
  if (k.endsWith('tion') && units.at(-1) === '-ion' && units.at(-2)?.endsWith('e') && !units.at(-2)?.endsWith('te'))
    units[units.length - 1] = '-tion';
  if (k.endsWith('ation') && units.at(-1) === '-ion' && units.at(-2)?.endsWith('e') && !units.at(-2)?.endsWith('ate'))
    units[units.length - 1] = '-ation';
  return units;
}
for (let k of Object.keys(D)) {
  if (!Object.hasOwn(morph, k)) continue;
  const list = [...morph[k].toLowerCase().matchAll(/<([a-z]+)<|\((_?[a-z]+)\)|>([a-z]+)>/g)];
  const units = fixUnits(
    k,
    list.map((m) => (m[1] ? m[1] + '-' : m[3] ? '-' + m[3] : m[2].replace(/^_/, ''))),
  );
  const roots = units.filter((x) => !x.includes('-'));
  if (!roots.length || units.length > 5) continue;
  forms[k] = roots;
  for (const r of roots) (families[r] ??= []).push(k);
  if (units.length < 2 || units.some((u) => u.length < 2) || opaque.has(k)) continue;
  const plain = units.join('').replaceAll('-', '');
  if (distance(plain, k) >= 3 || roots.some((r) => r.length >= 4 && !k.includes(r.slice(0, -1)))) continue;
  if (units.some((x) => x.includes('-') && !Object.hasOwn(af, x))) continue;
  // Skip opaque segmentations in which a modern base has an unrelated meaning.
  if (roots.length === 1 && roots[0] === k) continue;
  if (
    roots.some(
      (x) =>
        x.length < 3 &&
        ![
          'go',
          'up',
          'on',
          'in',
          'do',
          'by',
          'be',
          'to',
          'we',
          'no',
          'so',
          'it',
          'me',
          'us',
          'an',
          'of',
          'as',
          'at',
          'my',
          'or',
          'is',
        ].includes(x),
    )
  )
    continue;
  const compound = roots.length > 1;
  const parts = units.map((x) => {
    return [x, contextualMeaning(k, x, compound)];
  });
  if (parts.some((a) => !a[1] || /[(\[]|【/.test(a[1]))) continue;
  if (units.filter((u) => u.endsWith('-')).some((u) => !k.startsWith(u.slice(0, -1)) && units[0] === u)) continue;
  if (k.endsWith('ing') && units.at(-1) !== '-ing' && k.slice(0, -3) !== roots[0]) continue;
  if (
    ['a-', 'o-', 'im-', 'in-', 'ir-', 'il-'].includes(units[0]) &&
    units.length === 2 &&
    roots[0].length < 4 &&
    !Object.hasOwn(af, roots[0])
  )
    continue;
  if (
    /^(outline|understand|butterfly|breakfast|pineapple|blackmail|cupboard|forecast|carpet|corner|department|business|awful|headquarters|anyone|anything|everybody|together|birthday|rainbow|somebody|someone|butter|nothing|otherwise|already|newspaper|pine|nice|area|woman|notice|often|answer|welcome|realize|college|moment|school|sunshine|spokesman|department|handicap)$/.test(
      k,
    ) &&
    roots.length === 1
  )
    continue;
  guides[k] = parts;
}
// Accept explicit, unambiguous transparent Wiktionary affixes when no guide exists.
const wiki = data('wiki-plus.json');
Object.setPrototypeOf(wiki.examples, null);
const wikiParts = [];
for (const [k, u] of Object.entries(wiki.parts)) {
  if (guides[k] || !keyset.has(k) || opaque.has(k)) continue;
  const aff = u.find((x) => x.includes('-')),
    base = u.find((x) => !x.includes('-'));
  if (!base || !aff || !Object.hasOwn(af, aff) || base.length < 4 || !Object.hasOwn(D, base) || !sense(base)) continue;
  if (
    /^(a-|o-|i-|in-|con-|co-|ex-|en-|em-|an-|e-|de-|re-|un-|be-|-or|-er|-al|-ic|-t|-age|-ine|-en|-s|-y|-ous|-e|-ate|-ing)$/.test(
      aff,
    ) &&
    !['re-', 'un-', '-er', '-ing'].includes(aff)
  )
    continue;
  if (/[(\[]|【|…|①|人名|网络/.test(sense(base))) continue;
  const baseMeaning = contextualMeaning(k, base, false);
  if (!/[\u4e00-\u9fff]/.test(baseMeaning) || baseMeaning.length >= 9) continue;
  guides[k] = u.map((x) => [x, x === aff ? af[x] : baseMeaning]);
  wikiParts.push(k);
  if (!forms[k]) forms[k] = [base];
  (families[base] ??= []).push(k);
  if (!families[base].includes(base)) families[base].push(base);
}
const popular = Object.keys(D);
let rank = new Map(popular.map((k, i) => [k, (keyset.has(k) ? 0 : 20000) + i]));
for (const [r, entries] of Object.entries(families)) entries.sort((a, b) => rank.get(a) - rank.get(b));
for (const k of popular) {
  let list = new Set();
  for (let base of forms[k] || []) {
    if (
      base.length < 3 ||
      ['man', 'out', 'one', 'down', 'over', 'under', 'any', 'not', 'all', 'some', 'every', 'well', 'self'].includes(
        base,
      )
    )
      continue;
    const fam = families[base] || [];
    for (const w of fam)
      if (
        w !== k &&
        !/^[A-Z]/.test(D[w][0]) &&
        !/[^a-z]/.test(w) &&
        w.length > 2 &&
        (guides[k] || w.includes(base) || k.includes(w)) &&
        (w === base || guides[w] || w.includes(base))
      )
        list.add(w);
  }
  let a = [...list]
    .sort((a, b) => Number(!a.includes(k)) - Number(!b.includes(k)) || rank.get(a) - rank.get(b))
    .slice(0, 5);
  if (a.length) related[k] = a;
}
const contexts = fs.existsSync('context-plus.json') ? Object.assign(map(), data('context-plus.json')) : map();
const original = map();
for (let line of lines('word-notes.txt')) {
  let [k, units, tip, assoc, en, zh] = line.split('|');
  if (!Object.hasOwn(D, k) || !zh || !en || !tip) throw Error(line);
  notes[k] = tip;
  guides[k] = units.split('+').map((p) => p.split(':'));
  related[k] = [
    ...new Set(
      assoc
        .trim()
        .split(' ')
        .concat(related[k] || [])
        .filter((w) => w !== k && Object.hasOwn(D, w)),
    ),
  ].slice(0, 5);
  (original[k] ??= []).push([en, zh]);
}
// Written overrides take precedence over opaque historical segmentations.
// Reference forms can be outside the local dictionary. Only existing items are linked.
const corrected = new Set();
for (const line of lines('guide-edit.txt')) {
  const [k, raw, hint, assoc] = line.split('|');
  if (corrected.has(k) || !Object.hasOwn(D, k) || !raw || !hint || assoc == null || notes[k])
    throw Error('Invalid word guide ' + k);
  corrected.add(k);
  const units = raw.split('+').map((x) => x.split(':'));
  if (units.some((u) => u.length !== 2 || !u[0] || !u[1])) throw Error('Missing gloss ' + k);
  guides[k] = units;
  notes[k] = hint;
  const list = [
    ...new Set(
      assoc
        .trim()
        .split(' ')
        .filter((w) => w !== k && Object.hasOwn(D, w)),
    ),
  ].slice(0, 5);
  if (list.length) related[k] = list;
  else delete related[k];
}
const unrelated = [
  [/^elect(?:$|ed$|s$|ion|or|ive|ing|ab)/, /^(?:photo|hydro|thermo)?electr/],
  [/^discus$/, /^discuss/],
  [/^(?:stock|pawn)?broker/, /^broke(?:n|$)/],
  [/^embellish/, /bell(?!ish)/],
  [/^ballroom$/, /(?:^base|^foot|^basket|^snow|^soft|^volley|^hand)ball/],
  [/^lega(?:cy|te|tion)/, /^(?:boot|fore)?leg(?:g|s|less|$)/],
  [/^encyclop/, /^(?:im|ex|inex)ped/],
  [/^breakfast$/, /(?:fasten|fastness)/],
  [/^(?:mon|dia|pro|epi)logue$/, /(?:ology|ological|ologist)$/],
];
for (const [k, list] of Object.entries(related)) {
  const links = list.filter((w) => !unrelated.some(([a, b]) => (a.test(k) && b.test(w)) || (b.test(k) && a.test(w))));
  if (links.length) related[k] = links;
  else delete related[k];
}
for (const filename of ['extra-examples.txt', 'replacement-examples.txt']) {
  for (const line of lines(filename)) {
    let [keys, en, zh] = line.split('|');
    for (const k of keys.split(',')) {
      if (!Object.hasOwn(D, k) || !en || !zh || !/[。！？]$/.test(zh)) throw Error(line);
      (original[k] ??= []).push([en, zh]);
    }
  }
}
// Include the contrastive examples in the searchable library as well.
const pairTranslations = Object.fromEntries(
  lines('sense-zh.txt').map((l) => {
    const [key, ...tr] = l.split('|');
    return [key, tr];
  }),
);
for (const row of lines('phonetics.txt')) {
  const [k, , , tag, text] = row.split('|');
  if (!tag) continue;
  const zh = pairTranslations[k]?.shift();
  if (!zh || !text || !/[。！？]$/.test(zh)) throw Error('Missing translation for ' + row);
  (original[k] ??= []).push([text, zh]);
}
const specialist = map();
if (fs.existsSync('advanced-usage.txt')) {
  for (const line of lines('advanced-usage.txt')) {
    const [k, en, zh, ...rest] = line.split('|');
    if (
      !Object.hasOwn(D, k) ||
      !en ||
      !zh ||
      !/[。！？]$/.test(zh) ||
      rest.some((e) => !e || !/[.!?]$/.test(e)) ||
      specialist[k]
    )
      throw Error(line);
    specialist[k] = [[en, zh], ...rest.map((t) => [t, ''])];
  }
}
const convert = require('opencc-js').Converter({ from: 'tw', to: 'cn' });
const translations = Object.fromEntries(
  [...lines('translations.txt'), ...lines('deck-translations.txt')].map((l) => l.split('|')),
);
const banned = new Set([
  ...lines('excluded-sentences.txt'),
  '1534340',
  '13319754',
  '7785189',
  '12188727',
  '7129930',
  '12114610',
]);
const excludedContexts = new Set(lines('excluded-contexts.txt'));
const recordings = map(),
  newSamples = map();
let stats = {};
for (let [k, v] of Object.entries(D)) {
  if (banned.has(v[5]?.[2])) v[5] = null;
  const primary = v[5],
    additional = (usage.examples[k] || []).filter((e) => !banned.has(e[2]));
  if (primary && !primary[1] && translations[primary[2]]) primary[1] = translations[primary[2]];
  for (let e of additional)
    if (e[1]) e[1] = convert(e[1]);
    else if (translations[e[2]]) e[1] = translations[e[2]];
  const firstAudio = additional.find((e) => usage.recordings[e[2]]);
  const tmp = original[k] || [],
    all = [
      ...(primary ? [primary] : []),
      ...tmp,
      ...(specialist[k] || []),
      ...(firstAudio ? [firstAudio] : []),
      ...additional,
      ...(wiki.examples[k] || []),
    ].filter((e) => !excludedContexts.has(e[0]));
  const unique = Array.from(new Map(all.map((e) => [e[0].toLowerCase(), e])).values());
  if (unique.length < 3)
    for (const candidate of contexts[k] || []) {
      if (unique.length >= 3) break;
      if (!excludedContexts.has(candidate[0]) && !unique.some((e) => e[0].toLowerCase() === candidate[0].toLowerCase()))
        unique.push(candidate);
    }
  if (unique.length) {
    const firstPair = unique.findIndex((e) => !!e[1]);
    if (firstPair > 0) unique.unshift(...unique.splice(firstPair, 1));
    v[5] = unique[0];
  }
  if (unique.length > 1) newSamples[k] = unique.slice(1);
  for (let e of unique) if (e[2] && usage.recordings[e[2]]) recordings[e[2]] = usage.recordings[e[2]];
  if (keyset.has(k)) {
    let s = {
      words: 1,
      examples: unique.length,
      atLeastTwo: +(unique.length >= 2),
      atLeastThree: +(unique.length >= 3),
      atLeastOne: +(unique.length >= 1),
      withRecording: +unique.some((e) => !!recordings[e[2]]),
      withBilingual: +unique.some((e) => !!e[1]),
      hasGuide: +!!guides[k],
      hasParts: +(guides[k]?.length >= 2),
      hasFamily: +!!related[k]?.length,
      support: +(!!related[k]?.length || !!guides[k]),
    };
    for (const [key, val] of Object.entries(s)) stats[key] = (stats[key] || 0) + val;
  }
}
for (let k of Object.keys(guides)) if (!keyset.has(k) && !Object.hasOwn(notes, k) && !D[k]?.[3]) delete guides[k];
console.log(stats, 'recordings', Object.keys(recordings).length, 'hand-written cards', Object.keys(notes).length);
fs.writeFileSync('usage.json', JSON.stringify({ examples: newSamples, recordings }));
fs.writeFileSync(
  'morph.json',
  JSON.stringify({ guides, notes, related, wikiParts: wikiParts.filter((k) => !notes[k]) }),
);
// Non-destructive overlay: retain the original V1 dictionary and permit repeated builds.
const additions = Object.fromEntries(
  Object.entries(D)
    .filter(([k, v]) => JSON.stringify(v[5]) !== JSON.stringify(dataCache()[k][5]))
    .map(([k, v]) => [k, v[5]]),
);
function dataCache() {
  return (dataCache.c ??= data('lexicon.json').dict);
}
fs.writeFileSync('example-first.json', JSON.stringify(additions));
