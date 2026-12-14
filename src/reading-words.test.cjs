// Test actual word resolution across article extracts packaged for reading.
const fs = require('node:fs'),
  zlib = require('node:zlib'),
  assert = require('node:assert/strict');
const text = (f) => fs.readFileSync(f, 'utf8');
const html = text(process.argv[2] || 'index.html');
const raw = html.match(/<script id="lex"[^>]*>([^<]*)<\/script>/)[1];
const { dict, books, world } = JSON.parse(zlib.gunzipSync(Buffer.from(raw, 'base64')));
Object.setPrototypeOf(dict, null);
let forms = Object.create(null),
  idx = Object.create(null);
for (const [k, r] of Object.entries(dict))
  for (let s of r[4].split('/')) if (/^[pi3dsrt]:[a-z]+$/i.test(s)) forms[s.slice(2)] ??= k;
for (let b of books) for (let k of b.words) idx[k] = true;
const reader = text('reader.js');
const { wordLookup, contextLemma, sentenceTerms } = Function(
  'formsIndex',
  'bookIndex',
  'data',
  'known',
  'resolveWord',
  'module',
  [
    text('engine.js'),
    text('articles.js'),
    text('voice-en.js'),
    reader,
    text('context-forms.js'),
    'return {wordLookup,contextLemma,sentenceTerms}',
  ].join('\n'),
)(
  forms,
  idx,
  (k) => dict[k],
  (k) => !!dict[k],
  (k) => (forms[k] && (!dict[k] || !idx[k]) ? forms[k] : dict[k] ? k : forms[k]),
);
const { engTokens } = require('./articles.js');
const { sentenceChunks } = require('./articles.js');
const texts = world.articles
  .concat(world.broadcast || [])
  .flatMap((a) => a.text.split('\n').flatMap((t) => (a.radio ? [t] : sentenceChunks(t))));
const all = texts.flatMap(engTokens);
const counts = Object.create(null);
for (let w of all) {
  w = w.toLowerCase().replaceAll('’', "'");
  counts[w] = (counts[w] || 0) + 1;
}
let terms = Object.entries(counts).sort((a, b) => b[1] - a[1]);
const rows = terms.map(([w, n]) => [w, n, wordLookup(w)]);
const misses = rows.filter(([w, n, k]) => !dict[k]);
const coverage = (1 - misses.reduce((s, [w, n]) => s + n, 0) / all.length) * 100;
console.log(
  JSON.stringify({
    tokens: all.length,
    distinct: rows.length,
    unknown: misses.length,
    recognizedPercent: +coverage.toFixed(2),
  }),
);
if (process.argv.includes('--audit')) fs.writeFileSync('qa-coverage.json', JSON.stringify({ misses, rows }));
assert(coverage >= 97);
for (const [word, base] of Object.entries({
  "it's": "it's",
  "they've": "they've",
  'aren’t': "aren't",
  leaves: 'leaf',
  supernovae: 'supernova',
  café: 'cafe',
  children: 'child',
  'U.S.': 'u.s.',
  US: 'u.s.',
  news: 'news',
  computers: 'computer',
  libraries: 'library',
  mice: 'mouse',
  women: 'woman',
  older: 'old',
  physics: 'physics',
})) {
  assert.equal(wordLookup(word), base);
  assert(dict[base], base + ' missing');
}
assert.deepEqual(engTokens('I’ve been to a café in the U.S.'), [
  'I’ve',
  'been',
  'to',
  'a',
  'café',
  'in',
  'the',
  'U.S.',
]);

const samples = [
  ['She lives near the sea.', 'lives', 'live'],
  ['They changed their lives.', 'lives', 'life'],
  ['This ship leaves at noon.', 'leaves', 'leave'],
  ['The leaves turn yellow.', 'leaves', 'leaf'],
  ['The boy saw a star.', 'saw', 'see'],
  ['This is a circular saw.', 'saw', 'saw'],
  ['A rose is a flower.', 'rose', 'rose'],
  ['The sun rose above the horizon.', 'rose', 'rise'],
  ['The temperature rose quickly.', 'rose', 'rise'],
  ['The compass rose is a diagram.', 'rose', 'rose'],
  ['He turned left at the corner.', 'left', 'left'],
  ['Use your left hand.', 'left', 'left'],
  ['I left the city in October.', 'left', 'leave'],
  ['They left a note.', 'left', 'leave'],
  ['They found a new planet.', 'found', 'find'],
  ['We plan to found a school.', 'found', 'found'],
  ['The author was born in London.', 'born', 'born'],
  ['They lay eggs.', 'lay', 'lay'],
  ['He lay on the sofa.', 'lay', 'lie'],
  ['The wind fell during the night.', 'fell', 'fall'],
  ['He felt better.', 'felt', 'feel'],
  ['We bought a felt hat.', 'felt', 'felt'],
  ['Every human being needs water.', 'being', 'being'],
  ['This is being repaired.', 'being', 'be'],
  ['The information does not change.', 'does', 'do'],
  ['This means a lot to me.', 'means', 'mean'],
  ['Choose a means of transport.', 'means', 'means'],
  ['I used a map.', 'used', 'use'],
  ['She bought a used car.', 'used', 'used'],
  ['She said yes.', 'said', 'say'],
  ['Her friend wore a yellow hat.', 'wore', 'wear'],
  ['I thought of a way.', 'thought', 'think'],
  ['That is an interesting thought.', 'thought', 'thought'],
  ['We’ve already done it.', 'done', 'do'],
];
for (const [line, surface, expected] of samples) {
  const words = engTokens(line),
    pos = words.indexOf(surface);
  assert.ok(pos >= 0);
  assert.equal(sentenceTerms(line)[pos], expected, line);
}
let counted = 0,
  matched = 0;
const dual = [];
for (const line of texts) {
  const tokens = engTokens(line),
    lemmas = sentenceTerms(line);
  assert.equal(lemmas.length, tokens.length);
  for (const [i, lemma] of lemmas.entries()) {
    counted++;
    if (Object.hasOwn(dict, lemma)) matched++;
    if (tokens[i].toLowerCase() === 'lives') {
      const noun = /\b(?:short|human|their) lives\b/i.test(line);
      assert.equal(lemma, noun ? 'life' : 'live', line);
      dual.push(lemma);
    }
  }
}
assert.equal(counted, all.length);
assert.ok(matched / counted >= 0.98);
assert.ok(dual.includes('live') && dual.includes('life'));
console.log('Context', {
  samples: samples.length,
  counted,
  matched,
  coverage: +((100 * matched) / counted).toFixed(3),
  lives: dual.length,
});
