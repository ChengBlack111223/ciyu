// The library search runs locally. Network lookup is a separate explicit action.
function openReadingCenter(section) {
  readingIndex();
  const radioOnly = section === 'radio';
  pop('readingCenter', '', {
    section: radioOnly ? 'browse' : section,
    q: '',
    topic: -1,
    level: radioOnly ? 'voa' : 'all',
    page: 0,
    step: prefs().readingStep,
    focusTopic: prefs().readingTopic,
    radio: prefs().radioDaily,
    amount: prefs().readingAmount,
    newsCount: prefs().newsCount,
  });
}
function pinArticle(a, compact = false) {
  const pinned = !!st.readingPins[a.id];
  return btn(
    'readingPin',
    a.id,
    I(pinned ? 'BookmarkCheck' : 'Bookmark', 16) + (compact ? '' : pinned ? '已收藏' : '稍后读'),
    'textlink articlePin' + (pinned ? ' pinned' : ''),
    pinned ? '取消收藏' : '加入稍后读',
    'aria-pressed="' + pinned + '" aria-label="' + (pinned ? '取消收藏' : '加入稍后读') + '"',
  );
}
function readingCenterPage(o) {
  const count = Object.keys(st.readingPins).length;
  const nav = tabs('libraryTab', o.section, [
    ['browse', '选读文章'],
    ['saved', '稍后读' + (count ? ' ' + count : '')],
    ['history', '已读'],
    ['prefs', '推荐偏好'],
  ]);
  let content = '';
  if (o.section === 'history') content = historyPanel();
  else if (o.section === 'prefs') content = readingOptions(o);
  else if (o.section === 'saved') {
    const list = Object.keys(st.readingPins)
      .map((id) => articleLookup.get(id))
      .filter(Boolean)
      .sort((a, b) => st.readingPins[b.id] - st.readingPins[a.id]);
    content = list.length
      ? `<div class="libraryItems">${list.map((a) => libraryItem(a, ensureRecommendations())).join('')}</div>`
      : `<div class="emptyLibrary">${art(16)}<b>还没有收藏的文章</b><p>在文章旁点书签，方便下次接着读。</p>${btn('libraryTab', 'browse', '去选一篇', 'subtle compact')}</div>`;
  } else
    content = `<div class="librarySearch netSearch">${findField('readingSearch', '标题、主题或正文单词', o.q)}${btn('seekOpen','',''+I('Sparkles',15)+'AI 搜文','primary compact','按主题搜索英文文章与难度')+btn('discoverOpen', '', I('Globe2', 16) + '联网找文', 'subtle compact', '按关键词搜索英语维基百科')}</div>
 <div class="libraryFilters">
 <select id="readingTheme" aria-label="主题筛选">${['所有主题', ...world.topics].map((t, i) => `<option value="${i - 1}" ${i - 1 === o.topic ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
 <select id="readingGrade" aria-label="难度筛选">${[
   ['all', '所有难度'],
   ['near', '贴近当前词书'],
   ['simple', '简明英语'],
   ['en', '标准英语'],
   ['voa', 'VOA 原声精听'],
 ]
   .map(([id, t]) => `<option value="${id}" ${id === o.level ? 'selected' : ''}>${t}</option>`)
   .join('')}</select>
 </div>
 <div id="libraryBody">${libraryBody(o)}</div>`;
  return `<div class="libraryShell">${nav}${content}</div>`;
}
function libraryItem(a, r) {
  const { len, difficulty } = readingFactors.get(a.id);
  const seen = st.reads[a.id] ? ' · 已读' : '';
  return `<div class="bookArticle">${btn(
    'openArticle',
    a.id,
    art(readingPicture(a)) +
      `<span><small>${esc(topicLabel(a))} · ${len} 词 · ${a.radio ? airTime(a.radio.duration) : simpleWiki(a) ? '简明' : '标准'}${seen}</small>
 <b lang="en">${esc(a.title)}</b><span>${esc(a.zh)} · ${labelLevel({ level: difficulty }, r)}</span></span>`,
    'libraryRead',
  )}${pinArticle(a, true)}</div>`;
}
function libraryBody(o) {
  const r = ensureRecommendations(),
    q = normalize(o.q || ''),
    per = 10;
  const arr = catalogArticles().filter((a) => {
    if (o.topic >= 0 && a.theme !== o.topic) return false;
    if (o.level === 'near' && Math.abs(readingFactors.get(a.id).difficulty - r.target) > 9) return false;
    if (o.level !== 'all' && o.level !== 'near' && !a.id.startsWith(o.level + '-')) return false;
    return !q || a.title.toLowerCase().includes(q) || a.zh.includes(q) || a.text.toLowerCase().includes(q);
  });
  const weight = (a) => {
    const { difficulty } = readingFactors.get(a.id);
    const text = normalTitle(a.title);
    const search = !q
      ? 0
      : text === q || a.zh === q
        ? -500
        : text.startsWith(q) || a.zh.includes(q)
          ? -250
          : text.includes(q)
            ? -120
            : 0;
    return search + Math.abs(difficulty - r.target) + (st.reads[a.id] ? 16 : 0);
  };
  arr.sort((a, b) => weight(a) - weight(b) || normalTitle(a.title).localeCompare(normalTitle(b.title), 'en'));
  const pages = Math.max(1, Math.ceil(arr.length / per));
  o.page = clamp(o.page, 0, pages - 1);
  const page = o.page;
  const pager = `<div class="apart libraryPager"><span>${arr.length} 篇 · 第 ${page + 1} / ${pages} 页</span><div class="row">${btn('libraryPage', page - 1, I('ChevronLeft', 16) + '上一页', 'textlink', '上一页', page === 0 ? 'disabled' : '')}${btn('libraryPage', page + 1, '下一页' + I('ChevronRight', 16), 'textlink', '下一页', page + 1 >= pages ? 'disabled' : '')}</div></div>`;
  if (!arr.length)
    return `<div class="emptyLibrary">${art(16)}<b>没有找到匹配的文章</b><p>可以试试更短的搜索词，或者清除筛选条件。</p>${btn('libraryClear', '', '清除筛选', 'subtle compact')}</div>`;
  return (
    pager +
    `<div class="libraryItems">${arr
      .slice(page * per, page * per + per)
      .map((a) => libraryItem(a, r))
      .join('')}</div>` +
    (arr.length > 5 ? pager : '')
  );
}
function readingOptions(o) {
  const maxNews = o.amount - (o.radio && o.amount >= 2 ? 1 : 0);
  const quotaHint = !prefs().articles
    ? '自动联网已关闭。可在首页手动更新。'
    : o.newsCount <= maxNews
      ? '优先匹配最近一周的新闻，数量不足时用百科文章补齐。'
      : '当前组合最多放 ' +
        maxNews +
        ' 篇新闻。' +
        (o.amount === 3
          ? '关闭精听可放 3 篇。'
          : o.amount === 1 || !o.radio
            ? '想多读新闻，可增加总篇数。'
            : o.newsCount === 3
              ? '想读 3 篇，可增加总篇数并关闭精听。'
              : '可增加总篇数或关闭精听。');
  const choice = dailyReading({
    preview: true,
    newsCount: o.newsCount,
    key: 'preview' + o.amount + o.step + o.focusTopic + o.radio,
    ...chooseArticles(book(), localDay(), offeredTopics(), {
      step: o.step,
      topic: o.focusTopic,
      radio: o.radio,
      amount: o.amount,
    }),
  });
  return `<div class="readingPrefs">
 <div class="prefHeading"><b>每天推荐几篇？</b><small>随时可在文章库加读</small></div>
 ${tabs('readingAmount', o.amount, [
   [1, '1 篇'],
   [2, '2 篇'],
   [3, '3 篇'],
 ])}
 <div class="prefHeading"><b>阅读难度</b><small>跟随「${esc(book().title)}」</small></div>
 ${tabs('readingStep', o.step, [
   [-8, '轻松一点'],
   [0, '自动匹配'],
   [8, '挑战一下'],
 ])}
 <p class="hint">换词书后难度也会更新。系统会参考句长、生词比例和篇幅来挑选文章。</p>
 ${o.amount === 1 ? '<p class="airPreference hint">每天一篇时优先推荐近期新闻，关闭时事推荐或新闻不可用时选英文百科。原声精听仍可在首页点开。</p>' : `<div class="settingline airPreference"><div><b>每天搭配一篇原声精听</b><p class="hint">从 VOA 往期节目中选一段，附原声、双语字幕和听后练习。</p></div>${btn('readingRadio', '', '<i></i>', 'toggle' + (o.radio ? ' checked' : ''), '每日原声精听', 'role="switch" aria-checked="' + !!o.radio + '"')}</div>`}
 ${
   prefs().newsDaily
     ? `<div class="prefHeading"><b>优先推荐几篇新闻？</b><small>包含在每日总篇数内</small></div>
 ${tabs('readingNews', o.newsCount, [
   [1, '1 篇'],
   [2, '2 篇'],
   [3, '3 篇'],
 ])}
 <p class="hint">${quotaHint}</p>`
     : '<p class="hint">时事新闻已关闭，可在「设置」中开启。</p>'
 }
 <div class="prefHeading"><b>百科优先主题</b><small>有百科文章时优先推荐</small></div>
 <div class="favoriteTopics">${['不限主题', ...world.topics].map((t, i) => btn('topicBoost', i - 1, (i > 0 ? art(17 + i) : I('Shuffle', 20)) + esc(t), o.focusTopic === i - 1 ? 'selected' : '', '', 'aria-pressed="' + (o.focusTopic === i - 1) + '"')).join('')}</div>
 <div class="sampleHeading">按当前设置预览</div>
 <div class="articlePreview feedCount${o.amount}">${choice.items.map((a) => `<span>${art(readingPicture(a))}<b>${esc(a.zh)}</b><small>${labelLevel(a, choice)}</small></span>`).join('')}</div>
 ${btn('readingApply', '', I('Check', 16) + '应用到每日阅读', 'primary fill')}</div>`;
}
function libraryAction(a, v, el) {
  if (a === 'readingCenter') {
    openReadingCenter(v);
    return;
  }
  if (a === 'readingPin') {
    const article = discoveryArticle(v) || (reader?.a.id === v ? reader.a : articleLookup.get(v));
    if (!article) return;
    const removing = !!st.readingPins[v];
    if (removing) {
      delete st.readingPins[v];
      forgetUnusedReading(v);
    } else {
      keepDiscovery(article);
      st.readingPins[v] = Date.now();
    }
    save();
    if (currentPop()?.section === 'saved') {
      const h = $('#inside').scrollTop;
      paintPop();
      $('#inside').scrollTop = h;
    } else {
      el.outerHTML = pinArticle(article, !!dialog.open);
      const tab = $('#pop [data-act=libraryTab][data-v=saved]');
      if (tab) {
        const n = Object.keys(st.readingPins).length;
        tab.textContent = '稍后读' + (n ? ' ' + n : '');
      }
    }
    toast(removing ? '已取消收藏。' : '已收藏，可以在文章库的「稍后读」找到。');
    return;
  }
  const o = currentPop();
  if (o?.type !== 'readingCenter') return;
  if (a === 'libraryTab') {
    o.section = v;
    paintPop();
    $('#inside').scrollTop = 0;
    return;
  }
  if (a === 'libraryPage') {
    o.page = Number(v);
    $('#libraryBody').innerHTML = libraryBody(o);
    $('#inside').scrollTop = 0;
    return;
  }
  if (a === 'libraryClear') {
    Object.assign(o, { q: '', topic: -1, level: 'all', page: 0 });
    paintPop();
    return;
  }
  if (
    a === 'readingStep' ||
    a === 'topicBoost' ||
    a === 'readingRadio' ||
    a === 'readingAmount' ||
    a === 'readingNews'
  ) {
    if (a === 'readingAmount') o.amount = +v;
    else if (a === 'readingNews') o.newsCount = +v;
    else if (a === 'readingStep') o.step = +v;
    else if (a === 'readingRadio') o.radio = !o.radio;
    else o.focusTopic = +v;
    const h = $('#inside').scrollTop;
    paintPop();
    $('#inside').scrollTop = h;
    return;
  }
  if (a === 'readingApply') {
    prefs().readingAmount = o.amount;
    prefs().newsCount = o.newsCount;
    prefs().readingStep = o.step;
    prefs().readingTopic = o.focusTopic;
    prefs().radioDaily = o.radio;
    save();
    closeAll();
    recommendations = null;
    render();
    toast('每日阅读偏好已保存。');
  }
}
function filterArticles(field, value) {
  if (field === 'topic' && value >= 0 && currentPop()?.level === 'voa') {
    currentPop().level = 'all';
    $('#readingGrade').value = 'all';
  }
  if (field === 'level' && value === 'voa' && currentPop()) {
    currentPop().topic = -1;
    $('#readingTheme').value = '-1';
  }
  const o = currentPop();
  if (o?.type !== 'readingCenter') return;
  o[field] = value;
  o.page = 0;
  $('#libraryBody').innerHTML = libraryBody(o);
}
// Looking at an archived page should never replace the paragraph the user is
// reading. Changes are applied only when requested and never edit saved clips.
async function verifyReading(r) {
  if (r.a.radio || fromPress(r.a) || byAI(r.a)) return;
  const lang = r.a.id.split('-')[0];
  const id = r.a.id.split('-')[1];
  const notice = $('#revisionNotice');
  if (!notice) return;
  try {
    const data = await getJSON(wikiEndpoint(lang, { pageids: id }), new AbortController().signal);
    if (reader !== r || view !== 'reader') return;
    const p = data.query?.pages?.find((a) => String(a.pageid) === id);
    const a = readPage(p, lang, r.a.theme, r.a.zh);
    if (!a || normalTitle(a.title) !== normalTitle(r.a.title)) return;
    if (a.rev >= r.a.rev) notifyRevision(r, { ...a, level: r.a.level, live: true });
  } catch {}
}
function notifyRevision(r, a) {
  if (view !== 'reader' || r !== reader || r.a.id !== a.id || a.rev < r.a.rev) return;
  if (a.text === r.a.text) {
    r.a = a;
    const origin = $('.readingFrom');
    if (origin) origin.innerHTML = '在线节选 · ' + external(articleURL(a), sourceTitle(a));
    return;
  }
  // Keep the existing document (selection, translation and scroll position)
  // until the learner explicitly chooses the new version.
  r.revision = a;
  const slot = $('#revisionNotice');
  if (slot) slot.innerHTML = btn('useRevision', a.id, I('RefreshCw', 14) + '有更新的在线节选，点此切换', 'textlink');
}
function setNewRevision(id) {
  if (!reader?.revision || reader.a.id !== id) return;
  const a = reader.revision;
  const previous = reader.backTo,
    results = reader.results;
  endReadingSound();
  openArticle(id, a, previous, results);
}
