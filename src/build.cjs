const fs = require('fs'),
  zlib = require('zlib'),
  lucide = require('lucide');
const read = (f) => fs.readFileSync(f, 'utf8'),
  uri = (file, mime = 'image/webp') => 'data:' + mime + ';base64,' + fs.readFileSync(file).toString('base64');
let IMG = Object.fromEntries([...Array(75)].map((_, i) => [i, uri('asset' + i + '.webp')]));
IMG.logo = uri('logo.svg', 'image/svg+xml');
let css = ['style.css', 'views.css', 'session.css', 'responsive.css', 'upgrade.css', 'checkin.css','daily.css','studio-plus.css','course-library.css']
  .map(read)
  .join('\n')
  .replace('BANNER', uri('island.webp'))
  .replace('MOONLIT', uri('night.webp'));
for (let n of ['dm-sans', 'lora'])
  css =
    `@font-face{font-family:${n == 'dm-sans' ? 'DM' : 'Lora'};font-style:normal;font-weight:100 900;font-display:swap;src:url("${uri('node_modules/@fontsource-variable/' + n + '/files/' + n + '-latin-wght-normal.woff2', 'font/woff2')}") format("woff2")}\n` +
    css;
let files = [
  'engine.js',
  'articles.js',
  'sound.js',
  'natural.js',
  'pronunciation.js',
  'usage-focus.js',
  'course-phrases.js',
  'voice-en.js',
  'reading-voice.js',
  'context-practice.js',
  'context-forms.js',
  'words.js',
  'word-use.js',
  'sentence-pins.js',
  'families.js',
  'morph-practice.js',
  'contrast.js',
  'network.js',
  'news.js',
  'reader.js',
  'broadcast.js',
  'dictation.js',
  'reading-library.js',
  'discovery.js',
  'reading-phrases.js',
  'oral.js',
  'speech-match.js',
  'speech-check.js',
  'storage.js',
  'main.js',
  'ai-service.js',
  'creative.js',
  'coach.js',
  'word-miner.js',
  'search-transport.js',
  'reading-indexes.js',
  'web-reading.js',
  'checkin.js',
  'home.js',
  'views.js',
  'dialog.js',
  'session.js',
  'online.js',
  'listen.js',
  'album.js',
  'events.js',
];
let js = files.map(read).join('\n');
for (const signature of ['function seekEnglish(', 'function publicReadings(', 'function groundedReadings(', 'function aiMining(', 'function coachAction(']) {
  if (!js.includes(signature)) throw Error('Missing study feature: '+signature);
}
let ICONS = {};
for (let m of js.matchAll(/['"]([A-Z][A-Za-z0-9]*)['"]/g)) {
  let id = m[1],
    icon = lucide[id];
  if (Array.isArray(icon))
    ICONS[id] = icon
      .map(
        ([tag, atr]) =>
          '<' +
          tag +
          ' ' +
          Object.entries(atr)
            .map(([a, b]) => a + '="' + b + '"')
            .join(' ') +
          '/>',
      )
      .join('');
}
const radio = require('./broadcast-pack.cjs')();
const attribution = Object.entries(JSON.parse(read('sense-audio.json')))
  .flatMap(([k, rows]) =>
    rows.flatMap((r, i) => (r ? [`${k} (${i + 1}) · ${r.artist} · ${r.license} ${r.licenseUrl}\n${r.source}`] : [])),
  )
  .join('\n');
const notice =
  read('credits.txt') +
  '\n\n' + read('course-credits.txt') +
  '\n\nVOA Learning English · 原声节目\n' +
  radio.credit +
  '\n\n分义录音 · Wikimedia Commons\n' +
  attribution +
  '\n\n' +
  [
    'ec-license.txt',
    'ipalicense.txt',
    'cmulic.txt',
    'cmudictlic.txt',
    'morph-license.txt',
    'vosk-license.txt',
    'emscripten-license.txt',
    'natural/Apache-2.0.txt',
    'natural/ort-licenses.txt',
    'node_modules/lucide/LICENSE',
    'node_modules/@fontsource-variable/dm-sans/LICENSE',
    'node_modules/@fontsource-variable/lora/LICENSE',
    'LICENSE.txt',
  ]
    .map((f) => f + '\n' + read(f))
    .join('\n\n');
fs.writeFileSync('Notices.txt', notice);
const asr = require('./asr-pack.cjs')();
const assetDigest = (b) => require('node:crypto').createHash('sha256').update(b).digest('hex');
const parse = (f) => JSON.parse(read(f));
const library = parse('lexicon.json'),
  pronouns = Object.create(null);
const deckKeys = new Set(library.books.flatMap((b) => b.words));
for (const line of read('reading-terms.txt').split(/\r?\n/)) {
  if (!line || line.startsWith('#')) continue;
  const [label, us, gb, zh, lemma, en, cn] = line.split('|'),
    k = label.toLowerCase();
  if (!zh || !/^[a-z][a-z.' -]*$/.test(k)) throw Error('Invalid reading term ' + label);
  if (deckKeys.has(k)) continue;
  const prior = library.dict[k];
  if (prior && !us) continue;
  library.dict[k] = [
    label,
    us,
    gb || us,
    zh.replaceAll('\\n', '\n'),
    lemma ? '0:' + lemma : prior?.[4] || '',
    en ? [en, cn] : prior?.[5] || null,
    prior?.[6] || '',
    prior?.[7] || '',
  ];
}
for (const [k, ex] of Object.entries(parse('example-first.json'))) library.dict[k][5] = ex;
const ipaCredits = Object.create(null);
for (const [k, [us, uk]] of Object.entries(parse('wiki-plus.json').transcriptions)) {
  ipaCredits[k] = (us ? 1 : 0) + (uk ? 2 : 0);
  if (us) library.dict[k][1] = us;
  if (uk) library.dict[k][2] = uk;
}
for (const [k, [us, uk, credit]] of Object.entries(parse('ipa-plus.json'))) {
  if (!library.dict[k] || !us || !uk) throw Error('Missing IPA value ' + k);
  library.dict[k][1] = us;
  library.dict[k][2] = uk;
  if (credit) ipaCredits[k] = (ipaCredits[k] || 0) | credit;
}
for (const row of read('phonetics.txt').trim().split(/\r?\n/)) {
  if (row.startsWith('#') || !row) continue;
  const [k, us, uk, desc, line] = row.split('|');
  if (!Object.hasOwn(library.dict, k)) throw Error('unknown IPA key ' + k);
  delete ipaCredits[k];
  if (!pronouns[k]) {
    library.dict[k][1] = us;
    library.dict[k][2] = uk;
  }
  if (desc) (pronouns[k] ??= []).push([us, uk, desc, line]);
}
const checkedIPA = new Set();
for (const entry of read('ipa-checked.txt').split(/\r?\n/)) {
  if (!entry || entry.startsWith('#')) continue;
  const [k, us, gb, extra] = entry.split('|');
  if (!Object.hasOwn(library.dict, k) || !us || !gb || extra !== undefined || checkedIPA.has(k) || pronouns[k])
    throw Error('Invalid display IPA entry ' + k);
  checkedIPA.add(k);
  library.dict[k][1] = us;
  library.dict[k][2] = gb;
}
const zhRows = read('sense-zh.txt')
  .split(/\r?\n/)
  .filter((s) => s && !s.startsWith('#'));
for (const line of zhRows) {
  const [k, ...translations] = line.split('|');
  if (!pronouns[k] || translations.length !== pronouns[k].length) throw Error('Sense sentence length ' + k);
  pronouns[k].forEach((row, i) => row.push(translations[i]));
}
if (Object.values(pronouns).some((a) => a.some((r) => r.length !== 5 || !r[4])))
  throw Error('Incomplete sense examples');
const voices = parse('sense-audio.json'),
  recorded = parse('sense-recordings.json');
for (const [k, entries] of Object.entries(voices)) {
  if (!pronouns[k] || pronouns[k].length !== entries.length) throw Error('Unexpected pronunciation index ' + k);
  for (let a of entries) {
    if (!a) continue;
    const data = recorded[a.url];
    if (!data) throw Error('Missing licensed original audio ' + k);
    if (!['audio/wav', 'audio/ogg'].includes(data.mime) || !a.artist || !a.license || !a.source)
      throw Error('Invalid recording metadata ' + k);
    const bytes = Buffer.from(data.data, 'base64');
    if (require('node:crypto').createHash('sha256').update(bytes).digest('hex') !== data.sha256)
      throw Error('Failed audio checksum ' + k);
    a.src = 'data:' + data.mime + ';base64,' + data.data;
  }
}
if (Object.keys(recorded).length !== 175) throw Error('Unexpected recording count');
const usageNotes = Object.create(null);
for (const line of read('usage-notes.txt').trim().split(/\r?\n/)) {
  if (line.startsWith('#') || !line.trim()) continue;
  const [key, en, zh, more] = line.split('|');
  if (Object.hasOwn(usageNotes,key)|| !Object.hasOwn(library.dict,key)||!en||!zh||more) throw Error('Invalid usage guide '+key);
  usageNotes[key]=[en,zh];
}
const correctedMeanings = {
  whomever:'pron. 无论谁（作宾语）',swansong:'n. 告别演出，最后的作品，绝唱',unbeknownst:'adv. 在不知情的情况下',permed:'adj. 烫成卷发的',snickering:'v. 窃笑，暗笑',cawing:'v. 鸦叫，发出哇哇声',approaching:'adj. 临近的，即将到来的\nv. 接近，靠近'
};
for(const [key,def] of Object.entries(correctedMeanings))if(library.dict[key])library.dict[key][3]=def;
const glossaryFixes = {
  urgh: 'int. 呃，表示反感',helens:'n. 海伦',gazzer:'abbr. 报刊，地名辞典',cambs:'abbr. 剑桥郡',callused:'adj. 长茧的',deadbolt:'n. 门闩',sqn:'abbr. 中队',paceman:'n. 快速投球手',adml:'abbr. 海军上将',handbasket:'n. 手提篮',sunchoke:'n. 菊芋',thomistic:'adj. 托马斯主义的',mineworkers:'n. 矿工',cooty:'n. 虱子',worcs:'abbr. 伍斯特郡',preemptory:'adj. 先发制人的',sidelock:'n. 鬓发'
};
for(const [key,def] of Object.entries(glossaryFixes)) if(library.dict[key] && !/[\u3400-\u9fff]/.test(library.dict[key][3]))library.dict[key][3]=def;
const memory = parse('morph.json');
const bookTerms = new Set(library.books.flatMap((b) => b.words));
for (const line of read('memory-plus.txt')
  .split(/\r?\n/)
  .filter((x) => x && !x.startsWith('#'))) {
  const [k, note, units, rel, extra] = line.split('|');
  if (!bookTerms.has(k) || !note || Object.hasOwn(memory.notes, k) || note.length > 148 || extra !== undefined)
    throw Error('Invalid memory cue: ' + k);
  memory.notes[k] = note;
  if (units) {
    const split = units.split('+').map((x) => x.split(':'));
    if (
      Object.hasOwn(memory.guides, k) ||
      split.length < 2 ||
      split.some((row) => row.length !== 2 || !row[0] || !row[1])
    )
      throw Error('Invalid morphemes: ' + k);
    memory.guides[k] = split;
  }
  if (rel) {
    const words = rel.split(' ');
    if (Object.hasOwn(memory.related, k) || words.some((w) => w === k || !Object.hasOwn(library.dict, w)))
      throw Error('Invalid family: ' + k);
    memory.related[k] = words;
  }
}
require('./morph-review.cjs')(memory, library.dict, bookTerms);
const usage = parse('usage.json');
const courses = parse('course-data.json');
require('./course-library.cjs')(library, memory, usage, courses);
for (const line of read('course-usage.txt').trim().split(/\r?\n/)) {
  const [k,en,zh,more]=line.split('|');
  if(!en||!zh||more||!Object.hasOwn(library.dict,k)||Object.hasOwn(usageNotes,k))throw Error('Invalid course usage '+k);
  usageNotes[k]=[en,zh];
}
const packed = JSON.stringify({
  ...library,
  usage,
  morph: { ...memory, usageNotes, synonymGlosses:parse('synonym-glosses.json'), collocations:parse('collocations.json'),contexts:parse('usage-context.json'), origins: { ...parse('origins.json'), ...courses.origins }, pronouns, voices, ipaCredits },
  world: { ...parse('articles.json'), broadcast: radio.episodes },
});
const gz = zlib.gzipSync(Buffer.from(packed), { level: 9 }).toString('base64');
const asrMetadata = JSON.stringify({
  model: asr.expected,
  worker: assetDigest(asr.worker),
  ...require('./voice-pack.cjs').packSpeech(library.dict),
});
const bundle =
  "(()=>{'use strict';\nconst IMG=" +
  JSON.stringify(IMG) +
  ',ICONS=' +
  JSON.stringify(ICONS) +
  ',SPEECH_ASSETS=' +
  asrMetadata +
  ',NOTICES=' +
  JSON.stringify(notice) +
  ';\n' +
  js +
  '\nboot().catch(e=>{console.error(e);root.innerHTML=\'<div class="loading"><h2>词库未能加载</h2><p>请使用新版浏览器或桌面版打开。</p></div>\';warn(e.message)})})();';
new Function(bundle);
let html = `<!DOCTYPE html>
<html lang="zh-CN" data-type="software"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="page-type" content="software"><meta name="site-kind" content="software">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; worker-src blob:; font-src data:; img-src data:; connect-src blob: data: https:; media-src blob: data: https://upload.wikimedia.org https://ssl.gstatic.com https://dict.youdao.com https://www.oxfordlearnersdictionaries.com https://audio.tatoeba.org https://translate.googleapis.com; base-uri 'none'; form-action 'none'">
<meta name="theme-color" content="#008675"><meta name="description" content="词屿英语学习，按记忆情况安排每日复习，支持多本词书、听音、拼写与阅读摘词。">
<link rel="icon" href="${IMG.logo}"><title>词屿 · 英语单词</title>
<style>${css}</style></head><body>
<a href="#main" class="skip">跳到主要内容</a>
<div id="warning" hidden role="alert"></div>
<div id="app"><div class="loading"><img src="${IMG[4]}" alt=""><span>正在打开词书…</span></div></div>
<dialog id="pop" aria-labelledby="dlgtitle"><div id="inside"></div></dialog><div id="toast" role="status" aria-live="polite"></div>
<script id="lex" type="application/octet-stream">${gz}</script>
<script>${bundle.replace(/<\/script/gi, '<\\/script')}</script>
</body></html>`;
// The Windows build serves the two assets privately over WebView's virtual
// origin. Portable web builds carry both in inert script blocks.
// Desktop custom AI requests go through the restricted native bridge.
fs.writeFileSync('desktop.html', html.replace('connect-src blob: data: https:;', 'connect-src blob: data: https://ciyu.local https://api.dictionaryapi.dev https://commons.wikimedia.org https://upload.wikimedia.org https://simple.wikipedia.org https://en.wikipedia.org https://zh.wikipedia.org https://translate.googleapis.com https://en.wiktionary.org https://en.wikinews.org https://api.openalex.org https://techcrunch.com https://www.sportico.com https://www.nasa.gov https://www.popsci.com https://kffhealthnews.org https://www.historyhit.com https://www.the74million.org https://www.thisiscolossal.com;'));
fs.writeFileSync('speech-worker.gz', asr.worker);
const speechTag = (name, bytes) =>
  `<script type="application/octet-stream" id="speech-${name}">${bytes.toString('base64')}</script>`;
const radioTags = radio.sounds.map(({ name, bytes }) => speechTag(name, bytes)).join('');
html = html.replace(
  '</body>',
  () => radioTags + speechTag('worker', asr.worker) + speechTag('model', asr.model) + '</body>',
);
fs.writeFileSync('index.html', html);
console.log('HTML', Buffer.byteLength(html), 'icons', Object.keys(ICONS).length);
