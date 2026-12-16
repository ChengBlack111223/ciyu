// Sandboxed integration tests. Every HTTP request is intercepted before navigation.
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  url = require('node:url'),
  os = require('node:os'),
  cp = require('node:child_process'),
  { chromium } = require('playwright');
const { schedule } = require('./engine.js');
const defaultUrl = url.pathToFileURL(path.resolve(__dirname, process.argv[2] || 'index.html')).href;
const when = new Date('2027-04-25T11:00:00+09:00'),
  day = '2027-04-25';
const promptA =
  'Write a short letter inviting a friend to explore a place near your home. Give two reasons to visit it and explain how to get there.';
const promptS = 'Where would you like to explore with a friend? Tell us why and describe what you would do there.';
const example =
  'I would love to explore the island with you on Saturday. We can take a ferry from the harbor at nine. I have heard there is a quiet path through the woods, and we might even see wild birds on the beach.\nWe could have a picnic there before we take the last boat back to town. What do you think?';
const passage =
  'Walking along the coast, we explored a quiet island. We noticed the gentle breeze moving the leaves. The lighthouse stood at the top of a steep hill. The guide explained why the community had chosen this particular location.';
const sourceText =
  'Artificial intelligence can help teachers explore new ways of teaching in the classroom. At one school, students created a story about their own town. Their teacher used the stories to show how language changes from one part of the town to another. They learned to check the facts before sharing a story.';
const response = {
  writing: { title: 'A Weekend Invitation', body: promptA },
  speaking: { title: 'A Place to Discover', body: promptS },
  article: { title: 'A Walk by the Sea', body: example },
};
const mark = {
  scores: [20, 19, 21, 18],
  strength: '开头点明地点，读者很快就能抓住你的计划。',
  edits: [
    { before: 'I wants', after: 'I want', why: '第一人称单数用动词原形。' },
    { before: 'a made up quote', after: 'a correction', why: '不可展示' },
  ],
  uses: [
    {
      word: 'explore',
      example: 'Let’s explore the island before lunch.',
      tip: '在介绍路线时，用 explore 后直接接地点。',
    },
    { word: 'invented', example: 'Another phrase.', tip: '不属于目标词' },
  ],
  next: '再加入一条交通信息，说明从哪里出发以及走多久。',
};
const secret = 'test-credential-23',
  indexKey = 'tvly-only-test-fake';
const link = 'https://www.nasa.gov/learning/test-story';
function exampleSource() {
  return {
    articles: [
      {
        url: link,
        title: 'How a school uses AI',
        level: '四级',
        source: 1,
        body: sourceText,
        reason: '以短句为主，课堂词汇重复出现。',
      },
      {
        url: 'https://forged.example/report',
        title: 'A fake citation',
        level: '六级',
        source: 2,
        body: sourceText,
        reason: '不可展示',
      },
    ],
  };
}
async function fixture(b, address = defaultUrl) {
  const p = await b.newPage({
    viewport: { width: 1280, height: 920 },
    locale: 'zh-CN',
    timezoneId: 'Asia/Tokyo',
    acceptDownloads: true,
  });
  p.setDefaultTimeout(8000);
  const api = [],
    errors = [],
    feeds = [],
    external = [],
    flags = { delay: false, bad: false, feed: false, noSource: false };
  p.on('pageerror', (e) => errors.push(e.message));
  await p.route(/^https?:/, async (route) => {
    const req = route.request(),
      target = new URL(req.url()),
      host = target.host;
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'authorization,content-type',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
    };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const send = (json) => route.fulfill({ status: 200, headers, json });
    if (req.method() === 'POST') {
      const post = req.postDataJSON(),
        auth = req.headers().authorization;
      if (!['exercise.invalid', 'api.openai.com', 'dashscope.aliyuncs.com', 'api.tavily.com'].includes(host))
        errors.push('unexpected host');
      if (auth !== 'Bearer ' + (host === 'api.tavily.com' ? indexKey : secret)) errors.push('bad token');
      const input = JSON.stringify(post);
      if (
        input.includes('learner-private') ||
        input.includes('learning-secret') ||
        input.includes(secret) ||
        input.includes(indexKey)
      )
        errors.push('profile or auth leaked');
      api.push({ host, path: target.pathname, post });
      if (flags.delay) await new Promise((res) => setTimeout(res, 1200));
      if (host === 'api.openai.com')
        return send({
          output: [
            { type: 'web_search_call', action: { sources: flags.noSource ? [] : [{ type: 'url', url: link }] } },
            {
              type: 'message',
              content: [
                {
                  type: 'output_text',
                  text: JSON.stringify(exampleSource()),
                  annotations: flags.noSource
                    ? []
                    : [{ type: 'url_citation', url: link + '?utm_source=unit', title: 'A Classroom Project' }],
                },
              ],
            },
          ],
        });
      if (host === 'dashscope.aliyuncs.com' && target.pathname.endsWith('/generation'))
        return send({
          output: {
            choices: [{ message: { content: JSON.stringify(exampleSource()) } }],
            search_info: { search_results: [{ url: link, index: 1, title: 'Teaching English with AI' }] },
          },
        });
      if (host === 'api.tavily.com')
        return send({
          results: [
            { url: link, title: 'An Island School', content: sourceText },
            { url: 'http://localhost/out', title: 'Invalid', content: sourceText },
          ],
        });
      const data = input.includes('vocabulary coach')
        ? {
            words: [
              { word: 'explore', meaning: '探索、游览', tip: 'explore an island 探索一座岛' },
              { word: 'explore' },
              { word: 'lighthouse', meaning: '灯塔', tip: '作为地点名词' },
              { word: 'constellation', meaning: '凭空编造' },
              { word: '<script>injected</script>' },
            ],
          }
        : input.includes('English reading club')
          ? {
              articles: [
                { id: 1, level: 'CET-6', reason: '出现了与课堂教学相关的表达。' },
                { id: 1, level: '雅思', reason: '重复' },
                { id: 35, level: '托福', reason: '越界' },
              ],
            }
          : input.includes('Assess the response')
            ? flags.noTip
              ? { ...mark, uses: [] }
              : mark
            : input.includes('Answer the given English task')
              ? { title: 'An Island Visit', body: example }
              : response;
      return send({
        choices: [{ message: { content: flags.bad ? 'not json' : JSON.stringify(data) }, finish_reason: 'stop' }],
      });
    }
    if (req.headers().authorization) errors.push('GET credential leak');
    if (host === 'trap.invalid') errors.push('remote code');
    if (target.pathname.includes('/wp-json/')) {
      external.push(host);
      return send([
        {
          link: 'https://' + host + '/school-ai-class/',
          title: { rendered: 'Artificial Intelligence at School' },
          date_gmt: '2027-04-24T00:00:00',
          content: {
            rendered: '<p>' + sourceText + '</p><script>window.trap=true</script><img src="https://trap.invalid/x">',
          },
        },
        { link: 'https://other.example/fake', title: { rendered: 'Fake link' }, content: { rendered: sourceText } },
      ]);
    }
    if (target.pathname === '/w/api.php' || host === 'api.openalex.org')
      return send({ query: { pages: [] }, results: [] });
    if (host === 'rss.dw.com') {
      feeds.push(host);
      const items = Array.from(
        { length: 9 },
        (_, i) =>
          '<item><title>School news ' +
          i +
          '</title><link>https://www.dw.com/en/news-of-the-day-' +
          i +
          '</link><pubDate>' +
          new Date(when.getTime() - 60000 * (i + 1)).toUTCString() +
          '</pubDate><description><![CDATA[<p>' +
          sourceText +
          '</p>]]></description></item>',
      ).join('');
      return route.fulfill({
        headers,
        contentType: 'application/rss+xml',
        body: '<rss version="2.0"><channel>' + items + '</channel></rss>',
      });
    }
    return route.abort('failed');
  });
  await p.addInitScript(() => {
    if (sessionStorage.studyNext) {
      localStorage.setItem('Ciyu.v1', sessionStorage.studyNext);
      sessionStorage.removeItem('studyNext');
    }
  });
  await p.clock.setFixedTime(when);
  const el = (s) => p.locator(s).first(),
    ready = async () => {
      await el('html[data-ready=yes]').waitFor({ state: 'attached', timeout: 25000 });
      assert.equal(await el('#warning').isVisible(), false);
    };
  const load = async (s) => {
    if (s)
      await p.evaluate((s) => {
        sessionStorage.studyNext = JSON.stringify(s);
        localStorage.removeItem('Ciyu.news.v1');
      }, s);
    await p.reload({ waitUntil: 'domcontentloaded' });
    await ready();
  };
  const state = () => p.evaluate(() => JSON.parse(localStorage.getItem('Ciyu.v1')));
  const button = (a, v, prefix = '') =>
    el(prefix + '[data-act="' + a + '"]' + (v == null ? '' : '[data-v="' + v + '"]') + ':visible');
  const act = (a, v, prefix) => button(a, v, prefix).click(),
    pop = (a, v) => act(a, v, '#pop ');
  const contains = (s, t) => p.locator(s).filter({ hasText: t }).first().waitFor({ state: 'attached' });
  const setKey = async (provider = 'custom') => {
    await pop('aiSettings');
    await el('#aiProvider').selectOption(provider);
    if (provider === 'custom') {
      await el('#aiModel').fill('mock');
      await el('#aiBase').fill('https://exercise.invalid/v1');
    }
    await el('#aiToken').fill(secret);
    await pop('aiSave');
    await el('#aiToken').waitFor({ state: 'detached' });
  };
  await p.goto(address, { waitUntil: 'domcontentloaded' });
  await ready();
  const fresh = await state();
  Object.assign(fresh.prefs, { name: 'learner-private', goal: 1, batch: 10, articles: false, auto: false });
  fresh.cards.explore = schedule(null, 2, when.getTime());
  fresh.days[day] = {
    n: 1,
    r: 0,
    recall: 0,
    q: 0,
    ok: 0,
    sec: 0,
    wrong: [],
    keys: ['explore'],
    newKeys: ['explore'],
    reviewKeys: [],
  };
  await load(fresh);
  return { p, api, flags, external, errors, feeds, el, load, state, act, button, pop, setKey, contains, fresh };
}
module.exports = { fixture, mark, example, passage };

function sampleAudio() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'Ciyu-Studio-'));
  const compile = path.join(process.env.WINDIR, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
  const lib = path.join(process.env.WINDIR, 'Microsoft.NET', 'assembly', 'GAC_MSIL', 'System.Speech');
  const program = path.join(folder, 'voice.exe');
  const run = (file, args) =>
    cp.execFileSync(file, args, { windowsHide: true, stdio: 'pipe', timeout: 45000, cwd: __dirname });
  try {
    run(compile, [
      '/nologo',
      '/target:winexe',
      '/platform:x64',
      '/out:' + program,
      '/r:' + path.join(lib, fs.readdirSync(lib)[0], 'System.Speech.dll'),
      'speech-fixture.cs',
    ]);
    run(program, [
      folder,
      'I would like to explore a small island with my friends. We can walk along the beach and look for birds.',
      'Tom is reading a book in the library. My friend and I are learning English. '.repeat(11) +
        'We can explore a beautiful island. My favorite animal is a dog.',
    ]);
    return [0, 1].map((i) => fs.readFileSync(path.join(folder, 'fixture' + i + '.wav')).toString('base64'));
  } finally {
    for (const s of fs.readdirSync(folder))
      if (/^(?:samples\.txt|voice\.exe|fixture\d+\.wav)$/.test(s)) fs.unlinkSync(path.join(folder, s));
    fs.rmdirSync(folder);
  }
}
async function streamAudio(p, sample, fast) {
  return await p.evaluate(
    async ({ sample, fast }) => {
      const bytes = Uint8Array.from(atob(sample), (c) => c.charCodeAt(0));
      const ac = (window.testVoice = new AudioContext()),
        raw = await ac.decodeAudioData(bytes.buffer.slice(0));
      await ac.resume();
      if (fast) {
        // A full-length capture at once, with the real WAV decoder & ASR worker.
        window.savedCapture = MediaRecorder;
        window.MediaRecorder = class {
          state = 'inactive';
          mimeType = 'audio/wav';
          static isTypeSupported() {
            return true;
          }
          start() {
            this.state = 'recording';
          }
          stop() {
            this.state = 'inactive';
            setTimeout(() => {
              this.ondataavailable?.({ data: new Blob([bytes], { type: 'audio/wav' }) });
              this.onstop?.();
            }, 40);
          }
        };
      }
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
        configurable: true,
        value: async () => {
          const output = ac.createMediaStreamDestination(),
            src = ac.createBufferSource();
          src.buffer = raw;
          src.connect(output);
          src.start(ac.currentTime + 0.15);
          window.oralTracks = output.stream.getTracks();
          return output.stream;
        },
      });
      return raw.duration;
    },
    { sample, fast },
  );
}
async function voiceRun(t, src, fast = false, auto = false) {
  const { el, p, pop } = t;
  const duration = await streamAudio(p, src, fast);
  await el('#coachAuto').setChecked(auto);
  await pop('aiRecord');
  await el('#answerTime').waitFor();
  await p.waitForTimeout(fast ? 190 : duration * 1000 + 550);
  await pop('aiStop');
  await el('#answerAudio').waitFor();
  await p.waitForFunction(
    () =>
      document.querySelector('#talkDraft')?.value.trim().length > 1 ||
      document.querySelector('#talkPanel')?.textContent.includes('手动填写。'),
    null,
    { timeout: 60000 },
  );
  const transcript = await el('#talkDraft').inputValue();
  assert.ok(await p.evaluate(() => oralTracks.every((x) => x.readyState === 'ended')));
  await p.evaluate(async () => {
    await testVoice.close();
    if (window.savedCapture) window.MediaRecorder = window.savedCapture;
  });
  return { duration, transcript, timing: await el('#talkStats').innerText() };
}
module.exports.voiceRun = voiceRun;
module.exports.sampleAudio = sampleAudio;

async function screens(t, label, selector = '#pop') {
  for (const w of [320, 390, 768, 1280]) {
    await t.p.setViewportSize({ width: w, height: w < 600 ? 782 : 904 });
    await t.p.emulateMedia({ colorScheme: w === 390 || w === 768 ? 'dark' : 'light' });
    const extra = await t.p.evaluate((selector) => {
      const inside = document.querySelector(selector);
      return Math.max(inside.scrollWidth - inside.clientWidth, document.documentElement.scrollWidth - innerWidth);
    }, selector);
    assert.ok(extra <= 2, label + ' overflow at ' + w + ': ' + extra);
  }
}
async function exercise(t) {
  const { p, el, act, pop, api, flags, state, setKey, contains } = t;
  console.log('Writing: real targets, corrections, cancellation and sample privacy');
  await act('nav', 'lab');
  await screens(t, 'lab', '#app');
  await act('aiStudio');
  await setKey();
  assert.equal(api.length, 0);
  await pop('aiGenerate', 'all');
  await contains('.madeText', 'A Walk');
  await pop('aiMode', 'writing');
  const initial = 'I wants to explore the town on a warm summer day. We would visit the old harbor.';
  await el('#aiDraft').fill(initial);
  assert.equal(api.length, 1);
  await pop('coachGrade');
  await contains('.markHead', '78');
  assert.equal(await p.locator('.markEdit').count(), 1);
  assert.equal(await p.locator('.markUse').count(), 1);
  await contains('.markUse', 'explore');
  assert.ok(!JSON.stringify(api.at(-1)).includes('lighthouse'));
  assert.ok(JSON.stringify(api.at(-1)).includes(initial));
  await screens(t, 'feedback');
  await el('#aiDraft').fill(initial.replace('wants', 'want'));
  assert.ok(await el('.oldDraft').isVisible());
  await pop('coachModel');
  await contains('#coachModel', 'An Island Visit');
  const last = JSON.stringify(api.at(-1));
  assert.ok(last.includes(promptA) && last.includes('explore') && !last.includes('a warm summer day'));
  await screens(t, 'model');
  flags.noTip = true;
  const charged = api.length;
  await pop('coachGrade');
  await contains('#coachResult', '本机词典补充');
  assert.equal(api.length, charged + 1);
  flags.noTip = false;
  const good = (await state()).creations[day].writing;
  flags.bad = true;
  await pop('coachGrade');
  await contains('#coachButtons .aiError', '格式');
  flags.bad = false;
  assert.deepEqual((await state()).creations[day].writing, good);
  flags.delay = true;
  await pop('coachGrade');
  await pop('coachCancel');
  await contains('#coachButtons .aiError', '已取消');
  flags.delay = false;
  const start = api.length;
  await p.waitForTimeout(1300);
  assert.equal(api.length, start);
  assert.deepEqual((await state()).creations[day].writing, good);
  console.log('Speaking: local ASR, manual edits, full-length recording and one automatic grade');
  await pop('aiMode', 'speaking');
  if (process.platform === 'win32') {
    const [brief, long] = sampleAudio();
    const first = await voiceRun(t, brief);
    console.log('Short recording', first.timing);
    assert.match(first.transcript, /island/);
    assert.equal(api.length, start);
    await el('#talkDraft').fill(first.transcript + ' and trees');
    await pop('coachGrade');
    await contains('#coachResult', '口语反馈');
    let task = JSON.stringify(api.at(-1).post);
    assert.ok(task.includes('and trees') && task.includes('transcriptCorrected') && !/audio\/|base64|blob:/.test(task));
    assert.equal((await state()).creations[day].speaking.feedback.metrics.modified, true);
    await pop('aiDiscard');
    const prior = api.length;
    const full = await voiceRun(t, long, true, true);
    console.log('Long recording', full.timing);
    assert.ok(full.duration > 38);
    assert.match(full.transcript.slice(-105), /dog/);
    await p.waitForFunction(
      () => JSON.parse(localStorage.getItem('Ciyu.v1')).creations['2027-04-25'].speaking.feedback.metrics.seconds > 38,
    );
    assert.equal(api.length, prior + 1);
    assert.ok(JSON.stringify(api.at(-1)).includes('dog'));
    assert.ok(!/audio\/|base64|blob:/.test(JSON.stringify(api.at(-1))));
  } else {
    await el('#talkDraft').fill('I plan to explore a new trail with my friends.');
    await pop('coachGrade');
    await contains('#coachResult', '口语反馈');
  }
  await pop('coachModel');
  await contains('#coachModel', '参考回答');
  assert.ok(JSON.stringify(api.at(-1)).includes(promptS));
  await screens(t, 'speaking response');
  await pop('close');
  const record = await state();
  assert.ok(!/blob:|audio\/|base64|test-credential/.test(JSON.stringify(record)));
  await t.load();
  assert.deepEqual((await state()).creations, record.creations);
  await act('aiStudio');
  await pop('aiMode', 'writing');
  await contains('#coachResult', '78');
  await contains('#coachModel', 'An Island Visit');
  await pop('aiMode', 'speaking');
  await contains('#coachResult', '口语反馈');
  await contains('#coachModel', '参考回答');
  await setKey();
  await pop('close');
}
async function mining(t) {
  const { p, el, pop, act, api, flags, contains, state } = t;
  console.log('Mining: book restriction, passage-grounded forms, no invented words, day queue');
  await act('nav', 'lab');
  await act('read');
  await el('#article').fill(passage);
  const before = api.length;
  await pop('mineRun');
  await contains('#candidates', 'AI 推荐');
  assert.equal(api.length, before + 1);
  assert.ok(JSON.stringify(api.at(-1)).includes('大学英语四级'));
  assert.deepEqual(await p.locator('input[data-pick]').evaluateAll((nodes) => nodes.map((n) => n.dataset.pick)), [
    'explore',
    'lighthouse',
  ]);
  assert.equal(await el('.mineItem mark').textContent(), 'explored');
  assert.equal(await el('[data-pick="explore"]').isChecked(), false);
  await screens(t, 'word miner');
  await el('#mineStrict').check();
  await pop('mineRun');
  await contains('#candidates', '探索、游览');
  assert.equal(await p.locator('[data-pick]').count(), 1);
  assert.equal(await el('[data-pick]').getAttribute('data-pick'), 'explore');
  await el('#mineStrict').uncheck();
  flags.delay = true;
  await pop('mineRun');
  await el('#article').fill('This paragraph has been changed.');
  flags.delay = false;
  await p.waitForTimeout(1300);
  assert.equal(await p.locator('[data-pick]').count(), 0);
  await el('#article').fill(passage);
  await pop('mineRun');
  await contains('#candidates', 'lighthouse');
  await pop('mineAdd');
  const saved = await state();
  assert.ok(saved.clips.lighthouse.text.includes('The lighthouse stood'));
  assert.equal(saved.clips.lighthouse.surface, 'lighthouse');
  assert.equal(saved.clips.lighthouse.done, false);
  assert.equal(saved.cards.lighthouse, undefined);
  assert.equal(saved.days[day].n, 1);
  await pop('close');
  await act('nav', 'home');
  await contains('.checkEntry', '还差 1');
}

async function search(t) {
  const { p, act, el, pop, contains, flags, state, api, setKey } = t;
  console.log('Search: index excerpts, provenance, returning to results and archived sources');
  await act('seekOpen');
  await pop('seekTopic', 'AI');
  assert.equal(await el('#seekChannel').inputValue(), 'public');
  await el('#seekQuery').press('Enter');
  await contains('.seekCard', '六级');
  await screens(t, 'AI rankings');
  assert.equal(await p.locator('.seekCard').count(), 1);
  assert.ok(!(await p.evaluate(() => window.trap)));
  await pop('seekFilter', '六级');
  await pop('readingPin');
  await pop('seekRead');
  await contains('.readSource', '原文节选');
  await act('mineArticle');
  assert.equal(await el('#article').inputValue(), sourceText);
  await pop('mineRun');
  await contains('#candidates', '探索、游览');
  await pop('pickall', 'all');
  await pop('mineAdd');
  assert.ok((await state()).clips.explore.id.startsWith('web-'));
  await pop('close');
  await act('markRead');
  await act('discoverBack');
  assert.equal(await el('#seekQuery').inputValue(), 'AI');
  assert.ok((await el('.seekFilters .selected').innerText()) === '六级');
  const stored = await state(),
    savedId = Object.keys(stored.webArticles).find((id) => id.startsWith('web-'));
  assert.ok(stored.readingPins[savedId] && stored.reads[savedId]);
  const body = stored.webArticles[savedId];
  assert.ok(body.graded && body.grade === '六级' && body.text.includes('classroom') && !body.text.includes('<script>'));
  flags.bad = true;
  await pop('seekRun');
  await contains('#seekResults', '本机估级');
  flags.bad = false;
  assert.ok((await p.locator('.seekCard').count()) >= 1);
  await setKey('openai');
  await el('#seekChannel').selectOption('hosted');
  await pop('seekRun');
  await contains('#seekResults', 'AI 导读');
  assert.equal(await p.locator('.seekCard').count(), 1);
  assert.equal(await el('.seekCard a').getAttribute('href'), link);
  assert.ok(!(await el('#seekResults').innerText()).includes('fake citation'));
  const oa = api.at(-1);
  assert.equal(oa.path, '/v1/responses');
  assert.equal(oa.post.store, false);
  assert.equal(oa.post.tools[0].type, 'web_search');
  assert.equal(oa.post.tool_choice, 'required');
  flags.noSource = true;
  await el('#seekQuery').fill('sports');
  await pop('seekRun');
  await contains('#seekResults', '没有可核对');
  flags.noSource = false;
  assert.equal(await p.locator('.seekCard').count(), 0);
  await setKey('qwen');
  await pop('seekRun');
  await contains('#seekResults', 'AI 导读');
  assert.equal(api.at(-1).post.parameters.search_options.forced_search, true);
  assert.equal(api.at(-1).post.parameters.search_options.enable_source, true);
  assert.ok(api.at(-1).path.endsWith('/text-generation/generation'));
  await el('#seekChannel').selectOption('index');
  await el('#indexSecret').fill(indexKey);
  await pop('seekRun');
  await contains('.seekCard', '检索摘要');
  assert.equal(api.at(-2).host, 'api.tavily.com');
  assert.equal(api.at(-1).host, 'dashscope.aliyuncs.com');
  await pop('seekForget');
  assert.equal(await el('#indexSecret').inputValue(), '');
  await el('#seekChannel').selectOption('free');
  const before = api.length;
  await el('#seekQuery').fill('人工智能');
  await pop('seekRun');
  await contains('.seekCard', '本机估级');
  assert.equal(api.length, before);
  await pop('close');
  assert.equal(
    await p.evaluate(
      ([a, b]) =>
        [localStorage, sessionStorage].some((s) => JSON.stringify(s).includes(a) || JSON.stringify(s).includes(b)),
      [secret, indexKey],
    ),
    false,
  );
  await act('nav', 'home');
  await act('nav', 'lab');
  await act('read');
  assert.equal(await el('#article').inputValue(), passage);
  await pop('close');
  await t.load();
  assert.deepEqual((await state()).webArticles[savedId], body);
  await act('readingCenter', 'browse');
  await pop('libraryTab', 'saved');
  await contains('#inside', 'Artificial Intelligence at School');
  await pop('close');
}
async function batches(t) {
  const { p, act, contains, state } = t;
  console.log('Daily batches: no adjacent repeats, news + radio preferences, restore, day rollover');
  const ids = () => p.locator('.postcards .story').evaluateAll((els) => els.map((el) => el.dataset.v));
  for (const [amount, radio, newsCount] of [
    [3, true, 2],
    [3, false, 3],
    [2, false, 1],
    [1, false, 1],
  ]) {
    const s = structuredClone(t.fresh);
    Object.assign(s.prefs, { articles: true, newsDaily: true, readingAmount: amount, radioDaily: radio, newsCount });
    await t.load(s);
    await contains('.postcards', 'School news');
    let last = await ids();
    assert.equal(last.length, amount);
    for (let n = 0; n < 6; n++) {
      await act('shuffleFeed');
      const next = await ids();
      assert.equal(next.length, amount);
      assert.equal(next.filter((id) => last.includes(id)).length, 0);
      assert.equal(next.filter((id) => id.startsWith('voa-')).length, radio ? 1 : 0);
      last = next;
    }
    await t.load();
    assert.deepEqual(await ids(), last);
    assert.equal((await state()).days[day].n, 1);
  }
  const before = await ids();
  await p.clock.setFixedTime(new Date(when.getTime() + 86400000));
  await t.load();
  assert.notDeepEqual(await ids(), before);
}
async function main() {
  const executablePath =
    process.env.CHROME_PATH ||
    [
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
      'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    ].find((f) => fs.existsSync(f));
  const b = await chromium.launch({
    executablePath,
    headless: true,
    args: [
      '--mute-audio',
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });
  let t;
  try {
    t = await fixture(b);
    await exercise(t);
    await mining(t);
    await search(t);
    await batches(t);
    assert.deepEqual(t.errors, []);
    console.log(
      'PASS studio. Mock POSTs:',
      t.api.length,
      'public indexes:',
      t.external.length,
      'RSS loads:',
      t.feeds.length,
    );
  } catch (e) {
    if (t) console.log('errors', t.errors, 'screen:', (await t.p.locator('body').innerText()).slice(-690));
    throw e;
  } finally {
    await b.close();
  }
}
if (require.main === module)
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
