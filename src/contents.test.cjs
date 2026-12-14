// Test the payload that actually ships inside the HTML, including pronunciation
// overlays, source references and every study deck. Run after build.cjs.
const fs = require('node:fs'),
  zlib = require('node:zlib'),
  assert = require('node:assert/strict');
const file = process.argv[2] || 'index.html',
  html = fs.readFileSync(file, 'utf8');
const packed = html.match(/<script id="lex"[^>]*>([^<]*)<\/script>/);
assert.ok(packed, 'Missing corpus');
const { dict, books, morph, usage, world } = JSON.parse(zlib.gunzipSync(Buffer.from(packed[1], 'base64')));
const { usageParts } = require('./usage-focus.js');
const all = new Set(),
  audio = new Set(),
  sentences = new Set(),
  cn = new Set();
const info = {
  checks: 0,
  examples: 0,
  withAudio: 0,
  bilingual: 0,
  withGuide: 0,
  withFamily: 0,
  withEither: 0,
  missingUS: 0,
  missingUK: 0,
};
function check(ok, msg) {
  assert.ok(ok, msg);
  info.checks++;
}
for (const b of books) {
  check(new Set(b.words).size === b.words.length, 'Repeated key ' + b.id);
  for (const k of b.words) {
    check(Object.hasOwn(dict, k), b.id + ' missing ' + k);
    all.add(k);
  }
}
for (const k of all) {
  const [word, us, uk, zh, , first] = dict[k],
    examples = [first, ...(Object.hasOwn(usage.examples, k) ? usage.examples[k] : [])].filter(Boolean);
  check(word && zh && !zh.includes('的变形'), k + ' definition');
  check(us && uk && !/[\^;?@0-9_-]/.test(us + uk), k + ' phonetic transcription');
  if (!us) info.missingUS++;
  if (!uk) info.missingUK++;
  check(examples.length >= 3, k + ' lacks examples');
  check(first && first[1] && /[\u3400-\u9fff]/u.test(first[1]), k + ' needs a bilingual primary example');
  const uniq = new Set();
  let recorded = false,
    bilingual = false;
  for (const e of examples) {
    const [en, tr, sid, author] = e;
    check(usageParts(e, k, dict[k]).length > 1, k + ' is absent from ' + en);
    check(typeof en === 'string' && en.trim().length > 1 && typeof tr === 'string', k + ' invalid fields');
    const text = en.toLowerCase().replace(/\s+/g, ' ').trim();
    check(!uniq.has(text), k + ' repeated example: ' + text);
    uniq.add(text);
    sentences.add(text);
    info.examples++;
    if (sid) {
      check(/^\d+$/.test(sid), k + ' invalid Tatoeba ID');
      if (usage.recordings[sid]) {
        recorded = true;
        audio.add(sid);
      }
    }
    if (tr) {
      cn.add(text);
      bilingual = true;
    }
  }
  if (recorded) info.withAudio++;
  if (bilingual) info.bilingual++;
  const guide = Object.hasOwn(morph.guides, k) && morph.guides[k].length;
  const related = Object.hasOwn(morph.related, k) && morph.related[k].length;
  const visible = guide > 1 || !!related || Object.hasOwn(morph.notes, k) || Object.hasOwn(morph.origins, k);
  check(visible, k + ' no memory resource');
  if (guide) info.withGuide++;
  if (related) info.withFamily++;
  if (guide || related) info.withEither++;
  if (guide)
    for (const [segment, note] of morph.guides[k]) check(!!segment && typeof note === 'string', k + ' morpheme');
  if (related) for (const w of morph.related[k]) check(Object.hasOwn(dict, w) && w !== k, k + ' family ' + w);
}
const licensedVoices = Object.values(morph.voices).flat().filter(Boolean);
const credits = new Set(Object.keys(morph.ipaCredits));
const origins = Object.entries(morph.origins);
for (const [key, [en, names]] of origins) {
  check(
    all.has(key) &&
      typeof en === 'string' &&
      en.length >= 14 &&
      en.length <= 380 &&
      en.endsWith('.') &&
      !/[{}<>|]/.test(en) &&
      Array.isArray(names),
    'Bad origin ' + key,
  );
}
for (const key of credits) check(all.has(key) && [1, 2, 3].includes(morph.ipaCredits[key]), 'Bad IPA source ' + key);
for (const [key, descs] of Object.entries(morph.pronouns)) {
  check(
    descs.length >= 2 && descs.every((a) => a.length === 5 && a.every(Boolean) && /[。！？]$/.test(a[4])),
    'Missing heteronym ' + key,
  );
  if (morph.voices[key]) check(descs.length === morph.voices[key].length, 'Missing variant ' + key);
}
for (const a of licensedVoices) {
  check(
    a.artist &&
      a.source.startsWith('https://commons.wikimedia.org/wiki/File:') &&
      a.url.startsWith('https://upload.wikimedia.org/'),
    'Missing recording credit',
  );
  check(
    a.license === 'Public domain' ||
      (/^CC BY-SA [34]\.0$/.test(a.license) && a.licenseUrl.startsWith('https://creativecommons.org/licenses/by-sa/')),
    'Unexpected license',
  );
  if (a.src) {
    check(/^data:audio\/(ogg|wav);base64,/.test(a.src), 'Invalid local sound type');
    const decoded = Buffer.from(a.src.split(',')[1], 'base64');
    check(decoded.length > 800 && ['OggS', 'RIFF'].includes(decoded.slice(0, 4).toString()), 'Bad local sound');
  }
}
for (const [k, u, g] of [
  ['discussion', 'discuss', '讨论'],
  ['election', 'elect', '选举'],
  ['breakfast', 'fast', '禁食'],
  ['fasten', 'fast', '牢固'],
  ['withdraw', 'with-', '向后'],
  ['ballroom', 'ball', '舞会'],
  ['audible', 'aud', '听'],
  ['semiconductor', 'conductor', '导体'],
  ['volleyball', 'volley', '凌空击球'],
]) {
  check(
    morph.guides[k].some(([key, desc]) => key === u && desc.includes(g)),
    k + ' wrong sense',
  );
}
for (const [k, w] of [
  ['discus', 'discussion'],
  ['electric', 'elect'],
  ['electrical', 'election'],
  ['electricity', 'electorate'],
  ['broker', 'broke'],
  ['leg', 'legacy'],
]) {
  for (const [a, b] of [
    [k, w],
    [w, k],
  ])
    check(!morph.related[a]?.includes(b), k + ' misleading links');
}
for (const [k, u, g] of [
  ['grandson', 'son', '儿子'],
  ['suitcase', 'case', '箱'],
  ['butterfly', 'fly', '飞虫'],
  ['internal', 'intern', '内部'],
  ['inhale', 'in-', '向内'],
  ['informal', 'in-', '不'],
  ['impure', 'im-', '不'],
  ['imprison', 'im-', '进入'],
  ['trainer', 'train', '训练'],
  ['installation', 'install', '安装'],
  ['seventy', '-ty', '整十'],
]) {
  check(
    morph.guides[k].some(([token, s]) => token === u && s.includes(g)),
    k + ' wrong contextual morpheme',
  );
}
for (const k of ['monday', 'friday', 'wardrobe', 'burger', 'nightmare', 'ascent', 'chicken', 'teetotal'])
  check(!morph.guides[k] && morph.notes[k], k + ' should be learnt as a whole word');
info.memoryCards = Object.keys(morph.notes).length;
const properIPA = {
  about: ['əˈbaʊt', 'əˈbaʊt'],
  flight: ['flaɪt', 'flaɪt'],
  breakfast: ['ˈbrekfəst', 'ˈbrekfəst'],
  silent: ['ˈsaɪlənt', 'ˈsaɪlənt'],
  found: ['faʊnd', 'faʊnd'],
  action: ['ˈækʃən', 'ˈækʃən'],
  prime: ['praɪm', 'praɪm'],
  spread: ['spred', 'spred'],
  collect: ['kəˈlekt', 'kəˈlekt'],
  mountain: ['ˈmaʊntən', 'ˈmaʊntɪn'],
  windy: ['ˈwɪndi', 'ˈwɪndi'],
  strategic: ['strəˈtiːdʒɪk', 'strəˈtiːdʒɪk'],
  misunderstanding: ['ˌmɪsʌndɚˈstændɪŋ', 'ˌmɪsʌndəˈstændɪŋ'],
  vase: ['veɪs', 'vɑːz'],
  book: ['bʊk', 'bʊk'],
  food: ['fuːd', 'fuːd'],
  around: ['əˈraʊnd', 'əˈraʊnd'],
  work: ['wɝːk', 'wɜːk'],
  student: ['ˈstuːdənt', 'ˈstjuːdənt'],
  go: ['goʊ', 'gəʊ'],
  bus: ['bʌs', 'bʌs'],
};
for (const [k, transcriptions] of Object.entries(properIPA))
  check(
    transcriptions.every((s, i) => s === dict[k][i + 1]),
    'Wrong pronunciation ' + k,
  );
for (const k of all) {
  const [us, gb] = dict[k].slice(1, 3);
  for (const p of [us, gb]) {
    check(
      p && !/a(?![ɪʊ])|ʌɪ|ɑɪ|əə|eʊ|ɪː|ʊː|iː?ŋ|ˈ.*ˈ|ˈ[bcdfghjklmnpqrstvwxyzʃʒθðɡ]*ə(?!ʊ)/.test(p),
      'Unexpected display IPA for ' + k + ' ' + p,
    );
    if (/[aæeiɪəʌɑɔɜɚɝɒuʊo]ː?[bcdfghjklmnprstvwzθʃɡðʒŋ]+[aæeiɪəʌɑɔɜɚɝɒuʊo]/.test(p))
      check(p.includes('ˈ'), 'No stress for ' + k + ' ' + p);
  }
  check(!/əʊ|ɜ|ɒ/.test(us) && !/oʊ|ɚ|ɝ|[ɜɑ](?!ː)|ɔ(?![ːɪ])|r$/.test(gb), 'Accent mix for ' + k);
}
info.origins = origins.length;
info.withMemory = Array.from(all).filter((k) =>
  [morph.guides, morph.notes, morph.related, morph.origins].some((obj) => Object.hasOwn(obj, k)),
).length;
check(info.withMemory === all.size, 'All cards should have a memory resource');
info.heteronyms = Object.keys(morph.pronouns).length;
info.variantSounds = licensedVoices.length;
info.packedSounds = licensedVoices.filter((a) => !!a.src).length;
const { composable, earEligible } = Function(
  'rootDB',
  'prefs',
  'own',
  ['reading-voice.js', 'words.js', 'morph-practice.js', 'contrast.js']
    .map((f) => fs.readFileSync(f, 'utf8'))
    .join('\n') + '\nreturn {composable,earEligible}',
)(morph, () => ({ accent: 'us', audio: 'device' }), Object.hasOwn);
info.pieces = Array.from(all).filter(composable).length;
info.splitCards = Array.from(all).filter((k) => morph.guides[k]?.length >= 2).length;
info.pairedSamples = Object.keys(morph.pronouns).filter(earEligible).length;
check(info.pieces > 3400 && info.pairedSamples >= 70, 'Insufficient practice material');

check(info.packedSounds === 175 && info.variantSounds === 175, 'Verify all licensed pronunciation clips');
for (const [sid, [recording, by, license]] of Object.entries(usage.recordings)) {
  check(/^\d+$/.test(sid) && /^\d+$/.test(recording) && by && license, sid + ' recording metadata');
}
console.log(
  JSON.stringify({
    ...info,
    articles: world.articles.length,
    books: books.length,
    bookWords: all.size,
    dictionary: Object.keys(dict).length,
    distinctExamples: sentences.size,
    distinctBilingual: cn.size,
    distinctAudio: audio.size,
    recordingMetadata: Object.keys(usage.recordings).length,
  }),
);
