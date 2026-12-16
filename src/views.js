function heading(t, s = '', controls = '') {
  return `<div class="apart pagehead"><div><h1>${t}</h1>${s ? '<p class="secondary">' + s + '</p>' : ''}</div>${controls ? '<div class="row actions">' + controls + '</div>' : ''}</div>`;
}
const makeBook = (title, words, id = 'my' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)) => ({
  title,
  words,
  id,
  code: 'MY BOOK',
  category: '自建词书',
  color: 'ink',
});
const tabs = (a, selected, items) =>
  `<div class="tabs">${items.map(([val, name]) => btn(a, val, name, String(selected) === String(val) ? 'selected' : '')).join('')}</div>`;
const findField = (id, hint, value = '') =>
  `<label class="filter">${I('Search', 17)}<input id="${id}" type="search" autocomplete="off" value="${esc(value)}" placeholder="${hint}" aria-label="${hint}"></label>`;
const bookUnit=b=>b.unit || '词';
const shelfDescriptions={
  cet4:'校园生活、基础阅读和听力',cet6:'长篇阅读、听力与议论文',ky:'学术阅读、长难句与写作',
  ielts:'社会话题、口语与议论文',toefl:'校园对话与学科讲座',gre:'高阶阅读与近义辨析',
  zk:'校园与家庭生活常用词',gk:'阅读理解、完形填空与写作',
  ox:'按使用频率打牢日常词汇',travel:'从机场值机到问路点餐',business:'会议、邮件和团队交流',coast:'跟随旅行情境认识海岛与自然',
};
const bookSearchKey=t=>normalize(t).replace(/[\s·_-]+/g,'');
function booksPage() {
  if (listing) return listPage();
  const cats = uniq([...base.map((b) => b.category), '自建词书']);
  const additions=base.filter(b=>b.reference).length;
  return (
    heading(
      '词书馆',
      `${base.length} 本内置词书 · 在不同词书里学过的词，共享学习进度。`,
      btn('read', '', I('ScanText') + '阅读摘词', 'outline') +
        btn('create', '', I('Plus') + '自建词书', 'primary'),
    ) +
    `<div class="shelfTools">
    <div class="apart shelfExplore">${findField('findbooks', '搜词书、考试或主题，如专八、AI、写作', bookQuery)}
      <div class="shelfScope" aria-label="词书范围">${tabs('bookfilter',bookFilter==='新增'?'新增':bookFilter==='全部'?'全部':'',[
        ['全部','全部'],['新增',I('Sparkles',14)+'新上架 '+additions],
      ])}</div></div>
    <div class="shelfCategories">${tabs('bookfilter',bookFilter,cats.map(c=>[c,c]))}</div>
    </div>
    <div id="bookshelf" class="bookshelf animate" aria-live="polite">${shelf()}</div>`
  );
}
function shelf() {
  const q=bookSearchKey(bookQuery);
  const shelfBooks = allBooks().filter(
    (b) => (bookFilter === '全部' || (bookFilter === '新增' && !!b.reference) || b.category === bookFilter)
      && [b.title,b.code,b.category,b.aliases||'',b.blurb||shelfDescriptions[b.id]||''].some(t=>bookSearchKey(t).includes(q)),
  );
  if (!shelfBooks.length)
    return empty('没有匹配的词书', '可以换个关键词搜，或清除当前筛选。', btn('resetShelf','','查看全部词书','subtle'));
  return shelfBooks.map((b) => {
      const progress = countBook(b), on = prefs().book === b.id, custom=b.id.startsWith('my');
      const description = b.blurb || shelfDescriptions[b.id] || b.words.slice(0,3).map(W).join(' · ');
      return `<article class="paper bookcard ${on ? 'reading' : ''}" data-shelf-id="${esc(b.id)}">
        <div class="row">${btn('bookwords', b.id, cover(b), '', '浏览' + b.title)}
          <div class="desc">
            <div class="row shelfTop"><small>${esc(b.category)}</small>${on ? '<span class="tag">在学</span>' : b.reference && bookFilter!=='新增' ? '<span class="arrival">新</span>':''}</div>
            ${btn('bookwords', b.id, esc(b.title), 'bname')}
            <div class="small secondary">已学 ${fmt(progress)} / ${fmt(b.words.length)} ${bookUnit(b)}</div>${bar(progress, b.words.length)}
          </div>
        </div>
        <p class="shelfHint secondary" title="${esc(description)}">${esc(description)}</p>
        <div class="apart bottom">${btn('bookwords', b.id, I('List', 16) + (b.unit==='组'?'浏览词组':'浏览单词'), 'textlink')}${custom ? iconBtn('editbook', b.id, 'PencilLine', '编辑词书', '', 16) : ''}
        ${on ? btn('nav', 'home', '去学习' + I('ArrowRight', 16), 'link') : btn('switch', b.id, '选用词书', 'subtle compact')}</div></article>`;
    }).join('');
}
function courseReference(b){
  if (!b?.reference) return '';
  const [name,href]=b.reference;
  const note = b.id==='ox5'?'取 B2、C1 的进阶词头，合并同形词。': b.id==='acl' || b.id==='phave'?'按整组学习，阅读摘词可识别常见变形。':b.id==='med'?'用于语言学习，不提供医疗建议。': b.id==='ai' || b.id==='code'?'部分词条按专业语境优先展示，含补充词汇。':'按词头整理，词形与重复词已合并。';
  return `<div class="courseRef">${I('BookOpen',15)} <span>${esc(note)}　参考 ${external(href,name)}</span></div>`;
}
const lens = [
  ['starred', '我的收藏', 'Star'],
  ['errors', '错词本', 'CircleAlert'],
  ['notes', '我的笔记', 'PencilLine'],
  ['learned', '已学单词', 'BookOpenCheck'],
  ['mastered', '已掌握', 'BadgeCheck'],
  ['due', '待复习', 'History'],
  ['clips', '阅读生词', 'BookMarked'],
  ['pins', '首选例句', 'BookmarkCheck'],
  ['retired', '熟悉免学', 'BadgeCheck'],
];
function poolFor(id) {
  if (id === 'sounds') return Object.keys(rootDB.voices);
  if (id === 'pieces') return uniq(base.flatMap((b) => b.words));
  let list = Object.keys(st.cards);
  switch (id) {
    case 'starred':
      return Object.keys(st.starred).sort((a, b) => st.starred[b] - st.starred[a]);
    case 'errors':
      return Object.keys(st.errors).sort((a, b) => st.errors[b].last - st.errors[a].last);
    case 'notes':
      return Object.keys(st.notes).reverse();
    case 'mastered':
      return list.filter((k) => mastered(card(k)));
    case 'retired':
      return list.filter((k) => card(k).retired).sort((a, b) => card(b).last - card(a).last);
    case 'pins':
      return Object.keys(st.exPins).sort((a, b) => st.exPins[b].at - st.exPins[a].at);
    case 'clips':
      return Object.keys(st.clips).sort((a, b) => st.clips[b].at - st.clips[a].at);
    case 'due':
      return tasks().due;
    case 'learned':
      return list.sort((a, b) => card(b).last - card(a).last);
    case 'today':
      return dayStats().newKeys.slice().reverse();
    case 'reviewed':
      return dayStats().reviewKeys.slice().reverse();
    case 'book':
      return book().words;
    case 'auto':
      return dayStats().newKeys.length ? poolFor('today') : dayStats().reviewKeys.length ? poolFor('reviewed') : book().words;
    default:
      return [];
  }
}
function empty(title, message, action = '') {
  return `<div class="empty paper">${art(4)}<h3>${esc(title)}</h3><p class="secondary">${esc(message)}</p>${action}</div>`;
}
const newListing = (id = '') => ({ id, page: 0, query: '', filter: 'all', hide: false });
function notesPage() {
  listing ??= newListing();
  return (
    heading(
      '单词本',
      '收藏、错词和笔记都在这里。连续答对两次，单词会自动移出错词本。',
      btn('search', '', I('Search', 18) + '查词收藏', 'outline') +
        btn('read', '', I('ScanText', 18) + '阅读摘词', 'primary'),
    ) +
    `<div class="notetabs">${lens.map(([k, t, ic]) => btn('notetab', k, I(ic, 17) + t + '<b>' + fmt(poolFor(k).length) + '</b>', notebook === k ? 'active' : '')).join('')}</div>` +
    listPage()
  );
}
function listPool() {
  let keys = listing.id ? book(listing.id).words : poolFor(notebook);
  if (listing.filter === 'learned') keys = keys.filter((k) => card(k));
  if (listing.filter === 'fresh') keys = keys.filter((k) => !card(k));
  const result = matchWords(listing.query, keys, keys.length);
  if (!listing.id && notebook === 'pins' && listing.query.trim()) {
    const q = normalize(listing.query);
    return uniq(
      result.concat(keys.filter((k) => normalize(st.exPins[k].text).includes(q) || pinnedExample(k)?.[1]?.includes(q))),
    );
  }
  return result;
}
function listPage() {
  let b = listing.id ? book(listing.id) : null;
  let head = b
    ? btn('shelfback', '', I('ArrowLeft', 16) + '词书馆', 'textlink back') +
      heading(
        esc(b.title),
        `已学 ${fmt(countBook(b))} / ${fmt(b.words.length)} ${bookUnit(b)}`,
        (b.id.startsWith('my') ? btn('editbook', b.id, I('Pencil', 16) + '编辑词书', 'outline') : '') +
          (b.id === prefs().book
            ? btn('nav', 'home', '去学习', 'primary')
            : btn('switch', b.id, '选用词书', 'primary')),
      )
    : '';
  return (
    head + courseReference(b) +
    `<div class="apart filters">${findField('findlist', !b && notebook === 'pins' ? '搜索单词或例句' : '搜索英文或中文释义', listing.query)}
 <div class="row actions">${
   b
     ? tabs('listfilter', listing.filter, [
         ['all', '全部'],
         ['fresh', '未学'],
         ['learned', '已学'],
       ])
     : ''
 }
 ${btn('mask', '', I(listing.hide ? 'Eye' : 'EyeOff', 16) + (listing.hide ? '显示释义' : '遮住释义'), 'outline compact')}
 ${!listing.id && notebook === 'retired' ? '' : btn('listenlist', '', I('Headphones', 16) + '随身听', 'outline compact')}${btn('exportlist', '', I('Download', 16) + '导出', 'outline compact')}${!listing.id && notebook === 'retired' ? '' : btn('drilllist', '', I('Play', 15) + '练习这些词', 'subtle compact')}</div></div><div id="listbody">${listBody()}</div>`
  );
}
function showClipActions() {
  if (!listing.id && notebook === 'clips' && clipQueue().length)
    return `<div class="clipActions apart"><span>待加学 ${clipQueue().length} 词</span>${btn('begin', 'clips', '现在学习' + I('ArrowRight', 16), 'primary compact')}</div>`;
  if (!listing.id && notebook === 'pins')
    return `<div class="clipActions apart"><span>每个单词保留一句，可在「全部例句」更换。</span>${btn('shadowPins', '', I('Mic', 16) + '跟读这些句子', 'primary compact')}</div>`;
  if (!listing.id && notebook === 'retired')
    return '<p class="hint">熟悉词不再进入学习、复习或练习。点开一个词的详情可恢复学习。</p>';
  return '';
}
function listBody() {
  let keys = listPool(),
    n = keys.length,
    sz = 25,
    max = Math.ceil(n / sz);
  listing.page = clamp(listing.page, 0, Math.max(0, max - 1));
  if (!n)
    return empty(
      '这里还没有单词',
      listing.query
        ? '试试换一个关键词。'
        : listing.id
          ? '可以切换筛选条件查看其他单词。'
          : {
              starred: '点击单词旁的星标，就能在这里找到它。',
              errors: '练习中答错或学习时忘记的单词会收录在这里。',
              notes: '打开单词详情，就能写下自己的记忆方法。',
              learned: '完成第一次学习后，这里会显示你的单词。',
              mastered: '进度达到第 6 阶段且连续认识 3 次后，计为掌握。',
              due: '复习会在到期后出现。',
              retired: '学习时点「熟悉」的词会出现在这里。打开详情可以恢复学习。',
              pins: '在单词详情中打开「全部例句」，选一句你想反复听读的例句，点「设为首选」。',
              clips: '读一篇首页推荐的文章，点单词就能把它加入今日学习。',
            }[notebook],
      listing.id ? '' : btn('nav', 'home', '回到今日学习', 'subtle'),
    );
  let slice = keys.slice(listing.page * sz, (listing.page + 1) * sz);
  return `${showClipActions()}<section class="paper wordlist">${slice.map((k) => (!listing.id && notebook === 'pins' ? pinListRow(k) : wordRow(k, true))).join('')}</section>
 <div class="apart pagination"><span>共 ${fmt(n)} 词</span><div class="row">${iconBtn('page', '-1', 'ChevronLeft', '上一页')}${listing.page + 1} / ${max}${iconBtn('page', '1', 'ChevronRight', '下一页')}</div></div>`;
}
const brief = (k) =>
  preferredSense(k)?.row?.[2] || mean(k).replace(/\n/g, '；').split('；').slice(0, 2).join('；').slice(0, 70);
function wordRow(k, long = false) {
  let c = card(k),
    showExtra = long && !listing.id,
    error = st.errors[k],
    note = st.notes[k],
    hint =
      showExtra && notebook === 'errors' && error
        ? '错 ' + error.count + ' 次 · 连对 ' + error.right + ' 次'
        : pendingClip(k)
          ? '今日加学'
          : c
            ? (mastered(c) ? '已掌握 · ' : '') + cardStatus(c)
            : '未学';
  return `<div class="wordrow ${long ? 'long' : ''}">${btn('detail', k, `<b>${esc(W(k))}</b>${long ? '<small class="phon">' + esc(IPA(k)) + '</small>' : ''}`, 'wordkey')}${speakBtn(k, '', 17)}
 ${btn(long && listing.hide ? 'unmask' : 'detail', k, `<span class="ellipsis">${esc(brief(k))}</span>${note && long ? `<small class="ellipsis">${I('PencilLine', 13)} ${esc(note)}</small>` : ''}`, 'rowmean ' + (long && listing.hide ? 'masked' : ''), long && listing.hide ? '点击查看释义' : '')}
 ${long ? '<span class="rowhint">' + esc(hint) + '</span>' : ''}${starBtn(k, '', 18)}
 ${showExtra && notebook === 'errors' ? iconBtn('removeError', k, 'CircleCheck', '移出错词本', '', 17) : ''}</div>`;
}
function labPage() {
  const d = dayStats(),
    spoken = d.spoken || 0,
    correct = d.ok - (d.spokenOk || 0),
    questions = d.q - spoken;
  return (
    heading(
      '练习室',
      '用不同的方式回想同一个词。练习会记录错词，不改变复习日期。',
      btn('mode', 7, I('AudioLines', 18) + '多音词听辨', 'outline') +
        btn('familyHome', '', I('Sprout', 18) + '词根词缀', 'outline'),
    ) +
    `<div class="labSkills animate">${[
      ['aiStudio','Sparkles','AI 创作','用今日新词练读写说，获取批改'],
      ['seekOpen','Globe','AI 智能搜文','按主题找英文文章，自动评估难度'],
      ['read','ScanText','阅读摘词','粘贴文章，按当前词书筛选单词']
    ].map(([act,icon,title,hint])=>btn(act,'','<i>'+I(icon,22)+'</i><span><b>'+title+'</b><small>'+hint+'</small></span>'+I('ChevronRight',17),'labSkill')).join('')}</div>
    <div class="labgrid animate">${modes.map(([n, s], i) => btn('mode', i, art(modeArt(i)) + `<span><b>${n}</b><small>${s}</small></span>${I('ArrowUpRight', 22)}`, 'labmode mode' + i)).join('')}${btn('listenSetup', '', art(15) + '<span><b>随身听</b><small>连续听单词、释义和例句</small></span>' + I('ArrowUpRight', 22), 'labmode mode6')}${btn('mode', 6, art(14) + '<span><b>' + pieceMode[0] + '</b><small>从词根和词缀拼出完整的单词</small></span>' + I('ArrowUpRight', 22), 'labmode mode7')}</div>
 <section class="paper block"><div class="apart"><h2>今日练习</h2>${btn('notetab', 'errors', '错词本 ' + I('ChevronRight', 16), 'link')}</div>
 <div class="numbers">${[
   ['已答题', questions],
   ['答对', correct],
   ['正确率', questions ? pct(correct, questions) + '%' : '—'],
   ['待巩固', poolFor('errors').length],
 ]
   .map(([t, v]) => stat(t, v))
   .join(
     '',
   )}</div>${spoken ? `<div class="apart spokenNumbers"><span>${I('Mic', 16)} 今日跟读 ${spoken} 词 · 自评通过 ${d.spokenOk || 0} 词</span>${btn('mode', 5, '继续跟读' + I('ChevronRight', 15), 'textlink')}</div>` : ''}</section>`
  );
}
const stat = (t, v, u = '') => `<div><small>${t}</small><b>${v}<span>${u}</span></b></div>`;
function timeline(now = localDay()) {
  let c = Object.entries(st.cards)
    .filter(([, c]) => !c.retired)
    .map(([k, c]) => (pendingClip(k) ? { ...c, due: Date.now() } : c));
  return Array.from({ length: 7 }, (_, i) => {
    let day = dayAfter(now, i);
    return [
      i ? shortDate(dayDate(day)) : '今天',
      c.filter((v) => (i ? localDay(v.due) === day : localDay(v.due) <= day)).length,
    ];
  });
}
function statsPage() {
  const check = checkStatus();
  lastDue = check.plan.nextDue;
  let cards = Object.values(st.cards),
    days = Object.values(st.days),
    t = days.reduce((s, d) => s + d.sec, 0),
    hist = Array.from({ length: statsDays }, (_, i) => {
      let key = dayAfter(today, i - statsDays + 1),
        d = dayStats(key);
      return [key, d.n, d.reviewKeys.length, d.q];
    }),
    max = Math.max(4, ...hist.map((a) => a[1] + a[2] + a[3])),
    r = days.reduce((s, d) => s + d.r, 0),
    correct = days.reduce((s, d) => s + d.recall, 0);
  return (
    heading(
      '学习统计',
      '每次学习和练习后自动更新。',
      btn('scheduleInfo', '', I('ChartSpline', 18) + '复习原理', 'outline') +
        btn('backup', '', I('Download', 17) + '导出备份', 'outline'),
    ) +
    `<div class="paper numbers overview">${stat('已学单词', fmt(cards.length), ' 词')}${stat('已掌握', fmt(cards.filter(mastered).length), ' 词')}${stat('累计学习', days.filter(activeDay).length, ' 天')}${stat('复习记得率', r ? pct(correct, r) + '%' : '—')}${stat('专注时长', Math.floor(t / 60), ' 分钟')}</div>
 <div class="statgrid"><section class="paper block"><div class="apart"><h2>学习趋势</h2>${tabs('range', statsDays, [
   [7, '7 天'],
   [30, '30 天'],
 ])}</div>
 <div class="legend"><i></i>新学<i></i>复习<i></i>练习</div>
 <div class="chart" style="--cols:${statsDays}">${hist.map(([s, n, r, q], i) => btn('date', s, `<span class="col" style="height:${((n + r + q) / max) * 100}%">${n + r + q && statsDays === 7 ? '<b>' + (n + r + q) + '</b>' : ''}${[n, r, q].map((v) => '<i style="flex:' + v + '"></i>').join('')}</span><small>${statsDays === 7 || i % 6 === 0 || i === 29 ? s.slice(5).replace('-', '/') : ''}</small>`, 'chartbar', s + ' 新学 ' + n + ' · 复习 ' + r + ' · 练习 ' + q)).join('')}</div>
 <p class="hint">${hist.some((a) => a[1] + a[2] + a[3]) ? '新学、复习旧词按词数统计，练习按次数统计。点击日期查看明细。' : '完成第一组学习后，这里会画出你的学习趋势。'}</p></section>
 <section class="paper block"><div class="apart"><h2>未来七天复习量</h2>${btn('notetab', 'due', '待复习' + I('ChevronRight', 15), 'textlink')}</div>${forecast()}</section></div>
 <div class="statgrid"><section class="paper block"><h2>记忆阶段</h2>${stages(cards)}<p class="hint">初记为第 1 至 2 阶段，巩固为之后的复习。达到第 6 阶段且连续认识 3 次计为掌握。熟悉词单独计数。</p></section>
 <section class="paper block"><div class="apart"><h2>今日记录</h2>${checkEntry(check)}</div>${summary(dayStats())}${btn('date', today, '查看明细' + I('ChevronRight', 16), 'link')}</section></div>${album()}`
  );
}
function forecast() {
  let rows = timeline(),
    max = Math.max(1, ...rows.map((r) => r[1]));
  return `<div class="forecast">${rows.map(([k, n], i) => btn('date', dayAfter(localDay(), i), '<span>' + k + '</span>' + bar(n, max) + '<b>' + n + '</b>')).join('')}</div><p class="hint">含逾期任务，仅统计已安排的下一次复习。</p>`;
}
function stages(cards) {
  let count = [
    cards.filter((c) => c.step < 0 && !c.retired).length,
    cards.filter((c) => c.step >= 0 && c.step < 2).length,
    cards.filter((c) => c.step >= 2 && !mastered(c)).length,
    cards.filter(mastered).length,
    cards.filter((c) => c.retired).length,
  ];
  return `<div class="stages">${['重新学习', '初记', '巩固', '掌握', '熟悉免学'].map((n, i) => `<div class="row"><span>${n}</span>${bar(count[i], cards.length)}<b>${count[i]}</b></div>`).join('')}</div>`;
}
function summary(d) {
  return `<div class="numbers">${stat('新学', d.n)}${stat('复习旧词', d.reviewKeys.length)}${stat('练习', d.q - (d.spoken || 0))}</div>${d.r || d.spoken || d.readings?.length ? `<div class="extraSummary">${d.r?'<span>复习和重学共 '+fmt(d.r)+' 次</span>':''}${d.spoken ? `<span>${I('Mic', 14)}跟读 ${d.spoken} 词 · 自评通过 ${d.spokenOk || 0}</span>` : ''}${d.readings?.length ? `<span>${I('BookOpen', 14)}阅读 ${d.readings.length} 篇</span>` : ''}</div>` : ''}`;
}
