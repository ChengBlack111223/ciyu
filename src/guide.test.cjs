// The guide runs offline and never needs microphone permission.
const fs = require('node:fs'),
  path = require('node:path'),
  { pathToFileURL } = require('node:url'),
  { chromium } = require('playwright'),
  assert = require('node:assert/strict');
const chromePath =
  process.env.CHROME_PATH ||
  [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ].find((f) => fs.existsSync(f));
const exercise = async (g) => {
  let a = [];
  const test = (b, s) => {
    if (!b) throw Error(s);
  };
  await g.reload();
  let title = await g.title();
  await g.evaluate(() => {
    window.tones = [];
    document.querySelectorAll('audio').forEach((x, i) => x.addEventListener('playing', () => window.tones.push(i)));
  });
  await g.locator('#quizBtn').click();
  for (let i = 0; i < 4; i++) {
    if (i) await g.locator('#next').click();
    await g.waitForFunction((n) => window.tones.length > n, i);
    let k = await g.evaluate(() => window.tones.at(-1));
    a.push(k);
    await g
      .locator('.choice')
      .nth(k % 2)
      .click();
    test((await g.innerText('#verdict')).includes('听对了'), 'wrong answer');
  }
  test(new Set(a).size === 4, 'order error');
  test((await g.innerText('#verdict')).includes('4 / 4'), 'not scored');
  await g.locator('#next').click();
  await g.waitForFunction(() => window.tones.length === 5);
  let n = await g.evaluate(() => window.tones.at(-1));
  await g
    .locator('.choice')
    .nth(1 - (n % 2))
    .click();
  test((await g.innerText('#verdict')).includes('这次读的是'), 'no feedback');
  await g.locator('#quizBtn').click();
  for (let i = 0; i < 4; i++) {
    await g.locator('.play').nth(i).click();
    await g.waitForFunction((n) => window.tones.length > n, i + 5);
    test((await g.evaluate(() => window.tones.at(-1))) === i, 'wrong tone');
  }
  for (let i = 0; i < 4; i++) {
    await g.locator('.speaker').nth(i).click();
    await g.waitForFunction((n) => window.tones.length > n, i + 9);
    test((await g.evaluate(() => window.tones.at(-1))) === i + 4, 'wrong sample');
    test(
      await g.evaluate(() => Array.from(document.querySelectorAll('audio')).filter((a) => !a.paused).length === 1),
      'audio overlap',
    );
  }
  await g.locator('.speaker').last().click();
  test(await g.evaluate(() => Array.from(document.querySelectorAll('audio')).every((a) => a.paused)), 'stop sample');
  await g.locator('#fold').click();
  test((await g.locator('details[open]').count()) === 9, 'handbook');
  for (let width of [320, 360, 391, 640, 768, 840, 841, 960, 1180, 1536]) {
    await g.setViewportSize({ width, height: 730 });
    for (let i of ['courses', 'study', 'read', 'radio', 'oral','create','search','extract','review']) {
      let fit = await g.evaluate((t) => {
        document.querySelector('#tab-' + t).click();
        return [document.documentElement.scrollWidth, document.documentElement.clientWidth];
      }, i);
      test(fit[0] <= fit[1] + 1, 'width ' + width + ' ' + fit.join());
    }
  }
  let counts = await g.evaluate(() => [...document.images].map((i) => i.naturalWidth));
  test(counts.every(Boolean), 'failed to load image');
  return {
    title,
    a,
    status: '4/4, incorrect feedback, playback, four voice samples, tabs, manual, widths',
    counts,
    errors: g.errors,
  };
};
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: chromePath, args: ['--mute-audio'] });
  try {
    const g = await browser.newPage({ offline: true, locale: 'zh-CN' });
    g.errors = [];
    g.setDefaultTimeout(5000);
    g.on('console', (m) => {
      if (m.type() === 'error') g.errors.push(m.text().slice(0, 175));
    });
    g.on('pageerror', (e) => g.errors.push(e.message));
    await g.goto(pathToFileURL(path.resolve(process.argv[2] || 'guide.html')).href);
    const target = await g.locator('#launch').evaluate((a) => a.href);
    assert.equal(
      target,
      pathToFileURL(
        path.resolve(
          path.dirname(process.argv[2] || 'guide.html'),
          path.basename(process.argv[2] || 'guide.html') === 'guide.html' ? 'index.html' : '词屿网页版.html',
        ),
      ).href,
    );
    assert.equal(await g.locator('#tab-courses').getAttribute('aria-selected'),'true');
    assert.match(await g.innerText('#panel-courses'),/新上架 16/);
    assert.match(await g.locator('#manual7').textContent(),/学术写作搭配/);
    await g.locator('#tab-study').click();
    await g.keyboard.press('ArrowRight');
    assert.equal(await g.locator('#tab-read').getAttribute('aria-selected'), 'true');
    await g.locator('.zoom:visible').click();
    assert.ok(await g.locator('dialog[open] img').isVisible());
    await g.keyboard.press('Escape');
    await g.locator('#migration').click();
    assert.ok(await g.locator('#manual0[open]').isVisible());
    let info = await exercise(g);
    assert.equal(info.title, '词屿 2.4 · 上手指南');
    assert.equal(info.counts.length, 11);
    assert.ok((await g.locator('#manual4').textContent()).includes('API Key'));
    assert.ok((await g.locator('#manual0').textContent()).includes('立即签到'));
    assert.deepEqual(g.errors, []);
    console.log('PASS', info.status);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
