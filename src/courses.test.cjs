// Test the shipping dictionary and the real book picker in an isolated file origin.
// This suite does not read a learner profile, contact an AI provider or open a microphone.
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  zlib = require('node:zlib'),
  path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const { usageForms, usagePattern, usageParts } = require('./usage-focus.js');
const { wordPattern, engTokens } = require('./articles.js');
const read = (name) => fs.readFileSync(path.resolve(__dirname, name), 'utf8');
const file = process.argv[2] || 'index.html';
const counts = {
  tem4: 4339,
  tem8: 12407,
  sat: 4460,
  gmat: 3309,
  b1: 2354,
  b2: 2690,
  c1: 1009,
  c2: 972,
  ox5: 1994,
  nawl: 957,
  phave: 150,
  acl: 2469,
  ai: 342,
  code: 415,
  med: 658,
  sport: 604,
};
const queries = {
  tem4: '专四',
  tem8: 'TEM-8',
  sat: 'SAT',
  gmat: 'GMAT',
  b1: 'B1',
  b2: 'B2',
  c1: 'C1',
  c2: 'C2',
  ox5: '牛津5000',
  nawl: 'NAWL',
  phave: '动词短语',
  acl: '学术写作',
  ai: '人工智能',
  code: '编程',
  med: '医疗',
  sport: '体育',
};
function corpus() {
  const compressed = read(file).match(/<script id="lex"[^>]*>([^<]*)<\/script>/);
  assert(compressed);
  const { books, dict, morph, usage } = JSON.parse(zlib.gunzipSync(Buffer.from(compressed[1], 'base64')));
  const original = JSON.parse(read('lexicon.json')).books,
    byId = new Map(books.map((b) => [b.id, b]));
  assert.equal(books.length, 28);
  assert.equal(byId.size, 28);
  assert.deepEqual(
    books.slice(0, 12).map((b) => [b.id, b.words]),
    original.map((b) => [b.id, b.words]),
  );
  const old = new Set(original.flatMap((b) => b.words)),
    all = new Set(books.flatMap((b) => b.words));
  assert.equal(old.size, 14957);
  assert.equal(all.size, 23509);
  let expressions = 0,
    examples = 0,
    newCards = 0;
  for (const [id, n] of Object.entries(counts)) {
    const b = byId.get(id);
    assert.equal(b.words.length, n, id);
    assert.equal(new Set(b.words).size, n, id);
    assert.match(b.reference[1], /^https:\/\//);
    for (const k of b.words) {
      assert(Object.hasOwn(dict, k), k);
      const sense = morph.courseSenses[id + '/' + k];
      if (['med', 'code', 'ai', 'sport'].includes(id)) assert(sense?.zh && sense.examples[0]?.[1], id + '/' + k);
      if (!sense) continue;
      assert.match(sense.zh, /[\u3400-\u9fff]/);
      assert.equal(new Set(sense.examples.map((x) => x[0])).size, 3, id + '/' + k);
      for (const ex of sense.examples) {
        assert(usageParts(ex, k, dict[k]).length > 1, id + ' ' + k + ' ' + ex[0]);
        examples++;
      }
    }
  }
  for (const k of all) {
    if (old.has(k)) continue;
    const row = dict[k];
    newCards++;
    assert(row[1] && row[2] && row[5][1], k);
    assert([row[5], ...(usage.examples[k] || [])].length >= 3, k);
  }
  assert.equal(newCards, 8552);
  const match = Function(
    'usagePattern',
    'usageForms',
    'engTokens',
    'wordPattern',
    read('course-phrases.js') + '\nreturn {buildPhraseIndex,courseMatches};',
  )(usagePattern, usageForms, engTokens, wordPattern);
  const heads = match.buildPhraseIndex(all, (k) => dict[k]);
  const scan = (s, valid) => match.courseMatches(s, valid, valid, heads, Array.from(s.matchAll(wordPattern())));
  for (const k of all) {
    if (!k.includes(' ')) continue;
    const hits = scan('Here is ' + dict[k][0] + '.', (w) => w === k);
    assert.equal(hits[0]?.k, k, 'cannot find ' + k);
    expressions++;
  }
  const probes = [
    ['pick up', 'picked it up'],
    ['take off', 'took her blue coat off'],
    ['look up', 'looked them up'],
    ['carry out', 'carried out'],
    ['bring about', 'brought about'],
    ['make up', 'made it up'],
    ['draw a conclusion', 'drew conclusions'],
    ['play a role in', 'played an essential role in'],
    ['take into consideration', 'took this into consideration'],
    ['make available', 'made the data available'],
    ['be allergic to', 'was allergic to'],
    ['design pattern', 'design patterns'],
    ['neural network', 'neural networks'],
    ['undergo transformation', 'underwent transformation'],
    ['fine-tuning', 'fine tuning'],
  ];
  const creative = read('creative.js');
  const part = (a, b) =>
    creative.slice(creative.indexOf('function ' + a + '('), creative.indexOf('function ' + b + '('));
  const api = Function(
    'usagePattern',
    'data',
    'st',
    'rootDB',
    'courseSense',
    'W',
    'mean',
    part('learningLevel', 'creationPrompt') +
      part('foundTargets', 'cleanGenerated') +
      'return {learningLevel,studyContext,foundTargets};',
  )(
    usagePattern,
    (k) => dict[k],
    { extra: {} },
    morph,
    (k) => morph.courseSenses['code/' + k],
    (k) => dict[k][0],
    (k) => morph.courseSenses['code/' + k]?.zh || dict[k][3],
  );
  assert.deepEqual(
    [44, 55, 65, 76].map((x) => api.learningLevel(x)),
    ['B1', 'B2', 'C1', 'C2'],
  );
  const context = api.studyContext(['class', 'design pattern']).join(' ');
  assert.match(context, /multi-word/);
  assert.match(context, /类，定义对象/);
  for (const [k, text] of probes) {
    const full = 'We ' + text + ' today.';
    assert.equal(scan(full, (x) => x === k)[0]?.surface, text, 'reader ' + k);
    assert.deepEqual(api.foundTargets(full, [k]), [k], 'AI studio ' + k);
  }
  for (const [k, text] of [
    ['pick up', 'pick the road and walk up'],
    ['turn down', 'turn to the left, down there'],
    ['look up', 'look at it up close'],
    ['make aware', 'make it more widely known'],
    ['draw a conclusion', 'I draw detailed pictures. In conclusion, ...'],
    ['play a role in', 'The play is about a role in a movie.'],
    ['look after', 'look it after'],
    ['class', 'classification'],
  ]) {
    assert.deepEqual(api.foundTargets(text, [k]), [], k + ' false positive');
  }
  console.log({ books: byId.size, all: all.size, newCards, expressions, specialExamples: examples });
  return books.filter((b) => b.id in counts).map((b) => [b.id, b.title, b.words[0]]);
}

async function browserTest(catalog) {
  const executablePath =
    process.env.CHROME_PATH ||
    [
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
      'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    ].find((f) => fs.existsSync(f));
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--mute-audio', '--disable-background-networking'],
  });
  try {
    const p = await browser.newPage({
      viewport: { width: 1360, height: 930 },
      locale: 'zh-CN',
      timezoneId: 'Asia/Tokyo',
      offline: true,
    });
    await phraseCoach(browser);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.setDefaultTimeout(8000);
    await p.route(/^https?:/, (r) => r.abort());
    await p.clock.setFixedTime(new Date('2027-04-10T10:45:00+09:00'));
    const ready = () => p.locator('html[data-ready=yes]').waitFor({ state: 'attached', timeout: 30000 });
    await p.goto(pathToFileURL(path.resolve(__dirname, file)).href, { waitUntil: 'domcontentloaded' });
    await ready();
    const sel = (a, v, part = '') =>
      part + '[data-act="' + a + '"]' + (v != null ? '[data-v="' + v + '"]' : '') + ':visible';
    const click = (a, v, part = '') =>
      p
        .locator(sel(a, v, part))
        .first()
        .click();
    const pop = (a, v) => click(a, v, '#pop ');
    const text = (selector) => p.locator(selector).innerText();
    const state = () => p.evaluate(() => JSON.parse(localStorage.getItem('Ciyu.v1')));
    const ids = () => p.locator(sel('openArticle')).evaluateAll((a) => [...new Set(a.map((v) => v.dataset.v))]);
    const covers = () => p.locator('#bookshelf .bookcard').count();
    const go = async () => {
      await click('nav', 'books');
      await p.locator('#findbooks').fill('');
      await click('bookfilter', '新增');
      assert.equal(await covers(), 16);
    };
    const select = async (id) => {
      await go();
      await click('switch', id);
    };
    const fit = async () =>
      assert(
        await p.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth + 1),
        'horizontal page overflow',
      );
    await click('nav', 'books');
    assert.equal(await covers(), 28);
    await click('bookfilter', '新增');
    assert.equal(await covers(), 16);
    await p.locator('#findbooks').fill('not-a-real-book-4394');
    assert.equal(await covers(), 0);
    await click('resetShelf');
    assert.equal(await covers(), 28);
    await click('bookfilter', '新增');
    for (const [id, title, first] of catalog) {
      await p.locator('#findbooks').fill(queries[id]);
      const found = p.locator(sel('bookwords', id, '#bookshelf .bname'));
      assert.equal(await found.count(), 1, 'missing search ' + id);
      await found.click();
      assert((await text('#app')).includes(title), 'title: ' + title);
      assert(await p.locator(sel('detail', first)).count(), 'missing first word ' + first);
      await click('detail', first);
      assert.match(await text('#pop'), /例句/);
      await pop('close');
      if (id === 'code' || id === 'ai') {
        await p.locator('#findlist').fill('class');
        await click('detail', 'class');
        const content = await text('#pop');
        assert.match(content, id === 'code' ? /定义对象属性/ : /分类任务中的一种输出标签/);
        assert.match(
          content,
          id === 'code' ? /The class defines how a button responds/ : /Each image belongs to a single class/,
        );
        if (id === 'ai') await pop('star', 'class');
        await pop('close');
      }
      await click('switch', id);
      assert((await text('#app')).includes(title));
      await p.waitForFunction((id) => JSON.parse(localStorage.getItem('Ciyu.v1')).prefs.book === id, id);
      assert.equal((await ids()).length, 3, 'articles ' + id);
      await fit();
      await go();
    }
    assert((await state()).starred.class);
    await click('switch', 'phave');
    const first = await ids();
    await click('shuffleFeed');
    const shuffled = await ids();
    assert.equal(shuffled.length, 3);
    assert(shuffled.every((id) => !first.includes(id)));
    await select('acl');
    await select('phave');
    assert.deepEqual(await ids(), shuffled);
    await p.reload({ waitUntil: 'domcontentloaded' });
    await ready();
    assert.deepEqual(await ids(), shuffled);
    const mine = async (line) => {
      await click('nav', 'books');
      await click('read');
      await p.locator('#article').fill(line);
      await p.locator('#mineStrict').check();
      await pop('extract');
      return p.locator('[data-pick]').evaluateAll((a) => a.map((x) => x.dataset.pick));
    };
    const ph =
      'The teacher picked it up on her way to school. She turned down the offer and took her blue coat off. I looked it up last week. We picked up two new words from the story.';
    assert.deepEqual(await mine(ph), ['pick up', 'turn down', 'take off', 'look up']);
    assert.match(await text('#pop'), /2 次/);
    await pop('mineAdd');
    await pop('close');
    const a = await state();
    assert.equal(a.clips['pick up'].surface, 'picked it up');
    assert.equal(a.clips['pick up'].text, ph.split('.')[0] + '.');
    assert.equal(Object.keys(a.clips).length, 4);
    await select('acl');
    const acad = await mine(
      'The climate played an important role in the study. We took this into consideration. The researchers drew conclusions and made the data available.',
    );
    for (const key of ['play a role in', 'take into consideration', 'draw a conclusion', 'make available'])
      assert(acad.includes(key), key);
    await pop('close');
    await select('code');
    const tech = await mine('The class implements two design patterns. I sent a pull request after the code review.');
    for (const k of ['class', 'design pattern', 'pull request', 'code review']) assert(tech.includes(k), k);
    await pop('close');
    assert.equal(Object.keys((await state()).clips).length, 4);
    assert((await state()).starred.class);
    await p.setViewportSize({ width: 390, height: 844 });
    await go();
    await fit();
    await click('bookwords', 'ai');
    await fit();
    await click('detail', 'artificial intelligence');
    await fit();
    await pop('close');
    await p.setViewportSize({ width: 320, height: 700 });
    const long = 'reinforcement learning from human feedback';
    await p.locator('#findlist').fill(long);
    await click('detail', long);
    const pane = p.locator('#pop .popbody');
    const initial = await p.locator('#pop .exEnglish').innerText();
    for (let i = 0; i < 4; i++) {
      assert(await pane.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), 'dialog overflow');
      assert.equal(await p.locator('#pop .usePanel').count(), 1);
      assert.equal(await p.locator('#pop .sampleBox').count(), 1);
      assert.equal(await p.locator('#pop .jointExample').count(), i % 3 === 0 ? 1 : 0);
      assert.equal((await pane.innerText()).split(initial).length, 2);
      assert.equal(await p.locator('#pop .detailHeader .iconbtn:visible').count(), 2);
      if (i < 3) await pop('siblingEx');
    }
    await pop('close');
    assert.deepEqual(errors, []);
    console.log(
      '16 searches, previews, book switches, topic senses, 3 kinds of text extraction, saved examples, refresh and narrow viewport passed',
    );
  } finally {
    await browser.close();
  }
}
browserTest(corpus()).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

async function phraseCoach(browser) {
  const { fixture, mark } = require('./studio.test.cjs');
  const target = 'pick up',
    t = await fixture(browser, pathToFileURL(path.resolve(__dirname, file)).href);
  const { fresh, state, load, api, errors, el, pop, act, setKey, contains } = t;
  const original = mark.uses;
  try {
    fresh.prefs.book = 'phave';
    fresh.cards[target] = fresh.cards.explore;
    delete fresh.cards.explore;
    const day = Object.keys(fresh.days)[0];
    fresh.days[day].keys = [target];
    fresh.days[day].newKeys = [target];
    await load(fresh);
    await act('nav', 'lab');
    await act('aiStudio');
    await setKey();
    mark.uses = [
      { word: target, example: 'I picked it up on my way to the station.', tip: '代词 it 放在动词和副词中间。' },
      { word: target, example: 'I picked a good example. The score went up.', tip: 'This is a false match.' },
    ];
    for (const mode of ['writing', 'speaking']) {
      await pop('aiMode', mode);
      await pop('aiGenerate', mode);
      const draft = el(mode === 'writing' ? '#aiDraft' : '#talkDraft');
      await draft.waitFor();
      const generation = JSON.stringify(api.at(-1).post);
      assert(generation.includes('separable phrasal verbs') && generation.includes('接人'));
      await draft.fill('On the way to the island we found a notebook. I picked it up and looked for the owner.');
      if (mode === 'writing') await contains('#draftStatus', '命中 1 / 1');
      await pop('coachGrade');
      await contains('#coachResult', '78');
      await contains('.markUse', 'picked');
      const sent = JSON.stringify(api.at(-1).post);
      assert(sent.includes('separable phrasal verbs') && sent.includes('接人'));
      assert(!(await el('#coachResult').innerText()).includes('This is a false match.'));
      assert.deepEqual((await state()).creations[day][mode].keys, [target]);
    }
    assert.equal(api.length, 4);
    assert.deepEqual(errors, []);
    console.log(
      'Offline fixtures: separable target passed to both tutors, correct use credited, false suggestion rejected',
    );
  } finally {
    mark.uses = original;
    await t.p.context().close();
  }
}
