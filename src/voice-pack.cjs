// Deterministic packs of the US/GB pronunciation tables for Windows only.
// All input files are pinned in the source archive. The app never downloads code.
const fs = require('node:fs'),
  zlib = require('node:zlib'),
  crypto = require('node:crypto');
const { makeLexicon, gapEntries, variantsFor } = require('./voice-lex.cjs');
const manifest = require('./natural/manifest.json');
const digest = (b) => crypto.createHash('sha256').update(b).digest('hex');
function checkAssets() {
  for (const [file, v] of Object.entries(manifest)) {
    const b = fs.readFileSync('natural/' + file);
    if (b.length !== v.bytes || digest(b) !== v.sha256) throw Error('Voice checksum mismatch ' + file);
  }
}
function packSpeech(dictionary) {
  checkAssets();
  const map = {},
    vocab = require('./natural/tokenizer.json').model.vocab;
  for (const accent of ['us', 'uk']) {
    const uk = accent === 'uk',
      dict = makeLexicon('natural', uk);
    gapEntries(dict, dictionary, uk);
    const variants = variantsFor(uk);
    const src =
      fs.readFileSync('voice-en.js', 'utf8') +
      '\n' +
      'const voiceTable=' +
      JSON.stringify({ dict, vocab, variants, uk }) +
      ';\n' +
      fs.readFileSync('voice-worker.js', 'utf8');
    new Function(src);
    const gz = zlib.gzipSync(Buffer.from(src), { level: 9 }),
      name = 'voice-' + accent;
    fs.writeFileSync(name + '.gz', gz);
    map[name] = digest(gz);
  }
  return map;
}
module.exports = { packSpeech, checkAssets };
