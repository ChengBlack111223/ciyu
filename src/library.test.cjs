// Verify the shipped corpus and run the actual selection logic against simulated dates.
const assert = require('node:assert/strict'),
  fs = require('node:fs');
const read = (f) => fs.readFileSync(f, 'utf8'),
  json = (f) => JSON.parse(read(f));
const packed = read('index.html').match(/<script id="lex"[^>]*>([^<]*)<\/script>/);
assert.ok(packed, 'Build the study library before testing recommendations');
const { books, dict } = JSON.parse(require('node:zlib').gunzipSync(Buffer.from(packed[1], 'base64'))),
  world = json('articles.json');
world.broadcast = require('./broadcast-pack.cjs')().episodes;
const book = (id) => books.find((b) => b.id === id),
  uniq = (a) => [...new Set(a)];
const forms = Object.create(null),
  st = { reads: Object.create(null) };
for (const [k, v] of Object.entries(dict))
  for (const f of v[4].split('/')) if (/^[pi3dsrt]:[a-z]+$/i.test(f)) forms[f.slice(2)] ??= k;
const context = Function(
  'world',
  'book',
  'formsIndex',
  'st',
  'module',
  [
    read('engine.js'),
    read('articles.js'),
    read('news.js'),
    read('reader.js'),
    'return {chooseArticles,readingPicture,localDay,dayDate,dayAfter,articleURL,engTokens}',
  ].join('\n'),
)(world, book, forms, st);
const { chooseArticles, readingPicture, dayDate, dayAfter, articleURL, engTokens } = context;
let checks = 0;
function check(v, label) {
  assert.ok(v, label);
  checks++;
}
const ids = new Set();
for (const a of world.articles) {
  check(!ids.has(a.id) && /^(en|simple)-\d+$/.test(a.id), a.id);
  ids.add(a.id);
  check(engTokens(a.text).length >= 43 && a.text.length <= 4100 && a.rev > 0, a.id + ' invalid');
  check(articleURL(a).endsWith('oldid=' + a.rev), a.id + ' source');
  check(!/[{}<>]/.test(a.text) && a.title && a.zh, a.id + ' text');
  check(fs.existsSync('asset' + readingPicture(a) + '.webp'), a.id + ' artwork');
}
let metrics = {};
const nDays = Number(process.env.CIYU_TEST_DAYS || 90);
for (let b of books.concat([
  { id: 'mybeginners', words: book('zk').words.slice(0, 110) },
  {
    id: 'myacademic',
    words: book('gre')
      .words.filter((k) => k.length >= 9)
      .slice(0, 220),
  },
])) {
  const titles = [],
    scores = [],
    seen = new Set(),
    dates = new Map();
  st.reads = Object.create(null);
  let yesterday = [],
    loops = 0,
    adjacent = 0,
    worst = 0,
    mean = 0,
    target = 0,
    gaps = [];
  for (let i = 0; i < nDays; i++) {
    const day = dayAfter('2026-12-14', i);
    const r = chooseArticles(b, day);
    target = r.target;
    check(r.items.length === 3 && new Set(r.items.map((a) => a.theme)).size === 3, '3 themes ' + b.id);
    check(new Set(r.items.map((a) => a.zh)).size === 3, 'Distinct subjects');
    for (const a of r.items) {
      check(ids.has(a.id) && Number.isFinite(a.level) && a.level > 0, b.id + ' bad selection');
      scores.push(a.level);
      worst = Math.max(worst, Math.abs(a.level - r.target));
      if (dates.has(a.zh)) gaps.push(i - dates.get(a.zh));
      if (yesterday.includes(a.zh)) adjacent++;
      titles.push(a.zh);
      seen.add(a.id);
      st.reads[a.id] = dayDate(day).getTime();
      dates.set(a.zh, i);
    }
    yesterday = r.items.map((a) => a.zh);
  }
  mean = scores.reduce((a, b) => a + b, 0) / scores.length;
  metrics[b.id] = {
    target,
    mean: +mean.toFixed(1),
    worst,
    unique: seen.size,
    topics: uniq(titles).length,
    adjacent,
    minGap: Math.min(...gaps),
  };
  check(Math.abs(mean - target) < 14, b.id + ' difficulty mean');
  check(!adjacent && gaps.every((n) => n > 21), b.id + ' recent duplicate');
  check(worst <= 15, b.id + ' worst difficulty');
}
console.table(metrics);
check(metrics.gre.mean > metrics.cet4.mean && metrics.cet4.mean > metrics.zk.mean, 'Level order');
check(metrics.myacademic.mean > metrics.mybeginners.mean, 'Custom levels');
console.log('Library:', checks, 'checks,', world.articles.length, 'articles', nDays, 'days per book');

st.reads = Object.create(null);
let offered = 0,
  matched = 0;
for (const b of books)
  for (let topic = 0; topic < world.topics.length; topic++) {
    const targets = [];
    for (const step of [-8, 0, 8]) {
      const options = { step, topic };
      const today = chooseArticles(b, '2026-12-14', {}, options);
      targets.push(today.target);
      check(today.target === today.baseTarget + step, b.id + ' preference');
      check(today.items.length === 3 && new Set(today.items.map((a) => a.theme)).size === 3, b.id + ' topics');
      check(new Set(today.items.map((a) => a.zh)).size === 3, b.id + ' no duplicate title');
      offered++;
      if (today.items[0].theme === topic) matched++;
      check(
        today.items.every((a) => Math.abs(a.level - today.target) <= 19),
        b.id + ' preferred level ' + step + ' ' + topic,
      );
      const seen = Object.fromEntries(today.items.map((a) => [a.id, dayDate('2026-12-14').getTime()]));
      const day2 = chooseArticles(b, '2026-12-15', seen, options);
      const titles = today.items.map((a) => a.zh);
      check(
        day2.items.every((a) => !titles.includes(a.zh)),
        b.id + ' avoid recent ' + step + ' ' + topic,
      );
    }
    check(targets[0] < targets[1] && targets[1] < targets[2], b.id + ' increasing target');
  }
check(matched / offered > 0.93, 'preference effectiveness');
console.log('All preferences:', matched, 'of', offered, 'matched at preferred level,', checks, 'checks');

// Test the actual default shelf across changes of calendar year. Count a
// display as recent even when the reader has not marked the article read.
const programs = new Set(world.broadcast.map((a) => a.id)),
  summary = {};
for (const b of books.concat([{ id: 'mytest', words: ['ourselves', 'create', 'community', 'charming', 'today'] }])) {
  let shown = {},
    last = new Map(),
    radioHistory = new Set(),
    audioLevels = [],
    intervals = [],
    level = 0;
  st.reads = Object.create(null);
  st.prefs = { radioDaily: true };
  for (let i = 0; i < nDays; i++) {
    const day = dayAfter('2026-12-14', i);
    const feed = chooseArticles(b, day, shown);
    const list = feed.items,
      stamp = dayDate(day).getTime();
    level = feed.target;
    check(list.length === 3 && new Set(list.map((a) => a.zh)).size === 3, b.id + ' daily variety');
    check(list[0].theme !== list[2].theme && list[0].theme !== 9 && list[2].theme !== 9, b.id + ' text themes');
    check(ids.has(list[0].id) && ids.has(list[2].id) && programs.has(list[1].id) && list[1].radio, b.id + ' 2 + 1');
    check(
      list.filter((a) => !a.radio).every((a) => Math.abs(a.level - level) <= 15),
      'daily book level',
    );
    audioLevels.push(list[1].level);
    radioHistory.add(list[1].id);
    for (const a of list) {
      if (last.has(a.zh)) {
        const gap = i - last.get(a.zh);
        if (a.radio) intervals.push(gap);
        check(gap > 21, b.id + ' repeat ' + a.zh + ' after ' + gap + ' days');
      }
      last.set(a.zh, i);
      shown[a.id] = stamp;
      if (i % 4 === 0) st.reads[a.id] = stamp;
    }
    if (i % 27 === 0)
      assert.deepEqual(
        chooseArticles(b, day, shown).items.map((a) => a.id),
        list.map((a) => a.id),
      );
  }
  const audioMean = audioLevels.reduce((x, y) => x + y) / nDays;
  summary[b.id] = {
    level,
    distinct: radioHistory.size,
    closest: Math.min(...intervals),
    audioMean: +audioMean.toFixed(2),
  };
  check(radioHistory.size >= Math.min(nDays, 22), 'rotate audio ' + b.id);
  st.reads = {};
  for (const step of [-8, 0, 8])
    for (let topic = 0; topic < world.topics.length; topic++) {
      const opt = { step, topic };
      const a = chooseArticles(b, '2026-12-15', {}, opt);
      const plain = chooseArticles(b, '2026-12-15', {}, { ...opt, radio: false });
      check(plain.items.every((row) => !row.radio) && !!a.items[1].radio, 'explicit audio preference');
      check(a.items[0].id === plain.items[0].id && a.items[2].id === plain.items[2].id, 'preserve preferred topics');
      check(a.target === plain.target && a.target === level + step, 'preserve preferred level');
    }
}
console.table(summary);
check(summary.gre.audioMean > summary.zk.audioMean, 'Radio levels align with book difficulty');
console.log(
  'Combined library',
  checks,
  'checks',
  world.broadcast.length,
  'recordings',
  world.articles.length,
  'text articles',
);

for (const b of books) {
  for (const amount of [1, 2, 3]) {
    for (const radio of [false, true]) {
      const { items } = chooseArticles(b, '2026-12-15', {}, { amount, radio });
      check(items.length === amount, b.id + ' reading amount');
      check(!items[0].radio, b.id + ' one text guaranteed');
      check(new Set(items.map((a) => a.id)).size === amount, b.id + ' distinct articles');
      check(items.filter((a) => a.radio).length === (radio && amount > 1 ? 1 : 0), b.id + ' episode count');
    }
  }
}
console.log('Verified daily amount and source settings', checks, 'checks');
