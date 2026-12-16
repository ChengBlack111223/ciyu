// On-demand reading. A click or an explicit Enter in the network dialog
// starts a search. Plain text stays in the dialog until a story is opened.
// Only canonical Wikimedia page IDs can be used for attribution or refresh.
function validDiscovery(id, value) {
  if (/^(news|ai|web)-/.test(id)) return specialReading(id,value);
  if (!/^((?:simple|en)-[1-9]\d{0,11})$/.test(id) || !value || value.id !== id) return null;
  const { rev, title, zh, text } = value;
  if (
    !Number.isSafeInteger(rev) ||
    rev <= 0 ||
    typeof title !== 'string' ||
    !title.trim() ||
    title.length > 150 ||
    typeof zh !== 'string' ||
    zh.length > 160 ||
    typeof text !== 'string' ||
    text.length > 4100 ||
    /[{}<>]/.test(text) ||
    engTokens(text).length < 43
  )
    return null;
  if (world.articles.some((x) => x.id === id)) return null;
  return { id, rev, title, zh, theme: -1, text };
}
function keepDiscovery(a) {
  if (!a || a.theme !== -1) return;
  const snapshot = validDiscovery(a.id, a);
  if (!snapshot) return;
  st.webArticles[a.id] = snapshot;
  indexArticle(snapshot);
}
function forgetUnusedReading(id) {
  if (!st.webArticles[id] || st.readingPins[id] || st.reads[id] || Object.values(st.exPins).some(p=>p.id===id) || Object.values(st.clips).some((c) => c.id === id))
    return;
  delete st.webArticles[id];
}
function discoverPanel(o) {
  return `<div class="discovery">
 <div class="librarySearch netSearch">${findField('webKeyword', '英文或中文主题', o.query)}${btn('discoverSubmit', '', I('Globe2', 16) + '联网搜索', 'primary compact')}</div>
 <p class="netHint">搜索时会将关键词发给维基百科。结果按「${esc(book().title)}」估算难度，收藏、标记已读或摘词后保留节选。</p>
 <div id="webHits" aria-live="polite">${discoveryResults(o)}</div></div>`;
}
function discoveryResults(o) {
  if (o.busy) return `<div class="netBusy">${I('RefreshCw', 17)} 正在查找「${esc(o.query)}」的英语文章…</div>`;
  if (!o.done)
    return `<div class="netIntro">${art(37)}<div><b>今天想读什么？</b><p>可以试试一座城市、一项发明，或你喜欢的运动。</p>
 <div class="netTopics">${['极光', 'Coffee', '京都', 'Jazz', '宇宙望远镜', 'Surfing'].map((x) => btn('discoverFill', x, esc(x), 'link')).join('')}</div></div></div>`;
  const caption = o.english && o.english.toLowerCase() !== o.query.toLowerCase() ? esc(o.english) + ' · ' : '';
  if (!o.results?.length) {
    return `<div class="emptyLibrary">${art(16)}<b>${o.error ? '这次没能连上文章源' : '没有合适的英语节选'}</b>
     <p>${o.error ? '可以重试，也可以从文章库挑选已收录的文章。' : '可以改用更具体的英文主题，或试试一两个关键词。'}</p>${btn('discoverSubmit', '', '重新搜索', 'subtle compact')}</div>`;
  }
  return `<div class="discoveryTotal">${caption}${o.results.length} 篇节选${o.error ? ' · 部分来源暂时不可用' : ''}</div><div class="libraryItems">${o.results.map((r) => discoveryChoice(r)).join('')}</div>`;
}
function discoveryChoice({ a, facts }) {
  const r = ensureRecommendations();
  const snippet = sentenceChunks(a.text)[0] || '';
  return `<div class="bookArticle netStory">${btn(
    'discoverRead',
    a.id,
    `<span><small>${simpleWiki(a) ? '简明英语' : '标准英语'} · ${facts.len} 词 · ${labelLevel({ level: facts.difficulty }, r)}${st.reads[a.id] ? ' · 已读' : ''}</small>
   <b lang="en">${esc(a.title)}${a.zh && a.zh !== '在线选读' ? ' <em>' + esc(a.zh) + '</em>' : ''}</b><span lang="en">${esc(snippet)}</span></span>`,
    'libraryRead',
  )}${pinArticle(a, true)}</div>`;
}
function discoveryInDialog() {
  const o = currentPop();
  return o?.type === 'discovery' ? o : null;
}
function endDiscovery(o) {
  if (o?.type !== 'discovery') return;
  o?.request?.abort();
  if (o) {
    o.request = null;
    o.busy = false;
  }
}
function updateDiscovery(o) {
  const el = $('#webHits');
  if (el && o === currentPop()) el.innerHTML = discoveryResults(o);
}
function discoveryEdited(v) {
  const o = discoveryInDialog();
  if (!o) return;
  endDiscovery(o);
  Object.assign(o, { query: v, done: false, results: [], error: false, english: '' });
  updateDiscovery(o);
}
function onlineTopic(raw) {
  return raw.trim().replace(/\s+/g, ' ').slice(0, 100);
}
async function chineseSubject(q, signal) {
  const topic = world.articles.find((a) => a.zh === q && simpleWiki(a)) || world.articles.find((a) => a.zh === q);
  if (topic) return topic.title;
  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrnamespace: '0',
    gsrsearch: q,
    gsrlimit: '4',
    prop: 'langlinks',
    lllang: 'en',
    formatversion: '2',
    format: 'json',
    origin: '*',
  });
  const info = await getJSON('https://zh.wikipedia.org/w/api.php?' + params, signal);
  if (info?.error) throw Error('Search unavailable');
  const matches = (info.query?.pages || [])
    .filter((x) => x.ns === 0 && Number.isSafeInteger(x.index))
    .sort((a, b) => Number(b.title === q) - Number(a.title === q) || a.index - b.index);
  for (const x of matches) {
    const en = x.langlinks?.find((entry) => entry.lang === 'en')?.title;
    if (typeof en === 'string' && en.length <= 150 && /[A-Za-z]/.test(en)) return en;
  }
  return '';
}
async function lookupSubjects(lang, q, signal) {
  const url = wikiEndpoint(lang, {
    generator: 'search',
    gsrsearch: q,
    gsrnamespace: '0',
    gsrlimit: '7',
    gsrprop: '',
    prop: 'info|extracts|langlinks',
    lllang: 'zh',
  });
  const data = await getJSON(url, signal),
    found = [];
  if (data?.error) throw Error('Unavailable article index');
  for (const row of (data.query?.pages || []).slice(0, 7)) {
    if (
      !Number.isSafeInteger(row.index) ||
      row.index < 1 ||
      row.index > 50 ||
      !(row.pageid > 0) ||
      row.pageid > 999999999999
    )
      continue;
    const id = lang + '-' + row.pageid,
      known = articleLookup.get(id);
    const translated = row.langlinks?.find((info) => info.lang === 'zh')?.title;
    const zh =
      known?.zh || (typeof translated === 'string' && translated.trim() ? translated.slice(0, 150) : '在线选读');
    const page = readPage(row, lang, known?.theme ?? -1, zh);
    if (!page) continue;
    const a = known?.rev > page.rev ? known : { ...page, live: true };
    const facts = assessArticle(a);
    found.push({ a, facts, rank: normalTitle(a.title) === normalTitle(q) ? 0 : row.index });
  }
  return found;
}
async function runDiscovery() {
  const o = discoveryInDialog();
  if (!o) return;
  const q = onlineTopic($('#webKeyword').value);
  $('#webKeyword').value = q;
  if (!/[\p{L}\p{N}]/u.test(q)) {
    $('#webKeyword').focus();
    toast('输入一个想读的主题。');
    return;
  }
  if (o.busy && o.query === q) return;
  endDiscovery(o);
  const request = new AbortController(),
    signal = request.signal;
  Object.assign(o, { query: q, request, busy: true, done: false, error: false, results: [], english: '' });
  updateDiscovery(o);
  try {
    const name = /[\p{Script=Han}]/u.test(q) ? await chineseSubject(q, signal) : q;
    if (signal.aborted) return;
    o.english = name;
    if (!name) return;
    const r = ensureRecommendations(),
      pool = new Map();
    const score = (x) => x.rank * 7 + Math.min(19, Math.abs(x.facts.difficulty - r.target)) * 0.58;
    await Promise.all(
      ['simple', 'en'].map(async (lang) => {
        try {
          const items = await lookupSubjects(lang, name, signal);
          if (signal.aborted) return;
          for (const hit of items) pool.set(hit.a.id, hit);
          o.results = Array.from(pool.values()).sort((a, b) => score(a) - score(b) || a.a.id.localeCompare(b.a.id));
          // Both editions are ordered together so a result never moves under a click.
        } catch {
          if (!signal.aborted) o.error = true;
        }
      }),
    );
  } catch {
    if (!signal.aborted) o.error = true;
  } finally {
    if (o.request === request && !signal.aborted) {
      Object.assign(o, { busy: false, done: true, request: null });
      updateDiscovery(o);
    }
  }
}
function discoveryArticle(id) {
  if(currentPop()?.type==='seek')return currentPop().found?.find(x=>x.id===id);
  return discoveryInDialog()?.results?.find((hit) => hit.a.id === id)?.a;
}
function discoveryAction(a, v) {
  if (a === 'discoverOpen') {
    const q = onlineTopic($('#readingSearch')?.value || '');
    pop('discovery', '', { query: q });
    if (q) runDiscovery();
    return;
  }
  if (a === 'discoverBack' && reader?.results) {
    const { scroll, ...opts } = reader.results;
    if(opts.smart)pop('seek','',opts);
    else pop('discovery', '', opts);
    $('#inside').scrollTop = scroll || 0;
    return;
  }
  const o = discoveryInDialog();
  if (!o) return;
  if (a === 'discoverFill') {
    $('#webKeyword').value = v;
    discoveryEdited(v);
    $('#webKeyword').focus();
    return;
  }
  if (a === 'discoverSubmit') return runDiscovery();
  if (a !== 'discoverRead') return;
  const item = discoveryArticle(v);
  if (!item) return;
  // Associate two language versions only if the identified subjects match.
  const other = o.results.find(
    ({ a }) =>
      simpleWiki(a) !== simpleWiki(item) &&
      normalTitle(a.title) === normalTitle(item.title) &&
      (a.zh === item.zh || [a.zh, item.zh].includes('在线选读')),
  )?.a;
  const results = {
    query: o.query,
    english: o.english,
    done: true,
    results: o.results,
    error: o.error,
    scroll: $('#inside').scrollTop,
  };
  if (!articleLookup.has(item.id)) indexArticle(item);
  if (other && !articleLookup.has(other.id)) indexArticle(other);
  openArticle(v, item, null, results, other);
}
