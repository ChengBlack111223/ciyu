// Validate both bundles and the audio assignments. Run after building.
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  zlib = require('node:zlib'),
  crypto = require('node:crypto');
const read = (f) => fs.readFileSync(f, 'utf8');
const { engTokens } = require('./articles.js');
const { englishReader } = require('./voice-en.js');
const { episodes, sounds } = require('./broadcast-pack.cjs')();
let website = read('index.html'),
  win = read('desktop.html');
const extract = (src) => src.match(/<script id="lex"[^>]*>([^<]*)<\/script>/)[1];
const packed = extract(website);
assert.ok(packed === extract(win), 'different desktop and web corpora');
const { morph, world } = JSON.parse(zlib.gunzipSync(Buffer.from(packed, 'base64')));
assert.deepEqual(world.broadcast, episodes);
assert.equal(episodes.length, 40);
let total = 0,
  seconds = 0;
for (const [i, a] of episodes.entries()) {
  const { name, bytes } = sounds[i];
  const start = '<script type="application/octet-stream" id="speech-' + name + '">';
  let pos = website.indexOf(start);
  assert.ok(pos > 0);
  assert.equal(website.indexOf(start, pos + 1), -1);
  const audio = Buffer.from(website.slice(pos + start.length, website.indexOf('</script>', pos)), 'base64');
  assert.equal(crypto.createHash('sha256').update(audio).digest('hex'), a.radio.sha256, a.title);
  assert.ok(bytes.equals(audio));
  assert.ok(!win.includes(start));
  total += a.radio.times.length;
  seconds += a.radio.duration / 1000;
}
const { dictionarySense, senseAllowed } = Function(
  'rootDB',
  'own',
  read('reading-voice.js') + '\nreturn {dictionarySense,senseAllowed}',
)(morph, Object.hasOwn);
let direct = 0,
  stream = 0,
  cached = 0,
  roles = 0;
const records = JSON.parse(read('sense-recordings.json'));
for (const [k, rows] of Object.entries(morph.pronouns)) {
  for (const [j, row] of rows.entries()) {
    const clip = morph.voices[k]?.[j];
    roles++;
    assert.ok(senseAllowed(k, j), k + ' missing variant ' + j);
    assert.ok(row.length === 5 && row.every((s) => s.length > 0));
    if (!clip) {
      for (const accent of ['us', 'uk']) {
        const r = dictionarySense(k, j, accent);
        assert.equal(new URL(r.url).hostname, 'www.oxfordlearnersdictionaries.com');
        assert.ok(r.url.endsWith('.mp3') && r.online);
        assert.ok(r.source.includes('/definition/english/' + k + '_'));
      }
      stream++;
    } else {
      direct++;
      assert.equal(new URL(clip.url).hostname, 'upload.wikimedia.org');
      assert.ok(clip.license && clip.artist && clip.source);
      const original = records[clip.url];
      assert.ok(original, 'Missing cached recording ' + k);
      const base64 = clip.src.slice(clip.src.indexOf(',') + 1);
      assert.ok(clip.src.startsWith('data:' + original.mime + ';base64,'));
      assert.equal(crypto.createHash('sha256').update(Buffer.from(base64, 'base64')).digest('hex'), original.sha256);
      cached++;
    }
  }
}
assert.equal(new Set(episodes.map((a) => a.art)).size, episodes.length);
for (const a of episodes) assert.ok(fs.existsSync('asset' + a.art + '.webp'));
assert.equal(roles, 181);
assert.equal(stream, 6);
assert.equal(cached, Object.keys(records).length);
assert.equal(cached, 175);
const { whichSense } = englishReader({});
let words = 0,
  checked = 0;
for (const a of episodes)
  for (const [ix, line] of a.text.split('\n').entries()) {
    const tokens = engTokens(line);
    words += tokens.length;
    for (const [i, w] of tokens.entries()) {
      const k = w.toLowerCase();
      if (!Object.hasOwn(morph.pronouns, k)) continue;
      // Audited against these exact extracts. Overrides are keyed to episode IDs.
      const exp =
        k === 'live'
          ? a.id === 'voa-7534132' && [3, 4].includes(ix)
            ? 1
            : 0
          : (k === 'read' && a.id === 'voa-7805936') ||
              (k === 'use' && tokens[i + 1] === 'of') ||
              ['close', 'increase', 'contract'].includes(k)
            ? 1
            : 0;
      const index = whichSense(k, tokens, i);
      assert.equal(index, exp, a.id + ' line ' + ix + ': ' + k + ' in ' + line);
      assert.ok(senseAllowed(k, index));
      checked++;
    }
  }
console.log({
  programs: episodes.length,
  seconds: +seconds.toFixed(1),
  total,
  words,
  checked,
  roles,
  direct,
  stream,
  cached,
});
