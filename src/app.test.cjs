const { chromium } = require('playwright'),
  assert = require('node:assert/strict'),
  fs = require('fs'),
  path = require('path'),
  { pathToFileURL } = require('url');
const filename = process.argv[2] || 'index.html',
  url = pathToFileURL(path.resolve(filename)).href;
let browser,
  p,
  ctx,
  count = 0,
  failures = [],
  missing = [],
  seen = [],
  msg = '';
const check = (cond, m) => {
    assert.ok(cond, m);
    count++;
  },
  stage = (s) => {
    console.log('>>', s);
    msg = s;
  };
async function open(size = [1280, 820], offline = true) {
  ctx = await browser.newContext({
    viewport: { width: size[0], height: size[1] },
    timezoneId: 'Asia/Tokyo',
    acceptDownloads: true,
    offline,
  });
  p = await ctx.newPage();
  p.setDefaultTimeout(3200);
  p.on('pageerror', (e) => failures.push(e.message + ' ' + e.stack));
  p.on('request', (r) => {
    if (/^https?:/.test(r.url())) seen.push(r.url());
  });
  await p.clock.setFixedTime(new Date('2026-12-31T23:54:00+09:00'));
  await p.goto(url);
  await ready();
}
async function ready() {
  await p.waitForSelector('html[data-ready=yes]');
  await p.evaluate(() => document.fonts.ready);
}
const el = (s) => p.locator(s);
const selector = (a, v) => '[data-act="' + a + '"]' + (v !== undefined ? '[data-v="' + v + '"]' : '');
const click = async (a, v) => {
  let loc = el(selector(a, v) + ':visible').last();
  await loc.click({ timeout: 2400 });
};
const key = (k) => p.keyboard.press(k);
const fill = (s, v) => el(s).fill(v);
const goto = (v) => click('nav', v);
const choose = (s, v) => el(s).selectOption(v);
const text = (s = 'body') => el(s).innerText();
const has = async (t) => {
  for (let i = 0; i < 16; i++) {
    if ((await text()).includes(t)) {
      count++;
      return;
    }
    await p.waitForTimeout(45);
  }
  check(false, 'Expected ' + t);
};
const store = () => p.evaluate(() => JSON.parse(localStorage.getItem('Ciyu.v1')));
const reload = async () => {
  await p.reload();
  await ready();
};
const at = async (t) => {
  await p.clock.setFixedTime(new Date(t + '+09:00'));
  await reload();
};
const shot = async (name) => {
  await p.waitForTimeout(330);
  await p.screenshot({ path: 'test-' + name + '.png', animations: 'disabled' });
  await fit(name);
};
const fit = async (name) => {
  let metrics = await p.evaluate(() => [
    innerWidth,
    document.documentElement.scrollWidth,
    document.querySelector('#inside')?.scrollWidth || 0,
    document.querySelector('#inside')?.clientWidth || 0,
  ]);
  check(metrics[0] >= metrics[1] && metrics[2] <= metrics[3] + 2, 'overflow ' + name + ':' + metrics.join(','));
  let blank = await el('svg.icon:empty').evaluateAll((nodes) =>
    nodes.map((n) => n.parentElement.outerHTML.slice(0, 125)),
  );
  if (blank.length) missing.push([name, blank]);
};
const download = async (a, name) => {
  let [d] = await Promise.all([p.waitForEvent('download'), click(a)]);
  await d.saveAs(name);
  return fs.readFileSync(name, 'utf8');
};
const rate = async (i) => {
  await key('Space');
  await click('rate', i);
};
async function scheduleTest() {
  await open();
  stage('first launch, preferences');
  const initialBook = JSON.parse(fs.readFileSync('lexicon.json', 'utf8')).books.find((b) => b.id === 'cet4');
  check(
    initialBook.words.length > 3800 &&
      initialBook.words.includes('reservoir') &&
      !initialBook.words.includes('reservior'),
    'current corrected CET-4 list',
  );
  await has(initialBook.words.length.toLocaleString('en-US'));
  await has('12 月 31 日');
  await click('settings');
  await click('guide');
  await has('怎样评价记忆');
  await key('Escape');
  await click('auto');
  await click('accent', 'uk');
  await choose('#speed', '0.85');
  await click('theme', 'dark');
  await shot('darksetting');
  await click('credits');
  await has('Tatoeba');
  await key('Escape');
  await click('close');
  await shot('dark');
  await click('settings');
  await click('theme', 'auto');
  await click('theme', 'light');
  await click('accent', 'us');
  await choose('#speed', '1');
  await click('testvoice');
  await click('close');
  await click('profile');
  await click('chooseAvatar', 5);
  await fill('#nickname', '小岛读者');
  await click('saveProfile');
  await has('小岛读者');
  await click('plan');
  await fill('#goal', '201');
  await click('savePlan');
  await has('请输入 0');
  await click('goal', 10);
  await choose('#batch', '5');
  await choose('#order', 'az');
  await choose('#target', '90');
  await click('savePlan');
  await reload();
  check((await store()).prefs.order === 'az' && (await store()).prefs.target === 90, 'prefs saved');
  await click('plan');
  await choose('#order', 'smart');
  await choose('#target', '85');
  await fill('#goal', '5');
  await click('savePlan');
  stage('grading, redo, note, star, completion');
  await click('begin', 'all');
  await has('explore');
  await click('speak');
  await click('slow');
  await key('s');
  await click('note');
  await fill('#noteval', '探索未知 <b> & "words"');
  await click('savenote');
  await key('Space');
  await has('探索未知');
  await click('playEx');
  await click('siblingEx');
  await click('allEx');
  await has('情境例句');
  await key('Escape');
  await el('.expandline [data-act=detail]').click();
  await has('过去式');
  await click('close');
  await key('1');
  await has('approach');
  await key('z');
  await has('explore');
  check(!Object.keys((await store()).cards).length, 'undo progress');
  await key('1');
  await rate(1);
  await rate(2);
  await has('explore');
  await rate(2);
  check((await store()).cards.explore.hits === 1, 'one recall is not enough');
  await has('curious');
  await rate(3);
  await rate(2);
  await rate(2);
  await rate(2);
  await rate(2);
  await has('本组单词');
  await shot('report');
  await click('postcard', 0);
  await shot('postcard');
  await download('savepost', 'qa-postcard.png');
  check(fs.readFileSync('qa-postcard.png').slice(1, 4).toString() === 'PNG', 'postcard downloaded');
  await click('close');
  let s = await store();
  check(s.days['2026-12-31'].n === 5, 'new count');
  check(!Object.keys(s.errors).length && s.cards.explore.lapses === 1, 'two consecutive recalls clear mistake');
  check(
    !s.cards.explore.relearn &&
      !s.cards.approach.relearn &&
      s.cards.explore.count === 3 &&
      s.cards.approach.count === 3 &&
      s.cards.balance.days === 2 &&
      s.cards.curious.retired,
    'grading options',
  );
  await click('undoLast');
  await click('rate', 2);
  await goto('home');
  await has('今日计划已完成');
  await click('date', '2026-12-31');
  await has('当天学过');
  await click('close');
  await click('month', 1);
  await has('2027 年 1 月');
  await click('month', -1);
  await click('today');
  await goto('notes');
  await has('explore');
  await click('notetab', 'notes');
  await has('探索未知');
  await click('notetab', 'retired');
  await has('curious');
  await goto('books');
  await click('bookfilter', '中学英语');
  await click('switch', 'zk');
  await has('中考英语');
  await reload();
  await has('中考英语');
  await has('今日计划已完成');
  check((await store()).prefs.book === 'zk', 'book saved');
  stage('midnight boundary, consecutive recalls and due before new across books');
  await at('2027-01-01T00:02:00');
  let due = () => el('[data-act=begin][data-v=due] b').innerText();
  check((await due()) === '0', 'two-day interval crosses one midnight');
  await at('2027-01-02T00:04:00');
  check((await due()) === '4', 'two days later, exclude familiar');
  await shot('due');
  await click('begin', 'all');
  for (let i = 0; i < 4; i++) {
    await has('复习');
    await rate(2);
  }
  await has('新词');
  await has('island');
  await click('leave');
  await reload();
  await click('begin', 'new');
  await has('island');
  await rate(2);
  await click('leave');
  check((await store()).days['2027-01-02'].r === 4, 'reviews count');
  check((await store()).cards.balance.days === 4, 'expansion');
  await goto('stats');
  await has('记忆阶段');
  await has('已收集 1 / 6');
  await click('postcard', 2);
  await has('连续学习 3 天');
  await click('close');
  await click('range', 30);
  await shot('statistics');
  await click('range', 7);
  await click('scheduleInfo');
  await has('遗忘曲线');
  await click('simulate', 80);
  await has('39 天');
  await click('simulate', 90);
  await click('simulate', 85);
  await has('28 天');
  await shot('schedule');
  await click('close');
  check((await store()).prefs.target === 85, 'simulation did not change prefs');
  await at('2027-01-07T08:01:00');
  check(+(await due()) === 5, 'overdue words retained');
  await click('plan');
  await click('goal', 0);
  await click('savePlan');
  await click('begin', 'all');
  await rate(2);
  await click('leave');
  await has('待学新词');
  stage('backup, invalid import, restore');
  await click('settings');
  let raw = await download('backup', 'qa-progress.json');
  let old = JSON.parse(raw);
  await el('#backupfile').setInputFiles({
    name: 'broken.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"schema":1,"cards":{}}'),
  });
  await has('备份无效');
  check((await store()).stamp === old.stamp, 'invalid restore');
  await click('close');
  await goto('books');
  await click('switch', 'gre');
  await click('settings');
  await el('#backupfile').setInputFiles(path.resolve('qa-progress.json'));
  await has('恢复学习备份');
  await click('confirm');
  await has('中考英语');
  await reload();
  check(
    (await store()).prefs.book === 'zk' && JSON.stringify((await store()).cards) === JSON.stringify(old.cards),
    'restored progress verified',
  );
  check(!seen.length, 'no network in offline flow');
  await ctx.close();
}
async function listsTest() {
  await open([1040, 810]);
  stage('collection, filtering, notes, query, export, special dictionary keys');
  await click('cycle');
  await click('star');
  await key('/');
  await fill('#q', '探索');
  await has('explore');
  await fill('#q', 'constructor');
  await key('Enter');
  await has('建造者');
  await click('star', 'constructor');
  await click('back');
  await fill('#q', 'approach');
  await key('Enter');
  await click('note');
  await fill('#noteval', '走近');
  await click('savenote');
  await click('addPlan');
  await click('confirm');
  await has('取消今日加学');
  await click('close');
  await click('begin', 'clips');
  await rate(2);
  await goto('home');
  await click('search');
  await has('最近查询');
  await click('clearRecent');
  await click('close');
  await goto('notes');
  await has('constructor');
  await click('mask');
  await click('unmask', 'constructor');
  await click('mask');
  await fill('#findlist', 'constructor');
  let file = await download('exportlist', 'qa-list.csv');
  check(file.includes('constructor') && !file.includes('explore'), 'filtered CSV');
  await click('notetab', 'notes');
  await has('走近');
  await click('notetab', 'learned');
  await has('approach');
  await click('notetab', 'mastered');
  await click('notetab', 'due');
  await goto('books');
  await fill('#findbooks', 'CET-4');
  await click('bookwords', 'cet4');
  await click('listfilter', 'learned');
  await has('approach');
  await click('listfilter', 'fresh');
  await click('page', 1);
  await click('page', -1);
  await click('listfilter', 'all');
  await fill('#findlist', 'learn');
  await shot('booklist');
  await click('shelfback');
  stage('create, replace and delete book, round-trip mixed format');
  await click('create');
  await fill('#bookName', '自建 & <b>小词书');
  await fill('#entries', 'abczzzz');
  await click('savebook');
  await has('需要补充释义');
  let template = await download('template', 'qa-template.csv');
  check(template.includes('take a break'), 'csv template');
  await el('#wordfile').setInputFiles(path.resolve('qa-template.csv'));
  await has('可导入 2 词');
  await fill(
    '#entries',
    'explore\njourney\njourney\ntake a break|休息一下|I will take a break.|我要休息一下。\nnewwordabc|<img onerror=alert()>',
  );
  await click('savebook');
  await has('自建 & <b>小词书');
  let s = await store();
  check(s.custom[0].words.length === 4 && s.extra['take a break'][3] === '休息一下', 'custom list');
  await click('editbook');
  await fill('#bookName', '我的词书');
  await click('savebook');
  await reload();
  await has('我的词书');
  await click('begin', 'all');
  await rate(2);
  await rate(3);
  await has('take a break');
  await key('Space');
  await has('我要休息一下');
  await click('rate', 1);
  await key('Space');
  await has('<img onerror=alert()>');
  await click('rate', 0);
  for (let repeat = 0; repeat < 4; repeat++) await rate(2);
  await goto('home');
  await has('已学完');
  await goto('books');
  await click('editbook');
  await click('deletebook');
  await click('confirm');
  check(!(await store()).custom.length && Object.keys((await store()).cards).length === 5, 'delete retains progress');
  stage('article extraction, save as book, export, offline');
  await click('read');
  await click('sample');
  await shot('read');
  await click('pickall', 'none');
  await click('pickall', 'new');
  await click('pickall', 'all');
  await click('collect');
  await fill('#article', 'The island. An island is a wonderful place. We were exploring the island.');
  await click('extract');
  await has('island');
  await click('pickall', 'all');
  await click('createPicked');
  await click('savebook');
  let ws = (await store()).custom[0].words;
  check(
    ws.includes('island') && ws.includes('explore') && ws.filter((k) => k === 'island').length === 1,
    'lemmatize and dedupe ' + ws,
  );
  await click('bookwords');
  await click('drilllist');
  await click('switchmode', 2);
  await click('practiceCount', 5);
  await click('play');
  await has('检查拼写');
  await click('leave');
  await click('confirm');
  await goto('home');
  await click('detail');
  await click('online');
  await has('没有连上');
  await click('netretry');
  await has('没有连上');
  await click('close');
  await ctx.close();
}
async function exercises() {
  await open([1080, 800]);
  stage('all 5 practice modes, incorrect answers, correction, mastery of wrong words');
  for (let mode of [0, 1, 2, 3, 4]) {
    if (await el('.results').count()) await goto('home');
    await goto('lab');
    await click('mode', mode);
    await choose('#practiceFrom', 'errors');
    await choose('#practiceFrom', 'book');
    await click('practiceCount', 5);
    await click('play');
    await shot('exercise' + mode);
    if (mode === 3) {
      let all = await el('.matchcol:first-child button').evaluateAll((els) => els.map((a) => a.dataset.v));
      let hit = (side, k) => el(selector('pair', k) + '[data-side="' + side + '"]').click();
      await hit('l', all[0]);
      await hit('r', all[1]);
      await p.waitForTimeout(580);
      for (let w of all) {
        await hit('r', w);
        await hit('l', w);
      }
      await has('配对完成');
      await click('next');
    } else {
      for (let i = 0; i < 5; i++) {
        if (mode === 4) {
          check((await el('.blank').count()) === 1, 'blank present');
          if (await el('[data-act=clue]').count()) await click('clue');
          await key('1');
          await has('朗读原句');
          await click('example');
        } else if (mode === 2) {
          let w = await el('[data-act=speak]').first().getAttribute('data-v');
          if (i === 0) await click('hint');
          await fill('#spelling', i === 1 ? 'zzz' : w.toUpperCase());
          await key('Enter');
          await has(i === 1 ? '再记一次' : '回答正确');
        } else if (i === 0) {
          await click('skip');
          await has('再记一次');
        } else {
          await key(String(i));
          await has('查看详情');
        }
        if (i === 0) {
          await click('detail');
          await click('close');
          await shot('feedback' + mode);
        }
        await key('Enter');
      }
    }
    await has('本组单词');
    if (mode === 2) {
      await click('retry');
      let word = await el('[data-act=speak]').first().getAttribute('data-v');
      await fill('#spelling', word);
      await click('submit');
      await click('next');
      await has('全部答对');
      await click('again');
      await fill('#spelling', word);
      await key('Enter');
      await key('Enter');
      check(!(await store()).errors[word], 'removed after 2 answers');
    }
    if (mode === 3) {
      await click('retry');
      await has('第 1 题');
      await click('leave');
      await click('confirm');
    }
  }
  if (await el('.results').count()) await goto('home');
  await goto('notes');
  await click('notetab', 'errors');
  await shot('wrong');
  await click('removeError');
  check(Object.values((await store()).days)[0].q === 27, 'questions counted');
  check(Object.keys((await store()).cards).length === 0, 'practice separate from scheduling');
  await ctx.close();
}
async function listenTest() {
  await open([960, 810]);
  stage('playlist controls, selection, hiding, audio, scope, chapter navigation');
  await goto('lab');
  await click('listenSetup');
  await choose('#listenCount', '5');
  await choose('#readParts', 'all');
  await choose('#listenOrder', 'source');
  await click('listenNow');
  await has('explore');
  await click('playpause');
  await has('已暂停');
  await click('listenLoop');
  await has('已开启整组循环');
  await click('listenSpeed');
  await has('1.15×');
  await key('ArrowRight');
  await has('approach');
  await key('Space');
  await click('maskListen');
  await has('点击显示释义');
  await click('maskListen');
  await click('tracklist');
  await click('jumptrack', 2);
  await has('balance');
  await key('s');
  await click('viewtrack');
  await has('单词详情');
  await click('close');
  await shot('playlist');
  await p.setViewportSize({ width: 390, height: 844 });
  await shot('playlist-mobile');
  await click('track', -1);
  await has('approach');
  await click('listenConfig');
  await choose('#readParts', 'en');
  await click('listenNow');
  await has('explore');
  await click('exitlisten');
  await goto('notes');
  await click('listenlist');
  await click('listenNow');
  await has('balance');
  await click('exitlisten');
  check(Object.keys((await store()).cards).length === 0, 'listening does not reschedule');
  await ctx.close();
}
async function mobileTest() {
  await open([390, 844]);
  stage('compact screens, dark mode, search');
  for (let w of [1440, 1280, 1024, 960, 900, 880, 820, 768, 746, 745, 620, 520, 390, 360, 320]) {
    await p.setViewportSize({ width: w, height: w < 650 ? 800 : 900 });
    for (let route of ['home', 'books', 'lab', 'stats', 'notes']) {
      await goto(route);
      await fit(route + w);
    }
    if (w === 390 || w === 320) {
      await goto('home');
      await click('plan');
      await shot('plan' + w);
      await click('close');
      await click('settings');
      await shot('settings' + w);
      await click('close');
      await click('begin', 'all');
      await key('Space');
      await shot('card' + w);
      check(
        await p.evaluate(() => {
          const toast = document.getElementById('toast'),
            answer = document.querySelector('.ratings');
          const before = toast.textContent;
          toast.textContent = '朗读未成功，请检查网络或设备英语语音。';
          toast.classList.add('show');
          const a = answer.getBoundingClientRect(),
            t = toast.getBoundingClientRect();
          toast.textContent = before;
          toast.classList.remove('show');
          return t.bottom + 8 < a.top;
        }),
        'rating controls should remain visible during notifications at ' + w,
      );
      await click('detail');
      await shot('detail' + w);
      await click('close');
      await click('leave');
      await goto('books');
      await click('read');
      await click('sample');
      await fit('reader' + w);
      await click('close');
      await click('bookwords', 'cet4');
      await shot('bookwords' + w);
      await goto('lab');
      await click('mode', 2);
      await fit('mode' + w);
      await click('play');
      await fit('spell' + w);
      await click('leave');
      await click('confirm');
    }
  }
  await ctx.close();
}
(async () => {
  browser = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ||
      [
        'C:/Program Files/Google/Chrome/Application/chrome.exe',
        'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      ].find((f) => fs.existsSync(f)),
    headless: true,
    args: ['--no-first-run', '--mute-audio', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  });
  try {
    for (let f of [scheduleTest, listsTest, exercises, listenTest, mobileTest]) {
      if (process.argv[3] && process.argv[3] !== f.name) continue;
      try {
        await f();
      } catch (e) {
        console.error('FAILED', msg, e.stack);
        console.error('current state:', (await text()).slice(-620));
        await p.screenshot({ path: 'fail-' + f.name + '.png' });
        failures.push(msg + ': ' + e.message);
        await ctx.close();
      }
    }
    console.log(JSON.stringify({ count, failures, missing: missing.slice(0, 5) }, null, 2));
    if (failures.length || missing.length) process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
