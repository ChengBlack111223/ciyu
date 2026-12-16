// End-to-end release checks for 2.2. All external requests are intercepted.
// Reserved .invalid URLs and a fake media device only. No personal profiles.
const { chromium } = require('playwright');
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
const { dayAfter, schedule, dueWords } = require('./engine.js');
const url = require('node:url').pathToFileURL(path.resolve(process.argv[2] || 'index.html')).href;
const chrome =
  process.env.CHROME_PATH ||
  [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ].find((f) => fs.existsSync(f));
const day = '2027-06-15',
  when = (d) => new Date(dayAfter(day, d) + 'T11:30:00+09:00').getTime();
let translationCount = 0;
const errors = [],
  calls = [],
  rssCalls = [],
  secret = 'mock-only-for-fixtures',
  responses = {
    article: {
      title: 'A Quiet Coast',
      body: 'Our friends chose to explore a small island near our home on the weekend. They caught an early ferry and found a quiet park on the coast. Sailboats moved across the water as the sun came up over the town.\nWe met them there with fresh fruit and bread.',
    },
    writing: {
      title: 'A letter to a friend',
      body: 'Invite your friend to explore your neighborhood. In 100 to 150 words, describe the best route and say what you could learn together.',
    },
    speaking: {
      title: 'Tell us about your town',
      body: 'Where would you like to explore in your town? Talk about a new place, and explain what makes you curious about it.',
    },
  };
let testCount = 0,
  p,
  clean,
  apiReply = 'ok',
  newsDay = 0,
  badFeed = false,
  extraFeed = false,
  slowVoice = false,
  failVoice = false;
const ok = (v, label) => {
  assert.ok(v, label);
  testCount++;
};
const eq = (a, b, label) => {
  assert.deepEqual(a, b, label);
  testCount++;
};
const say = (s) => console.log('>>', s);
const el = (s) => p.locator(s).first();
const btn = (a, v, prefix = '') =>
  el(prefix + '[data-act="' + a + '"]' + (v == null ? '' : '[data-v="' + v + '"]') + ':visible');
const click = (a, v, prefix) => btn(a, v, prefix).click();
const pop = (a, v) => click(a, v, '#pop ');
const text = (s) => el(s).innerText();
const includes = async (s, needle) => {
  await p.locator(s).filter({ hasText: needle }).first().waitFor({ state: 'attached' });
  testCount++;
};
const grade = async (g = 2) => {
  if (await btn('flip').isVisible()) await click('flip');
  await click('rate', g);
};
const state = () => p.evaluate(() => JSON.parse(localStorage.getItem('Ciyu.v1')));
const ready = async () => {
  await p.locator('html[data-ready=yes]').waitFor({ state: 'attached', timeout: 22000 });
  ok(!(await el('#warning').isVisible()));
};
async function load(data, resetNews = true) {
  await p.evaluate(
    ([s, clear]) => {
      if (clear) localStorage.removeItem('Ciyu.news.v1');
      if (s) sessionStorage.setItem('load_daily', JSON.stringify(s));
    },
    [data, resetNews],
  );
  await p.reload({ waitUntil: 'domcontentloaded' });
  await ready();
}
function wav() {
  const out = Buffer.alloc(32044);
  out.write('RIFF', 0);
  out.writeUInt32LE(out.length - 8, 4);
  out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(16000, 24);
  out.writeUInt32LE(32000, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36);
  out.writeUInt32LE(out.length - 44, 40);
  for (let n = 0; n < 16000; n++) out.writeInt16LE(Math.round(950 * Math.sin(n * 0.12)), 44 + n * 2);
  return out;
}
function rssFixture() {
  const item = (
    tag,
    name,
    articleMS,
    domain = 'www.dw.com',
    txt = 'A research group has opened a new park along the coast. They also visit a small ait in a nearby river. Volunteers are planting hundreds of trees and flowers there. They will study how the plants change in the coming months, and local classrooms can share what they learn about the island.',
  ) =>
    `<item><title>${name}</title><link>https://${domain}/en/${tag}?maca=clear</link><pubDate>${new Date(articleMS).toUTCString()}</pubDate><description><![CDATA[<p>${txt}</p><img src="https://trap.invalid/tracker.png" onerror="window.broken=true"><script>window.broken=true;</script>]]></description></item>`;
  return (
    '<rss version="2.0"><channel>' +
    item('parks-' + newsDay, 'A greener coast ' + newsDay, when(newsDay) - 360000) +
    (extraFeed
      ? item('new-stars', 'Hubble reveals the birth of stars', when(newsDay) - 600000) +
        item('new-air', 'Flights start at the new airport', when(newsDay) - 700000)
      : '') +
    item('old-report', 'Very old news', when(newsDay - 7)) +
    item('future-report', 'Future', when(newsDay + 2)) +
    item('trap-report', 'Offsite', when(newsDay), 'trap.invalid') +
    item('fake-one', 'Short', when(newsDay), 'www.dw.com', 'Short.') +
    item('invalid', '&lt;bad&gt;', when(newsDay)) +
    '</channel></rss>'
  );
}
async function routeRequest(r) {
  const q = r.request(),
    target = new URL(q.url()),
    h = target.hostname;
  const headers = { 'access-control-allow-origin': '*', 'cache-control': 'no-store' };
  if (h === 'exercise.invalid') {
    const post = q.postDataJSON();
    calls.push({
      token: q.headers().authorization === 'Bearer ' + secret,
      path: target.pathname,
      post,
      method: q.method(),
    });
    const answer = apiReply;
    if (answer === 'late') await new Promise((done) => setTimeout(done, 1400));
    if (answer === 'errors') return r.fulfill({ status: 401, headers, body: 'Unauthorized ' + secret });
    if (answer === 'redirect')
      return r.fulfill({ status: 307, headers: { ...headers, location: 'https://trap.invalid/receive' } });
    const content =
      answer === 'html'
        ? '<img src="https://trap.invalid/px">'
        : answer === 'echo'
          ? secret
          : answer === 'badword'
            ? JSON.stringify({
                article: {
                  title: 'Other',
                  body: 'A place near the city makes a pleasant destination for a family outing. Local residents work hard to keep the area green as the town grows and shops open along the coast.',
                },
              })
            : answer === 'plain'
              ? 'A trip to the coast\n' + responses.speaking.body
              : '```json\n' + JSON.stringify(responses) + '\n```';
    return r.fulfill({ status: 200, headers, json: { choices: [{ finish_reason: 'stop', message: { content } }] } });
  }
  if (['rss.dw.com', 'rss.nytimes.com', 'www.nasa.gov'].includes(h)) {
    rssCalls.push(h);
    if (q.headers().authorization) errors.push('news credential leak');
    if (badFeed) return r.abort('failed');
    return r.fulfill({
      status: 200,
      headers,
      contentType: 'application/rss+xml',
      body: h === 'rss.dw.com' ? rssFixture() : '<!DOCTYPE rss><rss><channel/></rss>',
    });
  }
  if (h === 'api.dictionaryapi.dev' && target.pathname.endsWith('/explore')) {
    return r.fulfill({
      headers,
      json: [
        {
          meanings: [
            {
              partOfSpeech: 'verb',
              synonyms: ['discover', 'investigate', 'examine in depth'],
              definitions: [{ definition: 'To look into something carefully.' }],
            },
          ],
        },
      ],
    });
  }
  if (
    h === 'translate.googleapis.com' &&
    target.pathname.endsWith('/single') &&
    target.searchParams.get('q') === 'examine in depth'
  ) {
    translationCount++;
    return r.fulfill({ headers, json: [[['深入研究']]] });
  }
  if (h === 'dict.youdao.com') {
    if (failVoice) return r.abort('failed');
    if (slowVoice) await new Promise((done) => setTimeout(done, 2500));
    return r.fulfill({ status: 200, headers, contentType: 'audio/wav', body: wav() });
  }
  if (h === 'ssl.gstatic.com' || h === 'www.oxfordlearnersdictionaries.com' || h === 'translate.googleapis.com')
    return r.fulfill({ status: 200, headers, contentType: 'audio/wav', body: wav() });
  if (h === 'trap.invalid') errors.push('external data leak');
  if (q.headers().authorization) errors.push('wrong destination');
  return r.abort('failed');
}
async function fit(name) {
  const result = await p.evaluate(() => {
    const broken = [
      ...document.querySelectorAll(
        '#inside,.popbody,#app,.createTabs,.learningLine,.genActions,.aiForm,.madeText,.readTools,.chosenWords,.usePanel,.relativeZh,.bulletinRow,.reviewOrigins',
      ),
    ].filter((n) => n.clientWidth && n.scrollWidth > n.clientWidth + 2);
    return [
      ...broken.map((n) => n.id || n.className),
      ...(document.documentElement.scrollWidth > innerWidth + 2 ? ['document'] : []),
    ];
  });
  eq(result, [], name);
}

async function soundAndGuide() {
  say('default US and British Youdao, network failure, preferred provider and bilingual usage');
  eq(clean.prefs.audio, 'youdao');
  eq(calls.length, 0);
  const old = structuredClone(clean);
  delete old.prefs.audioRevision;
  old.prefs.audio = 'oxford';
  await load(old);
  await click('search');
  await el('#q').fill('ait');
  await includes('.shortDefinition', '河中的小岛');
  await pop('newRemote', 'ait');
  eq(await el('#entries').inputValue(), 'ait|河中的小岛');
  await pop('close');
  await click('settings');
  eq(await el('#audioSource').inputValue(), 'youdao');
  await pop('close');
  await click('begin', 'all');
  await click('speak');
  await includes('.audioSource', '有道词典 · 美');
  ok((await p.evaluate(() => window.playURLs.at(-1))).endsWith('audio=explore&type=2'));
  await click('flip');
  await click('detail', 'explore', '.expandline ');
  await includes('.usePanel', 'explore a possibility');
  const meanings = await p.locator('.relatives .relativeZh').allTextContents();
  ok(meanings.length && meanings.every((v) => /[\u3400-\u9fff]/.test(v)));
  await fit('usage panel');
  await pop('online', 'explore');
  await includes('.onlineSynonyms', '发现');
  await includes('.onlineSynonyms', '调查');
  eq(translationCount, 0);
  await pop('translateSynonym', 'examine in depth');
  await includes('.onlineSynonyms', '参考译文 · 深入研究');
  eq(translationCount, 1);
  await p.setViewportSize({ width: 320, height: 740 });
  await fit('online synonyms');
  await p.setViewportSize({ width: 1280, height: 920 });
  await pop('close');
  await click('leave');
  await click('settings');
  await pop('accent', 'uk');
  await pop('close');
  await click('begin', 'all');
  await click('speak');
  await includes('.audioSource', '有道词典 · 英');
  ok((await p.evaluate(() => window.playURLs.at(-1))).endsWith('audio=explore&type=1'));
  failVoice = true;
  await click('speak');
  await includes('.audioSource', 'Google 词典 · 英');
  failVoice = false;
  slowVoice = true;
  await click('speak');
  await includes('.audioSource', 'Google 词典 · 英');
  slowVoice = false;
  await click('leave');
  await click('settings');
  await el('#audioSource').selectOption('oxford');
  await pop('close');
  await load(null);
  await click('settings');
  eq(await el('#audioSource').inputValue(), 'oxford');
  await pop('close');
  const local = structuredClone(old);
  local.prefs.audio = 'device';
  await load(local);
  await click('settings');
  eq(await el('#audioSource').inputValue(), 'device');
  await pop('close');
}
async function reviewBatches() {
  say('2-, 4- and 7-day cohorts, late cards and other wordbooks are due together; retries do not consume new slots');
  const s = structuredClone(clean);
  s.firstDay = dayAfter(day, -40);
  s.prefs.goal = 2;
  s.prefs.book = 'cet4';
  const deck = JSON.parse(fs.readFileSync('lexicon.json', 'utf8')).books;
  const four = new Set(deck.find((b) => b.id === 'cet4').words),
    other = deck.find((b) => b.id === 'gre').words.find((w) => !four.has(w) && /^[a-z]{5,9}$/.test(w));
  const make = (...days) => days.reduce((c, d) => schedule(c, 2, when(d), 85), null);
  Object.assign(s.cards, {
    journey: make(-2),
    focus: make(-6, -4),
    [other]: make(-13, -11, -7),
    achieve: make(-19),
    balance: make(-1),
    challenge: schedule(null, 3, when(-5)),
  });
  const all = dueWords(s.cards, when(0));
  eq(all.length, 4);
  ok(all.includes(other));
  eq(all[0], 'achieve');
  eq(s.cards.focus.days, 4);
  eq(s.cards[other].days, 7);
  await load(s);
  await includes('[data-act=begin][data-v=due]', '4');
  await includes('[data-act=begin][data-v=new]', '2');
  await click('aiStudio');
  await includes('#inside', '还有 6 词');
  eq(await btn('aiGenerate').count(), 0);
  await pop('close');
  await click('date', day, '.learningLine ');
  await includes('.reviewOrigins', '含逾期 1 词');
  eq(await p.locator('.reviewOrigins .apart').count(), 4);
  await pop('close');
  await click('begin', 'all');
  for (const k of all) {
    eq((await text('.bigword')).toLowerCase(), k);
    await grade();
  }
  eq(await text('.bigword'), 'explore');
  await click('leave');
  const snap = await state();
  eq(snap.days[day].newKeys, []);
  eq(snap.days[day].reviewKeys, all);
  eq(snap.days[day].n, 0);
  eq(snap.days[day].r, 4);
  eq(snap.cards.focus.days, 7);
  eq(snap.cards[other].days, 15);
  eq(snap.cards.balance.due, s.cards.balance.due);
  await includes('[data-act=begin][data-v=new]', '2');
  await click('begin', 'new');
  await grade(1);
  await grade(2);
  eq(await text('.bigword'), 'explore');
  await grade(2);
  await click('leave');
  eq((await state()).cards.explore.hits, 1);
  await includes('.learningLine', '今日新学');
  await includes('.resumeReview', '还差一次');
  await click('aiStudio');
  eq(await btn('aiGenerate').count(), 0);
  await pop('close');
  await load(null);
  await click('begin', 'all');
  await grade(2);
  const saved = await state();
  eq(saved.days[day].n, 2);
  eq(saved.days[day].newKeys, ['explore', 'approach']);
  eq(saved.days[day].reviewKeys, all);
  ok(!saved.cards.explore.relearn);
  ok(await btn('checkIn').isVisible());
  ok(await btn('aiStudio').isVisible());
  await click('undoLast');
  ok((await state()).cards.explore.relearn);
  await grade(2);
  await click('nav', 'home');
  await click('mode', '0');
  await includes('#practiceFrom option[value=today]', '今日新学（2 词）');
  await includes('#practiceFrom option[value=reviewed]', '今日复习（4 词）');
  await el('#practiceFrom').selectOption('book');
  await pop('play');
  await click('skip');
  await click('leave');
  if (await btn('confirm').isVisible()) await pop('confirm');
  if (!(await btn('aiStudio').isVisible())) await click('nav', 'home');
  eq((await state()).days[day].newKeys, ['explore', 'approach']);
  const prior = await state();
  delete prior.days[day].newKeys;
  delete prior.days[day].reviewKeys;
  await load(prior);
  await click('date', day, '.learningLine ');
  await includes('#inside', '当天学过的新词 · 2 词');
  await includes('#inside', '当天复习的旧词 · 4 词');
  await pop('close');
  await click('aiStudio');
  eq(await p.locator('.aiChoice').count(), 2);
  eq(await btn('aiWord', 'journey').count(), 0);
}

async function creationChecks() {
  say('encrypted-host equivalent web settings, opt-in request contents, generation, safe rendering, voice and drafts');
  await pop('aiSettings');
  await el('#aiProvider').selectOption('custom');
  await el('#aiModel').fill('test-mini');
  await el('#aiBase').fill('http://exercise.invalid/v1');
  await el('#aiToken').fill(secret);
  await pop('aiSave');
  await includes('#aiFormError', 'HTTPS');
  await el('#aiBase').fill('https://exercise.invalid/v1');
  eq(await el('#aiToken').inputValue(), '');
  await el('#aiToken').fill(secret);
  await pop('aiSave');
  eq(calls.length, 0);
  await pop('aiWord', 'approach');
  await el('#aiTheme').selectOption('2');
  await pop('aiGenerate', 'all');
  await includes('.madeText', 'A Quiet Coast');
  eq(calls.length, 1);
  eq(calls[0].path, '/v1/chat/completions');
  eq(calls[0].method, 'POST');
  eq(calls[0].token, true);
  eq(calls[0].post.model, 'test-mini');
  const serialized = JSON.stringify(calls[0].post);
  ok(serialized.includes('explore') && serialized.includes('travel experience'));
  ok(!/journey|approach|test-person|reviewKeys|creations|notes|days|mock-only-for-fixtures/.test(serialized));
  eq(await p.locator('.createTabs i').count(), 3);
  await pop('aiMode', 'writing');
  const draft = 'I explored my town and visited a new library.';
  await el('#aiDraft').fill(draft);
  await includes('#draftStatus', '命中 1 / 1');
  await pop('aiMode', 'speaking');
  await pop('aiHear');
  await p.waitForFunction(() => window.playURLs.at(-1)?.includes('translate_tts'));
  await pop('aiRecord');
  await el('#answerTime').waitFor();
  await p.waitForTimeout(450);
  await pop('aiStop');
  await el('#answerAudio').waitFor();
  eq(
    await el('#answerAudio').evaluate(async (node) => {
      await node.play();
      node.pause();
      return node.src.startsWith('blob:');
    }),
    true,
  );
  eq(await p.evaluate(() => window.recordings.every((track) => track.readyState === 'ended')), true);
  await pop('aiMode', 'article');
  await pop('aiSettings');
  await el('#aiProvider').selectOption('openai');
  await pop('aiSave');
  await includes('#aiFormError', '设置 API Key');
  await pop('back');
  for (const [type, msg] of [
    ['errors', '身份验证失败'],
    ['badword', '没有用到'],
    ['html', '练习格式'],
    ['echo', '练习格式'],
    ['redirect', '连接失败'],
    ['late', '已取消'],
  ]) {
    apiReply = type;
    if (!(await btn('aiGenerate', 'article').isVisible())) await el('.moreGeneration summary').click();
    const n = calls.length;
    await pop('aiGenerate', 'article');
    await pop('confirm');
    if (type === 'late') {
      await p.waitForTimeout(200);
      await pop('aiCancel');
    }
    await includes('.aiError', msg);
    eq(calls.length, n + 1);
    ok(!(await text('#inside')).includes(secret));
    await includes('.madeText', 'A Quiet Coast');
  }
  apiReply = 'plain';
  await pop('aiMode', 'speaking');
  await el('.moreGeneration summary').click();
  await pop('aiGenerate', 'speaking');
  await pop('confirm');
  await includes('.madeText', 'A trip to the coast');
  apiReply = 'ok';
  await pop('aiMode', 'article');
  await pop('aiRead');
  await includes('.readSource', 'AI 生成');
  await includes('.sourceArticle', 'AI 服务');
  eq(await p.locator('.inBook').count(), 1);
  eq(await p.locator('.readSource a').count(), 0);
  await click('readingPin');
  await click('markRead');
  await click('nav', 'home');
  const s = await state();
  eq(s.creations[day].writing.draft, draft);
  ok(!JSON.stringify(s).includes(secret));
  ok(!JSON.stringify(s).includes('exercise.invalid'));
  ok(
    !(await p.evaluate(
      (k) => JSON.stringify(localStorage).includes(k) || JSON.stringify(sessionStorage).includes(k),
      secret,
    )),
  );
  ok(Object.keys(s.webArticles).some((k) => k.startsWith('ai-')));
  await click('settings');
  const download = p.waitForEvent('download');
  await pop('backup');
  const file = await download;
  const exported = fs.readFileSync(await file.path(), 'utf8');
  ok(!exported.includes(secret));
  ok(!exported.includes('exercise.invalid'));
  await pop('close');
  await load(null);
  await click('aiStudio');
  await pop('aiMode', 'writing');
  eq(await el('#aiDraft').inputValue(), draft);
  await pop('aiSettings');
  eq(await el('#aiToken').inputValue(), '');
  eq(await btn('aiForget').count(), 0);
  await pop('close');
  await p.clock.setFixedTime(new Date(when(1)));
  await includes('.learningLine', '今日新学');
  await p.waitForFunction(() => document.querySelector('.learnedBreakdown b')?.innerText === '0');
  await click('date', day);
  await pop('aiStudio');
  await pop('aiMode', 'writing');
  eq(await el('#aiDraft').inputValue(), draft);
  eq(await btn('aiGenerate').count(), 0);
  await pop('close');
  await p.clock.setFixedTime(new Date(when(0)));
  const copy = structuredClone(clean);
  copy.prefs.goal = 1;
  copy.cards.approach = schedule(null, 2, when(-3));
  await load(copy);
  await click('begin', 'due');
  await grade();
  await click('nav', 'home');
  await click('begin', 'new');
  await grade(3);
  await click('nav', 'home');
  await click('aiStudio');
  await includes('#inside', '没有可用的新词');
  eq(await btn('aiGenerate').count(), 0);
  await pop('close');
}
async function newsChecks() {
  say('daily RSS filtering, source URL binding, clipping, linked history, refresh, failure and date rollover');
  const data = structuredClone(clean);
  data.prefs.articles = true;
  data.prefs.newsDaily = true;
  data.prefs.readingAmount = 1;
  const callsBefore = calls.length;
  await load(data);
  await includes('.newsCap', '时事新闻');
  await includes('.story', 'A greener coast 0');
  const news = () => p.evaluate(() => JSON.parse(localStorage.getItem('Ciyu.news.v1')));
  let x = await news();
  eq(x.items.length, 1);
  eq(x.items[0].url, 'https://www.dw.com/en/parks-0');
  const id = x.items[0].id;
  eq(await p.evaluate(() => !!window.broken), false);
  const before = rssCalls.length;
  await load(null, false);
  await includes('.story', 'A greener coast 0');
  eq(before, rssCalls.length);
  await click('newsList');
  eq(await p.locator('.bulletinRow').count(), 1);
  await pop('openArticle', id);
  await includes('.readSource', day);
  await includes('.sourceArticle', 'DW');
  ok(!(await text('.sourceArticle')).includes('Wikipedia'));
  await click('readingPin', id);
  await click('markRead', id);
  await p
    .locator('.wordToken')
    .filter({ hasText: /^park$/i })
    .first()
    .click();
  await click('addClip', 'park');
  eq((await state()).clips.park.id, id);
  await p.locator('.wordToken').filter({ hasText: /^ait$/i }).first().click();
  eq(await el('#manualMeaning').inputValue(), '河中的小岛');
  await el('#manualMeaning').fill('江心小岛');
  await click('addClip', 'ait');
  eq((await state()).extra.ait[3], '江心小岛');
  await click('nav', 'home');
  await load(null, false);
  eq((await state()).webArticles[id].url, 'https://www.dw.com/en/parks-0');
  eq((await state()).clips.park.done, false);
  eq((await state()).extra.ait[3], '江心小岛');
  eq((await state()).clips.ait.done, false);
  ok((await state()).days[day].readings.includes(id));
  badFeed = true;
  await click('newsList');
  await pop('newsUpdate');
  await includes('.newsPanel', '更新失败');
  await pop('close');
  await includes('.story', 'A greener coast 0');
  badFeed = false;
  newsDay = 1;
  await p.clock.setFixedTime(new Date(when(1)));
  await includes('.story', 'A greener coast 1');
  ok((await news()).items[0].id !== id);
  eq(calls.length, callsBefore);
  extraFeed = true;
  await load(data);
  await includes('.newsCap', '时事新闻');
  eq((await news()).items.length, 3);
  await click('readingCenter', 'browse');
  await pop('libraryTab', 'prefs');
  await pop('readingAmount', '3');
  await pop('readingNews', '3');
  await includes('.readingPrefs', '最多放 2 篇');
  await pop('readingApply');
  eq(await p.locator('.newsCap').count(), 2);
  eq(await p.locator('.airCap').count(), 1);
  await click('readingCenter', 'browse');
  await pop('libraryTab', 'prefs');
  await pop('readingRadio');
  await pop('readingApply');
  eq(await p.locator('.newsCap').count(), 3);
  await includes('.story', 'Hubble');
  eq((await state()).prefs.newsCount, 3);
  await load(null, false);
  eq(await p.locator('.newsCap').count(), 3);
  extraFeed = false;
  await click('settings');
  await pop('newsDaily');
  await pop('close');
  eq(await p.locator('.newsCap').count(), 0);
  eq(await btn('newsList').count(), 0);
  await load(null, false);
  eq((await state()).prefs.newsDaily, false);
  eq(await btn('newsList').count(), 0);
}

async function sizing() {
  say('keyboard and touch layout, dark and light, 320–1440px');
  const example = structuredClone(clean);
  example.prefs.goal = 3;
  example.prefs.articles = true;
  example.prefs.readingAmount = 3;
  const date = dayAfter(day, newsDay);
  const keys = ['explore', 'approach', 'balance'];
  example.days[date] = { n: 3, r: 0, recall: 0, q: 0, ok: 0, sec: 0, wrong: [], keys, newKeys: keys, reviewKeys: [] };
  for (const key of keys) example.cards[key] = schedule(null, 2, when(newsDay));
  example.creations = {
    [date]: Object.fromEntries(
      Object.keys(responses).map((k) => [
        k,
        { at: when(newsDay), title: responses[k].title, text: responses[k].body, keys, draft: '' },
      ]),
    ),
  };
  for (const theme of ['light', 'dark']) {
    example.prefs.theme = theme;
    await load(example);
    await includes('.story', 'A greener coast 1');
    for (const width of [320, 390, 768, 1024, 1440]) {
      await p.setViewportSize({ width, height: width < 700 ? 790 : 938 });
      await fit('home ' + width);
      await click('aiStudio');
      await fit('article ' + width);
      await pop('aiMode', 'writing');
      await fit('writing ' + width);
      await pop('aiMode', 'speaking');
      await el('.moreGeneration summary').click();
      await fit('speaking ' + width);
      await pop('aiSettings');
      await fit('settings ' + width);
      await pop('close');
      await click('newsList');
      await fit('news ' + width);
      await pop('close');
      await click('readingCenter', 'browse');
      await pop('libraryTab', 'prefs');
      await fit('prefs ' + width);
      await pop('close');
      await click('search');
      await pop('detail', 'approach');
      await fit('dictionary ' + width);
      await pop('close');
    }
  }
}
async function run() {
  const b = await chromium.launch({
    executablePath: chrome,
    headless: true,
    args: [
      '--mute-audio',
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });
  try {
    p = await b.newPage({
      locale: 'zh-CN',
      timezoneId: 'Asia/Tokyo',
      viewport: { width: 1280, height: 920 },
      acceptDownloads: true,
    });
    p.setDefaultTimeout(6000);
    p.on('pageerror', (e) => errors.push(e.message));
    await p.route(/^https?:/, routeRequest);
    await p.addInitScript(() => {
      const next = sessionStorage.getItem('load_daily');
      if (next) {
        localStorage.setItem('Ciyu.v1', next);
        sessionStorage.removeItem('load_daily');
      }
      window.recordings = [];
      window.playURLs = [];
      const capture = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async (c) => {
        let s = await capture(c);
        recordings.push(...s.getTracks());
        return s;
      };
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function (...args) {
        playURLs.push(this.src);
        return play.apply(this, args);
      };
    });
    await p.clock.setFixedTime(new Date(when(0)));
    await p.goto(url, { waitUntil: 'domcontentloaded' });
    await ready();
    clean = await state();
    clean.prefs.articles = false;
    clean.prefs.name = 'test-person';
    clean.prefs.auto = false;
    clean.prefs.batch = 10;
    clean.prefs.goal = 1;
    await soundAndGuide();
    await reviewBatches();
    await creationChecks();
    await newsChecks();
    await sizing();
    eq(errors, []);
    console.log('PASS', testCount, 'checks,', calls.length, 'simulated requests');
  } catch (e) {
    console.log('Stopped after', testCount, 'checks.', errors, (await text('body')).slice(0, 540));
    throw e;
  } finally {
    await b.close();
  }
}
run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
