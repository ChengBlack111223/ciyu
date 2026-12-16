const $ = (s, p = document) => p.querySelector(s),
  $$ = (s, p = document) => [...p.querySelectorAll(s)];
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const fmt = (n) => n.toLocaleString('en-US'),
  pct = (n, d) => (d ? Math.round((100 * n) / d) : 0),
  shortDate = (t) => {
    let d = new Date(t);
    return d.getMonth() + 1 + '月' + d.getDate() + '日';
  };
const timeTxt = (t) => {
  let d = new Date(t);
  return pad(d.getHours()) + ':' + pad(d.getMinutes());
};
const when = (t) =>
  t <= Date.now()
    ? '待复习'
    : elapsedDays(t, Date.now()) === 0
      ? '今天 ' + timeTxt(t)
      : elapsedDays(t, Date.now()) === 1
        ? '明天' + (new Date(t).getHours() || new Date(t).getMinutes() ? ' ' + timeTxt(t) : '')
        : shortDate(t);
const mmss = (t) => pad(Math.floor(t / 60)) + ':' + pad(Math.floor(t % 60));
const I = (id, size = 19, ext = '') =>
  `<svg aria-hidden="true" class="icon ${ext}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${ICONS[id] || ''}</svg>`;
const art = (i, cls = '') => `<img draggable="false" alt="" class="spot ${cls}" src="${IMG[i]}">`;
const act = (a, v = '') => `data-act="${a}" data-v="${esc(v)}"`;
const btn = (a, v, label, cls = '', title = '', extra = '') =>
  `<button type="button" class="${cls}" ${act(a, v)} ${title ? `aria-label="${esc(title)}" title="${esc(title)}"` : ''} ${extra}>${label}</button>`;
const iconBtn = (a, v, id, title, cls = '', size = 19) => btn(a, v, I(id, size), 'iconbtn ' + cls, title);
const bar = (n, d) => `<span class="bar"><i style="width:${d ? clamp((n / d) * 100, 0, 100) : 0}%"></i></span>`;
const root = $('#app'),
  dialog = $('#pop'),
  desk = window.ciyuHost === true && window.chrome?.webview;
const stateKey = 'Ciyu.v1';
let DB,
  base,
  feature,
  usageExamples,
  usageRecordings,
  rootDB,
  world,
  st,
  searchKeys,
  formsIndex,
  bookIndex,
  bootWarning = '',
  toastTimer,
  pulseTimer,
  spoken,
  voiceTimer;
let view = 'home',
  today = localDay(),
  month = dayDate(today),
  overlay = [],
  study = null,
  game = null,
  statsDays = 7,
  wordOffset = 0,
  bookFilter = '全部',
  bookQuery = '',
  notebook = 'starred',
  listing,
  practiceSource = 'auto',
  practiceCount = 10,
  practiceMode = 0,
  report = null,
  reading = '',
  picked = [],
  editor = null;
// Elapsed study time must stay monotonic even when the local clock is corrected.
let lastInput = performance.now(),
  seconds = 0,
  tickTime = performance.now(),
  lastDue = 0;
const validModes = ['light', 'dark', 'auto'];
function initial() {
  return {
    schema: 1,
    stamp: 0,
    prefs: {
      name: '岛主',
      book: 'cet4',
      goal: 20,
      batch: 20,
      order: 'smart',
      target: 85,
      auto: true,
      speed: 1,
      accent: 'us',
      audio: 'youdao',
      audioRevision: 1,
      narrator: 'female',
      humanFirst: true,
      articles: true,
      newsDaily: true,
      newsCount: 1,
      radioDaily: true,
      radioSpeed: 1,
      readingAmount: 3,
      readingStep: 0,
      readingTopic: -1,
      blindPractice: false,
      sentencePractice: false,
      echoCompare: false,
      echoCheck: false,
      theme: 'light',
      avatar: 4,
    },
    creations: map0(),
    cards: map0(),
    clips: map0(),
    reads: map0(),
    webArticles: map0(),
    readingPins: map0(),
    radioProgress: map0(),
    exPins: map0(),
    senses: map0(),
    days: map0(),
    starred: map0(),
    errors: map0(),
    notes: map0(),
    extra: map0(),
    custom: [],
    recent: [],
    firstDay: localDay(),
    wordStart: 'breeze',
  };
}
const prefs = () => st.prefs,
  book = (id = prefs().book) => base.find((b) => b.id === id) || st.custom.find((b) => b.id === id) || base[0];
const allBooks = () => base.concat(st.custom);
// Progress always uses the normalized dictionary key. Within a specialist
// course the first meaning and example can change, never the user's own entry.
function courseSense(k) {
  if (!st || st.extra[k]) return;
  const id = (view === 'books' && listing?.id) || prefs().book;
  const key = id + '/' + k;
  return rootDB?.courseSenses?.[key];
}
const data = (k) => st.extra[k] || courseSense(k)?.row || DB[k],
  known = (k) => !!(st.extra[k] || DB[k]),
  W = (k) => data(k)?.[0] || k,
  mean = (k) => data(k)?.[3] || '';
const IPA = (k) => {
  const voice = preferredSense(k);
  if (voice) return '/' + voice.ipa + '/';
  let r = data(k),
    p = prefs().accent === 'uk' ? r[2] || r[1] : r[1] || r[2];
  return p ? '/' + p + '/' : '';
};
const card = (k) => st.cards[k],
  countBook = (b) => b.words.reduce((n, w) => n + (card(w) ? 1 : 0), 0);
const defaultsDay = () => ({
  n: 0,
  bonus: 0,
  r: 0,
  q: 0,
  ok: 0,
  recall: 0,
  sec: 0,
  spoken: 0,
  spokenOk: 0,
  readings: [],
  keys: [],
  newKeys: [],
  reviewKeys: [],
  wrong: [],
});
const dayStats = (s = localDay()) => st.days[s] || defaultsDay();
function dayEdit() {
  return (st.days[localDay()] ??= defaultsDay());
}
const activeDay = (d) => !!d && d.n + d.r + d.q + (d.readings?.length || 0) > 0;
function streak(counts = activeDay, end = localDay()) {
  let k = counts(st.days[end]) ? end : dayAfter(end, -1),
    n = 0;
  while (counts(st.days[k])) {
    n++;
    k = dayAfter(k, -1);
  }
  return n;
}
const theme = () => {
  document.documentElement.dataset.theme =
    prefs().theme === 'auto' ? (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light') : prefs().theme;
};
const newPool = () => {
  let list = book().words.filter((k) => !card(k) && !pendingClip(k));
  if (prefs().order === 'az') list.sort();
  if (prefs().order === 'random') list = shuffled(list);
  return list;
};
const available = (k) => !!known(k) && !card(k)?.retired;
const activePool = (list) => list.filter(available);
const pendingClip = (k) => !!st.clips[k] && !st.clips[k].done;
const clipQueue = () =>
  Object.keys(st.clips)
    .filter((k) => pendingClip(k) && available(k))
    .sort((a, b) => st.clips[a].at - st.clips[b].at);
const cardStatus = (c) =>
  c.retired ? '熟悉 · 永久免学' : c.relearn ? '今日重学 · 认识 ' + c.hits + '/2' : when(c.due);
function tasks(now = Date.now()) {
  const day = localDay(now),
    tomorrow = new Date(now).setHours(24, 0, 0, 0);
  // Some older schedules have a second appointment later on the same day.
  let nextDue = 0,
    later = 0;
  for (const k of Object.keys(st.cards)) {
    const c = card(k);
    if (c.retired || c.relearn || c.due <= now || pendingClip(k)) continue;
    if (!nextDue || c.due < nextDue) nextDue = c.due;
    if (c.due < tomorrow) later++;
  }
  const additions = clipQueue(),
    extraNew = additions.filter((k) => !card(k)),
    due = uniq(dueWords(st.cards, now).concat(additions.filter((k) => card(k))));
  const d = dayStats(day),
    regular = Math.min(
      Math.max(0, prefs().goal - d.n + (d.bonus || 0)),
      book().words.filter((k) => !card(k) && !pendingClip(k)).length,
    );
  const n = regular + extraNew.length;
  const relearn = due.filter((k) => card(k)?.relearn);
  return { day, due, n, regular, extraNew, additions, relearn, total: due.length + n, nextDue, later };
}
function checkData(o) {
  const guard = (v) => {
    if (!v) throw Error('备份不完整或格式不兼容，当前记录已保留。');
  };
  guard(o && o.schema === 1 && o.prefs && Array.isArray(o.custom) && o.custom.length <= 500);
  let p = o.prefs,
    z = initial();
  const str = (v, n) => typeof v === 'string' && v.length <= n,
    num = (v, max = 1e14) => Number.isFinite(v) && v >= 0 && v <= max,
    int = (v, max) => Number.isInteger(v) && num(v, max);
  const date = (v) => str(v, 10) && /^\d{4}-\d\d-\d\d$/.test(v) && localDay(dayDate(v)) === v;
  guard(
    date(o.firstDay) &&
      str(p.name, 20) &&
      p.name.trim() &&
      int(p.goal, 200) &&
      [5, 10, 20, 30, 50].includes(p.batch) &&
      [80, 85, 90].includes(p.target) &&
      ['smart', 'az', 'random'].includes(p.order) &&
      [0.7, 0.85, 1, 1.15, 1.3].includes(p.speed) &&
      ['uk', 'us'].includes(p.accent) &&
      validModes.includes(p.theme) &&
      typeof p.auto === 'boolean' &&
      int(p.avatar, 5),
  );
  z.prefs = Object.fromEntries(Object.keys(z.prefs).map((k) => [k, p[k]]));
  z.prefs.humanFirst = p.humanFirst !== false;
  z.prefs.narrator = ['female', 'male', 'online'].includes(p.narrator) ? p.narrator : 'female';
  // Before 2.2 the old Oxford default did not carry a preference marker.
  z.prefs.audio = ['online', 'youdao', 'device'].includes(p.audio) || (p.audio === 'oxford' && p.audioRevision === 1) ? p.audio : 'youdao';
  z.prefs.audioRevision = 1;
  z.prefs.articles = p.articles !== false;
  z.prefs.newsDaily = p.newsDaily !== false;
  z.prefs.newsCount = [1,2,3].includes(p.newsCount) ? p.newsCount : 1;
  z.prefs.radioDaily = p.radioDaily !== false;
  z.prefs.radioSpeed = [0.7, 0.85, 1, 1.15, 1.3].includes(p.radioSpeed) ? p.radioSpeed : 1;
  z.prefs.readingAmount = [1, 2, 3].includes(p.readingAmount) ? p.readingAmount : 3;
  z.prefs.readingStep = [-8, 0, 8].includes(p.readingStep) ? p.readingStep : 0;
  z.prefs.readingTopic =
    Number.isInteger(p.readingTopic) && p.readingTopic >= 0 && p.readingTopic < 9 ? p.readingTopic : -1;
  z.prefs.blindPractice = p.blindPractice === true;
  z.prefs.sentencePractice = p.sentencePractice === true;
  z.prefs.echoCompare = p.echoCompare === true;
  z.prefs.echoCheck = p.echoCheck === true;
  z.firstDay = o.firstDay;
  z.stamp = int(o.stamp) ? o.stamp : 0;
  if (o.webArticles !== undefined) {
    guard(o.webArticles && typeof o.webArticles === 'object' && !Array.isArray(o.webArticles));
    for (const [id, a] of Object.entries(o.webArticles)) {
      if (world.articles.some((x) => x.id === id)) continue;
      const snapshot = validDiscovery(id, a);
      guard(snapshot);
      z.webArticles[id] = snapshot;
    }
  }
  let lookup = (k) => wordValid(k) && (DB[k] || z.extra[k]);
  for (let category of [
    'extra',
    'cards',
    'starred',
    'notes',
    'errors',
    'days',
    'clips',
    'reads',
    'readingPins',
    'exPins',
    'senses',
    'radioProgress',
  ]) {
    if (
      ['clips', 'reads', 'readingPins', 'exPins', 'senses', 'radioProgress'].includes(category) &&
      o[category] === undefined
    )
      continue;
    let map = o[category];
    guard(map && typeof map === 'object' && !Array.isArray(map));
    for (let [k, v] of Object.entries(map)) {
      if (category === 'extra') {
        guard(
          wordValid(k) &&
            Array.isArray(v) &&
            v.length === 8 &&
            str(v[0], 72) &&
            normalize(v[0]) === k &&
            str(v[3], 400) &&
            v[3].trim() &&
            v.every((q, i) =>
              i === 5 ? !q || (Array.isArray(q) && q.length <= 7 && q.every((t) => str(t, 480))) : str(q, 480),
            ),
        );
      } else if (category === 'radioProgress') {
        guard(
          /^voa-[0-9]{5,10}$/.test(k) &&
            v &&
            int(v.pos, 3600000) &&
            Number.isInteger(v.answer) &&
            v.answer >= -1 &&
            v.answer <= 2,
        );
        guard(
          v.written === undefined ||
            (Array.isArray(v.written) && v.written.length < 200 && v.written.every((i) => int(i, 200))),
        );
        v = { pos: v.pos, answer: v.answer, written: uniq(v.written || []) };
      } else if (category === 'senses') {
        guard(lookup(k) && int(v, 6) && senseAllowed(k, v));
      } else if (category === 'exPins') {
        guard(lookup(k) && validPin(v));
      } else if (category === 'reads' || category === 'readingPins') {
        guard(/^(en|simple|voa|news|ai|web)-[0-9]{1,12}$/.test(k) && int(v));
      } else if (category === 'clips') {
        guard(
          lookup(k) &&
            v &&
            int(v.at) &&
            typeof v.done === 'boolean' &&
            (v.rev === undefined || int(v.rev)) &&
            str(v.title, 180) &&
            str(v.text, 700) &&
            (v.surface === undefined || str(v.surface, 100)) &&
            (v.start === undefined || int(v.start, 720)) &&
            str(v.id, 40) &&
            (!v.id || /^(en|simple|voa|news|ai|web)-[0-9]{1,12}$/.test(v.id)),
        );
      } else if (category === 'days') {
        // Older releases could write negative durations after a clock rollback.
        // The word history and check-in for that day are still valid.
        if (Number.isSafeInteger(v?.sec) && v.sec < 0) v.sec = 0;
        guard(
          date(k) &&
            (v?.bonus === undefined || int(v.bonus, v.n)) &&
            (v?.readings === undefined ||
              (Array.isArray(v.readings) &&
                v.readings.length <= 2000 &&
                v.readings.every((id) => typeof id === 'string' && /^(en|simple|voa|news|ai|web)-[0-9]{1,12}$/.test(id)))) &&
            (v?.spoken === undefined || int(v.spoken, v.q)) &&
            (v?.spokenOk === undefined || int(v.spokenOk, v.spoken || 0)) &&
            v &&
            ['n', 'r', 'q', 'ok', 'recall', 'sec'].every((f) => int(v[f], 10000000)) &&
            [v.keys, v.wrong].every((l) => Array.isArray(l) && l.every(lookup)),
        );
      } else {
        guard(lookup(k));
        if (category === 'cards')
          guard(
            v &&
              ['first', 'last', 'due', 'days', 'minutes', 'count', 'lapses', 'streak', 'grade'].every((f) =>
                int(v[f]),
              ) &&
              int(v.step + 1, 10) &&
              num(v.hardness, 1) &&
              num(v.stability, 5000) &&
              v.stability > 0 &&
              v.grade < 4 &&
              (v.retired === undefined || typeof v.retired === 'boolean') &&
              (v.relearn === undefined || typeof v.relearn === 'boolean') &&
              (v.hits === undefined || int(v.hits, 1)) &&
              !(v.retired && v.relearn),
          );
        if (category === 'cards') {
          // V1 grade 3 was a long interval, never convert it into an exemption.
          if (v.relearn === undefined && v.grade < 2)
            Object.assign(v, { relearn: true, step: -1, minutes: 0, days: 0, due: v.last, hits: 0 });
          v.hits ??= 0;
          v.relearn ??= false;
          v.retired ??= false;
        }
        if (category === 'starred') guard(num(v));
        if (category === 'notes') guard(str(v, 1600));
        if (category === 'errors') guard(v && int(v.count) && int(v.right, 2) && num(v.last));
      }
      if (category === 'days') {
        // Only an explicit check-in has a local time. Older activity is not a check-in.
        guard(
          v.checkIn === undefined ||
            (str(v.checkIn, 5) && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v.checkIn) && v.n + v.r > 0),
        );
        // Old days combined quizzes, retries and formal study in a single list.
        // Recover only identifiable new words. Preserve all original totals and due dates.
        const firstDayOf = key => z.cards[key] && localDay(z.cards[key].first);
        v.newKeys ??= uniq(v.keys.filter(key => firstDayOf(key) === k)).slice(0,v.n);
        v.reviewKeys ??= uniq(v.keys.filter(key => firstDayOf(key) < k && localDay(z.cards[key].last) === k)).slice(0,v.r);
        const activities = new Set(v.keys);
        guard([v.newKeys,v.reviewKeys].every(list=>Array.isArray(list) && list.every(key=>activities.has(key))));
        v.newKeys = uniq(v.newKeys).slice(0,v.n);
        const newSet = new Set(v.newKeys);
        v.reviewKeys = uniq(v.reviewKeys).filter(key=>!newSet.has(key)).slice(0,v.r);
        v.spoken ??= 0;
        v.spokenOk ??= 0;
        v.readings = uniq(v.readings || []);
        guard(v.ok >= v.spokenOk && v.ok - v.spokenOk <= v.q - v.spoken);
      }
      z[category][k] = v;
    }
  }
  let ids = new Set(base.map((b) => b.id));
  for (let b of o.custom) {
    guard(
      b &&
        str(b.id, 55) &&
        /^my[a-z0-9]+$/.test(b.id) &&
        !ids.has(b.id) &&
        str(b.title, 50) &&
        b.title.trim() &&
        Array.isArray(b.words) &&
        b.words.length &&
        b.words.every(lookup),
    );
    ids.add(b.id);
    z.custom.push(makeBook(b.title, uniq(b.words), b.id));
  }
  for (const [id, t] of Object.entries(z.reads)) {
    const d = (z.days[localDay(t)] ??= defaultsDay());
    if (!d.readings.includes(id)) d.readings.push(id);
  }
  guard(ids.has(p.book));
  z.recent = Array.isArray(o.recent) ? o.recent.filter(lookup).slice(0, 10) : [];
  z.creations=checkedCreations(o.creations,lookup,date);
  return z;
}
async function restore() {
  let records = [];
  try {
    records.push(localStorage.getItem(stateKey));
  } catch (e) {
    bootWarning = '浏览器存储不可用，请及时导出备份。';
  }
  if (desk && window.ciyuData) records.push(window.ciyuData);
  if (!desk) {
    records.push(await loadLargeProgress());
    if (progressStore) bootWarning = '';
  }
  let result = initial(),
    bad = false;
  for (let raw of records)
    if (raw) {
      try {
        let item = checkData(JSON.parse(raw));
        if (item.stamp >= result.stamp) result = item;
      } catch (e) {
        bad = true;
      }
    }
  if (bad)
    bootWarning = result.stamp ? '发现异常存档，已使用可读取的副本。' : '存档读取失败，请在设置中导入之前的备份。';
  return result;
}
function warn(t) {
  $('#warning').textContent = t;
  $('#warning').hidden = false;
}
function toast(t) {
  let el = $('#toast');
  el.textContent = t;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2500);
}
function download(filename, text, mime = 'text/plain;charset=utf-8') {
  let url = URL.createObjectURL(new Blob([text], { type: mime })),
    a = document.createElement('a');
  a.download = filename;
  a.href = url;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function dump() {
  download('词屿备份-' + localDay() + '.json', JSON.stringify(st), 'application/json');
}
function exportList(keys) {
  const csv = (r) =>
    r
      .map(
        (s) =>
          '"' +
          String(s ?? '')
            .replace(/^[=+\-@\t\r]/, (c) => "'" + c)
            .replaceAll('"', '""') +
          '"',
      )
      .join(',');
  let lines = [csv(['单词', '中文释义', '英文例句', '例句翻译', '学习笔记', '下次复习', '例句出处'])];
  for (let k of keys) {
    let ex = pinnedExample(k) || extractedSentence(k) || data(k)[5];
    lines.push(
      csv([
        W(k),
        mean(k),
        ex?.[0],
        ex?.[1],
        st.notes[k],
        card(k)
          ? card(k).retired || card(k).relearn
            ? cardStatus(card(k))
            : localDay(card(k).due) + ' ' + timeTxt(card(k).due)
          : pendingClip(k)
            ? '今日加学'
            : '',
        ex?.[7]?.kind === 'read'
          ? readCreditLine(ex[7])
          : ex?.[7]?.kind === 'web'
            ? ex[7].name + ' · ' + ex[7].url + ' · ' + ex[7].lic + ' ' + ex[7].licUrl
            : ex?.[2]
              ? credit(ex)
              : ex?.[3] === 'KB' ? 'KyleBing · https://github.com/KyleBing/english-vocabulary · BSD-3-Clause'
              : ex?.[3] === 'Course' ? '词屿 · AI 辅助编写'
              : ex?.[3] === 'WordNet' ? 'Princeton WordNet 3.0 · ' + ex[4]
              : ex?.[3] === 'SimpleWiki' ? 'Simple English Wikipedia · https://simple.wikipedia.org/?curid='+ex[4]+' · CC BY-SA 3.0'
              : ex?.[3] === 'Wikipedia'
                ? 'Wikipedia 贡献者 · ' + articleURL({ id: ex[4] }) + ' · CC BY-SA 3.0'
                : ex?.[3] === 'Wiktionary'
                  ? 'Wiktionary 贡献者 · ' + wiktLink(ex) + ' · CC BY-SA 4.0'
                  : '',
      ]),
    );
  }
  download('词屿单词表-' + localDay() + '.csv', '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
}
const readSoon = (k, force = false) => {
  clearTimeout(voiceTimer);
  if(view==='study')warmStudySound(k);
  if (force || prefs().auto)
    voiceTimer = setTimeout(() => {
      if (view === 'game' && game?.mode === 7 && k === game.items[game.at]) earReplay();
      else if (view === 'game' && game?.mode === 5 && k === game.items[game.at]) oralSample(k);
      else speak(W(k));
    }, 100);
};
function markError(k, bad) {
  let e = st.errors[k];
  if (bad) {
    st.errors[k] = { last: Date.now(), count: (e?.count || 0) + 1, right: 0 };
  } else if (e && ++e.right >= 2) delete st.errors[k];
}
function record(k, kind, right) {
  const d = dayEdit();
  d[kind]++;
  if (kind === 'q' && right) d.ok++;
  if (kind === 'r' && right) d.recall++;
  if (kind === 'n' && !d.newKeys.includes(k)) d.newKeys.push(k);
  if (kind === 'r' && !d.newKeys.includes(k) && !d.reviewKeys.includes(k)) d.reviewKeys.push(k);
  if (!d.keys.includes(k)) d.keys.push(k);
  if (!right && !d.wrong.includes(k)) d.wrong.push(k);
  d.sec += seconds;
  seconds = 0;
}
function tick() {
  const t = Date.now(),
    elapsed = performance.now(),
    span = elapsed - tickTime;
  tickTime = elapsed;
  if (
    (view === 'study' || view === 'game') &&
    !document.hidden && !dialog.open &&
    elapsed - lastInput < 90000 && span > 0 && span < 2500
  )
    seconds += Math.round(span / 1000);
  if (view === 'game' && $('#clock') && game) $('#clock').textContent = mmss(game.seconds + seconds);
  if (view === 'study' && $('#clock') && study) $('#clock').textContent = mmss(study.seconds + seconds);
  if (!st || (dialog.open && !['checkStatus', 'date'].includes(currentPop()?.type))) return;
  if (today !== localDay(t) && view !== 'study' && view !== 'game' && view !== 'listen') {
    today = localDay(t);
    month = dayDate(today);
    wordOffset = 0;
    if (currentPop()?.type === 'checkStatus') closeAll();
    render();
    if (dialog.open) paintPop();
  }
  if (['home', 'stats', 'result'].includes(view) && lastDue && t >= lastDue) {
    lastDue = 0;
    render();
    if (dialog.open) paintPop();
    toast('有单词到复习时间了。');
  }
}
function indexWords() {
  resetCoursePhrases();
  radioExamples = null;
  searchKeys = uniq([...Object.keys(st.extra), ...Object.keys(DB)]);
  bookIndex = map0();
  for (let b of allBooks()) for (let k of b.words) (bookIndex[k] ??= []).push(b.id);
  formsIndex = map0();
  for (let k of searchKeys) {
    for (let f of data(k)[4].split('/')) if (/^[pi3dsrt]:[a-z]+$/i.test(f)) formsIndex[f.slice(2)] ??= k;
  }
}
const resolveWord = (k) =>
  formsIndex[k] && (!known(k) || !bookIndex[k]) ? formsIndex[k] : known(k) ? k : formsIndex[k];
function matchWords(q, pool, limit = 200) {
  q = normalize(q);
  if (!q) return pool;
  let a = [],
    b = [],
    c = [],
    d = [],
    cn = /[\u3400-\u9fff]/.test(q);
  for (let k of pool) {
    if (k === q) a.push(k);
    else if (k.startsWith(q)) b.push(k);
    else if (k.includes(q)) c.push(k);
    else if (cn && mean(k).includes(q)) d.push(k);
    if (a.length + b.length >= limit && a.length) break;
  }
  return a.concat(b, c, d).slice(0, limit);
}
async function boot() {
  const bytes = Uint8Array.from(atob($('#lex').textContent.trim()), (v) => v.charCodeAt(0));
  $('#lex').remove();
  let stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const lex = await new Response(stream).json();
  DB = map0(lex.dict);
  base = lex.books;
  feature = lex.feature;
  usageExamples = map0(lex.usage.examples);
  usageRecordings = map0(lex.usage.recordings);
  rootDB = lex.morph;
  for (const [key, sense] of Object.entries(rootDB.courseSenses || {})) {
    const row = DB[key.slice(key.indexOf('/') + 1)].slice();
    row[3] = sense.zh;
    row[5] = sense.examples[0];
    if (sense.display) row[0] = sense.display;
    if (sense.ipa) [row[1],row[2]] = sense.ipa;
    sense.row = row;
  }
  world = lex.world;
  for (const index of Object.values(rootDB)) if (!Array.isArray(index)) Object.setPrototypeOf(index, null);
  if(desk)desk.addEventListener('message',receiveService);
  aiService.prepare();
  st = await restore();
  if (!st.stamp && !bootWarning) save();
  indexWords();
  theme();
  render();
  if (bootWarning) warn(bootWarning);
  observeProgress();
  if (desk)
    desk.addEventListener('message', (e) => {
      if (typeof e.data === 'string' && e.data.startsWith('neural ')) {
        acceptVoice(e.data);
        return;
      }
      if (typeof e.data === 'string' && e.data.startsWith('partDone ')) {
        let [, id, result] = e.data.split(' ');
        nativeEnd(+id, result === 'ok');
      }
      if (e.data === 'voiceFail') toast('请为 Windows 安装英语朗读语音。');
      if (e.data === 'diskFail') warn('磁盘副本写入失败，请在设置中导出备份。');
    });
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change', theme);
  setInterval(tick, 1000);
  window.addEventListener('pagehide', () => {
    dropStudySound();
    for(const o of overlay)leaveCreation(o);
    if (st && seconds && activeDay(dayStats())) {
      dayEdit().sec += seconds;
      seconds = 0;
      save();
    }
    stopSpeech();
  });
  document.documentElement.dataset.ready = 'yes';
}
