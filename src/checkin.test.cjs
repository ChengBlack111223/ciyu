// Daily check-in integration tests. Only isolated, muted browser profiles are used.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const url = require('node:url').pathToFileURL(path.resolve(process.argv[2] || 'index.html')).href;
const chrome =
  process.env.CHROME_PATH ||
  [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ].find((f) => fs.existsSync(f));
const first = '2026-12-14',
  end = '2026-12-31',
  next = '2027-01-01';
const at = (day, time = '14:08') => new Date(day + 'T' + time + ':00+09:00');
let p,
  clean,
  checks = 0;
const errors = [];
const ok = (v, label) => {
  assert.ok(v, label);
  checks++;
};
const eq = (v, expected, label) => {
  assert.deepEqual(v, expected, label);
  checks++;
};
const el = (s) => p.locator(s).first();
const action = (a, v, prefix = '') =>
  el(prefix + '[data-act="' + a + '"]' + (v == null ? '' : '[data-v="' + v + '"]') + ':visible');
const click = (a, v, prefix) => action(a, v, prefix).click();
const pop = (a, v) => click(a, v, '#pop ');
const text = (s) => el(s).innerText();
const has = async (s, str) => ok((await text(s)).replace(/\s+/g, ' ').includes(str), s + ' should contain ' + str);
const nav = (v) => click('nav', v);
const home = () => nav('home');
const state = () => p.evaluate(() => JSON.parse(localStorage.getItem('Ciyu.v1')));
const signed = async (day) => (await state()).days[day]?.checkIn;
const unready = async (day) => {
  eq(await signed(day), undefined, 'No automatic check-in');
  eq(await action('checkIn').isVisible(), false, 'No premature action');
};
const grade = async (g) => {
  if (await action('flip').isVisible()) await click('flip');
  await click('rate', g);
};
const change = async (n, batch = 5) => {
  await click('plan');
  await el('#goal').fill(String(n));
  await el('#batch').selectOption(String(batch));
  await pop('savePlan');
};
const ready = async (page = p) => {
  await page.locator('html[data-ready=yes]').waitFor({ state: 'attached', timeout: 20000 });
  ok(!(await page.locator('#warning').isVisible()));
};
const reload = async () => {
  await p.reload();
  await ready();
};
const importFile = async (data, valid = true) => {
  await click('settings');
  await el('#backupfile').setInputFiles({
    name: 'test-backup.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(data)),
  });
  if (valid) await pop('confirm');
  else {
    await el('#toast.show').filter({ hasText: '备份无效' }).waitFor();
    eq(await action('confirm').isVisible(), false);
    await pop('close');
  }
};
const reset = async (day = first, prefs = {}) => {
  await p.clock.setFixedTime(at(day));
  await importFile({ ...clean, prefs: { ...clean.prefs, ...prefs }, firstDay: day });
};
const sign = async (day, time = '14:08', from = '') => {
  eq(await signed(day), undefined);
  await click('checkIn', day, from);
  await has('#dlgtitle', '签到成功');
  eq(await signed(day), time);
  eq(await p.locator('.checkWeek [role=listitem]').count(), 7);
  ok(await el('.checkWeek .current.signed').isVisible());
  await el('.checkPanel [data-act=close]').click();
  eq(await action('checkIn').isVisible(), false);
};
const fit = async () => {
  const issues = await p.evaluate(() => {
    const result = [];
    if (document.documentElement.scrollWidth > innerWidth) result.push('page');
    for (const e of document.querySelectorAll(
      '.checkEntry, .greeting, #inside, .checkTasks, .checkWeek, .checkPanel, .calfoot, .resactions',
    )) {
      const r = e.getBoundingClientRect();
      if (r.width && (r.left < -1 || r.right > innerWidth + 1 || e.scrollWidth > e.clientWidth + 2))
        result.push(e.className || e.id);
    }
    if (document.querySelector('.checkArt .icon:empty, .checkEntry .icon:empty, .calday .icon:empty'))
      result.push('icon');
    return result;
  });
  eq(issues, [], 'No overflow or missing icons');
};

async function requiredWords() {
  console.log('>> No free stamp for opening, reading or quizzes. Review and reading additions count.');
  await unready(first);
  await click('checkStatus');
  await has('#pop', '还差 20 词');
  await unready(first);
  await pop('close');
  await change(0);
  await click('checkStatus');
  await has('#pop', '至少背一个词');
  await unready(first);
  await pop('close');
  await click('mode', 0);
  await pop('play');
  await click('answer');
  await click('leave');
  await pop('confirm');
  await home();
  eq((await state()).days[first].q, 1);
  await unready(first);
  await click('openArticle');
  await click('markRead');
  await home();
  eq((await state()).days[first].readings.length, 1);
  ok(await el('.calday.now.learned').isVisible());
  await unready(first);
  await change(1);
  await click('begin', 'all');
  await grade(2);
  ok(await action('checkIn').isVisible());
  await home();
  await click('openArticle');
  const term = p.locator('.wordToken').filter({ hasText: /^computers$/i });
  if (await term.count()) await term.first().click();
  else
    await p
      .locator('.wordToken')
      .filter({ hasText: /^[a-z]{5,}$/i })
      .first()
      .click();
  const key = await action('addClip').getAttribute('data-v');
  await click('addClip', key);
  await home();
  await unready(first);
  await click('checkStatus');
  await has('.checkTasks', '今日加学');
  await pop('begin', 'all');
  await grade(1);
  await grade(2);
  await click('leave');
  await unready(first);
  eq((await state()).days[first].bonus, 1);
  eq((await state()).cards[key].hits, 1);
  await nav('books');
  await click('switch', 'zk');
  await reload();
  await unready(first);
  await click('checkStatus');
  await has('.checkTasks', '待重学');
  await has('.checkPanel', '连续选两次');
  await pop('begin', 'all');
  await grade(0);
  await grade(2);
  await click('leave');
  await unready(first);
  await click('begin', 'relearn');
  await grade(2);
  await sign(first);
  await has('.results', '今日已签到');
  await click('undoLast');
  await pop('back');
  eq(await signed(first), '14:08');
  await click('undoLast');
  await pop('confirm');
  await has('.sessioncard', '连续认识 1 / 2');
  await unready(first);
  await grade(2);
  await click('undoLast');
  await click('leave');
  await unready(first);
  await click('begin', 'all');
  await grade(2);
  await home();
  await sign(first);
  await reload();
  await has('.checkEntry', '今日已签到');
  await has('.streak', '连续签到 1 天');
  await click('date', first);
  await has('#pop', '14:08 已签到');
  await pop('checkStatus');
  await has('#pop', '累计 1 天');
  await pop('close');
  // Enlarging the plan after a valid check-in must not remove or duplicate it.
  await change(2);
  await click('begin', 'all');
  await grade(3);
  await click('undoLast');
  eq(await signed(first), '14:08');
  await grade(3);
  await home();
  await has('.streak', '累计 1 天');
  eq(await action('checkIn').isVisible(), false);
}

async function backUpAndDate() {
  console.log('>> Short batches, reviews only, stale dates, no catch-up, export/import, streak across New Year.');
  await reset(end, { goal: 6, batch: 5 });
  await click('begin', 'all');
  for (let i = 0; i < 5; i++) await grade(i === 0 ? 2 : 3);
  await has('.results', '还差 1 词');
  await unready(end);
  await click('begin', 'all');
  await grade(3);
  await home();
  eq(await signed(end), undefined);
  await click('date', end);
  await sign(end, '14:08', '#pop ');
  await click('month', 1);
  await click('today');
  ok(await el('.calday.now.done').isVisible());
  await p.clock.setFixedTime(at(next, '00:00'));
  await el('.checkEntry.locked[data-v="2027-01-01"]').waitFor();
  await has('.streak', '连续签到 1 天');
  await click('date', end);
  await has('#pop', '14:08 已签到');
  eq(await action('checkIn', null, '#pop ').isVisible(), false);
  await pop('close');
  await change(1);
  await click('begin', 'all');
  await grade(3);
  await home();
  await nav('stats');
  await sign(next, '00:00');
  await home();
  await has('.streak', '连续签到 2 天');
  await click('settings');
  const [file] = await Promise.all([p.waitForEvent('download'), pop('backup')]);
  const data = JSON.parse(fs.readFileSync(await file.path(), 'utf8'));
  eq(data.days[next].checkIn, '00:00');
  await pop('close');
  await reset(next);
  await unready(next);
  await importFile(data);
  await reload();
  await has('.streak', '连续签到 2 天');
  eq(await signed(next), '00:00');
  for (const invalid of [true, '25:00', '<b>x']) {
    const bad = structuredClone(data);
    bad.days[next].checkIn = invalid;
    await importFile(bad, false);
    eq(await signed(next), '00:00', 'Invalid data must not replace progress');
  }
  const jan2 = '2027-01-02',
    jan4 = '2027-01-04';
  await p.clock.setFixedTime(at(jan2));
  await reload();
  await change(0);
  await has('.checkEntry', '还差 1 词');
  await unready(jan2);
  await click('begin', 'due');
  await grade(2);
  eq((await state()).days[jan2].n, 0);
  await sign(jan2);
  await home();
  await has('.streak', '连续签到 3 天');
  await p.clock.setFixedTime(at(jan4));
  await reload();
  await has('.streak', '连续签到 0 天');
  await has('.streak', '累计 3 天');
  await unready(jan4);
  await click('date', '2027-01-03');
  eq(await action('checkIn', null, '#pop ').isVisible(), false);
  await pop('close');
  await change(1);
  await click('begin', 'all');
  await grade(3);
  await sign(jan4);
  await home();
  await has('.streak', '连续签到 1 天');
  await has('.streak', '累计 4 天');
  // Old 2.0 entries are still study days. They must never be auto-signed.
  const old = structuredClone(data);
  for (const day of Object.values(old.days)) delete day.checkIn;
  await importFile(old);
  await has('.streak', '累计 0 天');
  await click('date', next);
  await has('#pop', '当天有学习记录，未签到');
  await pop('close');
  await nav('stats');
  await has('.overview', '累计学习');
  await home();
}

async function calendarGuards() {
  console.log('>> Date rollovers, restored words, future reviews today, and a small custom book.');
  await reset(end, { goal: 1 });
  await click('begin', 'all');
  await grade(2);
  ok(await action('checkIn', end).isVisible());
  // Capture the new day's UI before restoring the mock clock. Otherwise a real
  // interval may render the previous day again between Playwright calls.
  const rollover = await p.evaluate((now) => {
    const orig = Date.now;
    Date.now = () => now;
    try {
      document.querySelector('[data-act=checkIn]').click();
      return {
        day: document.querySelector('.checkEntry')?.dataset.v,
        ready: [...document.querySelectorAll('[data-act=checkIn]')].some((b) => b.getClientRects().length > 0),
      };
    } finally {
      Date.now = orig;
    }
  }, +at(next));
  eq(rollover, { day: next, ready: false }, 'Midnight click rechecks today before accepting a check-in');
  eq(await signed(end), undefined);
  eq(await signed(next), undefined);
  await p.clock.setFixedTime(at(next));
  await reload();
  await unready(next);
  await click('begin', 'all');
  await grade(3);
  await home();
  const withLater = await state();
  const scheduled = Object.values(withLater.cards).find((c) => !c.retired);
  scheduled.due = +at(next, '19:12');
  await importFile(withLater);
  await unready(next);
  await click('checkStatus');
  await has('#pop', '稍后复习');
  await has('#pop', '19:12');
  await p.clock.setFixedTime(at(next, '19:13'));
  await action('begin', 'all', '#pop ').waitFor();
  await pop('begin', 'all');
  await grade(2);
  await home();
  await nav('notes');
  await click('notetab', 'retired');
  await click('detail');
  await pop('restoreWord');
  await pop('confirm');
  await pop('close');
  await home();
  await unready(next);
  await click('begin', 'due');
  await grade(2);
  await sign(next, '19:13');
  await home();
  await reset(first, { goal: 20 });
  await nav('books');
  await click('create');
  await el('#bookName').fill('两词测试');
  await el('#entries').fill('explore\njourney');
  await pop('savebook');
  await home();
  await has('.checkEntry', '还差 2 词');
  await click('begin', 'all');
  await grade(2);
  await grade(3);
  await home();
  await has('.notice', '已学完');
  ok(await action('checkIn').isVisible());
  await nav('books');
  await click('switch', 'cet4');
  await unready(first);
  await has('.checkEntry', '还差 18 词');
}

async function smallScreens() {
  console.log('>> Re-check on submit, responsive layout, keyboard, two windows, and signed-day preservation.');
  await reset(first, { goal: 1, theme: 'dark', name: '认真背单词的小岛读者' });
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [768, 900],
    [1024, 760],
    [1440, 900],
  ]) {
    await p.setViewportSize({ width, height });
    await fit();
    await click('checkStatus');
    await fit();
    await p.keyboard.press('Escape');
  }
  // The UI itself never presents a live submit button here. Force a premature
  // event to exercise the gate on the write path as a separate defense.
  await p.evaluate(() => {
    const b = document.querySelector('.checkEntry');
    b.dataset.act = 'checkIn';
    b.click();
  });
  await unready(first);
  await p.setViewportSize({ width: 320, height: 640 });
  await click('begin', 'all');
  await grade(2);
  await fit();
  await home();
  await fit();
  const other = await p.context().newPage();
  await other.clock.setFixedTime(at(first));
  await other.goto(url);
  await ready(other);
  await action('checkIn').focus();
  await p.keyboard.press('Enter');
  await has('#pop', '签到成功');
  await fit();
  await other.locator('.checkEntry.signed').waitFor({ timeout: 5000 });
  await other.close();
  await p.keyboard.press('Escape');
  await p.clock.setFixedTime(at(first, '15:19'));
  await p.evaluate(() => {
    const b = document.querySelector('.checkEntry');
    b.dataset.act = 'checkIn';
    b.click();
  });
  eq(await signed(first), '14:08', 'Repeated event cannot overwrite first check-in');
  await has('.streak', '累计 1 天');
  await click('date', first);
  await fit();
  await pop('close');
  await click('checkStatus');
  await has('.checkPanel', '14:08 签到');
  await p.clock.setFixedTime(at('2026-12-15'));
  await p.locator('#pop').waitFor({ state: 'hidden' });
  await has('.checkEntry', '今日签到');
  await unready('2026-12-15');
}

async function clockRollback() {
  console.log('>> Wall clock changes during a session and a legacy negative study time.');
  await reset(next, { goal: 1 });
  await reload();
  await click('begin', 'all');
  await p.clock.setFixedTime(at(end));
  await p.waitForTimeout(1500);
  await grade(2);
  const data = await state();
  const day = data.days[end];
  eq(day.n, 1);
  ok(day.sec >= 0 && day.sec < 30, 'Clock correction does not change time spent');
  await reload();
  eq((await state()).days[end], day);
  await sign(end);
  await home();
  const old = await state();
  old.days[end].sec = -86400;
  await importFile(old);
  await reload();
  const repaired = await state();
  eq(repaired.days[end], { ...old.days[end], sec: 0 }, 'Preserve activity and check-in');
  eq(repaired.cards, old.cards, 'Keep all due dates unchanged');
  old.days[end].sec = 'corrupt';
  await importFile(old, false);
  eq((await state()).days[end], repaired.days[end]);
}

async function run() {
  const browser = await chromium.launch({
    headless: true,
    executablePath: chrome,
    args: ['--mute-audio', '--use-fake-device-for-media-stream'],
  });
  try {
    const context = await browser.newContext({
      timezoneId: 'Asia/Tokyo',
      locale: 'zh-CN',
      offline: true,
      viewport: { width: 1280, height: 820 },
      acceptDownloads: true,
    });
    p = await context.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    p.setDefaultTimeout(6500);
    await p.clock.setFixedTime(at(first));
    await p.goto(url);
    await ready();
    clean = await state();
    clean.prefs.auto = false;
    await requiredWords();
    await backUpAndDate();
    await calendarGuards();
    await clockRollback();
    await smallScreens();
    eq(errors, []);
    console.log('PASS', checks, 'daily check-in checks');
  } catch (e) {
    if (p) console.error(errors, (await text('body')).slice(0, 420));
    throw e;
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
