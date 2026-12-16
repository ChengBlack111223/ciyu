const navs = [
  ['home', '今日学习', 'House'],
  ['books', '词书馆', 'LibraryBig'],
  ['notes', '单词本', 'NotebookTabs'],
  ['lab', '练习室', 'Shapes'],
  ['stats', '学习统计', 'ChartNoAxesColumn'],
];
const modes = [
  ['看词选义', '看英文，选择对应的中文释义'],
  ['听音辨词', '听单词，选出正确的英文拼写'],
  ['拼写练习', '根据中文释义拼出英文单词'],
  ['单词配对', '将英文和中文一一配对'],
  ['例句填空', '从例句中找回单词，注意原句中的词形'],
  ['口语跟读', '听单词、跟着读，对比原音和自己的录音'],
];
const modeArt = (i) => (i === 5 ? 12 : i === 4 ? 5 : i);
function header() {
  return `<header><div class="wrap headrow">${btn('nav', 'home', '<img src="' + IMG.logo + '" alt="">词屿', 'brand', '词屿首页')}
 <nav>${navs.map(([k, n, i]) => btn('nav', k, I(i, 19) + n, view === k ? 'on' : '', '', view === k ? 'aria-current="page"' : '')).join('')}</nav>
 <div class="tools">${btn('search', '', I('Search', 18) + '<span>查单词</span><kbd>/</kbd>', 'searchbar', '查单词 ( / )')}${iconBtn('settings', '', 'Settings', '设置', '', 21)}${btn('profile', '', art(prefs().avatar), 'avatar', '个人主页')}</div></div></header>`;
}
function render(top = false) {
  let page = {
    home: homePage,
    reader: readerPage,
    books: booksPage,
    notes: notesPage,
    lab: labPage,
    stats: statsPage,
    listen: listenPage,
    study: studyPage,
    game: gamePage,
    result: resultPage,
  }[view];
  let full = ['study', 'game', 'listen', 'result'].includes(view);
  root.innerHTML =
    (full || view === 'reader' ? '' : header()) +
    `<main class="${full ? 'focuspage' : 'wrap'}" id="main">${page()}</main>`;
  if (view === 'reader' && reader?.air) {
    paintAir(reader, true);
    airRepaintText(reader);
  }
  if (view === 'home')
    queueMicrotask(() => {
      if (view === 'home') refreshArticles();
    });
  if (top) window.scrollTo(0, 0);
  if (view === 'game' && $('#spelling')) $('#spelling').focus({ preventScroll: true });
}
function go(next) {
  if(next!=='study')dropStudySound();
  if (next !== 'reader') reader = null;
  if (!['game', 'result'].includes(next)) passageReturn = null;
  if (view === 'game' && game?.mode === 5 && next !== 'game') {
    disposeMic();
    closeRecognizer();
  }
  if (view === 'listen' && next !== 'listen') {
    haltStream();
    streamState = null;
  }
  stopSpeech();
  closeAll();
  if ((view === 'study' || view === 'game') && seconds && activeDay(dayStats())) {
    dayEdit().sec += seconds;
    save();
  }
  seconds = 0;
  if (next !== 'game') game = null;
  if (next !== 'study') study = null;
  view = next;
  listing = null;
  bookQuery = '';
  bookFilter = '全部';
  today = localDay();
  month = dayDate(today);
  render(true);
}
function greeting() {
  let h = new Date().getHours();
  return h < 5 ? '夜深了' : h < 11 ? '早上好' : h < 14 ? '中午好' : h < 18 ? '下午好' : '晚上好';
}
const sunshine = () =>
  `<svg class="sunshine" width="36" height="32" viewBox="0 0 44 38" aria-hidden="true"><g stroke="#ffae2b" stroke-linecap="round" stroke-width="2.8"><path d="M22 2v4m0 25v4M5.5 18.5H2m40 0h-4M8 5l3 3m22 0 3-3M8 32l3-3m22 0 3 3"/></g><circle cx="22" cy="18.5" r="11" fill="#ffc74c"/><path fill="#ffb343" d="M14 26c9 4 17-4 17-13 8 13-9 22-17 13Z"/></svg>`;
const cloud = () =>
  `<svg class="sunshine" width="32" height="32" viewBox="0 0 44 42" aria-hidden="true"><path d="M29 32A16 16 0 0 1 14 6a16 16 0 1 0 21 24Z" fill="#FBBB41"/><path fill="#ffc54a" d="m29 1 1.7 5.3L36 8l-5.3 1.7L29 15l-1.7-5.3L22 8l5.3-1.7ZM38 15l1.3 3.7L43 20l-3.7 1.3L38 25l-1.3-3.7L33 20l3.7-1.3Z"/></svg>`;
const flame = () =>
  `<svg width="21" height="24" viewBox="0 0 24 26" aria-hidden="true"><path d="M4 11c-4 6 0 14 8 14 10 0 13-11 6-18 0 3-1 4-2 4 0-6-4-9-8-10 2 5-1 7-4 10" fill="#ff8447"/><path d="M12 12c2 5-5 4-4 9 1 5 9 4 9-1 0-3-2-6-5-8" fill="#ffce54"/></svg>`;
function courseArtwork(id) {
  const sky='<circle cx="73" cy="15" r="12" fill="#ffe7a2"/>';
  const hills='<path d="M0 52C26 15 48 46 71 30Q88 19 100 23V74H0Z" fill="#fff" opacity=".24"/><path d="M0 43Q16 31 34 41T74 40Q92 35 100 36V74H0Z" fill="#fff" opacity=".39"/>';
  const sea='<path d="M0 54Q22 47 43 53T83 53Q94 50 100 51V74H0Z" fill="#edfff7" opacity=".87"/><path d="M0 62Q18 58 40 63T82 70L100 67V74H0Z" fill="currentColor" opacity=".83"/>';
  const white='fill="none" stroke="#fffbe3" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"';
  const mountains='<path d="M0 41L15 20L28 32L42 8L63 40L78 26L100 46V74H0Z" fill="#fffef5" opacity=".38"/><path d="M42 8L31 27L41 21L46 24L47 19L52 23Z" fill="#fffbe9"/>';
  const sail='<path fill="#fff9e1" d="M38 7L38 46L14 46ZM41 18L54 46H41Z"/><path fill="currentColor" d="M12 49H57L51 55H19Z"/>';
  let scene=hills;
  if (['b1','b2','c1','c2'].includes(id)) {
    const rising={b1:12,b2:7,c1:3,c2:0}[id];
    scene=`<g transform="translate(0,${rising})">${mountains}</g>${hills}`;
  } else if (['phave','acl','nawl'].includes(id)) scene=hills+sail;
  else if (['ai','code'].includes(id)) scene=hills+`<g ${white}><path d="M11 30 24 14 39 26 50 7M11 30 28 39 39 26 53 31M24 14 28 39"/></g><g fill="#ffefba">${[[11,30],[24,14],[39,26],[50,7],[28,39],[53,31]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="2.6"/>`).join('')}</g>`;
  else if (['med','sport'].includes(id)) scene=hills+`<path ${white} d="M4 29H24L29 20L34 33L40 7L46 37L52 25L57 29H72"/>`;
  else scene=hills+`<path fill="#fffbe9" d="M16 48H53V44H50V26H46V44H40V26H36V44H30V26H26V44H22V26H18V44H16ZM13 22L34 10L55 22V24H13Z"/><circle cx="34" cy="18" r="2" fill="currentColor"/>`;
  return `<svg aria-hidden="true" viewBox="0 0 100 74" preserveAspectRatio="none">${sky}${scene}${sea}</svg>`;
}
function cover(b, small = false) {
  if (b.reference)
    return `<span class="cover courseCover ${b.color} ${small?'sm':''}"><span class="spine"></span><strong>${esc(b.code)}</strong><span class="coverline"></span>${courseArtwork(b.id)}</span>`;
  return `<span class="cover ${b.color} ${small ? 'sm' : ''}"><span class="spine"></span><strong>${esc(b.code)}</strong><span class="coverline"></span><svg viewBox="0 0 100 74" preserveAspectRatio="none"><circle fill="#ffe099" cx="72" cy="23" r="13"/><path d="M0 52Q18 38 44 31T100 33V74H0" fill="white" opacity=".25"/><path d="M0 26Q21 24 49 41T100 44V74H0" fill="white" opacity=".6"/><path d="M0 49Q36 64 61 49T100 38V74H0" fill="white" opacity=".76"/><path d="M0 66Q22 48 52 58T100 48V74H0" fill="currentColor" opacity=".7"/><path d="M19 15q4 0 6 3 3-5 7-5m4-7q4 0 6 3 3-5 7-5" stroke="white" fill="none" stroke-width="1.7" stroke-linecap="round"/></svg></span>`;
}
const featureWord = () => {
  let picks = [
    'serendipity',
    'breeze',
    'horizon',
    'flourish',
    'tranquil',
    'resilient',
    'wander',
    'cherish',
    'glimpse',
    'lighthouse',
    ...feature.filter((k) => !!data(k)?.[5]),
  ];
  picks = activePool(uniq(picks));
  if (!picks.length)
    return (
      book().words.find((k) => available(k) && data(k)?.[5]) || searchKeys.find((k) => available(k) && data(k)?.[5])
    );
  return picks[(((ordinal(today) - ordinal(st.firstDay) + wordOffset) % picks.length) + picks.length) % picks.length];
};
function homePage() {
  let d = dayDate(today),
    b = book(),
    p = countBook(b),
    s = dayStats(),
    plan = tasks(),
    { due, n, total, relearn, later } = plan,
    status = checkStatus(plan),
    hr = new Date().getHours();
  lastDue = plan.nextDue;
  const halfway = relearn.filter((k) => card(k).hits === 1).length;
  let minutes = Math.ceil(n * 0.35 + (due.length + relearn.length - halfway) * 0.2);
  const more = p < b.words.length;
  const notice = later
    ? '稍后还有复习'
    : !more
      ? '这本词书已学完'
      : status.ready || status.signed
        ? '今日计划已完成'
        : '今天暂无背词任务';
  const start = total ? (s.n + s.r ? '继续学习' : '开始学习') : more ? '加学一组' : '选择新词书';
  return `<div class="greeting apart"><h1><span class="hello">${greeting()}，${esc(prefs().name)}</span>${hr >= 18 || hr < 5 ? cloud() : sunshine()}</h1><div class="daytools"><div class="todayline">${I('CalendarDays', 17)}<span class="todayyear">${d.getFullYear()} 年</span> ${d.getMonth() + 1} 月 ${d.getDate()} 日<span class="weekday">星期${'日一二三四五六'[d.getDay()]}</span></div>${checkEntry(status)}</div></div>
 <section class="hero" data-enter>
 <div class="hero-art"></div>
 <div class="hero-body">
 <div class="currentbook">${btn('bookwords', b.id, cover(b, true), '', '查看当前词书')}<div class="bookinfo"><div class="bookheading">${btn('bookwords', b.id, esc(b.title), 'booktitle')}${btn('nav', 'books', I('ArrowLeftRight', 14) + '切换词书', 'swap')}</div><div class="bookprogress">${bar(p, b.words.length)}<span>${fmt(p)} / ${fmt(b.words.length)} ${bookUnit(b)}</span></div></div></div>
 <div class="todo ${due.length > 999 ? 'heavy' : ''}">${btn('begin', 'new', `<span>待学新词</span><b>${n}</b>`, 'metric', '只学新词')}<i></i>${btn('begin', 'due', `<span>待复习</span><b>${due.length}</b>`, 'metric', '查看复习任务')}<i></i><div class="metric"><span>预计用时</span><b>${minutes > 180 ? Math.round(minutes / 60) : minutes}<small> ${minutes > 180 ? '小时' : '分钟'}</small></b></div></div>
 <div class="goarea">${btn(more || total ? 'begin' : 'nav', total ? 'all' : more ? 'extra' : 'books', start + I('ArrowRight', 21), 'primary start')}${btn('plan', '', I('SlidersHorizontal', 17) + '调整计划', 'plan')}</div>
 </div></section>
 ${
   relearn.length
     ? `<div class="notice apart resumeReview"><span>${I('Repeat2', 17)}<span><b>${relearn.length} 词待重学</b>${halfway ? ' · 其中 ' + halfway + ' 词还差一次认识' : ' · 每词需连续认识两次'}</span></span>${btn('begin', 'relearn', '只练这些词' + I('ArrowRight', 15), 'link')}</div>`
     : !total || later
       ? `<div class="notice apart"><span>${I(later ? 'Clock3' : 'CircleCheck', 17)}${notice}${status.ready ? '，现在可以签到。' : lastDue ? '，下次复习在' + when(lastDue) + '。' : ''}</span>${btn('scheduleInfo', '', '复习安排' + I('ChevronRight', 15), 'link')}</div>`
       : ''
 }
 ${dayProgressLine(status)}
 ${readingShelf()}
 <div class="homegrid"><div class="homeleft"><section><div class="sec-head apart"><h2>专项练习</h2>${btn('nav', 'lab', '进入练习室' + I('ChevronRight', 15), 'textlink')}</div><div class="shortcuts">${modes
   .map(([name], i) => btn('mode', i, art(modeArt(i)) + '<b>' + name + '</b>', 'shortcut mode' + i))
   .join('')}</div></section>
 <section class="daily paper" id="daily">${dailyWord()}</section></div>
 <section class="calendar paper" id="calendar">${calendar()}</section></div>`;
}
const speakBtn = (k, cls = '', size = 18) => iconBtn('speak', k, 'Volume2', '朗读 ' + W(k), 'speak ' + cls, size);
const starBtn = (k, cls = '', size = 20) =>
  iconBtn('star', k, 'Star', st.starred[k] ? '取消收藏' : '收藏单词', cls + (st.starred[k] ? ' starred' : ''), size);
function highlight(ex, k) {
  return usageParts(ex, k, data(k))
    .map((s, i) => (i % 2 ? '<mark>' + esc(s) + '</mark>' : esc(s)))
    .join('');
}
function dailyWord() {
  let k = featureWord(),
    ex = data(k)?.[5];
  if (!ex) return '<h2>每日一词</h2><p class="hint">暂无可推荐的单词。</p>';
  return `<div class="apart"><h2>每日一词</h2><div class="dailycontrols">${btn('cycle', '', I('RefreshCw', 15) + '换一个', 'textlink')}${starBtn(k)}</div></div>
 <div class="dailybody"><div><div class="featured">${btn('detail', k, esc(W(k)), 'englishword')}${speakBtn(k, 'round')}<span class="phon">${esc(IPA(k))}</span></div>
 <div class="dailydef">${formatDef(mean(k).split('\n')[0])}</div><div class="dailyexample" lang="en">${highlight(ex, k)}</div><div class="secondary zh">${esc(ex[1])}</div></div>
 <div class="stampbox" aria-hidden="true"><div class="stamp">${art(5)}<em>WORD ISLAND</em></div><svg class="postmark" viewBox="0 0 104 50"><g fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="25" cy="25" r="22"/><circle cx="25" cy="25" r="16"/><path d="M14 29q10-5 21 0m-9-3V13l8 14m-11-2V17l-6 8Zm16-9q12-6 29 0t31-1m-60 7q12-6 29 0t31-1m-60 7q12-6 29 0t31-1m-60 7q12-6 29 0t31-1"/></g></svg></div></div>`;
}
function calendar() {
  const y = month.getFullYear(),
    m = month.getMonth(),
    first = new Date(y, m, 1),
    offset = (first.getDay() + 6) % 7,
    now = dayDate(today),
    n = new Date(y, m + 1, 0).getDate();
  let planned = new Set(
    Object.values(st.cards)
      .filter((c) => !c.retired && c.due > Date.now())
      .map((c) => localDay(c.due)),
  );
  let days = Array.from({ length: Math.max(35, Math.ceil((n + offset) / 7) * 7) }, (_, i) => {
    const d = new Date(y, m, i + 1 - offset),
      s = localDay(d),
      on = activeDay(st.days[s]),
      signed = checkedIn(st.days[s]),
      future = planned.has(s);
    return btn(
      'date',
      s,
      '<span>' + d.getDate() + (signed ? I('Check', 12) : '') + '</span>',
      'calday' +
        (d.getMonth() !== m ? ' muted' : '') +
        (s === today ? ' now' : '') +
        (signed ? ' done' : on ? ' learned' : future ? ' future' : ''),
      s + (signed ? ' 已签到' : on ? ' 已学习，未签到' : future ? ' 有复习' : ''),
    );
  }).join('');
  return `<div class="apart"><h2>学习日历</h2><div class="calnav">${iconBtn('month', '-1', 'ChevronLeft', '上个月', '', 17)}${btn('today', '', (y === now.getFullYear() ? '' : y + ' 年 ') + (m + 1) + ' 月', '', '回到本月')}${iconBtn('month', '1', 'ChevronRight', '下个月', '', 17)}</div></div>
 <div class="streak">${flame()}连续签到 <b>${streak(checkedIn, today)}</b> 天 <i></i> 累计 <b>${Object.values(st.days).filter(checkedIn).length}</b> 天</div>
 <div class="calgrid">${[...'一二三四五六日'].map((n) => '<div class="calhead">' + n + '</div>').join('')}${days}</div>
 <div class="apart calfoot"><div>${I('CircleCheck', 14)}已签到<i></i>已学习<span></span>待复习</div>${btn('nav', 'stats', '学习统计' + I('ChevronRight', 15), 'textlink')}</div>`;
}
