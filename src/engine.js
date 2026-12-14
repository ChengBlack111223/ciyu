// 词屿 · local calendar + an adaptive exponential forgetting-curve scheduler
'use strict';
const MIN = 60000,
  DAY = 86400000,
  pad = (n) => String(n).padStart(2, '0');
const localDay = (t = Date.now()) => {
  let d = new Date(t);
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
};
const dayDate = (s) => new Date(s + 'T12:00:00');
const changeDate = (t, days) => {
  let d = new Date(t);
  d.setDate(d.getDate() + days);
  return d;
};
const dayAfter = (s, n) => localDay(changeDate(dayDate(s), n));
const ordinal = (s) => Math.round(Date.parse(s + 'T00:00:00Z') / DAY);
const elapsedDays = (t, last) => Math.max(0, ordinal(localDay(t)) - ordinal(localDay(last)));
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const STAGES = [2, 4, 7, 15, 30, 60, 90, 120, 240, 365];
const baseline = 0.85;
function retention(c, t = Date.now()) {
  if (!c || c.retired) return 0;
  const age = c.relearn || c.minutes ? Math.max(0, (t - c.last) / DAY) : elapsedDays(t, c.last);
  return Math.exp(-age / c.stability);
}
// Unlike an ordinary overdue card, an unfinished relearning card must be recalled
// twice in the formal study session. The counter survives leaving and reopening.
function schedule(c, g, t = Date.now(), target = 85) {
  if (c?.retired) return c;
  if (![0, 1, 2, 3].includes(g)) throw Error('无效评分');
  const p = c || { step: -1, count: 0, lapses: 0, hardness: 0, streak: 0, first: t };
  const retired = g === 3;
  const relearn = g < 2 || (g === 2 && !!p.relearn && !p.hits);
  const hits = relearn && g === 2 ? 1 : 0;
  const hardness = clamp(p.hardness * 0.82 + [0.2, 0.12, -0.035, 0][g], 0, 0.4);
  let step = -1,
    days = 0,
    due = retired ? 0 : t;
  let stability = 0.2;
  if (!relearn && !retired) {
    step = clamp(p.step + 1, 0, STAGES.length - 1);
    const gap = c ? elapsedDays(t, p.last) : 0;
    const lag = c && !p.relearn && p.days ? clamp((gap - p.days) / p.days, 0, 1) : 0;
    const model = STAGES[step] * (1 - hardness) * (1 + 0.2 * lag);
    days = clamp(Math.round((model * Math.log(target / 100)) / Math.log(baseline)), 1, 365);
    if (p.days && days <= p.days) days = Math.min(365, p.days + 1);
    const d = changeDate(t, days);
    due = d.setHours(0, 0, 0, 0);
    stability = -days / Math.log(target / 100);
  }
  return {
    first: p.first,
    last: t,
    due,
    step,
    days,
    minutes: 0,
    stability,
    hardness: +hardness.toFixed(4),
    count: p.count + 1,
    lapses: p.lapses + (g === 0 ? 1 : 0),
    streak: g === 2 ? p.streak + 1 : 0,
    grade: g,
    relearn,
    hits,
    retired,
  };
}
const delayText = (c) =>
  c.retired ? '永久免学' : c.relearn ? (c.hits ? '再认识 1 次' : '本组再现') : c.days === 1 ? '明天' : c.days + ' 天后';
function dueWords(cards, now = Date.now()) {
  return Object.keys(cards)
    .filter((k) => !cards[k].retired && (cards[k].relearn || cards[k].due <= now))
    .map((k) => ({ k, r: retention(cards[k], now) }))
    .sort(
      (a, b) =>
        Number(!!cards[b.k].relearn) - Number(!!cards[a.k].relearn) || a.r - b.r || cards[a.k].due - cards[b.k].due,
    )
    .map((v) => v.k);
}
const mastered = (c) => !!c && !c.retired && !c.relearn && c.step >= 5 && c.streak >= 3;
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const map0 = (o = {}) => Object.assign(Object.create(null), o);
const uniq = (a) => Array.from(new Set(a));
const normalize = (s) => String(s).trim().toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ');
function shuffled(list, rand = Math.random) {
  let a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    let j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function splitCSV(s) {
  const first = s.split(/\r?\n/).find((row) => /[\t,|，]/.test(row)) || '',
    delim = first.includes('\t')
      ? '\t'
      : first.includes('|')
        ? '|'
        : first.includes('，') && !first.includes(',')
          ? '，'
          : ',';
  let res = [],
    r = [],
    v = '',
    quote = false;
  for (let i = 0; i < s.length; i++) {
    let c = s[i];
    if (c === '"' && (!v || quote)) {
      if (quote && s[i + 1] === '"') {
        v += '"';
        i++;
      } else quote = !quote;
    } else if (!quote && (c === delim || c === '\n')) {
      r.push(v.trim());
      v = '';
      if (c === '\n') {
        res.push(r);
        r = [];
      }
    } else if (c !== '\r') v += c;
  }
  if (quote) throw Error('有未闭合的双引号，请检查文件。');
  if (v || r.length) {
    r.push(v.trim());
    res.push(r);
  }
  return res;
}
const wordValid = (w) =>
  typeof w === 'string' && w.length <= 72 && /^[a-z][a-z0-9.' +&-]*$/i.test(w) && w === normalize(w);
function parseList(text, lookup) {
  let items = [],
    issues = [],
    seen = new Set(),
    dupes = 0;
  let rows = splitCSV(text.trim().replace(/^\uFEFF/, ''));
  for (let row of rows) {
    let [w, zh = '', en = '', cn = ''] = row;
    if (
      !w ||
      (/^(word|english|单词|英文|词条)$/i.test(w) && /^(meaning|definition|释义|中文.*|translation)$/i.test(zh))
    )
      continue;
    if (!zh) {
      let parts = w.match(/^([A-Za-z][A-Za-z' .-]*?)\s+((?:[a-z]+\.\s*)?[\u3400-\u9fff].*)$/i);
      if (parts) [, w, zh] = parts;
    }
    w = normalize(w);
    if (!wordValid(w) || (!lookup(w) && !zh) || zh.length > 400 || en.length > 480 || cn.length > 480) {
      issues.push(row[0].slice(0, 50));
      continue;
    }
    if (seen.has(w)) {
      dupes++;
      continue;
    }
    seen.add(w);
    items.push([w, zh.trim(), en.trim(), cn.trim()]);
  }
  return { items, issues, dupes };
}
if (typeof module !== 'undefined' && module.exports)
  module.exports = {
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
  };
