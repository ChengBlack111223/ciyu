// RSS is requested from publishers. Never send the learner's book, profile,
// word list or an API credential to a news feed.
const publishers = Object.freeze({
  guardian: { name: 'The Guardian', short: '卫报', art: 25, hosts: ['www.theguardian.com'] },
  france24: { name: 'FRANCE 24', short: '法国 24', art: 21, hosts: ['www.france24.com'] },
  science: { name: 'ScienceDaily', short: '科学日报', art: 20, hosts: ['www.sciencedaily.com'] },
  mit: { name: 'MIT News', short: 'MIT', art: 27, hosts: ['news.mit.edu'] },
  nasa: {
    name: 'NASA',
    short: 'NASA',
    art: 20,
    hosts: ['www.nasa.gov', 'science.nasa.gov'],
    feed: 'https://www.nasa.gov/feed/',
  },
  dw: { name: 'DW', short: 'DW', art: 21, hosts: ['www.dw.com'], feed: 'https://rss.dw.com/rdf/rss-en-all' },
  nyt: {
    name: 'The New York Times',
    short: '纽约时报',
    art: 25,
    hosts: ['www.nytimes.com'],
    feed: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml',
  },
});
const newsKey = 'Ciyu.news.v1';
const newsDay = (ms) => localDay(ms).slice(5).replace('-', '/');
const plainReadingText = (s, max) =>
  typeof s === 'string' && !!s.trim() && s.length <= max && !/[{}<>\u0000-\u0008\u000b-\u001f\u007f]/.test(s);
const fromPress = (a) => a?.kind === 'news';
const byAI = (a) => a?.kind === 'ai';
const webReading = (a) => a?.kind === 'web';
const examBands=['初中','高中','四级','六级','考研','雅思','托福','GRE'];
const webKinds=['原文节选','AI 导读','检索摘要','百科节选','新闻节选','论文摘要'];
function verifiedURL(input){
  if(typeof input!=='string' || input.length>1750 || !/^https:\/\//i.test(input) || /[\s\\<>"\u0000-\u001f]/.test(input))return '';
  try{
    const u=new URL(input);
    if(u.username||u.password||u.port||u.hostname.length>253 ||
      !/^[a-z0-9.-]+\.[a-z][a-z0-9-]+$/i.test(u.hostname) ||
      /\.(?:local|localhost|home|lan|internal|corp|test|invalid|onion|arpa)$/i.test(u.hostname) ||
      /\.(?:exe|bat|cmd|msi|scr|vbs|ps1|jar|zip|dmg|iso|apk|appx)\/?$/i.test(u.pathname))return '';
    u.hash='';
    for(const k of [...u.searchParams.keys()])if(/^utm_|^(?:fbclid|gclid|msclkid)$/i.test(k))u.searchParams.delete(k);
    return u.href.length<=1750 ? u.href : '';
  }catch{return '';}
}
function webReadingBody(a) {
  const url=verifiedURL(a.url),grade=a.grade,section=a.section;
  if(!url || !examBands.includes(grade) || !webKinds.includes(section) ||
     !plainReadingText(a.title,168) || !plainReadingText(a.text,4100) ||
     !plainReadingText(a.reason,340) || engTokens(a.text).length<28 ||
     !Number.isSafeInteger(a.published)||a.published<0||a.published>4102444800000)return null;
  const id='web-'+hashNumber(url+'\n'+a.text);
  if(a.id&&a.id!==id)return null;
  return {id,kind:'web',title:a.title,text:a.text,url,section,grade,reason:a.reason,graded:!!a.graded,
    published:a.published,zh:section+' · '+grade,theme:-1,rev:0,live:true};
}
function webHost(a){
  return new URL(a.url).hostname.replace(/^www\./,'');
}
const newsAge = (ms, now = Date.now()) => ordinal(localDay(now)) - ordinal(localDay(ms));
function publicationLink(source, url) {
  if (!Object.hasOwn(publishers, source) || typeof url !== 'string' || url.length > 600 || !/^[hH]ttps:\/\//.test(url))
    return '';
  try {
    const u = new URL(url);
    if (
      u.protocol !== 'https:' ||
      !publishers[source].hosts.includes(u.hostname) ||
      u.port ||
      u.username ||
      u.password ||
      u.pathname.length < 5
    )
      return '';
    u.hash = '';
    u.search = '';
    return u.href;
  } catch {
    return '';
  }
}
function specialReading(id, value) {
  if (!value || value.id !== id || !plainReadingText(value.title, 168) || !plainReadingText(value.text, 4100))
    return null;
  if(webReading(value))return webReadingBody(value);
  const { title, text, published } = value;
  if (!Number.isSafeInteger(published) || published < 946684800000 || published > 4102444800000) return null;
  const common = { id, title, text, published, theme: -1, rev: 0, live: true };
  if (fromPress(value)) {
    const link = publicationLink(value.publisher, value.url);
    if (!link || 'news-' + hashNumber(link) !== id || engTokens(text).length < 34) return null;
    return {
      ...common,
      kind: 'news',
      url: link,
      publisher: value.publisher,
      zh: publishers[value.publisher].short + ' · ' + newsDay(published),
    };
  }
  if (byAI(value) && id === 'ai-' + hashNumber(title + '\n' + text) && engTokens(text).length >= 30)
    return { ...common, kind: 'ai', zh: 'AI 创作 · ' + newsDay(published) };
  return null;
}
function sourceNotice(a) {
  if(webReading(a))return esc(a.section)+' · '+esc(a.grade)+'参考 · '+external(a.url,webHost(a)+' 原文');
  if (byAI(a)) return 'AI 生成的英语练习 · ' + localDay(a.published);
  if (fromPress(a)) return localDay(a.published) + ' 发布 · ' + external(a.url, publishers[a.publisher].name);
  return (
    (a.radio ? a.radio.date + ' 原声选段' : a.live ? '在线节选' : '已保存的节选') +
    ' · ' +
    external(articleURL(a), sourceTitle(a))
  );
}
function articleFooter(a) {
  if(webReading(a)){
    const host=webHost(a);
    const note=a.section==='AI 导读'?'英文导读由 AI 根据检索结果撰写，可能有误。请对照来源阅读。':
      a.section==='检索摘要'?'本段为搜索服务返回的摘要，原文以来源页面为准。':
      host.endsWith('.wikipedia.org')?'选自 Wikipedia，文字由该页贡献者按 '+external('https://creativecommons.org/licenses/by-sa/4.0/','CC BY-SA 4.0')+' 授权，已节选并整理断句。':
      host==='en.wikinews.org'?'选自 Wikinews，作者、署名和许可见原文页，已整理断句。':'仅展示来源提供的部分内容，版权及署名见原文。';
    return esc(a.section)+' · '+external(a.url,host+' 原文')+'。'+note+'<br>'+ (a.graded?'AI 估计':'本机估计')+' · '+esc(a.grade)+'，'+esc(a.reason);
  }
  if (byAI(a)) return '由你选择的 AI 服务根据新词创作，内容可能有误。本文用于语言练习。';
  if (fromPress(a))
    return (
      '新闻节选 · ' +
      external(a.url, sourceTitle(a) + ' 原文') +
      ' · ' +
      localDay(a.published) +
      ' 发布。内容来自该站的公开订阅，版权归原作者或发布者所有。'
    );
  return `节选自 ${external(articleURL(a), a.title)}，由 ${sourceTitle(a)} 贡献者撰写。文本按 ${external('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0')} 共享，已节选导语、整理断句与标注，个别拼写已修正。`;
}
function newsUnescape(s) {
  const names = {
    amp: '&',
    quot: '"',
    apos: "'",
    lt: '<',
    gt: '>',
    nbsp: ' ',
    ndash: '–',
    mdash: '—',
    hellip: '…',
    lsquo: '‘',
    rsquo: '’',
    ldquo: '“',
    rdquo: '”',
    shy: '',
    copy: '©',
    thinsp: ' ',
  };
  return s.replace(/&(#(?:x[0-9a-f]{1,6}|\d{1,7})|[a-zA-Z]+);/gi, (m, key) => {
    if (key[0] !== '#') return Object.hasOwn(names, key) ? names[key] : m;
    const n = key[1].toLowerCase() === 'x' ? parseInt(key.slice(2), 16) : Number(key.slice(1));
    return n >= 32 && n <= 0x10ffff ? String.fromCodePoint(n) : ' ';
  });
}
// The XML document stays inert. No HTML from CDATA is attached to the page,
// even in a detached browser frame. Remove embeds before extracting text.
function rssText(s) {
  return newsUnescape(s.slice(0, 93000))
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|figure|nav|aside|iframe|svg|form|table|video)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<\/?(?:p|li|div|br|h[1-6])\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/[\u200b-\u200f\uFEFF]/g, '')
    .trim();
}
function rssLead(html) {
  const lines = rssText(html)
    .split(/\n+/)
    .map((s) =>
      s
        .trim()
        .replace(/(?:Continue reading…|Read more…|The post .+? appeared first .+?)$/i, '')
        .trim(),
    );
  const out = [];
  for (const s of lines) {
    if (
      s.length < 44 ||
      s.length > 1450 ||
      !/[a-z]/.test(s) ||
      !/[.?!]["”’)]?$/.test(s) ||
      /(?:https?:|@\w+\.|sign up (?:for|to)|subscribe|get our|download (our|this)|^by |^image credit|^photo:|©|^illustration|^related:|^follow (our|the latest)|\[\.\.\.\]|newsletter|cookie policy|read more at)/i.test(
        s,
      )
    )
      continue;
    const sentences = sentenceChunks(s).filter((t) => t.length <= 675);
    const paragraph = [];
    for (const t of sentences) {
      if (engTokens(out.join(' ') + ' ' + paragraph.join(' ') + ' ' + t).length > 178) break;
      if (!out.some((q) => q.includes(t))) paragraph.push(t);
    }
    if (paragraph.length) out.push(paragraph.join(' '));
    if (out.length >= 4 || engTokens(out.join(' ')).length >= 122) break;
  }
  return out.join('\n');
}
function parsePress(source, raw, now = Date.now()) {
  if (
    !Object.hasOwn(publishers, source) ||
    typeof raw !== 'string' ||
    raw.length > 1550000 ||
    /<!DOCTYPE|<!ENTITY/i.test(raw)
  )
    return [];
  const doc = new DOMParser().parseFromString(raw, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) return [];
  const list = [];
  for (const item of Array.from(doc.getElementsByTagName('item')).slice(0, 65)) {
    const field = (tag) =>
      Array.from(item.children)
        .find((el) => el.tagName === tag)
        ?.textContent.trim() || '';
    const url = publicationLink(source, field('link')),
      published = Date.parse(field('pubDate') || field('dc:date'));
    if (!url || !Number.isFinite(published) || published > now + 600000 || newsAge(published, now) > 6) continue;
    const title = rssText(field('title'))
      .replace(/\s+/g, ' ')
      .replace(/\s+\|\s+(?:The Guardian|DW|FRANCE 24)$/i, '')
      .trim();
    if (
      !plainReadingText(title, 168) ||
      /\blive(?: updates)?\b|(?:^|\s)podcast\b|\b(?:obituary|rape|massacre|sexual|gore|assault|slaughter|porn\w*|suicide|murder|stabbing)\b/i.test(
        title,
      )
    )
      continue;
    let body = field('content:encoded');
    if (source === 'nasa' && body) {
      // WordPress image alt text, accreditation notices and gallery headers
      // are not the body of the article.
      if (/^APOD:|invites media/i.test(title)) continue;
      const prose = Array.from(body.matchAll(/<p\b[^>]*wp-block-paragraph[^>]*>([\s\S]*?)<\/p>/gi), (m) => m[1]);
      body = prose.filter((s) => !/^Editor[’']s Note/i.test(rssText(s))).join('\n');
    }
    const desc = rssLead(field('description')),
      full = rssLead(body);
    const text = full.length > desc.length ? full : desc;
    if (/\b(?:rape|sexual assault|child abuse|massacre|suicide|beheading)\b/i.test(text) || engTokens(text).length < 34)
      continue;
    const id = 'news-' + hashNumber(url);
    const row = specialReading(id, { kind: 'news', id, title, published, url, publisher: source, text });
    if (row && !list.some((v) => v.id === row.id)) list.push(row);
    if (list.length >= 14) break;
  }
  return list;
}

let bulletin = null;
function currentBulletin() {
  const date = localDay();
  if (bulletin?.date === date) return bulletin;
  const prior = bulletin;
  prior?.controller?.abort();
  const b = (bulletin = {
    date,
    items: [],
    stamp: 0,
    busy: false,
    failed: false,
    updatedAt: 0,
    recent: {},
    ranked: new Map(),
  });
  try {
    const saved = JSON.parse(localStorage.getItem(newsKey));
    if (saved?.recent)
      for (const [k, t] of Object.entries(saved.recent).slice(-80))
        if (/^news-\d{1,12}$/.test(k) && Number.isSafeInteger(t) && newsAge(t) >= 0 && newsAge(t) <= 6) b.recent[k] = t;
    if (saved?.date === date && saved.stamp <= Date.now() && Array.isArray(saved.items)) {
      b.items = saved.items
        .slice(0, 32)
        .map((a) => specialReading(a?.id, a))
        .filter((a) => a && fromPress(a) && newsAge(a.published) <= 6 && a.published < Date.now() + 600000);
      if (b.items.length) b.stamp = saved.stamp;
    }
  } catch {}
  return b;
}
function storeNews(b) {
  try {
    localStorage.setItem(newsKey, JSON.stringify({ date: b.date, stamp: b.stamp, items: b.items, recent: b.recent }));
  } catch {}
}
function newsEnabled() {
  return prefs().newsDaily && (prefs().articles || currentBulletin().manual);
}
function rankedNews(r, b = currentBulletin()) {
  const key = r.key + '|' + r.target;
  if (b.ranked.has(key)) return b.ranked.get(key);
  const words = new Set(book().words);
  const ranked = b.items
    .map((row) => {
      const { difficulty, len, terms } = assessArticle(row);
      const hit = terms.filter((k) => k.length >= 4 && words.has(k) && !easyReadingWords.has(k)).length;
      const previous = b.recent[row.id];
      const score =
        Math.abs(difficulty - r.target) * 0.83 +
        newsAge(row.published) * 19 +
        Math.max(0, 86 - len) * 0.21 +
        Math.max(0, len - 136) * 0.05 +
        (previous && localDay(previous) !== b.date ? 155 : 0) +
        (st.reads[row.id] && !readToday(row.id) ? 180 : 0) -
        Math.min(hit, 7) * 1.1 +
        (hashNumber(b.date + row.id) % 40) / 10;
      return { a: { ...row, level: difficulty }, score };
    })
    .sort((x, y) => x.score - y.score || y.a.published - x.a.published);
  const list = [];
  while (ranked.length) {
    const pick = ranked.findIndex(
      ({ a, score }) => score < ranked[0].score + 17 && !list.slice(-2).some((x) => x.publisher === a.publisher),
    );
    list.push(ranked.splice(Math.max(0, pick), 1)[0].a);
  }
  if (b.ranked.size > 22) b.ranked.clear();
  b.ranked.set(key, list);
  return list;
}
// Match the headline before the description. Source logos would be misleading
// here: every illustration comes from the app's own topic library.
const newsArtwork = [
  [
    /\b(?:hubble|astronauts?|space(?:craft|ships?)?|galax\w+|nebula\w*|lunar|solar system|planets?|mars|moon|stars?|asteroids?|telescopes?|orbit\w*|astronom\w+|universe|rocket\w*|exoplanets?)\b/i,
    20,
  ],
  [
    /\b(?:artificial intelligence|comput\w+|software|robot\w*|chips?|ai|algorithms?|programming|chatbot\w*|machine learning|internet|cyber\w*)\b/i,
    27,
  ],
  [/\b(?:climate|carbon|renewable|solar|energy|power grid|emissions?|electricity|wind farms?)\b/i, 41],
  [/\b(?:arctic|antarct\w*|glaciers?|iceberg\w*|polar|greenland)\b/i, 42],
  [
    /\b(?:hurricanes?|storms?|cyclones?|volcano\w*|earthquake\w*|flood\w*|weather|drought|wildfires?|heatwave\w*|rain\w*|typhoons?)\b/i,
    26,
  ],
  [/\b(?:coral\w*|reefs?)\b/i, 32],
  [/\b(?:whales?|dolphins?)\b/i, 31],
  [/\b(?:oceans?|marine|wild fish|fisher\w*|seas?|coast\w*|islands?|lakes?|rivers?|water|beach\w*)\b/i, 30],
  [/\b(?:forests?|parks?|trees?|plants?|biodiversity|jungles?)\b/i, 33],
  [/\b(?:birds?|lions?|dogs?|cats?|tigers?|mammals?|wildlife|animals?|wolves|bears?|fox\w*|species|elephants?)\b/i, 19],
  [/\b(?:insects?|butterfl\w*|bees?|ants?)\b/i, 34],
  [/\b(?:airlines?|aircraft|airports?|planes?|flights?|aviation|helicopters?)\b/i, 35],
  [/\b(?:trains?|cars?|buses|traffic|transport\w*|travel\w*|rail\w*|touris\w*)\b/i, 21],
  [
    /\b(?:football|athlet\w*|olympi\w*|champion\w*|match|sport\w*|soccer|tennis|basketball|world cup|world series)\b/i,
    39,
  ],
  [/\b(?:books?|schools?|educat\w*|literature|reading|novels?|teachers?|universit\w*|students?)\b/i, 37],
  [/\b(?:artists?|art|music\w*|films?|cinema|actors?|museums?|culture|paint\w*)\b/i, 38],
  [/\b(?:food|fruit\w*|vegetables?|nutrition|cooking|kitchen|coffee|diet\w*|meal\w*)\b/i, 24],
  [/\b(?:cit(?:y|ies)|urban|housing|buildings?|towns?)\b/i, 36],
  [/\b(?:markets?|business\w*|trade|inflation|companies|company|bank\w*|stocks?|econom\w*|jobs?)\b/i, 25],
];
function newsPicture(a) {
  for (const text of [a.title, a.text.slice(0, 210)]) {
    const found = newsArtwork.find(([token]) => token.test(text));
    if (found) return found[1];
  }
  return publishers[a.publisher]?.art ?? 37;
}
function dailyReading(r) {
  if (!newsEnabled()) return r;
  const b = currentBulletin(),
    articles = rankedNews(r, b).filter(a=>!r.batch?.shown.includes(a.id) && !r.batch?.previous.includes(a.id));
  if (!articles.length) return r;
  const items = r.items.slice();
  const n = r.newsCount ?? prefs().newsCount ?? 1;
  let placed = 0,
    changed = false;
  for (let i = 0; i < items.length && placed < n && placed < articles.length; i++) {
    if (items[i].radio) continue;
    const a = articles[placed++];
    items[i] = a;
    if (!r.preview && (!b.recent[a.id] || localDay(b.recent[a.id]) !== b.date)) {
      b.recent[a.id] = Date.now();
      changed = true;
    }
  }
  if (changed) storeNews(b);
  return { ...r, base: r, items, status: b.busy ? '更新中' : '今日已更新' };
}
function clearNews() {
  bulletin?.controller?.abort();
  bulletin = null;
}
function paintNews() {
  if (view === 'home') updateReadStrip();
  if (currentPop()?.type === 'newsList') paintPop();
}
async function refreshNews(manual = false) {
  const b = currentBulletin(),
    now = Date.now();
  if (!prefs().newsDaily || (!manual && !prefs().articles) || !navigator.onLine || b.busy) return;
  if (!manual && ((b.stamp && now - b.stamp < 4 * 3600000) || now - b.updatedAt < 10 * 60000)) return;
  b.manual = manual || b.manual;
  const controller = (b.controller = new AbortController());
  b.updatedAt = now;
  b.busy = true;
  paintNews();
  const fetchOne = async (source) => {
    const raw = desk
      ? await hostRequest('news', { source }, controller.signal)
      : await directText(publishers[source].feed, {}, controller.signal, 1550000, 9000);
    return parsePress(source, raw);
  };
  // Do not wait for a very slow publisher when other feeds have already supplied
  // a usable selection. All candidate text is reduced to plain, dated excerpts.
  let found = [];
  const run = async (list) => {
    await Promise.all(
      list.map(async (key) => {
        try {
          const rows = await fetchOne(key);
          found.push(...rows.slice(0, 7));
        } catch {}
      }),
    );
  };
  let deadline = setTimeout(() => {
    if (found.length) controller.abort();
  }, 6500);
  await run(desk ? ['guardian', 'france24', 'science', 'mit', 'nasa'] : ['dw', 'nyt', 'nasa']);
  if (desk && !found.length && !controller.signal.aborted && b === bulletin) await run(['dw', 'nyt']);
  clearTimeout(deadline);
  if (b !== bulletin || b.date !== localDay()) return;
  b.busy = false;
  b.failed = !found.length;
  if (found.length) {
    readingIndex();
    const hit = new Set();
    b.items = found
      .sort((a, z) => z.published - a.published)
      .filter((a) => {
        const key = a.title.toLowerCase();
        if (hit.has(key) || hit.has(a.id)) return false;
        hit.add(key);
        hit.add(a.id);
        return true;
      })
      .slice(0, 32);
    b.stamp = Date.now();
    b.ranked.clear();
    storeNews(b);
  }
  paintNews();
  if (manual)
    toast(
      b.failed
        ? b.items.length
          ? '暂时无法更新新闻，保留上次结果。'
          : '暂时没有可用的近期新闻，仍可阅读其他选文。'
        : '已获取 ' + b.items.length + ' 则近期新闻。',
    );
}
function newsPanel() {
  const b = currentBulletin(),
    r = ensureRecommendations();
  const list = rankedNews(r, b);
  const msg = !navigator.onLine
    ? '网络未连接'
    : b.busy
      ? '正在核对新闻源…'
      : b.failed
        ? '更新失败，稍后可重试'
        : b.stamp
          ? '今天 ' + timeTxt(b.stamp) + ' 更新'
          : '暂未获取新闻';
  return `<div class="newsPanel"><div class="apart"><span class="hint">${msg}</span>${btn('newsUpdate', '', I('RefreshCw', 15) + '刷新新闻', 'textlink', '重新获取新闻', b.busy ? 'disabled' : '')}</div>
  <p class="newsHint">近七天的英文报道，优先推荐与当前词书难度相近的新内容。日期按本地时间显示。</p>
  ${
    !list.length
      ? '<p class="newsEmpty">' +
        (b.busy ? '正在挑选适合你的英文报道…' : '暂时没有符合条件的新闻。可刷新重试，或回到每日阅读。') +
        '</p>'
      : list
          .slice(0, 20)
          .map((a) =>
            btn(
              'openArticle',
              a.id,
              `<span class="bulletinMeta"><span>${esc(sourceTitle(a))}</span> · ${localDay(a.published)} · ${readingWordsCount(a)} 词 <em>${readToday(a.id) ? '已读' : labelLevel(a, r)}</em></span><b lang="en">${esc(a.title)}</b><span class="bulletinPreview" lang="en">${esc(a.text.split('\n')[0])}</span>`,
              'bulletinRow',
            ),
          )
          .join('')
  }</div>`;
}
