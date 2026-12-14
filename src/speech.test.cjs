// No physical microphone is opened. Only a synthetic Windows voice, forwarded
// through a MediaStreamDestination, can reach MediaRecorder and the local ASR.
const { compareSpeech, speechTokens } = require('./speech-match.js');
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os'),
  cp = require('node:child_process'),
  assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
let checks = 0;
function check(v, m) {
  assert.ok(v, m);
  checks++;
}
function eq(a, b) {
  assert.deepStrictEqual(a, b);
  checks++;
}
function observed(s, conf = 0.94) {
  return { text: s, words: s.split(/\s+/).map((word) => ({ word, conf })) };
}
for (const [a, b] of [
  ["I'm reading.", 'i am reading'],
  ["You won't forget it.", 'you will not forget it'],
  ['She turns 41 this year.', 'she turns forty one this year'],
  ['two hundred thirty four', '234'],
  ['15 eggs', 'fifteen eggs'],
  ['zero', '0'],
  ['Blue-green', 'blue green'],
  ['DoN’T go.', 'do not go'],
  ['I am travelling to the theatre.', 'i am traveling to the theater'],
  ['A favourite colour', 'a favorite color'],
  ['Hello, world!', 'hello world'],
  ['I cannot read it.', 'i can not read it'],
])
  check(compareSpeech(a, observed(b)).match, a);
for (const [a, b, d, e] of [
  ['My red apple', 'my apple', [1], []],
  ['A small wave', 'a blue wave', [1], [1]],
  ['he can read', 'he really can read', [], [1]],
  ['right', 'write', [0], [0]],
  ['one two three', 'two three four', [0], [2]],
  ['one two one', 'one one', [1], []],
  ['light', 'right', [0], [0]],
  ['I turned 35', 'i turned thirty six', [3], [3]],
]) {
  const r = compareSpeech(a, observed(b));
  check(!r.match, a);
  eq([...r.differences], d);
  eq([...r.extra], e);
}
check(compareSpeech('goal', { text: '', words: [] }).unclear);
check(compareSpeech('book', observed('cook', 0.31)).unclear);
check(compareSpeech('hello', observed('hello', 0.51)).unclear);
check(compareSpeech('hello', observed('hello', 0.97)).match);
check(compareSpeech('hello', { text: 'hello', words: [] }).unclear);
check(compareSpeech('', observed('hello')).unclear);
check(compareSpeech('My voice', null).unclear);
console.log('Transcript alignment:', checks, 'checks');
if (process.platform !== 'win32' || process.argv.includes('--unit')) process.exit(0);
const exe =
  process.env.CHROME_PATH ||
  [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  ].find((f) => fs.existsSync(f));
const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'Ciyu-AudioTest-'));
const fixture = path.join(cwd, 'voice.exe');
const speech = path.join(process.env.WINDIR, 'Microsoft.NET', 'assembly', 'GAC_MSIL', 'System.Speech');
const csc = path.join(process.env.WINDIR, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
const run = (file, args) => cp.execFileSync(file, args, { windowsHide: true, stdio: 'pipe', timeout: 45000 });
run(csc, [
  '/nologo',
  '/target:winexe',
  '/platform:x64',
  '/out:' + fixture,
  '/r:' + path.join(speech, fs.readdirSync(speech)[0], 'System.Speech.dll'),
  'speech-fixture.cs',
]);
run(fixture, [
  cwd,
  'explore',
  'apple',
  'I am learning English.',
  'Tom is reading a book.',
  'Tom is reading a new book.',
]);
if (!fs.existsSync(path.join(cwd, 'fixture0.wav')))
  throw Error('Install an English SAPI voice for the end-to-end speech test.');
let browser;
(async () => {
  try {
    browser = await chromium.launch({
      executablePath: exe,
      headless: true,
      args: [
        '--mute-audio',
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        '--autoplay-policy=no-user-gesture-required',
      ],
    });
    const p = await browser.newPage({
      offline: true,
      locale: 'zh-CN',
      timezoneId: 'Asia/Tokyo',
      viewport: { width: 1280, height: 970 },
    });
    const errors = [],
      net = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('request', (r) => {
      if (/^https?:/.test(r.url())) net.push(r.url());
    });
    p.setDefaultTimeout(13000);
    const btn = (a, v) =>
      p.locator('[data-act="' + a + '"]' + (v == null ? '' : '[data-v="' + v + '"]') + ':visible').first();
    const act = (a, v) => btn(a, v).click();
    await p.goto(pathToFileURL(path.resolve(process.argv[2] || 'index.html')).href);
    await btn('begin', 'all').waitFor();
    const state = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('Ciyu.v1')));
    const set = (prefs = {}, clip = false) =>
      p.evaluate(
        ({ prefs, clip }) => {
          const k = 'Ciyu.v1',
            s = JSON.parse(localStorage.getItem(k));
          Object.assign(s.prefs, { goal: 1, auto: false, audio: 'device', articles: false, ...prefs });
          if (clip)
            s.clips.explore = {
              at: Date.now(),
              id: '',
              title: '测试语料',
              rev: 0,
              done: true,
              text: 'Tom is reading a book.',
            };
          localStorage.setItem(k, JSON.stringify(s));
        },
        { prefs, clip },
      );
    await set();
    await p.reload();
    await act('begin', 'all');
    await act('flip');
    await act('rate', 2);
    await act('nav', 'home');
    await act('mode', 5);
    await act('play');
    const record = async (n, shouldWait = true) => {
      const data = fs.readFileSync(path.join(cwd, 'fixture' + n + '.wav')).toString('base64');
      const duration = await p.evaluate(async (s) => {
        window.voiceCheck?.close().catch(() => {});
        const ac = (window.voiceCheck = new AudioContext());
        await ac.resume();
        const wav = await ac.decodeAudioData(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer);
        Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
          configurable: true,
          value: async () => {
            const output = ac.createMediaStreamDestination(),
              src = ac.createBufferSource();
            src.buffer = wav;
            src.connect(output);
            src.start(ac.currentTime + 0.15);
            window.lastTrack = output.stream.getAudioTracks()[0];
            return output.stream;
          },
        });
        return Math.ceil(wav.duration * 1000);
      }, data);
      await act('oralStart');
      await btn('oralEnd').waitFor();
      await p.waitForTimeout(duration + 470);
      await act('oralEnd');
      await btn('oralReplay').waitFor();
      eq(await p.evaluate(() => window.lastTrack.readyState), 'ended');
      if (!shouldWait) return;
      if (await btn('oralCheck').isVisible()) await act('oralCheck');
      await p.locator('.saidBack').waitFor({ timeout: 30000 });
      return p.locator('.saidBack').innerText();
    };
    net.length = 0;
    const positive = await record(0);
    check(positive.includes('explore') && positive.includes('用词一致'), positive);
    await act('phoneticGuide');
    await act('phoneticSwitch', 'uk');
    await act('phoneticPart', 0);
    check((await p.locator('.articulation').innerText()).length > 20);
    await act('close');
    await p.setViewportSize({ width: 340, height: 780 });
    const mismatch = await record(1);
    check(mismatch.includes('apple') && mismatch.includes('explore'), mismatch);
    check(await btn('oralCheckWord', 'explore').isVisible());
    check(await p.evaluate(() => document.documentElement.scrollWidth === innerWidth));
    check(!JSON.stringify(await state(p)).includes('apple'));
    eq(net, []);
    await act('oralJudge', 1);
    await act('next');
    await set({ echoCheck: true, sentencePractice: true, blindPractice: true }, true);
    await p.reload();
    await act('nav', 'home');
    await act('mode', 5);
    await act('play');
    check(!(await btn('phoneticGuide').isVisible()));
    const sentence = await record(3);
    check(sentence.includes('用词一致') && sentence.includes('tom is reading a book'), sentence);
    const wrong = await record(4);
    check(wrong.includes('new') && wrong.includes('不一样'), wrong);
    check(await p.locator('mark').filter({ hasText: 'new' }).isVisible());
    await record(1, false);
    await act('oralJudge', 0);
    await p.waitForTimeout(800);
    eq(await p.locator('#speechFeedback').count(), 0);
    const saved = JSON.stringify(await state(p));
    check(
      !saved.includes('fixture') && !saved.includes('blob:') && !saved.includes('new book') && !saved.includes('apple'),
    );
    eq(net, []);
    eq(errors, []);
    console.log('Offline microphone, automatic and manual ASR, mismatch, privacy and release:', checks, 'total checks');
  } finally {
    await browser?.close();
    // Only remove the exact files created for this fixture.
    for (const n of fs.readdirSync(cwd))
      if (/^(voice\.exe|samples\.txt|fixture\d+\.wav)$/.test(n)) fs.unlinkSync(path.join(cwd, n));
    if (!fs.readdirSync(cwd).length) fs.rmdirSync(cwd);
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
