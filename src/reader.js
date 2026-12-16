// Daily articles use a local, versioned snapshot to choose suitable topics before going online.
// Only the public page IDs are requested. No wordbook or learner history is sent.
let recommendations = null,
  reader = null,
  articleLookup,
  readingFactors;
const readingTargets = {
  zk: 33,
  travel: 37,
  coast: 38,
  ox: 37,
  gk: 43,
  cet4: 48,
  business: 51,
  cet6: 57,
  ky: 59,
  ielts: 61,
  toefl: 64,
  gre: 72,
  tem4: 54, tem8: 69, sat: 61, gmat: 67,
  b1: 44, b2: 55, c1: 65, c2: 76, nawl: 62, ox5: 58,
  phave: 46, acl: 63, ai: 58, code: 55, med: 55, sport: 45,
};
const extraPictures = [
  /机器学习|计算机|人工智能|机器人|编程|互联网|软件|三维打印|智能手机|远程工作|云计算|网络安全|电子商务/,
  /语言|英语|文字|字母|书写|翻译|书法|汉字/,
  /游泳|水球|潜泳/,
  /皮划艇|独木舟|赛艇|冲浪|风浪|帆船|海浪|洋流|潮汐/,
  /蓝鲸|鲸类|白鲸|海豚|海洋哺乳/,
  /水母|珊瑚|大堡礁|潜水|海星|鱼|章鱼|海底|海洋生物|海葵|海带|浮游生物|海草/,
  /竹|树|森林|雨林|生态系统|光合作用|蕨类|苔藓|蘑菇|植物|种子/,
  /蜂|花|蝴蝶|昆虫|兰科|草地/,
  /航空|飞机|飞行器|机场|护照|旅行|旅游/,
  /威尼斯|巴黎|运河|意大利|欧洲|城市|酒店|建筑学|丝绸之路|有轨电车/,
  /图书馆|文学|小说|书籍|诗歌|印刷机|作者|历史|阅读|出版|大学/,
  /绘画|油画|水彩|美术|印象派|陶艺|设计|雕塑|艺术|动画|折纸|摄影/,
  /球|体育|奥运会|运动会/,
  /水果|西瓜|橙子|草莓|香蕉|苹果|芒果|番茄|果汁|菠萝/,
  /可再生能源|绿色能源|太阳能|风力|回收|电动汽车|清洁能源|可持续|气候变化|环保|环境保护/,
  /北极|南极|冰川|雪|冬天|阿尔卑斯|冰山|洲际|极地|雪山|珠穆朗玛|富士山|高山|冰河/,
];
const catalogArticles = () => world.articles.concat(world.broadcast || [], Object.values(st.webArticles || {}));
const topicLabel = (a) => (webReading(a)?'智能搜文':byAI(a)?'AI 短文':fromPress(a)?'时事新闻':a.radio ? 'VOA 原声' : a.theme === -1 ? '在线选读' : world.topics[a.theme]);
function readingPicture(a) {
  if (a.radio) return a.art;
  if (byAI(a)) return 28;
  if (fromPress(a)||webReading(a)) return newsPicture(a);
  const alt = extraPictures.findIndex(
    (rx, i) => (i !== 12 || a.theme === 5) && (i !== 15 || [5, 8, 3].includes(a.theme)) && rx.test(a.zh),
  );
  return alt >= 0 ? 27 + alt : a.theme === -1 ? 37 : 18 + a.theme;
}
const tagBias = {
  travel: [3, 6, 5],
  coast: [0, 8, 1],
  business: [7, 3, 4],
  ox: [6, 5, 1],
  zk: [1, 6, 5],
  toefl: [2, 1, 8],
  ielts: [1, 4, 7],
  gre: [7, 4, 2],
  ky: [7, 4, 2],
  tem4: [4,6,7], tem8:[4,7,2], sat:[4,2,8], gmat:[7,3,8],
  b1:[6,3,5], b2:[7,4,5], c1:[4,7,8], c2:[4,2,7],
  nawl:[2,8,7], ox5:[4,7,3], phave:[6,5,3], acl:[2,7,8],
  ai:[7,2,4], code:[7,2,3], med:[6,2,0], sport:[5,6,1],
};
const readingWordsCount = (a) => engTokens(a.text).length;
const simpleWiki = (a) => a.id.startsWith('simple-');
const sourceTitle = (a) =>
  webReading(a)?webHost(a):fromPress(a)?publishers[a.publisher].name:byAI(a)?'AI 创作':a.radio ? 'VOA Learning English' : simpleWiki(a) ? 'Simple English Wikipedia' : 'English Wikipedia';
const hashNumber = (s) => {
  let h = 2166136261;
  for (let c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};
const clipList = (id) =>
  Object.keys(st.clips)
    .filter((k) => st.clips[k].id === id && available(k))
    .sort((a, b) => st.clips[b].at - st.clips[a].at);
let readingBasics;
function assessArticle(a) {
  const easy = (readingBasics ??= new Set(['zk', 'ox'].flatMap((id) => book(id).words)));
  const terms = engTokens(a.text.toLowerCase()),
    len = terms.length,
    roots = terms.map((w) => formsIndex[w] || w);
  const rare = (100 * roots.filter((k) => !easy.has(k)).length) / len;
  const long = (100 * terms.filter((k) => k.length >= 7).length) / len;
  const avg = len / Math.max(1, a.text.match(/[.?!][”")’\]]?(?=\s|$)/g)?.length || 0);
  const difficulty = Math.round(avg * 0.94 + rare * 0.46 + long * 0.54 + len / 22 + (simpleWiki(a) ? 0 : 2));
  return { len, terms: uniq(roots), difficulty };
}
function indexArticle(a) {
  articleLookup.set(a.id, a);
  readingFactors.set(a.id, assessArticle(a));
}
function readingIndex() {
  if (articleLookup) return;
  articleLookup = new Map();
  readingFactors = new Map();
  for (const a of catalogArticles()) indexArticle(a);
}
// Yesterday's timestamps are replaced when a page is offered again. Keep the
// actual order as well, so a second visit cannot change today's ranking.
const readingOrders = new WeakMap();
function chooseArticles(b, day, seen = {}, custom = {}) {
  readingIndex();
  const entries = new Set(b.words);
  const ownTitle = b.id.startsWith('my'),
    core = book('zk').words;
  const common = ownTitle
    ? core.filter((k) => entries.has(k)).length / Math.max(1, Math.min(core.length, entries.size))
    : 0;
  const baseTarget = readingTargets[b.id] || (common > 0.58 ? 38 : common > 0.24 ? 48 : 55);
  const adjustment = custom.step ?? st.prefs?.readingStep ?? 0,
    favorite = custom.topic ?? st.prefs?.readingTopic ?? -1;
  const target = baseTarget + adjustment;
  const amount = custom.amount ?? st.prefs?.readingAmount ?? 3;
  const bias = tagBias[b.id] || [];
  const seed = day + ':' + b.id + (custom.round?'#'+custom.round:'');
  const radio = Boolean((custom.radio ?? st.prefs?.radioDaily) && world.broadcast?.length && amount > 1);
  const signature = JSON.stringify([seed, target, favorite, amount, radio,
    ownTitle ? hashNumber(b.words.join(' ')) : '', custom.previous || [], custom.shown || []]);
  const order = readingOrders.get(seen);
  if (order?.signature === signature && Array.isArray(order.ids) &&
      order.ids.length === amount && new Set(order.ids).size === amount &&
      order.ids.every((id, i) => articleLookup.has(id) && !!articleLookup.get(id).radio === (i === 1 && radio)
        && seen[id] && localDay(seen[id]) === day)) {
    const items = order.ids.map(id => ({...articleLookup.get(id), level: readingFactors.get(id).difficulty}));
    return { items, target, baseTarget };
  }
  const priorBatch=new Set(custom.previous || []),offered=new Set(custom.shown||[]);
  // Also avoid offering the other edition of a page the learner just skipped.
  const titleOf=id=>articleLookup.get(id)?.zh;
  const blockedNames=new Set([...priorBatch].map(titleOf).filter(Boolean));
  const oldNames=new Set([...offered].map(titleOf).filter(Boolean));
  const repeatCost=a=>priorBatch.has(a.id)||blockedNames.has(a.zh)?100000:offered.has(a.id)||oldNames.has(a.zh)?1400:0;
  const recentTopics = new Map();
  const prior = (id, at) => {
    const a = articleLookup.get(id);
    if (!a || !at) return;
    const age = ordinal(day) - ordinal(localDay(at));
    if (age > 0 && age <= 77) recentTopics.set(a.zh, Math.min(age, recentTopics.get(a.zh) ?? 100));
  };
  for (const [id, at] of Object.entries(st.reads)) prior(id, at);
  for (const [id, at] of Object.entries(seen)) prior(id, at);
  const ranked = world.articles.map((a) => {
    const { len, terms, difficulty } = readingFactors.get(a.id),
      hit = terms.filter((w) => entries.has(w) && w.length >= 4).length;
    let match = Math.min(1, hit / Math.max(3, terms.length * 0.18));
    const age = recentTopics.get(a.zh) ?? 999;
    const recent = age <= 21 ? 190 : age <= 42 ? 64 : age <= 77 ? (78 - age) * 0.72 : 0;
    return {
      a,
      level: difficulty,
      topic: a.theme,
      score:
        repeatCost(a)+recent +
        ((hashNumber(seed + '#' + a.id) % 10007) / 10007) * 18 -
        (a.theme === bias[0] ? 11 : bias.includes(a.theme) ? 4 : 0) -
        match * 4 -
        (ownTitle ? Math.min(12, hit * 3) : 0),
    };
  });
  // Vary one step on either side of a book's level. Use three distinct subjects.
  let chosen = [];
  for (let diff of [0, -7, 7].slice(0, amount)) {
    let cost = (x) => x.score + Math.abs(x.level - target - diff) * 0.85;
    let pool = ranked.filter((i) => !chosen.some((v) => v.theme === i.topic || v.zh === i.a.zh));
    const near = pool.filter((i) => Math.abs(i.level - target) <= 15 && i.score < 140);
    let candidates = near.length ? near : pool;
    if (!chosen.length && favorite >= 0) {
      const chosenTopic = pool.filter((i) => i.topic === favorite && Math.abs(i.level - target) <= 19 && i.score < 140);
      if (chosenTopic.length) candidates = chosenTopic;
    }
    let x = candidates.sort((a, b) => cost(a) - cost(b))[0];
    if (x) chosen.push({ ...x.a, level: x.level });
  }
  // Reserve one slot for an original radio segment. Spoken English makes
  // demands of its own, so compare spoken passages within their own range.
  if (radio && chosen.length >= 2) {
    const levels = world.broadcast.map((a) => readingFactors.get(a.id).difficulty);
    const goal = clamp(target - 7, Math.min(...levels) + 1, Math.max(...levels) - 1);
    const gap = Math.min(21, Math.floor(world.broadcast.length * 0.72));
    const programs = world.broadcast
      .map((a) => {
        const { difficulty, terms } = readingFactors.get(a.id),
          age = recentTopics.get(a.zh) ?? 999;
        const hits = terms.filter((w) => !easyReadingWords.has(w) && w.length >= 4 && entries.has(w)).length;
        const recent = age <= gap ? 240 - age * 3 : age <= 44 ? 24 - age * 0.45 : 0;
        const score =
          repeatCost(a)+recent +
          Math.abs(difficulty - goal) * 0.66 -
          Math.min(8, hits * 0.55) +
          ((hashNumber(seed + '@' + a.id) % 9973) / 9973) * 16;
        return { a, score, level: difficulty };
      })
      .sort((l, r) => l.score - r.score);
    const { a, level } = programs[0];
    chosen[1] = { ...a, level };
  }
  readingOrders.set(seen, {signature, ids: chosen.map(a => a.id)});
  return { items: chosen, target, baseTarget };
}
const recommendationsKey = () => {
  let b = book();
  const p = prefs(),
    tuning = p.readingStep || p.readingTopic >= 0 ? ':' + p.readingStep + ':' + p.readingTopic : '';
  return (
    localDay() +
    ':' +
    b.id +
    (b.id.startsWith('my') ? ':' + hashNumber(b.words.join(' ')) : '') +
    tuning +
    (p.radioDaily && p.readingAmount !== 1 ? ':voa' : '') +
    (p.readingAmount === 3 ? '' : ':n' + p.readingAmount)
  );
};
const offeredKey = 'Ciyu.recommendations.v2';
const dailyOrderKey = 'Ciyu.readingOrder.v1';
function dailyOrderList() {
  try {
    const data = JSON.parse(localStorage.getItem(dailyOrderKey) || '[]');
    const prefix = localDay() + ':';
    if (Array.isArray(data)) return data.filter(v => typeof v?.key === 'string' && v.key.startsWith(prefix)).slice(-39);
  } catch {}
  return [];
}
function saveOfferedTopics(key, seen, items) {
  localStorage.setItem(offeredKey, JSON.stringify(seen));
  const order = readingOrders.get(seen);
  if (!order) return;
  const list = dailyOrderList().filter(v => v.key !== key);
  list.push({key, signature: order.signature, ids: items.map(a => a.id)});
  localStorage.setItem(dailyOrderKey, JSON.stringify(list));
}
function offeredTopics(key) {
  const seen = map0();
  try {
    const saved = dailyOrderList().find(v => v.key === key);
    if (saved) readingOrders.set(seen, saved);
    const obj = JSON.parse(localStorage.getItem(offeredKey) || '{}');
    if (!obj || typeof obj !== 'object') return seen;
    for (const [id, at] of Object.entries(obj))
      if (
        articleLookup.has(id) &&
        Number.isSafeInteger(at) &&
        at > 0 &&
        at <= Date.now() &&
        Date.now() - at < 78 * 86400000
      )
        seen[id] = at;
  } catch {}
  return seen;
}
const dailyFeeds = new Map();
const batchKey='Ciyu.readingBatches.v1';
function readingBatch(key) {
  try{
    const data=JSON.parse(localStorage.getItem(batchKey) || '[]');
    const batch=Array.isArray(data) && data.find(x=>x?.key===key);
    const valid=ids=>Array.isArray(ids)&&ids.length<=500&&ids.every(x=>typeof x==='string'&&/^(simple|en|news|voa)-\d{1,12}$/.test(x));
    if(batch && Number.isSafeInteger(batch.round) && batch.round>0 && valid(batch.previous) && valid(batch.shown))
      return {round:batch.round,previous:batch.previous,shown:batch.shown};
  }catch{}
  return null;
}
function shuffleReading() {
  const base=ensureRecommendations(),before=dailyReading(base),key=base.key;
  const previous=before.items.map(a=>a.id);
  const shown=uniq([...(base.batch?.shown||[]),...previous]).slice(-500);
  const batch={round:(base.batch?.round||0)+1,previous,shown};
  const seen=offeredTopics(key),next=chooseArticles(book(),localDay(),seen,batch);
  for(const a of next.items)seen[a.id]=Date.now();
  const feed=recommendations={...next,batch,key,status:'已备好',busy:false,tried:false};
  dailyFeeds.set(key,feed);
  stashArticles(feed);
  try {
    saveOfferedTopics(key, seen, feed.items);
    const saved=JSON.parse(localStorage.getItem(batchKey)||'[]');
    const others=Array.isArray(saved)?saved.filter(b=>b?.key!==key && typeof b?.key==='string' && b.key.startsWith(localDay()+':')).slice(-16):[];
    localStorage.setItem(batchKey,JSON.stringify([...others,{key,...batch}]));
  }catch{}
  updateReadStrip();
  refreshArticles();
}
const readToday = (id) => st.reads[id] && localDay(st.reads[id]) === localDay();
function ensureRecommendations() {
  const key = recommendationsKey();
  if (recommendations?.key === key) return recommendations;
  if (dailyFeeds.has(key)) return (recommendations = dailyFeeds.get(key));
  readingIndex();
  const seen = offeredTopics(key);
  const batch=readingBatch(key);
  const picked = chooseArticles(book(), localDay(), seen,batch||{});
  let r = (recommendations = { ...picked, batch, key, status: '已备好', busy: false, tried: false });
  try {
    const cached = JSON.parse(localStorage.getItem('Ciyu.articles.v2') || 'null');
    if (cached?.key === key && (cached.round||0)===(batch?.round||0) && Array.isArray(cached.items) && cached.items.length === r.items.length) {
      const arr = cached.items.map(({ id, rev, text, live }) => {
        const a = articleLookup.get(id);
        if (!a || !Number.isSafeInteger(rev) || typeof text !== 'string' || !text || text.length > 4100)
          throw Error('Invalid reading cache');
        if (a.radio) return { ...a, level: readingFactors.get(id).difficulty };
        return { ...a, text, rev, live: !!live, level: readingFactors.get(id).difficulty };
      });
      if (
        new Set(arr.map((a) => a.id)).size === r.items.length &&
        arr.every((a, i) => !!a.radio === !!r.items[i].radio)
      ) {
        r.items = arr;
        r.tried = arr.every((a) => a.radio || a.live);
        r.status = r.tried ? '今日已更新' : '已备好';
      }
    }
  } catch {}
  for (const a of r.items) seen[a.id] = Date.now();
  try {
    saveOfferedTopics(key, seen, r.items);
  } catch {}
  if (dailyFeeds.size >= 18) dailyFeeds.delete(dailyFeeds.keys().next().value);
  dailyFeeds.set(key, r);
  return r;
}
function stashArticles(r) {
  if (r !== recommendations) return;
  try {
    localStorage.setItem(
      'Ciyu.articles.v2',
      JSON.stringify({ key: r.key, round:r.batch?.round||0, items: r.items.map(({ id, rev, text, live }) => ({ id, rev, text, live })) }),
    );
  } catch {}
}
function updateReadStrip() {
  const spot = $('#readingShelf');
  if (view === 'home' && spot) {
    const focused = spot.contains(document.activeElement)
      ? document.activeElement.closest('button[data-act]')?.dataset
      : null;
    spot.innerHTML = shelfInner(ensureRecommendations());
    if (focused)
      Array.from(spot.querySelectorAll('button[data-act]'))
        .find((b) => b.dataset.act === focused.act && b.dataset.v === focused.v)
        ?.focus({ preventScroll: true });
  }
}
async function refreshArticles(manual = false) {
  refreshNews(manual);
  const r = ensureRecommendations();
  // A single request per language, independent hosts. A slow response must not
  // block the other edition or replace text underneath someone already reading.
  if (r.busy || (!manual && r.tried)) return;
  if (!prefs().articles && !manual) {
    r.status = '本地节选';
    return;
  }
  if (!navigator.onLine) {
    r.status = '已载入节选';
    updateReadStrip();
    if (manual) toast('网络未连接，仍可阅读已保存的节选。');
    return;
  }
  r.tried = true;
  r.busy = true;
  r.status = '正在更新';
  updateReadStrip();
  let fresh = 0;
  await Promise.all(
    ['simple', 'en'].map(async (lang) => {
      const choices = r.items.filter((a) => a.id.startsWith(lang + '-'));
      if (!choices.length || r !== recommendations) return;
      try {
        const req = wikiEndpoint(lang, { pageids: choices.map((a) => a.id.split('-')[1]).join('|') });
        const res = await getJSON(req, new AbortController().signal);
        for (let p of res.query?.pages || []) {
          const idx = r.items.findIndex((a) => a.id === lang + '-' + p.pageid);
          if (idx < 0) continue;
          const a = r.items[idx],
            live = readPage(p, lang, a.theme, a.zh);
          if (!live || normalTitle(live.title) !== normalTitle(a.title) || live.rev < a.rev) continue;
          const checked = { ...live, level: a.level, live: true };
          r.items[idx] = checked;
          fresh++;
          if (view === 'reader' && (reader?.feed === r || reader?.feed?.base===r) && reader.a.id === a.id) notifyRevision(reader, checked);
        }
        stashArticles(r);
      } catch {}
    }),
  );
  r.busy = false;
  r.status = fresh === r.items.filter((a) => !a.radio).length ? '今日已更新' : fresh ? '部分已更新' : '已载入节选';
  if (r !== recommendations) return;
  stashArticles(r);
  updateReadStrip();
  if (manual && view === 'home' && !prefs().newsDaily)
    toast(fresh ? '已核对 ' + fresh + ' 篇在线文章。' : '无法取得新版正文，继续使用已保存的节选。');
}
function labelLevel(a, r) {
  const n = a.level + (a.radio ? 7 : 0) - r.target;
  return n < -4 ? '轻松' : n > 5 ? '挑战' : '适中';
}
function shelfInner(r) {
  r=dailyReading(r);
  const inQueue = clipQueue().length,
    nFinished = r.items.filter((a) => readToday(a.id)).length;
  return `<div class="apart readingHead"><div class="row"><h2>每日阅读</h2><span class="readingCount">${nFinished} / ${r.items.length} 篇</span>${btn('shuffleFeed','',I('RefreshCw',14)+'换一批','textlink shuffleFeed','更换当前 '+r.items.length+' 篇推荐')}</div>
 <div class="row readTools">${inQueue ? btn('begin', 'clips', I('BookPlus', 14) + '加学 ' + inQueue + ' 词', 'textlink studyClips') : ''}
 ${btn('seekOpen','',I('Globe',15)+'AI 搜文','textlink toSmartSearch','AI 智能搜文')}
 ${btn('refreshFeed', '', I('CloudDownload', 14) + (prefs().articles ? r.status : '联网更新'), 'textlink fetchFeed' + (r.busy ? ' busy' : ''), '重新获取今日文章', r.busy ? 'disabled' : '')}
 ${newsEnabled()?btn('newsList','',I('Newspaper',15)+'时事新闻','textlink newsLink','更多近期英文新闻'):''}
 ${world.broadcast?.length ? btn('radioList', '', I('Headphones', 15) + '原声精听', 'textlink openRadio', 'VOA 原声精听') : ''}
 ${btn('readingCenter', 'browse', I('BookOpenText', 15) + '文章库', 'textlink openLibrary', '浏览全部文章，调整推荐与主题')}
 ${btn('readHistory', '', I('History', 15) + '阅读记录', 'textlink historyShortcut', '阅读记录')}</div></div>
 <div class="postcards feedCount${r.items.length}">${r.items
   .map((a) =>
     btn(
       'openArticle',
       a.id,
       `<span class="readPhoto">${art(readingPicture(a))}</span><span class="topicInfo">
 <span class="topicCap${a.radio ? ' airCap' : fromPress(a)?' newsCap':''}">${fromPress(a)?I('Newspaper',13):a.radio ? I('AudioLines', 13) : ''}${esc(topicLabel(a))}<i></i>${a.radio ? airTime(a.radio.duration) : readingWordsCount(a) + ' 词'}</span>
 <b lang="en">${esc(a.title.replace(/ \([^()]+\)$/, ''))}</b>
 <span class="readSub">${esc(a.zh)} <span class="lvl">${readToday(a.id) ? I('CircleCheck', 14) + '已读' : labelLevel(a, r)}</span></span></span>${r.items.length === 1 ? `<span class="singlePreview" lang="en">${esc(sentenceChunks(a.text)[0] || a.text.slice(0, 160))}</span>${I('ChevronRight', 20)}` : ''}`,
       'story paper',
       a.title + ' · ' + a.zh + ' · ' + sourceTitle(a),
     ),
   )
   .join('')}</div>`;
}
function readingShelf() {
  const rec = ensureRecommendations();
  return `<section id="readingShelf" aria-label="每日阅读">${shelfInner(rec)}</section>`;
}
function historyRow(id, day = localDay(st.reads[id])) {
  const a = articleLookup.get(id);
  return !a
    ? ''
    : btn(
        'openArticle',
        id,
        art(readingPicture(a)) +
          `<span><b>${esc(a.title)}</b><small>${day} · ${clipList(id).length} 个生词</small></span>` +
          I('ChevronRight', 16),
        'historyItem',
      );
}
function readingRows(d, day) {
  if (!d.readings?.length) return '';
  readingIndex();
  return '<h3 class="spaced">当天读完</h3>' + d.readings.map((id) => historyRow(id, day)).join('');
}
function historyPanel() {
  readingIndex();
  const keys = Object.keys(st.reads)
    .filter((id) => articleLookup.has(id))
    .sort((a, b) => st.reads[b] - st.reads[a]);
  return `<p class="copy">当天按「${esc(book().title)}」的词汇和难度挑选 ${prefs().readingAmount} 篇文章，数量和主题可在「推荐偏好」调整。轻松、适中、挑战略有梯度，参考了句长、长词比例、基础词覆盖和篇幅。日期按本机时间更新。</p><div class="apart spaced"><b>已读 ${keys.length} 篇</b>${btn('notetab', 'clips', I('Notebook', 15) + '阅读生词本', 'link')}</div>${keys.map((id) => historyRow(id)).join('') || '<p class="hint">读完文章点「标记已读」，就能在这里重读。</p>'}`;
}
const easyReadingWords = new Set(
  'and are but the for one this that some from when with which such these then them there they their those each than have has had been into about more what its was were will could would can any most make use over other only also may who not two first all very many like different after during before because'.split(
    ' ',
  ),
);
function showReadingTargets(r) {
  return btn(
    'readingTargets',
    '',
    I('Highlighter', 14) + (r.lit ? '隐藏标记' : '标出词书词') + ' · ' + r.targets.size,
    'textlink markTargets',
    '标出当前词书中较有学习价值的词',
    'aria-pressed="' + !!r.lit + '"',
  );
}
// A subject may have two independently authored English versions. Keep
// reading position, selection and translation state separate until leaving.
function parallelArticle(a) {
  if (a.radio||fromPress(a)||byAI(a)||webReading(a)) return;
  if (a.theme === -1)
    return Object.values(st.webArticles).find(
      (b) => !webReading(b)&&!fromPress(b)&&!byAI(b)&&simpleWiki(a) !== simpleWiki(b) && normalTitle(a.title) === normalTitle(b.title),
    );
  const list = world.articles.filter((x) => x.zh === a.zh && x.theme === a.theme && simpleWiki(x) !== simpleWiki(a));
  return list.find((x) => normalTitle(a.title) === normalTitle(x.title)) || list[0];
}
function companionButton(r) {
  const alt = r.other;
  if (!alt) return '';
  const title = (simpleWiki(alt) ? '简明英语版' : '英语版') + ' · ' + readingWordsCount(alt) + ' 词';
  return btn(
    'otherEdition',
    alt.id,
    I('ArrowLeftRight', 14) + '同主题 · ' + (simpleWiki(alt) ? '简明英语' : '标准英语'),
    'textlink otherEdition',
    '换读 ' + alt.title + '（' + title + '），两篇文章单独记录进度',
  );
}
function swapArticle(id) {
  const r = reader;
  if (!r || r.other?.id !== id) return;
  endReadingSound();
  r.position = window.scrollY;
  const saved = r.backTo;
  r.backTo = null;
  if (saved?.a.id === id) {
    reader = saved;
    saved.backTo = r;
    saved.font = r.font;
    go('reader');
    window.scrollTo(0, saved.position || 0);
    if (!saved.a.live && !saved.revision && prefs().articles && navigator.onLine && saved.i < 0) verifyReading(saved);
  } else openArticle(id, r.other, r, r.results);
}
function openArticle(id, revision, backTo, results, other) {
  const feed = dailyReading(ensureRecommendations()),
    i = feed.items.findIndex((a) => a.id === id),
    a = revision || (i < 0 ? articleLookup.get(id) || currentBulletin().items.find(a=>a.id===id) : feed.items[i]);
  if (!a) return;
  let font = 20;
  try {
    font = clamp(Number(localStorage.getItem('Ciyu.readSize')) || 20, 16, 28);
  } catch {}
  const terms = a.text.split('\n').flatMap((t) => (a.radio ? [t] : sentenceChunks(t)).flatMap(sentenceTerms));
  const targets = new Set(
    terms.filter((k) => available(k) && bookIndex[k]?.includes(book().id) && !easyReadingWords.has(k) && k.length > 2),
  );
  for (const line of a.text.split('\n')) {
    for (const {k} of expressionsIn(line, undefined, true)) targets.add(k);
  }
  reader = {
    a,
    i,
    feed,
    font,
    targets,
    results: results || backTo?.results,
    other: other || backTo?.a || parallelArticle(a),
    backTo,
    lit: false,
    words: [],
    finger: -1,
    anchored: false,
    range: null,
    playing: -1,
    auto: false,
    paragraphs: a.text.split('\n'),
    seq: 0,
    gloss: map0(),
  };
  if (a.radio) reader.air = airState(a);
  go('reader');
  if (!a.radio && !a.live && prefs().articles && navigator.onLine && i < 0) verifyReading(reader);
}
function readingSpelling(str, trim = true) {
  if (str === 'US') return 'u.s.';
  let s = String(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Mark}+/gu, '')
    .replace(/[‘’]/g, "'")
    .replaceAll('ø', 'o')
    .replaceAll('ß', 'ss')
    .replaceAll('æ', 'ae')
    .replaceAll('œ', 'oe')
    .replaceAll('ı', 'i');
  return trim ? normalize(s) : s;
}
function wordLookup(str) {
  const spelling = readingSpelling(str);
  if ((spelling.includes("'") || spelling.includes('.')) && known(spelling)) return spelling;
  const key = spelling.replace(/'s$/, '');

  const raw = key.replace(/['’](re|ve|ll|d|m)$/, '');
  const irregular = {
    was: 'be',
    were: 'be',
    are: 'be',
    is: 'be',
    am: 'be',
    been: 'be',
    being: 'be',
    does: 'do',
    did: 'do',
    done: 'do',
    has: 'have',
    had: 'have',
    seen: 'see',
    went: 'go',
    gone: 'go',
    children: 'child',
    men: 'man',
    women: 'woman',
    feet: 'foot',
    mice: 'mouse',
    known: 'know',
    made: 'make',
    gave: 'give',
    saw: 'see',
    lived: 'live',
    eaten: 'eat',
    ran: 'run',
    found: 'find',
    won: 'win',
    ate: 'eat',
    leaves: 'leaf',
    teeth: 'tooth',
    supernovae: 'supernova',
    indices: 'index',
    phenomena: 'phenomenon',
    criteria: 'criterion',
  };
  if (own(irregular, raw) && known(irregular[raw])) return irregular[raw];
  const record = data(raw),
    baseForm = record?.[4]?.match(/(?:^|\/)0:([a-z]+)(?=\/|$)/i)?.[1]?.toLowerCase();
  if (
    baseForm &&
    known(baseForm) &&
    record[4].match(/(?:^|\/)1:[s3]+(?:\/|$)/) &&
    !/^(news|goods|clothes|series|species|headquarters|means|economics|physics|mathematics|politics|glasses|scissors|trousers|stairs|customs|thanks|clothes)$/.test(
      raw,
    )
  )
    return baseForm;
  if (known(raw) && (!formsIndex[raw] || bookIndex[raw] || raw === formsIndex[raw])) return raw;
  const w = resolveWord(raw);
  if (w) return w;
  let alt = [
    raw.replace(/ies$/, 'y'),
    raw.replace(/s$/, ''),
    raw.replace(/es$/, ''),
    raw.replace(/(ed|ing)$/, 'e'),
    raw.replace(/(ed|ing)$/, ''),
    raw.replace(/([a-z])\1(ed|ing)$/, '$1'),
  ];
  return alt.find((k) => known(k) && k.length > 2) || key;
}
function linkedParagraph(t, r) {
  let pos = 0,
    result = '';
  const group = r.words.length,
    ranges = phraseSpans(r, t),
    terms = sentenceTerms(t),
    tokens = Array.from(t.matchAll(wordPattern())),
    phrases = new Map();
  for (const hit of expressionsIn(t,tokens)) {
    const range = {...hit,from:group+hit.from,to:group+hit.to};
    for (let i = range.from;i<=range.to;i++) phrases.set(i,range);
  }
  for (let m of tokens) {
    const surface = m[0],
      ix = r.words.length,
      lemma = terms[ix - group],
      k = r.chosenForms?.get(ix) || lemma,
      expression = phrases.get(ix);
    r.words.push({ surface, k, lemma, sentence: t, group, expression, start: m.index, end: m.index + surface.length });
    result +=
      esc(t.slice(pos, m.index)) +
      `<button lang="en" class="wordToken${r.targets.has(k) || (expression && r.targets.has(expression.k)) ? ' inBook' : ''}${isPointSelected(r, ix) ? ' chosen' : ''}${st.clips[k]?.id === r.a.id || (expression && st.clips[expression.k]?.id===r.a.id) || ranges.some(([from, to]) => m.index >= from && m.index < to) ? ' pickedWord' : ''}" ${act('pointWord', ix)}>${esc(surface)}</button>`;
    pos = m.index + surface.length;
    const punctuation = t.slice(pos).match(/^[.,;:!?”’)\]]+/)?.[0];
    if (punctuation) {
      const button = result.lastIndexOf('<button ');
      result = result.slice(0, button) + '<span class="wordEnd">' + result.slice(button) + esc(punctuation) + '</span>';
      pos += punctuation.length;
    }
  }
  return result + esc(t.slice(pos));
}
function readCaption(r) {
  const a = r.a;
  return `<header class="readBanner"><div class="readMeta"><div class="row"><span class="tag">${esc(topicLabel(a))}</span>${st.reads[a.id] ? '<span class="readCheck">' + (readToday(a.id) ? '今日已读' : '读过 · 可重读') + '</span>' : ''}</div>
 <h1 lang="en">${esc(a.title)}</h1><small>${esc(a.zh)} · ${readingWordsCount(a)} 词 · 约 ${Math.max(1, Math.ceil(readingWordsCount(a) / 115))} 分钟</small>
 </div>${art(readingPicture(a), 'bannerCover')}</header>`;
}
function readerPage() {
  const r = reader,
    a = r.a;
  r.words = [];
  r.phraseKeys = clipList(a.id).filter((k) => /[ -]/.test(k));
  return `<div class="readNav apart">
 ${r.results ? btn('discoverBack', '', I('ChevronLeft', 18) + '搜索结果', 'leave') : btn('nav', 'home', I('ChevronLeft', 18) + '今日学习', 'leave')}
 <b>${webReading(a)?'智能搜文':byAI(a)?'AI 创作':'每日阅读'}${r.i >= 0 ? '　' + (r.i + 1) + ' / ' + r.feed.items.length : ''}</b>
 <div class="row toolgroup">${btn('readSize', '-2', 'A−', 'sizeBtn', '缩小文字')}${btn('readSize', '2', 'A+', 'sizeBtn', '放大文字')}${a.radio ? btn('readingCenter', 'radio', I('ListMusic', 17) + '<span>选节目</span>', 'subtle compact', '查看全部原声节目') : btn('playArticle', '', I(r.auto ? 'Square' : 'Headphones', 17) + '<span>' + (r.auto ? '停止' : '听全文') + '</span>', 'subtle compact', '听全文或停止')}</div></div>
 <div class="readLayout" style="--readSize:${r.font}px"><article class="paper readPaper${a.radio ? ' radioPaper' : ''}">${readCaption(r)}
 <div class="readSource apart"><span class="readingFrom">${sourceNotice(a)}</span>${soundStatus()}<div class="readInlineActions">${companionButton(r)}${pinArticle(a)}${btn('mineArticle','',I('ScanText',15)+'按词书摘词','textlink mineHere','从当前文章摘词')}${r.targets.size ? showReadingTargets(r) : ''}</div></div>
 <div id="revisionNotice" aria-live="polite">${r.revision ? btn('useRevision', a.id, I('RefreshCw', 14) + '有更新的在线节选，点此切换', 'textlink') : ''}</div>
 ${
   a.radio
     ? airTranscript(r)
     : `<div class="readText${r.lit ? ' isMarked' : ''}${r.anchored ? ' picking' : ''}">${r.paragraphs
         .map((p, i) => {
           const cn = translations.get(p);
           return `<div class="para${r.playing === i ? ' hearing' : ''}" data-para="${i}"><p lang="en">${sentenceChunks(
             p,
           )
             .map((t) => linkedParagraph(t, r))
             .join(
               ' ',
             )}</p><div class="paraTools">${btn('sayParagraph', i, I('Volume2', 16) + '朗读', 'textlink')}${btn('readTranslate', i, I('Languages', 15) + (r.gloss[i] ? '收起译文' : '译文'), 'textlink')}</div><div class="paraMeaning" ${r.gloss[i] ? '' : 'hidden'}>${r.gloss[i] && cn ? '参考译文 · ' + esc(cn) : ''}</div></div>`;
         })
         .join('')}</div>
 <div class="sourceArticle">${articleFooter(a)}</div>`
 }
 <div class="readFinish apart">${btn('markRead', a.id, I('BookOpenCheck', 17) + (readToday(a.id) ? '已读 · 取消标记' : st.reads[a.id] ? '本次重读完成' : '标记已读'), readToday(a.id) ? 'subtle' : 'primary')}${r.i >= 0 && r.i < r.feed.items.length - 1 ? btn('openArticle', r.feed.items[r.i + 1].id, '下一篇' + I('ArrowRight', 16), 'outline') : btn('nav', 'home', '回到首页', 'outline')}</div>
 </article><aside class="readerRail"><div id="wordLookup">${lookupPanel(r)}</div><div id="readBag">${readBag(r)}</div></aside></div>`;
}
function lookupPanel(r) {
  const word = selectedReadingTerm(r);
  if (!word)
    return `<section class="paper lookupEmpty">${art(16)}<b>点击正文中的单词</b><p>听发音、查释义，点「选词组」还可以把连续几个词和原句一起加入今天的学习。</p></section>`;
  let { k, surface } = word,
    c = card(k),
    context = pointSense(word);
  const original = readingSpelling(surface);
  const variant =
    data(original)?.[4]
      ?.match(/(?:^|\/)0:([a-z]+)(?=\/|$)/i)?.[1]
      ?.toLowerCase() || formsIndex[original];
  const alt = r.range ? '' : original !== k ? original : word.lemma && word.lemma !== k ? word.lemma : variant;
  const alternate = wordFormControls(word, alt, k, original);
  const active = pendingClip(k),
    done = st.clips[k]?.done && st.clips[k].id === r.a.id && localDay(st.clips[k].at) === localDay();
  let saved = active || done;
  const status = c?.retired
    ? '已设为熟悉免学'
    : active
      ? '已在今日学习中'
      : done
        ? '已加入并学过'
        : c?.relearn
          ? '正在今日重学'
          : c
            ? '已学 · ' + when(c.due)
            : '未学';
  return `<section class="lookupCard paper"><div class="apart"><span class="tag">${status}</span>${iconBtn('dismissWord', '', 'X', '收起查词')}</div>
 <div class="lookupTerm"><b lang="en">${esc(W(k))}</b>${iconBtn('sayPoint', k, 'Volume2', '朗读选词', 'round speak')}${known(k) ? starBtn(k) : ''}</div>
 <div class="secondary phon">${context ? '/' + esc(context.ipa) + '/ · ' + context.clip.accent + '式' : known(k) ? esc(IPA(k)) : ''}</div>${alternate}${contextAudioTag(context)}
 ${
   known(k)
     ? `<div class="readDef">${mean(k)
         .split('\n')
         .slice(0, 3)
         .map((t) => '<div>' + formatDef(t) + '</div>')
         .join('')}</div>
 <div class="apart readMore">${btn('detail', k, '单词详情' + I('ChevronRight', 14), 'textlink')}${canQuery(k) ? btn('online', k, I('Globe2', 14) + '在线词典', 'textlink') : ''}</div>`
     : `<p class="hint">${supplementalGloss(k)?'ECDICT 简释 · 可按原文语境修改后加学。':'词典暂未收录。可输入释义或获取参考译文。'}</p><div class="unknownField"><input id="manualMeaning" value="${esc(supplementalGloss(k))}" placeholder="补充中文释义" aria-label="补充中文释义" maxlength="280">${btn('wordCn', k, '在线翻译', 'textlink')}</div>`
 }
 ${contextPracticeButtons(r, word)}${phraseRibbon(r)}
 ${c?.retired ? btn('detail', k, '查看免学状态', 'outline fill') : active ? btn('removeClip', k, I('Check', 15) + '已加学 · 点击取消', 'subtle fill') : saved || c?.relearn ? btn('nav', 'home', '回首页继续学习', 'subtle fill') : btn('addClip', k, I('Plus', 18) + (c ? '加入今日复习' : '加入今日学习'), 'primary fill')}
 </section>`;
}
function readBag(r) {
  const list = clipList(r.a.id),
    todo = clipQueue().length,
    blanks = originalBlanks(list).length;
  return `<section class="paper readBag"><div class="apart"><b>本篇生词 · ${list.length}</b>${btn('notetab', 'clips', '生词本' + I('ChevronRight', 15), 'textlink')}</div>${list.length ? chips(list) : '<p class="hint">选中的词会在这里汇总。</p>'}
 ${list.length ? `<div class="bagExercises">${btn('oralFromRead', r.a.id, I('Mic', 15) + '跟读生词', 'textlink followBag')}${blanks ? btn('blankFromRead', r.a.id, I('TextCursorInput', 15) + '原句填空 · ' + blanks, 'textlink followBag') : ''}</div>` : ''}
 ${todo ? btn('begin', 'clips', '开始加学 · ' + todo + ' 词' + I('ArrowRight', 16), 'subtle fill') : ''}
 </section>`;
}
function endReadingSound() {
  stopSpeech();
  if (!reader) return;
  reader.seq++;
  reader.playing = -1;
  reader.auto = false;
  updatePlayMarkers();
}
function updatePlayMarkers() {
  if (view !== 'reader' || !reader || reader.a.radio) return;
  const r = reader;
  for (const el of $$('.para')) {
    const active = r.playing === +el.dataset.para;
    el.classList.toggle('hearing', active);
    $('[data-act=sayParagraph]', el).innerHTML = I(active ? 'Square' : 'Volume2', 16) + (active ? '停止' : '朗读');
  }
  const top = $('[data-act=playArticle]');
  if (top)
    top.innerHTML = I(r.auto ? 'Square' : 'Headphones', 17) + '<span>' + (r.auto ? '停止' : '听全文') + '</span>';
}
function playParagraph(i, auto = false) {
  const r = reader;
  const ending = auto ? r.auto : r.playing === i;
  endReadingSound();
  if (ending) return;
  const sequence = r.seq;
  const run = (n) => {
    if (reader !== r || r.seq !== sequence || view !== 'reader') return;
    r.playing = n;
    r.auto = auto;
    updatePlayMarkers();
    const el = $('[data-para="' + n + '"]');
    if (auto && el && (el.getBoundingClientRect().bottom > innerHeight - 20 || el.getBoundingClientRect().top < 65))
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    speak(r.paragraphs[n], false, {
      sentence: true,
      reading: true,
      next: auto ? r.paragraphs[n + 1] : '',
      onend: (ok) => {
        if (reader !== r || sequence !== r.seq) return;
        if (ok && auto && n + 1 < r.paragraphs.length) run(n + 1);
        else {
          endReadingSound();
          if (!ok) toast('朗读暂不可用，请重试或检查语音设置。');
        }
      },
    });
  };
  run(i);
}
async function paragraphTranslation(n, el) {
  const r = reader,
    node = $('.paraMeaning', el.closest('.para'));
  if (r.gloss[n]) {
    r.gloss[n] = false;
    node.hidden = true;
    el.innerHTML = I('Languages', 15) + '译文';
    return;
  }
  el.disabled = true;
  el.textContent = '翻译中…';
  try {
    const cn = await translateOnline(r.paragraphs[n]);
    r.gloss[n] = true;
    node.hidden = false;
    node.textContent = '参考译文 · ' + cn;
    el.innerHTML = I('Languages', 15) + '收起译文';
  } catch {
    el.textContent = '未能翻译，点此重试';
  } finally {
    el.disabled = false;
  }
}
async function readingAction(a, v, el) {
  const r = reader;
  switch (a) {
    case 'readingTargets':
      r.lit = !r.lit;
      $('.readText').classList.toggle('isMarked', r.lit);
      el.outerHTML = showReadingTargets(r);
      break;
    case 'shuffleFeed':
      shuffleReading();
      break;
    case 'refreshFeed':
      refreshArticles(true);
      break;
    case 'readHistory':
      openReadingCenter('history');
      break;
    case 'openArticle':
      openArticle(v);
      break;
    case 'otherEdition':
      swapArticle(v);
      break;
    case 'readSize':
      r.font = clamp(r.font + Number(v), 16, 28);
      $('.readLayout').style.setProperty('--readSize', r.font + 'px');
      try {
        localStorage.setItem('Ciyu.readSize', r.font);
      } catch {}
      break;
    case 'pointWord':
      if (r?.air && onAir) stopSpeech();
      pointAction(+v);
      break;
    case 'dismissWord':
      r.finger = -1;
      r.range = null;
      r.anchored = false;
      paintPoints(r);
      break;
    case 'readerForm':
      if (r?.words[r.finger] && known(v)) {
        (r.chosenForms ??= new Map()).set(r.finger, v);
        r.words[r.finger].k = v;
        pointAction(r.finger);
      }
      break;
    case 'hearSurface': {
      const w = selectedReadingTerm(r);
      if (!w) break;
      endReadingSound();
      const sense = inferredSense(readingSpelling(w.surface), w.sentence, w.surface, w.start);
      speak(w.surface, false, { el, senseClip: sense?.clip });
      break;
    }
    case 'hearOriginal':
      playPickedLine(r, el);
      break;
    case 'speakOriginal':
      drillFromPoint(r);
      break;
    case 'sayPoint':
      endReadingSound();
      speak(W(v), false, { el, senseClip: pointSense(selectedReadingTerm(r))?.clip });
      break;
    case 'wordCn': {
      el.disabled = true;
      el.textContent = '查询中…';
      try {
        let cn = await translateOnline(v);
        if (el.isConnected) $('#manualMeaning').value = cn.slice(0, 280);
      } catch {
        toast('没有取得合适的译文，可以手动填写。');
      } finally {
        el.textContent = '在线翻译';
        el.disabled = false;
      }
      break;
    }
    case 'addClip': {
      if (!r || selectedReadingTerm(r)?.k !== v || !wordValid(v)) return toast('请另选一个英文单词。');
      if (!known(v)) {
        const meaning = $('#manualMeaning')?.value?.trim().slice(0, 280);
        if (!meaning) {
          $('#manualMeaning')?.focus();
          return toast('请先补充中文释义。');
        }
        st.extra[v] = [v, '', '', meaning, '', null, '', ''];
        indexWords();
      }
      if (!available(v) || pendingClip(v)) return;
      saveClip(v, r.a, selectedReadingTerm(r).sentence, selectedReadingTerm(r).surface, selectedReadingTerm(r).start);
      if (r.range) {
        redraw();
        toast(W(v) + ' 已加入今天的学习。');
        break;
      }
      $('#wordLookup').innerHTML = lookupPanel(r);
      $('#readBag').innerHTML = readBag(r);
      for (const node of $$('.wordToken')) if (r.words[+node.dataset.v].k === v) node.classList.add('pickedWord');
      toast(W(v) + ' 已加入今天的学习。');
      break;
    }
    case 'markRead': {
      if (!r || v !== r.a.id) return;
      if (r.air) stopSpeech();
      keepDiscovery(r.a);
      const d = dayEdit();
      d.readings ??= [];
      if (readToday(v)) {
        d.readings = d.readings.filter((id) => id !== v);
        const earlier = Object.keys(st.days)
          .filter((k) => k < localDay() && st.days[k].readings?.includes(v))
          .sort()
          .at(-1);
        if (earlier) st.reads[v] = dayDate(earlier).getTime();
        else delete st.reads[v];
        forgetUnusedReading(v);
        toast('已取消今天的已读标记。');
      } else {
        if (!d.readings.includes(v)) d.readings.push(v);
        st.reads[v] = Date.now();
        toast('已读完，今天的学习日历已更新。');
      }
      save();
      redraw();
      break;
    }
    case 'sayParagraph':
      playParagraph(+v, false);
      break;
    case 'playArticle':
      playParagraph(0, true);
      break;
    case 'readTranslate':
      paragraphTranslation(+v, el);
      break;
  }
}
