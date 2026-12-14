const assert = require('node:assert/strict'),
  fs = require('node:fs');
const {
  localDay,
  ordinal,
  elapsedDays,
  dayAfter,
  retention,
  schedule,
  dueWords,
  parseList,
  mastered,
  MIN,
  DAY,
} = require('./engine.js');
let tests = 0;
function verify(value) {
  assert.ok(value);
  tests++;
}
for (let tz of ['Asia/Tokyo', 'America/New_York', 'Europe/Paris', 'Australia/Sydney']) {
  process.env.TZ = tz;
  for (let d of [
    '2026-03-08',
    '2026-11-01',
    '2026-03-29',
    '2026-10-25',
    '2026-12-31',
    '2028-02-28',
    '2028-02-29',
    '2026-04-04',
  ]) {
    let t = new Date(d + 'T23:58:00').getTime(),
      first = schedule(null, 2, t);
    verify(localDay(t) === d);
    verify(ordinal(localDay(t)) + 2 === ordinal(localDay(first.due)));
    verify(elapsedDays(first.due, t) === 2);
    verify(first.due > t && new Date(first.due).getHours() === 0);
    verify(retention(first, t) === 1);
    verify(Math.abs(retention(first, first.due) - 0.85) < 0.00001);
    verify(retention(first, first.due + 2 * DAY) < 0.85);
    for (let g of [0, 1]) {
      const weak = schedule(null, g, t),
        firstHit = schedule(weak, 2, t + 5),
        reset = schedule(firstHit, 1, t + 10);
      verify(weak.due === t && weak.relearn && weak.hits === 0);
      verify(firstHit.hits === 1 && firstHit.relearn && firstHit.due === t + 5);
      verify(reset.hits === 0 && reset.relearn);
      verify(schedule(JSON.parse(JSON.stringify(firstHit)), 2, t + 6).days > 0);
      verify(schedule(firstHit, 0, t + 10).hits === 0);
      const done = schedule(weak, 3, t + 15);
      verify(done.retired && !done.relearn && dueWords({ done }, t + 100000 * DAY).length === 0);
      verify(schedule(done, 0, t + 200 * DAY) === done);
    }
    verify(schedule(null, 3, t).retired);
    let good = null,
      at = t;
    for (let n of [2, 4, 7, 15, 30, 60, 90, 120, 240, 365, 365]) {
      good = schedule(good, 2, at);
      verify(good.days === n);
      verify(dayAfter(localDay(at), n) === localDay(good.due));
      verify(mastered(good) === n >= 60);
      let hard = schedule(good, 1, good.due),
        forgot = schedule(good, 0, good.due),
        intense = schedule(good, 2, good.due, 90);
      verify(hard.due < schedule(good, 2, good.due).due && forgot.due === good.due && forgot.relearn && hard.relearn);
      verify(intense.days <= schedule(good, 2, good.due).days);
      verify(!mastered(forgot) && forgot.lapses === 1);
      at = good.due;
    }
    let cards = { a: schedule(null, 0, t), b: schedule(null, 1, t), c: schedule(null, 2, t) };
    verify(dueWords(cards, t).sort().join('') === 'ab');
    verify(
      dueWords(cards, t + 9 * MIN)
        .sort()
        .join('') === 'ab',
    );
    verify(dueWords(cards, t + 10 * MIN).length === 2);
    verify(dueWords(cards, t + 2 * DAY + 60 * MIN).length === 3);
  }
}
let s = null,
  time = Date.now();
for (let i = 0; i < 5000; i++) {
  const n = i % 11 === 0 ? 0 : i % 9 === 0 ? 1 : i % 7 === 0 ? 1 : 2;
  s = schedule(s, n, time, [80, 85, 90][i % 3]);
  verify(
    s.due >= time && !!s.days !== !!s.relearn && s.step >= -1 && s.step <= 9 && s.stability > 0 && s.count === i + 1,
  );
  time = s.due;
}
const { dict, books } = JSON.parse(fs.readFileSync('lexicon.json', 'utf8'));
const lookup = (k) => Object.hasOwn(dict, k);
for (let b of books) {
  verify(b.words.length === new Set(b.words).size);
  for (let w of b.words) verify(lookup(w) && dict[w][3].trim() && dict[w][0].toLowerCase() === w);
}
const f = parseList(
  '单词,释义,英文例句,例句翻译\r\nexplore,,,\r\n"Sea Shell","n. 贝壳, 海贝","A, B","甲，乙"\r\nunknownunk\r\nbeach\r\nExplore',
  lookup,
);
verify(f.items.length === 3 && f.issues.length === 1 && f.dupes === 1);
verify(f.items[1][1] === 'n. 贝壳, 海贝');
verify(parseList('apple\t苹果\nbanana\t香蕉', lookup).items.length === 2);
verify(parseList('constructor\nisland\nunknownhere|释义', lookup).items.length === 3);
verify(parseList('apple 苹果\nnew word 测试词', lookup).items.length === 2);
console.log('PASS', tests, 'checks for schedules, transitions, DST, due queue, deck integrity and CSV');
