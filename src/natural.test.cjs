// Verify the shipped pronunciation worker, not just the preprocessing scripts.
// Run after node build.cjs. These checks test the input phonemes, not the
// acoustic quality of the generated voice.
const fs = require('node:fs'),
  zlib = require('node:zlib'),
  vm = require('node:vm'),
  crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { sentenceChunks } = require('./articles.js');
const { checkAssets } = require('./voice-pack.cjs');
const { englishReader } = require('./voice-en.js');
const { makeLexicon, variantsFor, gapEntries } = require('./voice-lex.cjs');
checkAssets();
const html = fs.readFileSync('desktop.html', 'utf8');
const corp = JSON.parse(
  zlib.gunzipSync(Buffer.from(html.match(/<script id="lex"[^>]*>([^<]*)<\/script>/)[1], 'base64')),
);
const { books, dict, usage, world, morph } = corp;
const terms = new Set(books.flatMap((b) => b.words));
const examples = new Set(
  Array.from(terms).flatMap((k) =>
    [dict[k][5], ...(Object.hasOwn(usage.examples, k) ? usage.examples[k] : [])].filter(Boolean).map((r) => r[0]),
  ),
);
const lines = world.articles.flatMap((a) => a.text.split(/\n/).flatMap(sentenceChunks));
const vocab = require('./natural/tokenizer.json').model.vocab;
const voices = { us: ['af_heart', 'am_michael'], uk: ['bf_emma', 'bm_george'] };
for (const names of Object.values(voices))
  for (const n of names) {
    const v = fs.readFileSync('natural/' + n + '.bin');
    assert.equal(v.length, 510 * 256 * 4);
    for (let i = 0; i < v.length; i += 4) assert.ok(Number.isFinite(v.readFloatLE(i)));
  }
for (const [accent, uk] of [
  ['us', false],
  ['uk', true],
]) {
  const code = fs.readFileSync('voice-' + accent + '.gz'),
    digest = crypto.createHash('sha256').update(code).digest('hex');
  assert.ok(html.includes('"voice-' + accent + '":"' + digest + '"'));
  const words = makeLexicon('natural', uk);
  gapEntries(words, dict, uk);
  const manual = variantsFor(uk),
    en = englishReader(words, uk, manual);
  let sent,
    id = 0;
  const worker = { postMessage: (x) => (sent = x) };
  vm.runInNewContext(zlib.gunzipSync(code).toString('utf8'), {
    self: worker,
    btoa: (s) => Buffer.from(s, 'latin1').toString('base64'),
  });
  function encode(text, hint) {
    worker.onmessage({ data: { id: ++id, text, hint } });
    assert.equal(sent.id, id);
    return Buffer.from(sent.encoded, 'base64');
  }
  function verify(text, hint) {
    const pr = en.prepare(text, hint),
      got = encode(text, hint);
    if (pr.error) {
      assert.equal(got.length, 0);
      return false;
    }
    const expected = Array.from(pr.phones, (c) => vocab[c]);
    if (!expected.every((num) => num > 0 && num <= 177)) {
      assert.equal(got.length, 0);
      return false;
    }
    assert.ok(Buffer.from(expected).equals(got), text);
    return true;
  }
  const stats = {
    accent,
    terms: 0,
    display: 0,
    senses: 0,
    examples: 0,
    lines: 0,
    exampleTotal: examples.size,
    lineTotal: lines.length,
    exceptions: [],
  };
  for (const k of terms) {
    assert.ok(verify(k), k);
    stats.terms++;
    if (verify(dict[k][0])) stats.display++;
    else stats.exceptions.push(k);
  }
  for (const [k, pron] of Object.entries(morph.pronouns)) {
    for (const [i, [us, gb, label, text, cn]] of pron.entries()) {
      const hint = { key: k, sense: i },
        pair = en.prepare(text, hint);
      assert.ok(cn && cn.length >= 3 && text && label && us && gb);
      assert.ok(verify(text, hint), text);
      assert.ok(pair.phones.includes(manual[k][i]), text);
      assert.equal(en.prepare(text).phones, pair.phones, 'Default context ' + k + ' ' + text);
      assert.ok(verify(k, hint), k);
      assert.equal(en.prepare(k, hint).phones, manual[k][i] + '.');
      stats.senses++;
    }
  }
  for (const text of examples) if (verify(text)) stats.examples++;
  for (const text of lines) if (verify(text)) stats.lines++;
  for (const [text, expected] of [
    ['That was a new record.', manual.record[0]],
    ['I will record a song.', manual.record[1]],
    ['She read the note.', manual.read[1]],
    ['Please read it again.', manual.read[0]],
    ['They have read the story.', manual.read[1]],
    ['We live in Boston.', manual.live[0]],
    ['Are you watching the game live?', manual.live[1]],
    ['We have heard or read about it.', manual.read[1]],
    ['The live concert starts now.', manual.live[1]],
    ['She lives nearby.', 'lˈɪvz'],
    ['Their lives changed.', 'lˈIvz'],
    ['I used to work here.', uk ? 'jˈuːst' : 'jˈust'],
    ['It is used to measure distance.', uk ? 'jˈuːzd' : 'jˈuzd'],
    ['We close at five.', manual.close[0]],
    ['We are close.', manual.close[1]],
    ['He plays bass guitar.', manual.bass[0]],
    ['I caught a bass.', manual.bass[1]],
    ['Tears filled her eyes.', uk ? 'tˈɪəz' : 'tˈɪɹz'],
    ['The clock winds up.', uk ? 'wˈIndz' : 'wˈIndz'],
    ['Ms. White is here.', 'mˈɪz'],
  ]) {
    const r = en.prepare(text);
    assert.ok(!r.error && r.phones.includes(expected), text + ' -> ' + r.phones + ' / ' + expected);
  }
  for (const [text, expected] of [
    ['The time is 7:30 a.m.', 'seven thirty AM'],
    ['He left at 8 p.m.', 'eight PM'],
    ['2026-12-14', 'December fourteenth, twenty twenty six'],
    ['5.6 km', 'five point six kilometres'],
    ['The price is $4.75.', 'four dollars and seventy five cents'],
    ['21st', 'twenty first'],
    ['Dr. White', 'Doctor White'],
    ['15%', 'fifteen percent'],
    ['3 kg', 'three kilograms'],
    ['4 km²', 'four square kilometres'],
    ['20 °C', 'twenty degrees Celsius'],
  ])
    assert.ok(en.expand(text).includes(expected), text + ' -> ' + en.expand(text));
  for (const text of [
    '',
    '☃',
    '未识别',
    '<script>',
    'https://no.example',
    'a@b.c',
    'x'.repeat(1900),
    'hello '.repeat(126),
    'Xxxxzzzzz unknown.',
  ]) {
    assert.equal(encode(text).length, 0);
  }
  console.log(JSON.stringify(stats));
  assert.ok(stats.senses >= 181);
  assert.ok(stats.examples / stats.exampleTotal > 0.98);
  assert.ok(stats.lines / stats.lineTotal > 0.85);
}
