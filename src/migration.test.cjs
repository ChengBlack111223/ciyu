// Capture a V1 profile from real V1 interaction when a legacy HTML is supplied.
// Otherwise replay the exact archived fixture in a fresh browser.
const { chromium } = require('playwright'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path'),
  { pathToFileURL } = require('node:url');
const old = process.argv[2];
const chrome =
  process.env.CHROME_PATH ||
  [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ].find((f) => fs.existsSync(f));
const migrated = path.resolve('index.html'),
  fixture = 'migration-v1.json',
  url = pathToFileURL(migrated).href;
const key = 'Ciyu.v1';
async function main() {
  const browser = await chromium.launch({ headless: true, executablePath: chrome, args: ['--mute-audio'] });
  try {
    const p = await browser.newPage({
      timezoneId: 'Asia/Tokyo',
      locale: 'zh-CN',
      offline: true,
      viewport: { width: 1230, height: 870 },
    });
    const errs = [];
    p.on('pageerror', (err) => errs.push(err.message));
    p.setDefaultTimeout(8000);
    const ready = async () => {
      await p.waitForSelector('html[data-ready=yes]', { state: 'attached', timeout: 17000 });
      assert.equal(await p.locator('#warning').isVisible(), false);
    };
    const click = (a, v) =>
      p
        .locator('[data-act="' + a + '"]' + (v == null ? '' : '[data-v="' + v + '"]') + ':visible')
        .first()
        .click();
    const state = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
    const fill = (s, val) => p.locator(s).fill(val);
    const rate = async (n) => {
      await p.locator('.revealbtn').click();
      await click('rate', n);
    };
    const now = new Date('2026-12-14T13:02:00+09:00');
    await p.clock.setFixedTime(now);
    if (old) {
      // Serve V1 under the same local URL in this context only.
      await p.route(
        url,
        (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: fs.readFileSync(old) }),
        { times: 1 },
      );
      await p.goto(url);
      await ready();
      assert.equal(await p.locator('#readingShelf').count(), 0, 'fixture must come from V1');
      await click('profile');
      await fill('#nickname', '旧版测试');
      await click('saveProfile');
      await click('plan');
      await fill('#goal', '5');
      await p.selectOption('#batch', '5');
      await click('savePlan');
      await click('begin', 'all');
      await p.keyboard.press('s');
      await click('note');
      await fill('#noteval', '保留注释 <探索> & explore');
      await click('savenote');
      for (const grade of [0, 1, 2, 3, 2]) await rate(grade);
      console.log('V1 saved', Object.keys((await state()).cards));
      await click('nav', 'home');
      await click('nav', 'books');
      await click('create');
      await fill('#bookName', '旧版测试词书');
      await fill('#entries', 'journey\nexplore\ntake a break|休息一下|I will take a break.|我要休息一下。');
      await click('savebook');
      const profile = await state();
      assert.equal(profile.cards.explore.minutes, 10);
      assert.equal(profile.cards.approach.minutes, 30);
      assert.equal(profile.cards.curious.grade, 3);
      assert.equal(profile.custom[0].words.length, 3);
      assert.equal(profile.prefs.name, '旧版测试');
      assert.equal(profile.prefs.radioDaily, undefined);
      fs.writeFileSync(fixture, JSON.stringify(profile));
    } else {
      await p.goto(url);
      await ready();
      await p.evaluate(([k, raw]) => localStorage.setItem(k, raw), [key, fs.readFileSync(fixture, 'utf8')]);
    }
    const v1 = JSON.parse(fs.readFileSync(fixture, 'utf8'));
    console.log('Loading V2');
    await p.reload();
    await ready();
    await p.waitForSelector('#readingShelf');
    assert.match(await p.locator('body').innerText(), /旧版测试词书/);
    await click('profile');
    await click('saveProfile');
    const verify = async () => {
      const s = await state();
      for (const k of ['notes', 'starred', 'custom', 'extra', 'errors']) assert.deepEqual(s[k], v1[k], k);
      for (const k of ['name', 'goal', 'batch', 'theme', 'book']) assert.equal(s.prefs[k], v1.prefs[k]);
      assert.equal(s.prefs.radioDaily, true);
      assert.equal(s.prefs.audio, 'youdao');
      for (const k of ['explore', 'approach']) {
        assert.equal(s.cards[k].relearn, true);
        assert.equal(s.cards[k].hits, 0);
        assert.equal(s.cards[k].days, 0);
      }
      assert.equal(s.days['2026-12-14'].n, 5);
      assert.equal(s.cards.curious.retired, false);
      assert.equal(s.cards.curious.due, v1.cards.curious.due);
      assert.equal(s.cards.balance.due, v1.cards.balance.due);
    };
    await verify();
    console.log('Upgraded');
    await click('begin', 'all');
    await rate(2);
    await click('leave');
    const once = await state();
    const studied = ['explore', 'approach'].find((k) => once.cards[k].hits === 1);
    assert.ok(studied);
    await p.reload();
    await ready();
    await click('begin', 'all');
    for (let i = 0; i < 3; i++) await rate(2);
    const completed = await state();
    for (const k of ['explore', 'approach']) assert.ok(!completed.cards[k].relearn && completed.cards[k].due > +now);
    await p.reload();
    await ready();
    await click('settings');
    await p.locator('#backupfile').setInputFiles(path.resolve(fixture));
    await click('confirm');
    await p.reload();
    await ready();
    await verify();
    assert.deepEqual(errs, []);
    console.log(
      'Verified old grades, same-origin upgrade, notes, stars, errors, custom words, preferences, first recall after restart, legacy backup restore.',
    );
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
