// Browser tests run only in fresh, isolated, muted contexts with synthetic audio input.
const { chromium } = require('playwright');
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const url = require('node:url').pathToFileURL(path.resolve(process.argv[2] || 'index.html')).href;
const chromePath =
  process.env.CHROME_PATH ||
  [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ].find((f) => fs.existsSync(f));
const D = JSON.parse(fs.readFileSync('lexicon.json', 'utf8')).dict;
const stateKey = 'Ciyu.v1',
  day = '2026-12-14',
  fixed = (d) => new Date(d + 'T14:00:00+09:00');
let browser,
  p,
  ctx,
  baseline,
  where = '',
  checks = 0,
  errors = [],
  requests = [];
const stage = (s) => console.log('>>', (where = s));
const ok = (v, m) => {
  assert.ok(v, m || where);
  checks++;
};
const eq = (v, b, m) => {
  assert.deepEqual(v, b, m || where);
  checks++;
};
const B = (a, v) => '[data-act="' + a + '"]' + (v == null ? '' : '[data-v="' + v + '"]');
const el = (s) => p.locator(s).first();
const btn = (a, v, prefix = '') => el(prefix + B(a, v) + ':visible');
const click = async (a, v, prefix) => btn(a, v, prefix).click();
const pop = async (a, v) => click(a, v, '#pop ');
const txt = async (s = 'body') => el(s).innerText();
const state = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), stateKey);
const card = async (k) => (await state()).cards[k];
const reload = async () => {
  await p.reload();
  await ready();
};
const ready = async () => {
  await el('html[data-ready=yes]').waitFor({ state: 'attached', timeout: 13000 });
  ok(!(await el('#warning').isVisible()), 'Valid data should be loaded');
};
const grade = async (n) => {
  if (await btn('flip').isVisible()) await click('flip');
  await click('rate', n);
};
const nav = async (v) => click('nav', v);
const word = () => txt('.sessioncard .bigword');
const start = async () => click('begin', 'all');
const open = async (online = false) => {
  if (ctx) await ctx.close();
  ctx = await browser.newContext({
    offline: !online,
    timezoneId: 'Asia/Tokyo',
    viewport: { width: 1336, height: 860 },
    acceptDownloads: true,
  });
  p = await ctx.newPage();
  p.setDefaultTimeout(4300);
  p.on('pageerror', (e) => errors.push(e.stack));
  p.on('request', (r) => {
    if (/^https?:/.test(r.url())) requests.push([r.method(), r.url()]);
  });
  if (online) await p.route(/^https?:/, routeOnline);
  await p.addInitScript(() => {
    let next = sessionStorage.getItem('next-fixture');
    if (next) {
      localStorage.setItem('Ciyu.v1', next);
      sessionStorage.removeItem('next-fixture');
    }
    window.capturedTracks = [];
    window.playedURLs = [];
    window.releaseURLs = [];
    const gu = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      if (window.micDenied) throw new DOMException('simulated', 'NotAllowedError');
      const s = await gu(constraints);
      window.capturedTracks.push(...s.getTracks());
      if (window.lateTrack) await new Promise((resolve) => setTimeout(resolve, 800));
      return s;
    };
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (...args) {
      window.playedURLs.push(this.src);
      return play.apply(this, args);
    };
    const revoke = URL.revokeObjectURL.bind(URL);
    URL.revokeObjectURL = (u) => {
      window.releaseURLs.push(u);
      revoke(u);
    };
  });
  await p.clock.setFixedTime(fixed(day));
  await p.goto(url);
  await ready();
  if (!baseline) baseline = await state();
};
const fixture = async (prefs = {}, x = {}) => {
  let s = structuredClone(baseline);
  s.prefs = { ...s.prefs, auto: false, goal: 1, batch: 5, ...prefs };
  Object.assign(s, x);
  await p.evaluate((v) => sessionStorage.setItem('next-fixture', JSON.stringify(v)), s);
  await reload();
};
const onDay = async (d) => {
  await p.clock.setFixedTime(fixed(d));
  await reload();
};
const noOverflow = async (label) => {
  const x = await p.evaluate(() => ({
    w: innerWidth,
    s: document.documentElement.scrollWidth,
    d: document.querySelector('#pop[open]')?.scrollWidth || 0,
  }));
  ok(x.s <= x.w + 1 && x.d <= x.w + 1, label + ' ' + JSON.stringify(x));
};
async function grades() {
  stage('relearning cycle, undo, reload, interruption and local midnight');
  await fixture();
  await start();
  let k = await word();
  eq(k, 'explore');
  await grade(0);
  eq(await word(), k);
  let c = await card(k);
  ok(c.relearn && !c.hits && c.due === c.last && c.step === -1);
  ok((await state()).errors[k]);
  await grade(2);
  c = await card(k);
  eq(c.hits, 1);
  eq(c.relearn, true);
  ok((await txt()).includes('连续认识 1 / 2'));
  await click('undo');
  eq((await card(k)).hits, 0);
  eq((await card(k)).count, 1);
  await grade(2);
  await click('leave');
  await reload();
  eq((await card(k)).hits, 1);
  await start();
  eq(await word(), k);
  await grade(1);
  c = await card(k);
  ok(c.relearn && !c.hits);
  await grade(2);
  await grade(0);
  eq((await card(k)).hits, 0);
  await grade(2);
  await click('leave');
  await onDay('2026-12-15');
  eq((await card(k)).hits, 1);
  await click('begin', 'due');
  eq(await word(), k);
  await grade(2);
  c = await card(k);
  ok(!c.relearn && !c.retired && c.days >= 2 && c.due > c.last + 86400000);
  eq((await state()).errors[k], undefined);
  ok(await btn('undoLast').isVisible());
  await click('undoLast');
  eq((await card(k)).hits, 1);
  await grade(2);
  await reload();
  eq(await btn('begin', 'due').innerText(), '待复习\n0');
  await onDay(day);
  stage('one direct recall, interleaving, no duplicate cards after undo');
  await fixture({ goal: 5 });
  await start();
  await grade(0);
  const w2 = await word();
  ok(w2 !== k);
  await grade(2);
  eq((await card(w2)).days, 2);
  const w3 = await word();
  ok(w3 !== w2 && w3 !== k);
  await grade(2);
  eq(await word(), k);
  await click('undo');
  eq(await word(), w3);
  await grade(2);
  eq(await word(), k);
  await grade(2);
  await grade(2);
  await grade(2);
  eq(await word(), k);
  await grade(2);
  ok(await btn('undoLast').isVisible());
  eq((await state()).days[day].n, 5);
  eq((await state()).days[day].r, 2);
  stage('familiar words, switching books, manual restoration');
  await fixture();
  await start();
  await grade(1);
  await grade(3);
  c = await card(k);
  ok(c.retired && !c.relearn && c.due === 0);
  await click('undoLast');
  ok((await card(k)).relearn);
  await grade(3);
  await onDay('2030-02-10');
  eq((await card(k)).retired, true);
  await nav('books');
  await click('switch', 'cet6');
  await start();
  ok((await word()) !== k);
  await click('leave');
  await nav('notes');
  await click('notetab', 'retired');
  ok(!(await btn('drilllist').isVisible()));
  ok(!(await btn('listenlist').isVisible()));
  await click('detail', k);
  await pop('restoreWord', k);
  await pop('confirm');
  ok(!(await card(k)).retired);
  await reload();
  await click('begin', 'due');
  eq(await word(), k);
  await grade(2);
  await onDay(day);
  stage('migration of old fuzzy and old very-easy cards');
  const old = {
    ...c,
    grade: 3,
    step: 2,
    days: 7,
    due: c.last + 7 * 86400000,
    last: fixed(day).getTime(),
    first: fixed(day).getTime(),
  };
  for (const f of ['hits', 'retired', 'relearn']) delete old[f];
  let legacy = structuredClone(baseline);
  legacy.prefs.auto = false;
  legacy.prefs.goal = 0;
  delete legacy.reads;
  delete legacy.clips;
  delete legacy.prefs.audio;
  delete legacy.prefs.articles;
  legacy.cards = { [k]: old, [w2]: { ...old, grade: 1 }, [w3]: { ...old, grade: 0 } };
  await fixture({}, legacy);
  await click('begin', 'due');
  ok([w2, w3].includes(await word()));
  await grade(2);
  const migrated = await state();
  eq(migrated.cards[k].retired, false);
  eq(migrated.cards[w2].relearn, true);
  eq(migrated.cards[w3].relearn, true);
  eq(migrated.prefs.audio, 'youdao');
}

const feed = () =>
  p.locator('#readingShelf [data-act=openArticle]').evaluateAll((list) => list.map((b) => b.dataset.v));
const programs = JSON.parse(fs.readFileSync('broadcast/episodes.json', 'utf8'));
const articleList = JSON.parse(fs.readFileSync('articles.json', 'utf8')).articles.concat(programs);
const article = (k) => articleList.find((a) => a.id === k);
const todayClips = async () => Object.keys((await state()).clips);
async function reading() {
  stage('reading selected by date and wordbook; rotating topics');
  await open();
  await fixture({ goal: 0 });
  let cards = await feed();
  eq(cards.length, 3);
  eq(new Set(cards.map((k) => article(k).theme)).size, 3);
  await reload();
  eq(await feed(), cards);
  await onDay('2026-12-16');
  ok((await feed()).join() !== cards.join());
  await onDay(day);
  await nav('books');
  await click('switch', 'zk');
  const easy = await feed();
  await nav('books');
  await click('switch', 'gre');
  let harder = await feed();
  ok(easy.join() !== harder.join());
  await nav('books');
  await click('switch', 'cet4');
  eq(await feed(), cards);
  stage('tap a word, cancel, re-add, save context, mark as read and resume');
  await click('openArticle', cards[0]);
  const tokens = p.locator('.wordToken');
  ok((await tokens.count()) > 40);
  await click('readingTargets');
  ok((await p.locator('.isMarked .wordToken.inBook').count()) > 0);
  await click('readingTargets');
  ok((await el('.readSource a').getAttribute('href')).includes('wikipedia.org'));
  let idx = await tokens.evaluateAll((els) => els.findIndex((b) => b.textContent.toLowerCase() === 'computers'));
  if (idx === -1) {
    const labels = await tokens.allTextContents();
    idx = labels.findIndex((t) => t.length > 4 && Object.hasOwn(D, t.toLowerCase()));
  }
  ok(idx >= 0);
  let form = await tokens.nth(idx).innerText();
  await tokens.nth(idx).click();
  const add = btn('addClip');
  const key = await add.getAttribute('data-v');
  ok(key);
  if (form.toLowerCase() === 'computers') eq(key, 'computer');
  await add.click();
  eq(await todayClips(), [key]);
  let c = (await state()).clips[key];
  ok(c.text.toLowerCase().includes(form.toLowerCase()));
  eq(c.id, cards[0]);
  ok(!c.done);
  await click('removeClip', key);
  eq(await todayClips(), []);
  await click('pointWord', idx);
  await click('addClip', key);
  await click('oralFromRead');
  eq(await el('#practiceFrom').inputValue(), 'selected');
  await pop('close');
  await click('markRead', cards[0]);
  ok((await state()).reads[cards[0]]);
  eq((await state()).days[day].readings, [cards[0]]);
  await nav('home');
  await reload();
  eq(await todayClips(), [key]);
  ok((await state()).reads[cards[0]]);
  await click('date', day);
  ok((await txt('#pop')).includes(article(cards[0]).title));
  await pop('openArticle', cards[0]);
  await click('markRead', cards[0]);
  eq((await state()).days[day].readings, []);
  await click('markRead', cards[0]);
  await nav('home');
  await click('readHistory');
  await pop('openArticle', cards[0]);
  ok((await txt('.readBanner')).includes(article(cards[0]).title));
  await click('begin', 'clips');
  eq((await word()).toLowerCase(), key);
  await click('flip');
  ok((await txt('.usageItem')).includes('阅读摘句'));
  ok((await txt('.usageItem')).includes(form));
  await grade(1);
  ok((await card(key)).relearn);
  ok((await state()).clips[key].done);
  await click('undo');
  ok(!(await state()).clips[key].done);
  eq(await card(key), undefined);
  await grade(2);
  let st = await state();
  eq(st.days[day].n, 1);
  eq(st.days[day].bonus, 1);
  ok(st.clips[key].done);
  await reload();
  eq((await btn('begin', 'new').innerText()).replace(/\s/g, ''), '待学新词0');
  await nav('notes');
  await click('notetab', 'clips');
  ok((await txt('#listbody')).toLowerCase().includes(key));
  await nav('lab');
  await click('mode', 5);
  await el('#practiceFrom').selectOption('clips');
  ok(!(await btn('play').isDisabled()));
  await click('play');
  ok((await txt()).toLowerCase().includes(key));
  await click('oralDirect');
  await click('oralJudge', 1);
  await click('next');
  eq((await card(key)).last, st.cards[key].last);
  eq((await state()).days[day].spokenOk, 1);
  await reload();
  await nav('lab');
  ok((await txt()).includes('自评通过 1 词'));
  await click('listenSetup');
  await el('#listenFrom').selectOption('clips');
  eq(await el('#listenFrom').inputValue(), 'clips');
  await pop('close');
  stage('reading bonus does not replace normal words and retired words stay exempt');
  let fresh = {
    at: fixed(day).getTime(),
    text: 'This is the first time we explore the coast.',
    title: 'The coast',
    id: cards[0],
    done: false,
  };
  await fixture({ goal: 2 }, { clips: { explore: fresh } });
  eq((await btn('begin', 'new').innerText()).replace(/\s/g, ''), '待学新词3');
  await start();
  eq(await word(), 'explore');
  await grade(3);
  await click('leave');
  eq((await btn('begin', 'new').innerText()).replace(/\s/g, ''), '待学新词2');
  await nav('lab');
  await click('mode', 5);
  await el('#practiceFrom').selectOption('clips');
  ok(await btn('play').isDisabled());
  await pop('close');
  await click('listenSetup');
  ok(await el('#listenFrom option[value="clips"]').isDisabled());
}
async function soundTests() {
  stage('all embedded unmodified recordings can be decoded and are not silent');
  await open();
  await fixture({ audio: 'device', auto: false });
  const audio = JSON.parse(fs.readFileSync('sense-recordings.json', 'utf8'));
  const results = await p.evaluate(async (rows) => {
    const ctx = new OfflineAudioContext(1, 8000, 16000),
      times = [];
    for (const { data } of rows) {
      const buf = Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer;
      const out = await ctx.decodeAudioData(buf),
        values = out.getChannelData(0);
      let peak = 0,
        e = 0;
      for (const n of values) {
        peak = Math.max(Math.abs(n), peak);
        e += n * n;
      }
      times.push([out.duration, peak, Math.sqrt(e / values.length)]);
    }
    return times;
  }, Object.values(audio));
  eq(results.length, Object.keys(audio).length);
  for (const [i, [time, peak, rms]] of results.entries()) {
    ok(
      time > 0.15 && time < 11 && peak > 0.015 && rms > 0.0008,
      JSON.stringify([Object.keys(audio)[i], time, peak, rms]),
    );
  }
  console.log('Decoded', results.length, 'recordings');
  stage('correct heteronym for comparing, IPA, sample, sentence and accent');
  await click('search');
  await el('#q').fill('record');
  await pop('detail', 'record');
  const selected = JSON.parse(fs.readFileSync('sense-audio.json', 'utf8')).record;
  if (!selected.every((a) => audio[a.url])) return;
  const altVoice = () => p.locator('#pop [data-act=pinVoice][data-index="1"]');
  await altVoice().click();
  eq((await state()).senses.record, 1);
  await reload();
  await click('search');
  await el('#q').fill('record');
  await pop('detail', 'record');
  eq(await altVoice().getAttribute('aria-pressed'), 'true');
  await altVoice().click();
  ok(!Object.hasOwn((await state()).senses, 'record'));
  const urlFor = (i) => 'data:' + audio[selected[i].url].mime + ';base64,' + audio[selected[i].url].data;
  await el('#pop .pronline [data-act=speak]').click();
  await waitText('#pop .audioSource', '分义原声');
  ok(await p.evaluate((u) => playedURLs.at(-1) === u, urlFor(0)));
  stage('A contrast example remains available after changing a preferred reading');
  await altVoice().click();
  await pop('allEx', 'record');
  const pair = p.locator('#pop .usageItem').filter({ hasText: 'Please record your voice.' });
  eq(await pair.count(), 1);
  await pair.locator(B('pinEx')).click();
  await pop('back');
  await altVoice().click();
  await reload();
  await click('search');
  await el('#q').fill('record');
  await pop('detail', 'record');
  eq(await txt('#pop .pronline .phon'), '/rɪˈkɔːrd/');
  ok((await txt('#pop .sampleBox')).includes('Please record your voice.'));
  await el('#pop .pronline [data-act=speak]').click();
  await waitText('#pop .audioSource', '分义原声');
  ok(await p.evaluate((u) => playedURLs.at(-1) === u, urlFor(1)));
  await pop('allEx', 'record');
  await pair.locator(B('pinEx')).click();
  await pop('back');
  eq(await txt('#pop .pronline .phon'), '/ˈrekɚd/');
  await p.locator('#pop [data-act=drillVariant]').nth(1).click();
  await waitText('.audioSource', '分义原声');
  ok((await txt('.oralIdentity')).includes('rɪˈkɔːrd'));
  ok(await p.evaluate((u) => playedURLs.at(-1) === u, urlFor(1)));
  await click('phoneticGuide');
  ok((await txt('#pop')).includes('录制'));
  await pop('phoneticSlow', 'record');
  await waitText('#pop .audioSource', '分义原声');
  ok(await p.evaluate((u) => playedURLs.at(-1) === u, urlFor(1)));
  await pop('close');
  await click('oralVariant');
  ok((await txt('.oralIdentity')).includes('ˈrekɚd'));
  await waitText('.audioSource', '分义原声');
  ok(await p.evaluate((u) => playedURLs.at(-1) === u, urlFor(0)));
  await click('oralSwap');
  ok((await txt('.oralIdentity')).includes('world record'));
  await p.setViewportSize({ width: 320, height: 670 });
  await noOverflow('spoken heteronym');
  await click('oralSwap');
  await click('oralStart');
  await btn('oralEnd').waitFor();
  await p.waitForTimeout(550);
  await click('oralEnd');
  await btn('oralReplay').waitFor();
  ok(!(await btn('oralVariant').isVisible()));
  await click('oralCompare');
  ok(await p.evaluate((u) => playedURLs.includes(u), urlFor(0)));
  await click('oralJudge', 1);
  await click('next');
  eq((await state()).days[day].spokenOk, 1);
}
async function pinTests() {
  stage('favorite examples follow learner across wordbooks, quizzes, listening and speech');
  await open(true);
  await fixture({ goal: 1, articles: false });
  await start();
  await click('flip');
  await click('allEx');
  const list = p.locator('#moreExamples .usageItem'),
    pinAt = (i) => list.nth(i).locator(B('pinEx')).click();
  const selection = await list.nth(1).locator('.exEnglish>span').innerText();
  await pinAt(1);
  eq((await state()).exPins.explore.text, selection);
  await pop('close');
  ok((await txt('.sampleBox')).includes(selection));
  await reload();
  await nav('books');
  await click('switch', 'zk');
  await nav('notes');
  await click('notetab', 'pins');
  eq(await txt('.pinRow .exEnglish>span'), selection);
  await click('mask');
  ok(await btn('revealPin').isVisible());
  await click('revealPin');
  ok(!(await btn('revealPin').isVisible()));
  await click('playEx');
  await p.waitForFunction(() => playedURLs.some((x) => x.includes('audio.tatoeba.org')));
  await click('listenlist');
  eq(await el('#readParts').inputValue(), 'ex');
  await pop('close');
  await click('shadowPins');
  eq(await btn('sentencePractice').getAttribute('aria-checked'), 'true');
  await pop('sentencePractice');
  eq(await btn('sentencePractice').getAttribute('aria-checked'), 'false');
  await pop('sentencePractice');
  await pop('play');
  ok((await txt('.oralIdentity')).includes(selection));
  eq((await state()).prefs.sentencePractice, false);
  await reload();
  await nav('lab');
  await click('mode', 4);
  await el('#practiceFrom').selectOption('pins');
  await pop('play');
  ok((await txt('.question')).includes("I think that's an option"));
  await reload();
  await nav('notes');
  await click('notetab', 'pins');
  await click('allEx');
  await pop('findExamples');
  await waitText('#moreWeb', '已补充 2 句在线例句');
  const fetched = await list.last().locator('.exEnglish>span').innerText();
  await pinAt(-1);
  eq((await state()).exPins.explore.type, 'wiki');
  await reload();
  await nav('notes');
  await click('notetab', 'pins');
  eq(await txt('.pinRow .exEnglish>span'), fetched);
  await el('#findlist').fill('canoe');
  eq(await p.locator('.pinRow').count(), 1);
  await el('#findlist').fill('');
  await p.setViewportSize({ width: 320, height: 680 });
  await noOverflow('pins notebook narrow');
  await click('allEx');
  await noOverflow('saved example small screen');
  await el('#pop [data-act=pinEx][aria-pressed=true]').click();
  await pop('close');
  eq((await state()).exPins.explore, undefined);
  eq(await p.locator('.pinRow').count(), 0);
}
async function phrases() {
  stage('phrase recognition, manual range, contextual quiz and mobile lookup');
  await open();
  await fixture({ goal: 0, articles: false });
  const id = 'simple-564928',
    term = 'machine learning';
  if (!(await feed()).includes(id)) {
    await click('readingCenter');
    await el('#readingSearch').fill(term);
    await pop('openArticle', id);
  } else await click('openArticle', id);
  await click('pointWord', 0);
  await click('otherEdition', 'en-233488');
  ok((await txt('.readingFrom')).includes('English Wikipedia') && !(await txt('.readingFrom')).includes('Simple'));
  await click('markRead', 'en-233488');
  eq((await state()).days[day].readings, ['en-233488']);
  await click('otherEdition', id);
  ok((await txt('.readingFrom')).includes('Simple'));
  ok(!(await state()).reads[id]);
  eq(await p.locator('.wordToken.chosen').count(), 1);
  eq((await btn('phrasePick').innerText()).trim().toLowerCase(), term);
  await click('phrasePick');
  eq(await btn('addClip').getAttribute('data-v'), term);
  eq(await p.locator('.wordToken.chosen').count(), 2);
  await click('phraseBack');
  eq(await btn('addClip').getAttribute('data-v'), 'machine');
  await click('phraseStart');
  await click('pointWord', 10);
  ok(await el('.rangeActive').isVisible());
  await click('pointWord', 1);
  eq(await btn('addClip').getAttribute('data-v'), term);
  await click('addClip', term);
  eq(await todayClips(), [term]);
  eq((await state()).clips[term].surface, 'Machine learning');
  ok((await p.locator('.wordToken.pickedWord').count()) >= 2);
  await click('removeClip', term);
  eq(await todayClips(), []);
  eq(await p.locator('.wordToken.pickedWord').count(), 0);
  await click('pointWord', 1);
  await click('phraseStart');
  await click('pointWord', 0);
  await click('addClip', term);
  await reload();
  await click('openArticle', id);
  ok((await p.locator('.wordToken.pickedWord').count()) >= 2);
  await click('blankFromRead');
  eq(await el('#practiceFrom').inputValue(), 'selected');
  await pop('play');
  ok(!(await txt('.question')).toLowerCase().includes(term));
  eq(await txt('#toast'), '');
  ok((await txt('.question')).includes('gives computers'));
  const options = p.locator('.choice span:nth-child(2)');
  const labels = await options.allTextContents();
  eq(labels.length, 4);
  eq(new Set(labels).size, 4);
  ok(
    labels.every((x) => x.includes(' ')),
    JSON.stringify(labels),
  );
  await click('answer', labels.indexOf(term));
  eq(await txt('.blank'), 'Machine learning');
  ok((await txt('.question')).includes('Machine learning'));
  ok((await btn('example').isVisible()) && (await btn('clozeTranslate').isVisible()));
  await click('next');
  await reload();
  await p.setViewportSize({ width: 360, height: 780 });
  await click('openArticle', id);
  await click('pointWord', 2);
  await click('phraseStart');
  await click('pointWord', 3);
  await noOverflow('mobile range');
  eq(await p.locator('.wordToken.chosen').count(), 2);
  ok(await el('#manualMeaning').isVisible());
  await el('#manualMeaning').fill('给计算机……');
  await click('addClip');
  ok((await state()).extra['gives computers']);
  eq((await todayClips()).length, 2);
  await reload();
  ok((await state()).clips['gives computers'].text.startsWith('Machine learning'));
}
async function speaking() {
  stage('microphone recording with fake input, release, replay, comparison, auto-stop and self-assessment');
  await fixture({ goal: 1, auto: false });
  await nav('lab');
  await click('mode', 5);
  await click('play');
  ok(await btn('oralStart').isVisible());
  eq(await p.evaluate(() => window.capturedTracks.length), 0);
  const before = requests.length;
  await click('oralStart');
  await btn('oralEnd').waitFor();
  await p.waitForTimeout(540);
  eq(await p.evaluate(() => window.capturedTracks.at(-1).readyState), 'live');
  await click('oralEnd');
  await btn('oralReplay').waitFor();
  eq(await p.evaluate(() => window.capturedTracks.at(-1).readyState), 'ended');
  await click('oralReplay');
  const blob = await p.evaluate(() => window.playedURLs.at(-1));
  ok(blob.startsWith('blob:'));
  await click('oralStart');
  await btn('oralEnd').waitFor();
  ok(await p.evaluate((u) => releaseURLs.includes(u), blob));
  await btn('oralReplay').waitFor({ timeout: 11200 });
  eq(await p.evaluate(() => window.capturedTracks.every((t) => t.readyState === 'ended')), true);
  await click('oralReplay');
  const b2 = await p.evaluate(() => window.playedURLs.at(-1));
  ok(b2 !== blob);
  await click('oralJudge', '0');
  ok(await p.evaluate((u) => releaseURLs.includes(u), b2));
  ok(!JSON.stringify(await state()).includes('blob:'));
  eq(Object.keys((await state()).errors).length, 1);
  await click('next');
  ok(await btn('oralStart').isVisible());
  eq(requests.slice(before).filter((r) => r[0] !== 'GET').length, 0);
  await p.evaluate(() => (window.micDenied = true));
  await click('oralStart');
  await el('text=没有麦克风权限').waitFor();
  await click('oralDirect');
  await click('oralJudge', 1);
  await click('next');
  eq(Object.keys((await state()).cards).length, 0);
  await p.evaluate(() => {
    window.micDenied = false;
    window.lateTrack = true;
  });
  await click('oralStart');
  await click('oralCancel');
  await p.waitForTimeout(1120);
  ok(await p.evaluate(() => window.capturedTracks.every((t) => t.readyState === 'ended')));
  await p.evaluate(() => (window.lateTrack = false));
  await click('oralStart');
  await btn('oralEnd').waitFor();
  await click('leave');
  ok(await p.evaluate(() => window.capturedTracks.every((t) => t.readyState === 'ended')));
  await pop('confirm');
  ok(await btn('mode', '5').isVisible());
}

const wav = () => {
  const n = 4000,
    w = Buffer.alloc(n * 2 + 44);
  w.write('RIFF');
  w.writeUInt32LE(w.length - 8, 4);
  w.write('WAVEfmt ', 8);
  w.writeUInt32LE(16, 16);
  w.writeUInt16LE(1, 20);
  w.writeUInt16LE(1, 22);
  w.writeUInt32LE(16000, 24);
  w.writeUInt32LE(32000, 28);
  w.writeUInt16LE(2, 32);
  w.writeUInt16LE(16, 34);
  w.write('data', 36);
  w.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) w.writeInt16LE(Math.round(2000 * Math.sin(i * 0.171)), 44 + i * 2);
  return w;
};
let delayOxford = false,
  breakOxford = false,
  breakWiki = false,
  breakGoogle = false,
  holdSimple = null;
const routeOnline = async (route) => {
  const u = new URL(route.request().url()),
    h = u.hostname;
  const headers = { 'access-control-allow-origin': '*', 'cache-control': 'no-store' };
  const reply = (obj) =>
    route.fulfill({ status: 200, headers, contentType: 'application/json', body: JSON.stringify(obj) });
  if (h.endsWith('.wikipedia.org')) {
    if (u.searchParams.has('generator') || u.searchParams.get('pageids') === '9977553311')
      return routeDiscover(route, u, reply);
    const held = h === 'simple.wikipedia.org' && holdSimple;
    if (held) await held;
    const ids = u.searchParams.get('pageids').split('|');
    return reply({
      query: {
        pages: ids.map((s) => {
          const a = article(h.split('.')[0] + '-' + s);
          return {
            title: a.title,
            lastrevid: a.rev + 1,
            pageid: Number(s),
            ns: 0,
            extract: breakWiki
              ? '<script>doSomething()</script>'
              : held
                ? 'This new paragraph is part of a revised edition. ' + a.text
                : a.text,
          };
        }),
      },
    });
  }
  if (u.pathname === '/translate_a/single') return reply([[['有用的参考译文。']]]);
  if (h === 'api.dictionaryapi.dev')
    return reply([
      {
        license: { name: 'CC BY-SA 3.0', url: 'https://creativecommons.org/licenses/by-sa/3.0/' },
        meanings: [{ definitions: [{ example: 'The volunteers will explore the local park together.' }] }],
      },
    ]);
  if (h === 'en.wiktionary.org')
    return reply({ en: [{ definitions: [{ examples: ['We decided to explore the northern shore by canoe.'] }] }] });
  if (delayOxford && h.includes('oxfordlearners')) {
    await new Promise((r) => setTimeout(r, 3860));
    return route.abort('timedout').catch(() => {});
  }
  if ((breakOxford && h.includes('oxfordlearners')) || (breakGoogle && h === 'ssl.gstatic.com'))
    return route.abort('failed');
  if (
    /\.(?:mp3|ogg|oga|wav)$/.test(u.pathname) ||
    u.pathname.includes('dictvoice') ||
    u.pathname.includes('translate_tts')
  )
    return route.fulfill({ status: 200, headers, contentType: 'audio/wav', body: wav() });
  return route.abort('failed');
};
const waitText = async (s, t) => {
  await p.locator(s).filter({ hasText: t }).first().waitFor({ state: 'attached', timeout: 6000 });
  checks++;
};
async function online() {
  stage('online feed, translation, rejected malformed content, safe cache');
  await open(true);
  await waitText('#readingShelf', '今日已更新');
  const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem('Ciyu.articles.v2')));
  let r = await saved();
  eq(r.items.length, 3);
  eq(r.items.filter((a) => a.id.startsWith('voa-')).length, 1);
  ok(r.items.every((a) => (article(a.id).radio ? !a.live : a.live && a.rev === article(a.id).rev + 1)));
  const first = r.items[0],
    id = first.id;
  await click('openArticle', id);
  ok((await txt('.readSource')).includes('在线节选'));
  await click('readTranslate', 0);
  await waitText('.paraMeaning', '有用的参考译文');
  await click('readTranslate', 0);
  ok(!(await el('.paraMeaning').isVisible()));
  await click('sayParagraph', 0);
  await waitText('.audioSource', '在线合成');
  await nav('home');
  breakWiki = true;
  await click('refreshFeed');
  await waitText('#readingShelf', '已载入节选');
  ok(!(await saved()).items.some((a) => a.text.includes('<script>')));
  breakWiki = false;
  stage('word pronunciation, explicit Oxford US/UK and failover, morphology, examples and attribution');
  await fixture({ goal: 1, audio: 'oxford', audioRevision: 1 });
  await start();
  await click('speak');
  await waitText('.audioSource', '牛津词典 · 美');
  breakOxford = true;
  await click('speak');
  await waitText('.audioSource', 'Google 词典 · 美');
  breakOxford = false;
  await click('flip');
  ok((await txt('.compactMorph')).includes('ex-'));
  ok((await txt('.compactMorph')).includes('记忆'));
  const initial = await txt('.usageItem');
  await click('siblingEx');
  ok((await txt('.usageItem')) !== initial);
  await click('detail', 'explore', '.expandline ');
  eq(await p.locator('#pop .partUnit').count(), 2);
  await el('#pop .wordOrigins summary').click();
  ok((await txt('.wordOrigins')).includes('拉丁语'));
  ok((await txt('.wordOrigins p')).includes('explōrāre'));
  await pop('translateOrigin');
  await waitText('.originZh', '有用的参考译文');
  await el('#pop .wordOrigins summary').click();
  await el('#pop [data-act=directAudio][data-accent=uk]').click();
  await waitText('#pop .audioSource', '牛津词典 · 英');
  await el('#pop [data-act=directAudio][data-accent=us]').click();
  await waitText('#pop .audioSource', '牛津词典 · 美');
  breakOxford = true;
  breakGoogle = true;
  await el('#pop [data-act=directAudio][data-accent=uk]').click();
  await waitText('#pop .audioSource', '有道词典 · 英');
  breakOxford = false;
  breakGoogle = false;
  await pop('allEx', 'explore');
  const list = p.locator('#moreExamples .usageItem');
  let count = await list.count();
  ok(count >= 3);
  await list.filter({ hasText: '真人原声' }).first().locator(B('playEx')).click();
  await waitText('#pop .audioSource', 'Tatoeba 原声');
  await pop('synthEx');
  await waitText('#pop .audioSource', '在线合成');
  await pop('findExamples');
  await waitText('#moreWeb', '已补充 2 句在线例句');
  eq(await list.count(), count + 2);
  eq(await txt('#moreExamples .pinAlign>small'), '1 / ' + (count + 2));
  await list.last().locator(B('translateEx')).click();
  await waitText('.usageItem .translation', '参考译文');
  stage('noun and verb have independent audio, source credits and example speech');
  await reload();
  await click('search');
  await el('#q').fill('record');
  await pop('detail', 'record');
  eq(await p.locator('#pop .readAs [data-act=listenVariant]').count(), 2);
  ok((await txt('.readAs')).includes('Dvortygirl'));
  for (const [i, part] of ['noun', 'verb'].entries()) {
    await p.locator('#pop .readAs [data-act=listenVariant]').nth(i).click();
    await waitText('#pop .audioSource', '分义原声');
    const raw = await p.evaluate(() => playedURLs.at(-1));
    const desc = JSON.parse(fs.readFileSync('sense-audio.json')).record[i];
    ok(desc.url.endsWith('record-' + part + '.ogg'));
    const cache = JSON.parse(fs.readFileSync('sense-recordings.json'))[desc.url];
    ok(cache ? raw === 'data:' + cache.mime + ';base64,' + cache.data : raw === desc.url);
  }
  await pop('soundSense', 'record');
  await waitText('#pop .audioSource', '在线合成');
  await reload();
  await nav('lab');
  await click('mode', 5);
  await click('play');
  await click('oralListen', 'slow');
  await waitText('.audioSource', '词典');
  const b = await p.evaluate(() => window.playedURLs.length);
  await click('oralStart');
  await btn('oralEnd').waitFor();
  await p.waitForTimeout(620);
  await click('oralEnd');
  await click('oralCompare');
  await p.waitForFunction((n) => window.playedURLs.length >= n + 2 && playedURLs.at(-1)?.startsWith('blob:'), b, {
    timeout: 5500,
  });
  const recent = await p.evaluate(() => playedURLs.slice(-2));
  ok(recent[0].startsWith('https://') && recent[1].startsWith('blob:'));
  ok(requests.every(([method]) => method === 'GET'));
  ok(!requests.some(([, path]) => /Ciyu\.v1|audio%2Fwebm|blob:|%E5%B2%9B%E4%B8%BB/i.test(path)));
  await click('oralJudge', 1);
  stage('blind shadowing, replay both voices automatically, reveal and reset per question');
  await reload();
  await nav('lab');
  await click('mode', 5);
  await el('#practiceFrom').selectOption('book');
  await pop('blindPractice');
  await pop('echoCompare');
  await pop('play');
  ok(!(await el('.oralIdentity .bigword').isVisible()));
  ok((await state()).prefs.blindPractice && (await state()).prefs.echoCompare);
  await click('oralListen', 'normal');
  await waitText('.oralCard .audioSource', '词典');
  const startCount = await p.evaluate(() => playedURLs.length);
  await click('oralStart');
  await btn('oralEnd').waitFor();
  await p.waitForTimeout(600);
  await click('oralEnd');
  await p.waitForFunction(
    (n) => window.playedURLs.length >= n + 2 && playedURLs.at(-1)?.startsWith('blob:'),
    startCount,
    { timeout: 6000 },
  );
  ok(await el('.oralIdentity .bigword').isVisible());
  await click('oralJudge', 1);
  await click('next');
  ok(!(await el('.oralIdentity .bigword').isVisible()));
  await click('oralReveal');
  ok(await el('.oralIdentity .bigword').isVisible());
  stage('whole sentence shadowing with blind replay and per-question switching');
  await fixture({ goal: 0, auto: false, articles: false });
  await click('openArticle');
  await click('pointWord', '0');
  await click('addClip');
  await click('oralFromRead');
  await pop('sentencePractice');
  await pop('blindPractice');
  await pop('play');
  ok((await state()).prefs.sentencePractice);
  ok(!(await el('.oralLine').isVisible()));
  await click('oralReveal');
  ok(await el('.oralLine').isVisible());
  ok((await txt('.oralCard')).includes('20 秒'));
  let sWord = Object.keys((await state()).clips)[0];
  eq(await txt('.oralLine'), (await state()).clips[sWord].text);
  await click('oralSwap');
  await click('oralReveal');
  ok(await el('.oralIdentity .bigword').isVisible());
  ok((await txt('.oralCard')).includes('8 秒'));
  await click('oralSwap');
  await click('oralStart');
  await btn('oralEnd').waitFor();
  ok((await txt('.micClock')).includes('20 秒'));
  await p.waitForTimeout(610);
  await click('oralEnd');
  await btn('oralCompare').waitFor();
  ok(await el('.oralLine').isVisible());
  ok(!(await btn('oralSwap').isVisible()));
  await click('oralCompare');
  await p.waitForFunction(() => playedURLs.at(-1)?.startsWith('blob:'));
  await click('oralJudge', 1);
  eq((await state()).days[day].spokenOk, 1);
  stage('Continuous listening plays the five displayed words exactly once, in order');
  await fixture({ articles: false, auto: false, audio: 'oxford', audioRevision: 1 });
  await nav('lab');
  await click('listenSetup');
  await el('#readParts').selectOption('en');
  await el('#listenCount').selectOption('5');
  await click('listenNow');
  await p.locator('.listenoverlay').filter({ hasText: '本组播放完毕' }).waitFor({ timeout: 12000 });
  const tracksPlayed = await p.evaluate(() => playedURLs.map((u) => u.split('/').pop().split('__')[0]));
  const firstBook = JSON.parse(fs.readFileSync('lexicon.json', 'utf8')).books.find((b) => b.id === 'cet4');
  eq(tracksPlayed, firstBook.words.slice(0, 5));
  await click('exitlisten');
  stage('A delayed dictionary switches to another source; stale callbacks stay silent.');
  await fixture({ auto: false, goal: 2, articles: false, audio: 'oxford', audioRevision: 1 });
  delayOxford = true;
  await start();
  const at = Date.now();
  await click('speak');
  await waitText('.audioSource', '正在载入牛津词典');
  await waitText('.audioSource', 'Google 词典 · 美');
  ok(Date.now() - at < 3800, 'dictionary fallback was slow');
  await grade(2);
  await click('speak');
  await waitText('.audioSource', 'Google 词典 · 美');
  eq(await p.evaluate(() => playedURLs.filter((url) => url.includes('oxfordlearners')).length), 1);
  await p.waitForTimeout(1600);
  eq(await p.evaluate(() => playedURLs.filter((url) => url.includes('ssl.gstatic')).length), 2);
  delayOxford = false;
  stage('opt-out respects local-only voice and article choices');
  let prev = requests.length;
  await fixture({ audio: 'device', articles: false, auto: false });
  await start();
  await click('speak');
  await click('flip');
  await click('playEx');
  await p.waitForTimeout(210);
  eq(requests.length, prev);
}
async function libraryChecks() {
  stage('article catalog, reading list and topical preferences persist across launches');
  await open(false);
  await fixture({ goal: 0, articles: false });
  const ids = await feed();
  await click('readingCenter');
  await pop('libraryPage', 1);
  ok((await txt('.libraryPager')).includes('第 2'));
  await el('#readingGrade').selectOption('simple');
  await el('#readingTheme').selectOption('0');
  await el('#readingSearch').fill('whale');
  ok((await txt('#libraryBody')).includes('鲸'));
  const entry = await btn('openArticle', null, '#pop ').getAttribute('data-v');
  ok(entry.startsWith('simple-'));
  eq(article(entry).theme, 0);
  await pop('readingPin', entry);
  ok((await state()).readingPins[entry]);
  await el('#readingSearch').fill('zzzzzz-nothing-xxxxxx');
  await pop('libraryClear');
  ok((await txt('#libraryBody')).includes(articleList.length + ' 篇'));
  await pop('libraryTab', 'saved');
  await pop('openArticle', entry);
  ok((await txt('.readBanner')).includes(article(entry).title));
  await click('readingPin');
  ok(!(await state()).readingPins[entry]);
  await click('readingPin');
  await nav('home');
  await click('readingCenter');
  await pop('libraryTab', 'prefs');
  await pop('readingStep', '-8');
  await pop('topicBoost', 0);
  const preview = await p.locator('.articlePreview b').allInnerTexts();
  await pop('readingApply');
  const current = await feed();
  ok(ids.join() !== current.join());
  eq(article(current[0]).theme, 0);
  eq(
    current.map((id) => article(id).zh),
    preview,
  );
  await reload();
  eq(await feed(), current);
  eq((await state()).prefs.readingStep, -8);
  eq((await state()).prefs.readingTopic, 0);
  await click('readingCenter');
  await pop('libraryTab', 'saved');
  await pop('readingPin', entry);
  eq(Object.keys((await state()).readingPins), []);
  await pop('libraryTab', 'prefs');
  await pop('readingStep', '0');
  await pop('topicBoost', '-1');
  await pop('readingApply');
  eq(await feed(), ids);
}
async function compact() {
  stage('reading, flashcards, morphology and speaking at phone and tablet widths in light and dark themes');
  await open(false);
  await fixture({ theme: 'dark' });
  for (const [width, height] of [
    [320, 680],
    [390, 844],
    [768, 920],
    [1400, 900],
  ]) {
    await p.setViewportSize({ width, height });
    await reload();
    await noOverflow('home');
    await click('readingCenter');
    await noOverflow('reading catalog');
    await pop('libraryTab', 'prefs');
    await noOverflow('topic choices');
    await pop('close');
    await click('openArticle');
    await click('readSize', '2');
    await noOverflow('article');
    await click('pointWord', 2);
    await noOverflow('word-inspector');
    if (width <= 850) {
      const current = await btn('markRead').getAttribute('data-v');
      await click('markRead', current);
      ok((await state()).days[day].readings.includes(current));
      await click('markRead', current);
      ok(!(await state()).days[day].readings.includes(current));
    }
    await click('dismissWord');
    await click('readSize', '-2');
    await nav('home');
    await start();
    await click('flip');
    await noOverflow('answer');
    const rates = await p.locator(B('rate')).evaluateAll((list) =>
      list.map((x) => {
        let r = x.getBoundingClientRect();
        return [r.x, r.width, r.height];
      }),
    );
    eq(rates.length, 4);
    ok(rates.every(([x, w, h]) => x >= 0 && w >= 45 && h >= 40 && x + w <= width + 1));
    await click('detail', 'explore', '.expandline ');
    await noOverflow('morphology');
    await pop('allEx', 'explore');
    await noOverflow('usage');
    await reload();
    await nav('lab');
    await click('mode', 5);
    await noOverflow('configuration');
    await click('play');
    await click('oralDirect');
    await noOverflow('speaking');
    ok(await btn('oralJudge', 1).isVisible());
  }
}

async function familyTest() {
  stage('family study: morpheme index, alternate meanings, filters, cross-scope practice');
  await open(false);
  await fixture();
  await start();
  await click('flip');
  await click('familySee', 'ex-');
  ok((await txt('#dlgtitle')).includes('一起记单词'));
  ok(!(await btn('familyDrill').isVisible()));
  await pop('familyHome');
  await pop('familyType', 'suffix');
  ok(await btn('familySee', '-able', '#pop ').isVisible());
  await el('#familySearch').fill('搬运');
  await pop('familySee', 'port');
  ok((await txt('#pop')).includes('transport'));
  ok(!(await txt('#pop')).includes('seaport'));
  await pop('familyScope', 'learned');
  ok((await txt('#pop')).includes('暂无') || (await txt('#pop')).includes('暂时没有'));
  await pop('close');
  eq(await word(), 'explore');
  await click('leave');
  await nav('lab');
  await click('familyHome');
  await el('#familySearch').fill('port');
  await pop('familySee', 'port@harbor');
  ok((await txt('#pop')).includes('seaport'));
  await pop('back');
  await pop('familySee', 'port');
  await pop('familyPage', 1);
  ok((await txt('#pop')).includes('2 /'));
  await pop('familyScope', 'book');
  ok(
    !(await btn('familyPage', -1)
      .isEnabled()
      .catch(() => false)) || (await btn('familyPage', -1).isDisabled()),
  );
  await pop('familyDrill');
  eq(await el('#practiceFrom').inputValue(), 'selected');
  await pop('switchmode', 5);
  await pop('play');
  ok((await txt('.oralIdentity')).toLowerCase().includes('port'));
  await click('oralDirect');
  await click('oralJudge', 1);
  await click('next');
  await p.setViewportSize({ width: 320, height: 720 });
  await reload();
  await nav('lab');
  await click('familyHome');
  await noOverflow('family catalog');
  await pop('familySee', 'dict');
  await noOverflow('family details');
  await pop('familyListen');
  eq(await el('#listenFrom').inputValue(), 'selected');
}

(async () => {
  try {
    browser = await chromium.launch({
      headless: true,
      executablePath: chromePath,
      args: [
        '--mute-audio',
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        '--autoplay-policy=no-user-gesture-required',
      ],
    });
    await open();
    const run = async (name, f) => {
      if (!process.env.SUITE || process.env.SUITE.split(',').includes(name)) await f();
    };
    await run('grades', grades);
    await run('resume', resumeToday);
    await run('reading', reading);
    await run('phrases', phrases);
    await run('pins', pinTests);
    await run('passage', passageChecks);
    await run('sound', soundTests);
    await run('speaking', speaking);
    await run('online', online);
    await run('lateFeed', lateFeed);
    await run('amount', amountTest);
    await run('broadcast', broadcastTests);
    await run('dictation', dictationTests);
    await run('library', libraryChecks);
    await run('discover', discoveryChecks);
    await run('compact', compact);
    await run('families', familyTest);
    await run('puzzle', puzzleChecks);
    await run('contrast', contrastChecks);
    await run('storage', storageTest);
    eq(errors, [], 'No uncaught errors');
    console.log(JSON.stringify({ checks, errors, requests: requests.length }));
  } catch (e) {
    console.error('Failure', where, e.stack, errors.slice(-1));
    if (p) console.error('View:', (await txt().catch(() => '')).slice(0, 730));
    process.exitCode = 1;
  } finally {
    await browser?.close();
  }
})();

async function broadcastTests() {
  stage('all embedded VOA recordings match decoded duration and contain audible material');
  await open(false);
  await fixture({ goal: 0, articles: false, blindPractice: false });
  const times = await p.evaluate(
    async (ids) => {
      const ctx = new OfflineAudioContext(1, 8000, 16000),
        out = [];
      for (const id of ids) {
        let el = document.getElementById('speech-radio-' + id.slice(4));
        const buf = Uint8Array.from(atob(el.textContent), (c) => c.charCodeAt(0));
        const audio = await ctx.decodeAudioData(buf.buffer);
        const data = audio.getChannelData(0);
        let peak = 0,
          energy = 0;
        for (const x of data) {
          peak = Math.max(peak, Math.abs(x));
          energy += x * x;
        }
        out.push([Math.round(audio.duration * 1000), peak, Math.sqrt(energy / data.length)]);
      }
      return out;
    },
    programs.map((a) => a.id),
  );
  eq(times.length, programs.length);
  for (let i = 0; i < times.length; i++) {
    const [ms, max, rms] = times[i],
      a = programs[i];
    ok(max > 0.05 && rms > 0.001 && Math.abs(ms - a.radio.duration) < 120, a.id + ' audio ' + JSON.stringify(times[i]));
  }
  stage('VOA selected, searchable, player seeking, rate, repeat, listening with no text and verified answers');
  const before = requests.length,
    ids = await feed();
  eq(ids.filter((k) => k.startsWith('voa-')).length, 1);
  const id = 'voa-8003108',
    a = article(id);
  await click('radioList');
  eq(await el('#readingGrade').inputValue(), 'voa');
  ok((await txt('#libraryBody')).includes(programs.length + ' 篇'));
  await el('#readingSearch').fill('watching grass');
  await pop('openArticle', id);
  eq(await p.locator('.airRow').count(), a.radio.times.length);
  eq(await el('.readSource a').getAttribute('href'), a.radio.url);
  await click('readingPin', id);
  const seek = async (ms) =>
    p.evaluate((ms) => {
      let input = document.querySelector('#airSeek');
      input.value = ms;
      for (const event of ['input', 'change']) input.dispatchEvent(new Event(event, { bubbles: true }));
    }, ms);
  const pos = async () => +(await el('#airSeek').inputValue());
  await seek(5400);
  eq(await pos(), 5400);
  await click('radioToggle');
  await p.waitForFunction(() => document.querySelector('#airSeek').valueAsNumber >= 5500);
  await el('.spokenWord').waitFor();
  await click('radioToggle');
  ok((await pos()) > 5400);
  eq(await p.locator('.spokenWord').count(), 0);
  eq((await state()).radioProgress[id].pos, await pos());
  await click('radioSpeed');
  eq((await state()).prefs.radioSpeed, 1.15);
  await click('radioStep', '1');
  await waitText('.airNow', '第 2 ');
  await click('radioToggle');
  await click('radioLoop');
  eq(await btn('radioLoop').getAttribute('aria-pressed'), 'true');
  const short = 11,
    [from, to] = a.radio.times[short];
  await click('radioLine', short);
  await waitText('.audioSource', 'VOA');
  await p.waitForTimeout((to - from) / 1.15 + 340);
  ok((await pos()) >= from - 20 && (await pos()) < to + 20, 'Loop kept playback in the original line');
  await click('radioLoop');
  await click('radioToggle');
  await click('radioLine', short);
  await waitText('.audioSource', 'VOA');
  await el('[data-act=radioToggle][title="播放原声"]').waitFor();
  ok(Math.abs((await pos()) - to) < 28);
  await click('radioText', 'both');
  eq(await p.locator('.airChinese:visible').count(), a.radio.cn.length);
  await click('radioText', 'hidden');
  eq(await p.locator('.airRow p:visible').count(), 0);
  await click('radioReveal', 0);
  eq(await p.locator('.airRow p:visible').count(), 1);
  await click('radioText', 'en');
  eq(await p.locator('.airChinese:visible').count(), 0);
  await click('radioAnswer', 2);
  eq(await p.locator('.airOption.wrong').count(), 1);
  await click('radioEvidence', a.radio.quiz[4]);
  await waitText('.audioSource', 'VOA');
  await click('radioToggle');
  ok((await pos()) >= a.radio.times[a.radio.quiz[4]][0] - 35);
  await click('radioAnswer', -1);
  await click('radioAnswer', 0);
  ok((await txt('.airResponse')).includes('答对'));
  stage('tapping a word interrupts the program, keeps caption and original sound in subsequent practice');
  await click('radioToggle');
  await waitText('.audioSource', 'VOA');
  await p
    .locator('.airRow[data-para="0"] .wordToken')
    .filter({ hasText: /^bloom$/i })
    .click();
  eq(await el('[data-act=radioToggle]').getAttribute('title'), '播放原声');
  await click('addClip', 'bloom');
  eq((await state()).clips.bloom.id, id);
  await click('dismissWord');
  await click('markRead', id);
  await nav('home');
  await reload();
  const st = await state();
  eq(st.radioProgress[id].answer, 0);
  ok(st.reads[id] && st.readingPins[id]);
  await click('begin', 'clips');
  eq((await word()).toLowerCase(), 'bloom');
  await click('flip');
  ok((await txt('.usageItem')).includes(a.radio.cn[0]));
  await click('playEx');
  await waitText('.audioSource', 'VOA');
  await grade(1);
  await click('leave');
  await click('readingCenter', 'browse');
  await pop('libraryTab', 'saved');
  await pop('openArticle', id);
  await click('radioShadow', 2);
  await waitText('.audioSource', 'VOA');
  ok((await txt('.oralIdentity')).includes(a.radio.cn[2]));
  await click('oralStart');
  await btn('oralEnd').waitFor();
  await p.waitForTimeout(500);
  await click('oralEnd');
  await btn('oralReplay').waitFor();
  await click('oralCompare');
  await click('oralJudge', 1);
  await click('next');
  await click('radioBack');
  ok((await txt('.airNow')).includes('第 3 '));
  eq((await state()).radioProgress[id].pos, a.radio.times[2][0]);
  ok((await state()).cards.bloom.relearn, 'Speech practice does not dismiss a card due today');
  for (const width of [320, 375, 628, 815, 895, 1060, 1450]) {
    await p.setViewportSize({ width, height: 730 });
    await noOverflow('VOA ' + width);
    ok(await p.evaluate(() => document.querySelector('.airDock').getBoundingClientRect().right <= innerWidth));
  }
  await nav('home');
  await click('readingCenter', 'browse');
  await pop('libraryTab', 'prefs');
  await pop('readingRadio');
  await pop('readingApply');
  eq((await feed()).filter((x) => x.startsWith('voa-')).length, 0);
  await reload();
  eq((await state()).prefs.radioDaily, false);
  await click('readingCenter', 'browse');
  await pop('libraryTab', 'prefs');
  await pop('readingRadio');
  await pop('readingApply');
  eq(await feed(), ids);
  eq(requests.length, before);
}

async function dictationTests() {
  stage(
    'VOA dictation wrong word, omissions, answer, private input, correct retry, persistence and return to original',
  );
  await open(false);
  await fixture({ goal: 0, articles: false, auto: false, blindPractice: false });
  const openProgram = async (id) => {
    await click('radioList');
    await el('#readingSearch').fill(article(id).zh);
    await pop('openArticle', id);
  };
  const input = el('#heardText'),
    first = 'voa-8003108';
  await openProgram(first);
  await click('radioWrite', 0);
  await p.waitForFunction(() => playedURLs.some((v) => v.startsWith('blob:')));
  eq(await input.inputValue(), '');
  await pop('dictateHint');
  ok((await txt('.dictateHint')).includes(article(first).radio.cn[0]));
  await pop('dictateListen', 'slow');
  await input.fill('Some flowers broom very noticeable way but that is not the case with grass.');
  await input.press('Enter');
  const words = await p.locator('.writeCompare mark').allTextContents();
  ok(words.includes('broom') && words.includes('bloom') && words.includes('in'));
  ok(!JSON.stringify(await state()).includes('flowers broom'));
  eq((await state()).radioProgress[first].written, []);
  await pop('dictateReset');
  await pop('dictateReveal');
  ok((await txt('.dictateFeedback')).includes(article(first).text.split('\n')[0]));
  eq((await state()).radioProgress[first].written, []);
  await input.fill(article(first).text.split('\n')[0].toUpperCase().replace('.', '!'));
  await pop('dictateSubmit');
  ok((await txt('.dictateFeedback')).includes('听写正确'));
  eq((await state()).radioProgress[first].written, [0]);
  await pop('dictateStep', 1);
  eq(await input.inputValue(), '');
  await p.setViewportSize({ width: 320, height: 698 });
  await pop('dictateReveal');
  await noOverflow('dictation');
  await pop('dictateReturn');
  ok((await txt('.airNow')).includes('第 2 '));
  eq((await state()).radioProgress[first].written, [0]);
  await nav('home');
  await reload();
  await openProgram(first);
  eq(await btn('radioWrite', 0).getAttribute('title'), '听写第 1 句，已完成');
  await click('radioWrite', 0);
  await pop('dictateReveal');
  await pop('dictateShadow');
  await waitText('.audioSource', 'VOA');
  await click('leave');
  await noOverflow('return to origin');
  await nav('home');
  await p.setViewportSize({ width: 1290, height: 887 });
  stage('VOA contextual voice, correct dictionary example and source, no answer before revealing the card');
  const live = 'voa-7534132';
  await openProgram(live);
  const pick = async (i, k) =>
    p
      .locator('.airRow[data-para="' + i + '"] .wordToken')
      .filter({ hasText: new RegExp('^' + k + '$', 'i') })
      .first()
      .click();
  await pick(6, 'live');
  ok((await txt('.lookupCard .phon')).includes('/lɪv/'));
  await pick(4, 'live');
  ok((await txt('.lookupCard .phon')).includes('/laɪv/'));
  await pick(3, 'live');
  ok((await txt('.lookupCard .phon')).includes('/laɪv/'));
  await click('sayPoint');
  await p.waitForFunction(() => playedURLs.at(-1).startsWith('data:audio'));
  await click('addClip', 'live');
  await click('begin', 'clips');
  eq(await txt('.question .phon'), '/laɪv/');
  ok(!(await txt('.question')).includes('现场'));
  await click('flip');
  ok((await txt('.answer')).includes('现场'));
  await click('playEx');
  await waitText('.audioSource', 'VOA');
  await click('speak');
  await waitText('.audioSource', '分义原声');
  ok(
    await p.evaluate(
      () =>
        document.querySelector('.audioSource').getBoundingClientRect().bottom <=
        document.querySelector('.contextReading').getBoundingClientRect().top,
    ),
  );
  await grade(2);
  await nav('home');
  await reload();
  await click('search');
  await el('#q').fill('live');
  await pop('detail', 'live');
  eq(await txt('#pop .pronline .phon'), '/laɪv/');
  await pop('allEx', 'live');
  const alternatives = p.locator('#moreExamples .usageItem').filter({ hasText: 'VOA 原声例句' });
  ok((await alternatives.count()) >= 1);
  await alternatives.first().locator(B('radioContext')).click();
  await p.waitForFunction(() => document.querySelector('.airRow.hearing'));
  ok((await txt('.airRow.hearing')).toLowerCase().includes('live'));
  await nav('home');
  await openProgram('voa-7955472');
  await click('radioShadow', 4);
  ok((await txt('.oralIntro')).includes('33 秒'));
  await click('leave');
  await nav('home');
}

async function passageChecks() {
  stage('Inflected spelling, original sentence, direct speaking and return to selected word');
  await open(true);
  await fixture({ auto: false, articles: false, audio: 'oxford', audioRevision: 1 });
  const choose = async (id, q) => {
    await click('readingCenter');
    await el('#readingSearch').fill(q);
    await pop('openArticle', id);
  };
  const wordInReader = (w) =>
    p
      .locator('.wordToken')
      .filter({ hasText: new RegExp('^' + w + '$', 'i') })
      .first()
      .click();
  await choose('simple-564928', '机器学习');
  await click('readTranslate', 0);
  await waitText('.paraMeaning', '参考译文');
  await wordInReader('computers');
  eq(await txt('.lookupTerm b'), 'computer');
  ok((await txt('.surfaceLine')).includes('复数'));
  await click('hearSurface');
  await waitText('.audioSource', '牛津词典');
  ok(await p.evaluate(() => playedURLs.at(-1)?.includes('computers__us_')));
  await click('hearOriginal');
  await waitText('.audioSource', '在线合成');
  ok(await p.evaluate(() => new URL(playedURLs.at(-1)).searchParams.get('q').includes('gives computers the ability')));
  await click('readerForm', 'computers');
  eq(await txt('.lookupTerm b'), 'computers');
  await p.setViewportSize({ width: 365, height: 740 });
  await click('speakOriginal');
  ok((await txt('.oralLine')).includes('gives computers'));
  await click('oralSwap');
  eq((await txt('.oralIdentity .bigword')).toLowerCase(), 'computers');
  await click('oralSwap');
  await click('oralDirect');
  await click('oralJudge', 1);
  await click('next');
  await click('radioBack');
  eq((await txt('.wordToken.chosen')).toLowerCase(), 'computers');
  eq((await txt('.lookupTerm b')).toLowerCase(), 'computers');
  ok((await txt('.paraMeaning')).includes('参考译文'));
  eq((await state()).days[day].spokenOk, 1);
  ok(
    await p.evaluate(
      () =>
        document.querySelector('.wordToken.chosen').getBoundingClientRect().bottom <=
        document.querySelector('.lookupCard').getBoundingClientRect().top,
    ),
  );
  await click('readerForm', 'computer');
  await click('addClip', 'computer');
  const c = (await state()).clips.computer;
  eq(c.surface, 'computers');
  eq(c.id, 'simple-564928');
  eq(c.done, false);
  await click('dismissWord');
  await nav('home');
  stage('VOA and encyclopedia readings expose the corresponding voice of an inflection');
  const sent = JSON.parse(fs.readFileSync('sense-audio.json', 'utf8')).lives;
  const bytes = JSON.parse(fs.readFileSync('sense-recordings.json', 'utf8'));
  for (const [id, title, key, j, ipa] of [
    ['simple-31515', '大熊猫', 'live', 0, '/lɪvz/'],
    ['simple-699', '体育', 'life', 1, '/laɪvz/'],
  ]) {
    await choose(id, title);
    await wordInReader('lives');
    eq(await txt('.lookupTerm b'), key);
    ok((await txt('.surfaceLine')).includes(ipa));
    await click('hearSurface');
    await waitText('.audioSource', '分义原声');
    const clip = bytes[sent[j].url];
    const url = clip ? 'data:' + clip.mime + ';base64,' + clip.data : sent[j].url;
    ok(await p.evaluate((s) => playedURLs.at(-1) === s, url));
    await click('readerForm', 'lives');
    ok((await txt('.lookupCard .phon')).includes(ipa));
    await click('readerForm', key);
    eq(await txt('.lookupTerm b'), key);
    await noOverflow('Spelling alternatives');
    await click('dismissWord');
    await nav('home');
  }
  await p.setViewportSize({ width: 1150, height: 840 });
  const same = article('voa-7534132');
  await click('radioList');
  await el('#readingSearch').fill(same.zh);
  await pop('openArticle', same.id);
  await p
    .locator('.airRow[data-para="4"] .wordToken')
    .filter({ hasText: /^live$/i })
    .first()
    .click();
  await click('hearOriginal');
  await waitText('.audioSource', 'VOA');
  await click('speakOriginal');
  ok((await txt('.oralLine')).toLowerCase().includes('live'));
  await click('leave');
  ok((await txt('.lookupCard')).includes('现场'));
  ok(await el('.wordToken.chosen').isVisible());
  eq(Object.keys((await state()).cards).length, 0);
}

async function puzzleChecks() {
  stage('word building: scopes, distractors, undo, validation, retry and permanent exemption');
  await open(false);
  await fixture({ articles: false });
  await start();
  await grade(3);
  const retired = await card('explore'),
    time = fixed(day).getTime();
  const reset = () =>
    fixture(
      { articles: false },
      { cards: { portable: { ...retired } }, starred: { transportation: time, portable: time } },
    );
  await reset();
  await nav('lab');
  await click('mode', 6);
  eq(await el('#practiceFrom').inputValue(), 'book');
  const choose = (v) => el('#practiceFrom').selectOption(v);
  const pieces = () => p.locator('.pieceKey b').allTextContents();
  await choose('pieces');
  ok((await txt('#practiceFrom')).includes('全部内置词书'));
  await choose('errors');
  ok(await btn('play').isDisabled());
  await choose('starred');
  ok((await txt('#pop')).includes('随机选取 1 词'));
  await pop('play');
  ok(!(await txt('.building')).toLowerCase().includes('transportation'));
  eq(await p.locator('.partSlot').count(), 3);
  const select = async (u, byKey = false) => {
    const num = (await pieces()).indexOf(u);
    ok(num >= 0, 'piece ' + u + ' available');
    if (byKey) await p.keyboard.press(String(num + 1));
    else await click('piecePick', num);
  };
  await select('port');
  eq(await txt('.partStatus>span'), 'port');
  await p.keyboard.press('Backspace');
  ok(await btn('pieceSubmit').isDisabled());
  await select('port', true);
  await select('trans-');
  await click('pieceDrop', 0);
  eq(await txt('.partStatus>span'), 'trans');
  await click('pieceClear');
  await p.keyboard.press('Enter');
  eq((await state()).days[day]?.q || 0, 0);
  await select('port');
  await select('trans-');
  await select('-ation');
  await click('pieceSubmit');
  ok(await el('.feedback.incorrect').isVisible());
  ok((await txt('.feedback')).includes('porttransation'));
  eq((await state()).errors.transportation.count, 1);
  eq(await card('transportation'), undefined);
  ok(await el('.morphRow').isVisible());
  await click('next');
  await click('retry');
  await p.setViewportSize({ width: 320, height: 703 });
  await noOverflow('word puzzle mobile');
  const solve = async () => {
    for (const u of ['trans-', 'port', '-ation']) await select(u, true);
    await noOverflow('puzzle filled');
    await p.keyboard.press('Enter');
    ok(await el('.feedback.correct').isVisible());
    await noOverflow('puzzle feedback');
  };
  await solve();
  eq((await state()).errors.transportation.right, 1);
  await p.keyboard.press('Enter');
  await click('again');
  await solve();
  await click('next');
  const s = await state();
  eq(s.errors.transportation, undefined);
  ok(s.cards.portable.retired);
  eq(Object.keys(s.cards), ['portable']);
  eq(s.days[day].q, 3);
  eq(s.days[day].ok, 2);
  await nav('home');
  await nav('lab');
  await click('familyHome');
  await pop('familySee', 'port');
  await noOverflow('family with puzzle');
  await pop('familyBuild');
  eq(await el('#practiceFrom').inputValue(), 'selected');
  await pop('play');
  ok((await pieces()).includes('port'));
  await click('skip');
  ok(await el('.feedback.incorrect').isVisible());
  ok(!(await btn('familyBuild').isVisible()));
  await noOverflow('family puzzle');
  eq(await card('portable').then((r) => r.retired), true);
}

async function lateFeed() {
  stage('delayed reading update: independent editions, stable selection and manual switch');
  let done;
  holdSimple = new Promise((resolve) => (done = resolve));
  try {
    await open(true);
    const getFeed = () => p.evaluate(() => JSON.parse(localStorage.getItem('Ciyu.articles.v2')));
    await p.waitForFunction(() =>
      JSON.parse(localStorage.getItem('Ciyu.articles.v2') || '{}').items?.some((a) => a.id.startsWith('en-') && a.live),
    );
    const a = (await getFeed()).items.find((a) => a.id.startsWith('simple-'));
    ok(a && !a.live);
    await click('openArticle', a.id);
    await click('readTranslate', 0);
    await waitText('.paraMeaning', '有用的参考译文');
    await click('pointWord', null);
    const hit = await txt('.wordToken'),
      active = await txt('.readSource');
    ok(active.includes('已保存的节选'));
    ok(!(await txt()).includes('This new paragraph'));
    done();
    await waitText('#revisionNotice', '有更新的在线节选');
    eq(await txt('.wordToken'), hit);
    ok(await el('.paraMeaning').isVisible());
    ok(!(await txt()).includes('This new paragraph'));
    ok((await getFeed()).items.some((x) => x.id === a.id && x.live));
    await click('useRevision', a.id);
    ok((await txt()).includes('This new paragraph'));
    ok((await txt('.readSource')).includes('在线节选'));
    await nav('home');
    await waitText('#readingShelf', '今日已更新');
  } finally {
    done();
    holdSimple = null;
  }
}

async function resumeToday() {
  stage('home shortcut resumes only incomplete formal reviews and preserves the remaining fresh goal');
  await open();
  await fixture({ goal: 5 });
  await start();
  const focus = await word();
  await grade(1);
  await click('leave');
  ok((await txt('.resumeReview')).includes('1 词待重学'));
  await click('begin', 'relearn');
  eq(await word(), focus);
  await grade(2);
  await click('leave');
  await reload();
  ok((await txt('.resumeReview')).includes('还差一次认识'));
  await p.setViewportSize({ width: 320, height: 718 });
  await noOverflow('pending reviews');
  await click('begin', 'relearn');
  eq(await word(), focus);
  await grade(2);
  ok(await btn('undoLast').isVisible());
  await nav('home');
  ok(!(await btn('begin', 'relearn').isVisible()));
  const raw = await state();
  eq(raw.days[day].n, 1);
  eq(raw.days[day].r, 2);
  eq(Object.keys(raw.cards).length, 1);
  await start();
  ok((await word()) !== focus);
  await click('leave');
}

async function contrastChecks() {
  stage('contrast: context choice matches the exact audio, slow replay, feedback and retry keep the same target');
  await open();
  await fixture({ articles: false, audio: 'device' });
  await start();
  await grade(3);
  const retired = await card('explore'),
    time = fixed(day).getTime();
  const clips = JSON.parse(fs.readFileSync('sense-recordings.json', 'utf8')),
    index = JSON.parse(fs.readFileSync('sense-audio.json', 'utf8'));
  const sample = (i) => {
    const s = clips[index.record[i].url];
    return 'data:' + s.mime + ';base64,' + s.data;
  };
  const lastVoice = () => p.evaluate(() => playedURLs.at(-1));
  await fixture(
    { articles: false, audio: 'device' },
    {
      cards: { live: { ...retired } },
      starred: { record: time, live: time, protest: time, address: time, library: time },
    },
  );
  await nav('lab');
  await click('mode', 1);
  await el('#practiceFrom').selectOption('starred');
  await pop('earSwitch', 7);
  eq(await el('#practiceFrom').inputValue(), 'sounds');
  await pop('earSwitch', 1);
  eq(await el('#practiceFrom').inputValue(), 'starred');
  await pop('close');
  await click('mode', 7);
  await el('#practiceFrom').selectOption('starred');
  ok((await txt('#pop')).includes('随机选取 1 词'));
  await pop('play');
  await waitText('.earStatus', '分义原声');
  eq(await txt('.earTop h1'), 'record');
  const src = await lastVoice(),
    which = src === sample(0) ? 0 : 1;
  ok(src === sample(which));
  eq(await p.locator('.earChoice').count(), 2);
  const correct = () =>
    p
      .locator('.earChoice')
      .evaluateAll((els, w) => els.findIndex((el) => el.textContent.includes(w)), which ? '动词' : '名词');
  ok(!(await el('.earHint').isVisible()));
  ok(!(await txt('.earCards')).includes('/'));
  await click('earReplay', 'slow');
  await waitText('.earStatus', '分义原声');
  ok((await lastVoice()) === src);
  await p.keyboard.press(String((await correct()) ? 1 : 2));
  ok(await el('.earReview.incorrect').isVisible());
  ok((await txt('.earHint')).includes('重读'));
  eq((await state()).errors.record.count, 1);
  await click('listenVariant', null, '.earReview.correct ');
  await waitText('.earStatus', '分义原声');
  ok((await lastVoice()) === src);
  await click('listenVariant', null, '.earReview.incorrect ');
  await waitText('.earStatus', '分义原声');
  ok((await lastVoice()) === sample(1 - which));
  await click('phoneticGuide', null, '.earReview.correct ');
  ok((await txt('#pop')).includes(which ? '动词' : '名词'));
  await pop('close');
  await click('next');
  await click('retry');
  await waitText('.earStatus', '分义原声');
  ok((await lastVoice()) === src);
  await p.setViewportSize({ width: 320, height: 690 });
  await noOverflow('contrast question');
  await click('earSelect', await correct());
  ok(!(await el('.earReview.incorrect').isVisible()));
  await noOverflow('contrast reveal');
  await click('next');
  eq((await state()).errors.record.right, 1);
  const r = await state();
  eq(r.days[day].q, 2);
  eq(r.days[day].ok, 1);
  eq(r.cards.record, undefined);
  ok(r.cards.live.retired);
}

async function amountTest() {
  stage('1–3 recommendations, stable daily cache, previews, one guaranteed web page, optional radio');
  await open(true);
  await waitText('#readingShelf', '今日已更新');
  const ids = () => p.locator('.story').evaluateAll((rows) => rows.map((b) => b.dataset.v));
  const original = await ids();
  async function apply(n, change = false) {
    await click('readingCenter', 'browse');
    await pop('libraryTab', 'prefs');
    await pop('readingAmount', n);
    eq(await p.locator('.articlePreview b').count(), n);
    if (n === 1) ok(!(await btn('readingRadio').isVisible()));
    else if (change) await pop('readingRadio');
    await noOverflow('preferences ' + n);
    const preview = await p.locator('.articlePreview b').allTextContents();
    await pop('readingApply');
    await waitText('#readingShelf', '今日已更新');
    const q = await ids();
    eq(q.length, n);
    eq((await state()).prefs.readingAmount, n);
    eq(
      q.map((id) => article(id).zh),
      preview,
    );
    ok(!q[0].startsWith('voa-'));
    await noOverflow('recommendations ' + n);
    return q;
  }
  const one = await apply(1);
  ok(await el('.singlePreview').isVisible());
  await reload();
  eq(await ids(), one);
  await click('openArticle', one[0]);
  ok((await txt('.readNav')).includes('1 / 1'));
  ok(!(await el('.readFinish [data-act=openArticle]').isVisible()));
  await click('markRead', one[0]);
  await nav('home');
  ok((await txt('.readingCount')).includes('1 / 1'));
  await p.setViewportSize({ width: 375, height: 720 });
  const two = await apply(2);
  ok(two[1].startsWith('voa-'));
  await reload();
  eq(await ids(), two);
  const plain = await apply(2, true);
  ok(plain.every((id) => !id.startsWith('voa-')));
  await apply(1);
  const full = await apply(3, true);
  eq(full, original);
}

async function storageTest() {
  stage('real browser capacity, large imports, cross-tab changes and recovery to small storage');
  await open();
  await fixture();
  const compact = await state(),
    big = structuredClone(compact);
  big.prefs.name = '大词表';
  const keys = Object.keys(D)
    .filter((k) => /^[a-z]{3,14}$/.test(k))
    .slice(0, 5200);
  for (const k of keys) big.notes[k] = k + ' ' + 'a'.repeat(1180);
  const bigBuffer = Buffer.from(JSON.stringify(big));
  ok(bigBuffer.byteLength > 6e6);
  const importBackup = async (buf) => {
    await click('settings');
    await el('#backupfile').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: buf });
    await pop('confirm');
  };
  const record = async () =>
    p.evaluate(
      () =>
        new Promise((resolve, reject) => {
          let req = indexedDB.open('Ciyu.Progress', 1);
          req.onerror = () => reject(req.error);
          req.onsuccess = () => {
            const db = req.result,
              query = db.transaction('progress').objectStore('progress').get(location.pathname);
            query.onsuccess = () => {
              db.close();
              const data = query.result?.raw ? JSON.parse(query.result.raw) : null;
              resolve(
                data && [data.prefs.name, Object.keys(data.notes).length, data.cards.explore?.hits ?? 0, data.stamp],
              );
            };
            query.onerror = () => reject(query.error);
          };
        }),
    );
  await importBackup(bigBuffer);
  eq((await record()).slice(0, 3), ['大词表', keys.length, 0]);
  eq((await state()).prefs.name, compact.prefs.name);
  await reload();
  ok((await txt()).includes('大词表'));
  const peer = await ctx.newPage();
  await peer.goto(url);
  await peer.waitForSelector('html[data-ready=yes]', { state: 'attached' });
  ok((await peer.locator('#app').innerText()).includes('大词表'));
  await start();
  await grade(0);
  await grade(2);
  eq((await record()).slice(0, 3), ['大词表', keys.length, 1]);
  await peer.waitForFunction(() => document.body.innerText.includes('还差一次认识'), null, { timeout: 8000 });
  ok(!(await peer.locator('#warning').isVisible()));
  await peer.close();
  await reload();
  await start();
  eq(await word(), 'explore');
  ok((await txt()).includes('连续认识 1 / 2'));
  await click('leave');
  await importBackup(Buffer.from(JSON.stringify(compact)));
  eq(await record(), null);
  eq((await state()).prefs.name, compact.prefs.name);
  await reload();
  ok(!(await txt()).includes('大词表'));
  stage('both stores unavailable, honest warning and backup access');
  await open();
  await p.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === 'Ciyu.v1') throw new DOMException('simulated', 'QuotaExceededError');
      return set.call(this, k, v);
    };
    Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true });
  });
  await reload();
  await start();
  await grade(0);
  await waitText('#warning', '导出备份');
  await click('leave');
  await click('settings');
  const [file] = await Promise.all([p.waitForEvent('download'), pop('backup')]);
  const recovery = JSON.parse(fs.readFileSync(await file.path(), 'utf8'));
  ok(recovery.cards.explore.relearn);
}

const gardenId = '9977553311';
const gardenLine =
  'Visitors explore the garden in every season. The trees are tall enough to make shade for people in summer. Along the river, a narrow path leads through the flowers and into a quiet corner where children can watch the water and listen to birds.';
async function routeDiscover(route, u, reply) {
  const name = u.searchParams.get('gsrsearch') || 'Winter garden',
    lang = u.hostname.split('.')[0];
  if (name === 'Failed request' || (lang === 'simple' && name === 'Partial results')) return route.abort('failed');
  if (lang === 'zh')
    return reply({
      query: { pages: [{ index: 1, ns: 0, title: '春日花园', langlinks: [{ lang: 'en', title: 'Winter garden' }] }] },
    });
  if (name === 'Blank request') return reply({});
  if (name === 'Hold old search') await new Promise((r) => setTimeout(r, 490));
  return reply({
    query: {
      pages: [
        {
          pageid: +gardenId,
          index: 1,
          title: name,
          langlinks: [{ lang: 'zh', title: '春日花园' }],
          ns: 0,
          lastrevid: 3000,
          extract: gardenLine,
        },
        {
          pageid: 12345,
          index: 2,
          title: 'Unsafe',
          ns: 0,
          lastrevid: 4,
          extract: '<script>alert(7)</script>' + gardenLine,
        },
        { pageid: 12345, index: 3, title: 'Insufficient', ns: 0, lastrevid: 6, extract: 'Too short.' },
        { pageid: 12345, index: 4, title: 'Talk page', ns: 1, lastrevid: 4, extract: gardenLine },
      ],
    },
  }).catch(() => {});
}
async function discoveryChecks() {
  stage('explicit network reading search, Chinese query, external snapshots, book level, returning to results');
  await open(true);
  await waitText('#readingShelf', '今日已更新');
  const network = () => requests.map((r) => new URL(r[1])).filter((u) => u.searchParams.get('generator') === 'search');
  await click('readingCenter', 'browse');
  const hitsBefore = network().length;
  await el('#readingSearch').fill('春日花园');
  eq(network().length, hitsBefore);
  await pop('discoverOpen');
  await waitText('#webHits', '2 篇节选');
  eq(await p.locator('#webHits .netStory').count(), 2);
  eq(
    network()
      .slice(-3)
      .map((u) => u.searchParams.get('gsrsearch')),
    ['春日花园', 'Winter garden', 'Winter garden'],
  );
  eq(Object.keys((await state()).webArticles), []);
  const id = 'simple-' + gardenId,
    other = 'en-' + gardenId;
  await pop('readingPin', id);
  eq((await state()).webArticles[id].title, 'Winter garden');
  await pop('discoverRead', id);
  ok((await txt('.readSource')).includes('在线节选'));
  ok((await el('.readingFrom a').getAttribute('href')).endsWith('oldid=3000'));
  await click('otherEdition', other);
  ok((await txt('.readSource')).includes('English Wikipedia'));
  await click('otherEdition', id);
  await click('pointWord', 1);
  await click('addClip', 'explore');
  eq((await state()).clips.explore.text, 'Visitors explore the garden in every season.');
  await click('markRead', id);
  await click('discoverBack');
  eq(await el('#webKeyword').inputValue(), '春日花园');
  await pop('readingPin', id);
  ok((await state()).webArticles[id]);
  await pop('close');
  await nav('home');
  await reload();
  await click('readHistory');
  ok((await txt('#pop')).includes('Winter garden'));
  await pop('openArticle', id);
  ok((await txt('.readText')).includes('Visitors explore the garden'));
  ok((await txt('#readBag')).includes('explore'));
  await click('markRead', id);
  await click('pointWord', 1);
  await click('removeClip', 'explore');
  eq((await state()).webArticles[id], undefined);
  await nav('home');
  stage('mobile web search: cancellation, partial failures, no sources and no hidden requests');
  await p.setViewportSize({ width: 320, height: 700 });
  await click('readingCenter', 'browse');
  await noOverflow('search control');
  await pop('discoverOpen');
  await noOverflow('web search');
  const query = async (q, result) => {
    await el('#webKeyword').fill(q);
    await el('#webKeyword').press('Enter');
    if (result) await waitText('#webHits', result);
  };
  const n = network().length;
  await pop('discoverFill', 'Coffee');
  eq(await el('#webKeyword').inputValue(), 'Coffee');
  eq(n, network().length);
  await query('Hold old search');
  await query('Partial results', '部分来源暂时不可用');
  eq(await p.locator('#webHits .netStory').count(), 1);
  await p.waitForTimeout(600);
  ok((await txt('#webHits')).includes('Partial results'));
  await noOverflow('mobile web results');
  await query('Blank request', '没有合适');
  await query('Failed request', '没能连上');
  await query('京都', 'Kyoto · 2 篇节选');
  ok(network().at(-1).searchParams.get('gsrsearch') === 'Kyoto');
  await pop('discoverRead', other);
  await noOverflow('web article');
  await click('discoverBack');
  await noOverflow('reopened results');
}
