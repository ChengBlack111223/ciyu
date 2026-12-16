// Validate the data exactly as shipped, including wordbook additions.
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  zlib = require('node:zlib');
const read = (f) => fs.readFileSync(f, 'utf8');
function payload() {
  const found = read(process.argv[2] || 'index.html').match(/<script id="lex"[^>]*>([^<]*)<\/script>/);
  return JSON.parse(zlib.gunzipSync(Buffer.from(found[1], 'base64')));
}
const { dict, books, morph, usage } = payload();
const api = Function(
  'DB',
  'rootDB',
  'usageExamples',
  'usageRecordings',
  'module',
  [
    `for(let table of [DB,usageExamples,...Object.values(rootDB)])if(!Array.isArray(table))Object.setPrototypeOf(table,null);
   const st={extra:Object.create(null)};
   const data=k=>DB[k], W=k=>data(k)?.[0]||k, mean=k=>data(k)?.[3]||'';
   const brief=k=>mean(k).replace(/\\n/g,'；').split('；').slice(0,2).join('；').slice(0,70);
   const linkedRecording=ex=>ex?.[2]&&Object.hasOwn(usageRecordings,ex[2]);`,
    read('usage-focus.js'),
    read('word-use.js'),
    'return {wordUsage,relatedGloss};',
  ].join('\n'),
)(dict, morph, usage.examples, usage.recordings);
const terms = new Set(books.flatMap((b) => b.words)),
  family = new Set(Object.values(morph.related).flat());
const totals = {},
  core = {},
  missing = [],
  familyMissing = [],
  generic = [];
for (const k of Object.keys(dict)) {
  const u = api.wordUsage(k);
  totals[u.kind] = (totals[u.kind] || 0) + 1;
  if (terms.has(k)) core[u.kind] = (core[u.kind] || 0) + 1;
  if (!u.en || !u.zh || !u.kind || !/[\u3400-\u9fff]/.test(u.zh)) missing.push(k);
  if (u.kind === '释义问法' && terms.has(k)) generic.push(k);
}
for (const k of family) if (!/[\u3400-\u9fff]/.test(api.relatedGloss(k))) familyMissing.push(k);
console.log({
  entries: Object.keys(dict).length,
  core: terms.size,
  related: family.size,
  totals,
  books: core,
  missing: missing.slice(0, 24),
  familyMissing: familyMissing.slice(0, 24),
  generic: generic.slice(0, 24),
});
assert.deepEqual(missing, []);
assert.deepEqual(familyMissing, []);
assert.deepEqual(generic, []);
assert.match(api.wordUsage('approach').en, /approach to/);
assert.match(api.wordUsage('suggest').en, /suggest taking/);
assert.match(api.wordUsage('adapt').en, /adapt to living/);
assert.ok(core['词组'] > 5000);
assert.ok(Object.keys(morph.usageNotes).length >= 500);
for (const b of books) {
  for (const k of b.words.slice(0, 20)) assert.equal(api.wordUsage(k).kind, '用法', b.id + ' / ' + k);
}
assert.match(api.wordUsage('evidence').zh, /a piece of evidence/);
assert.match(api.wordUsage('collaborate').en, /collaborate with .* on/);
assert.match(api.wordUsage('abort').en, /download/);
assert.ok(Object.keys(morph.contexts).length > 10000);
assert.ok(Object.keys(morph.synonymGlosses).length > 70000);
assert.equal(morph.synonymGlosses.ait, '河中的小岛');
for (const gloss of Object.values(morph.synonymGlosses)) assert.match(gloss, /[\u3400-\u9fff]/);
