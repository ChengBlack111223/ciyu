// Listening is independent of scored study and exercises.
let streamState = null,
  playToken = 0,
  listeningTimer = 0,
  spokenPart = null,
  limitTimer = 0;
function listenSetup(list = null, withSentence = false) {
  let choice = list ? 'selected' : activePool(dayStats().newKeys).length ? 'today' : activePool(dayStats().reviewKeys).length ? 'reviewed' : 'book';
  pop('listenSetup', '', { list, choice, withSentence });
}
function listeningForm(o) {
  const choices = [
    ...(o.list ? [['selected', '当前列表']] : []),
    ['book', '当前词书 · ' + esc(book().title)],
    ['today', '今日新学'],
    ['reviewed','今日复习'],
    ['clips', '阅读生词'],
    ['pins', '首选例句'],
    ['learned', '全部已学'],
    ['errors', '错词本'],
    ['starred', '我的收藏'],
    ['due', '待复习'],
  ];
  return `<div class="listenintro">${art(4)}<div><h3>随身听</h3><p>连续朗读单词、中文释义和例句。听读不会改变复习日期。</p></div></div>
 <label class="field spaced">播放范围<select id="listenFrom">${choices
   .map(([id, t]) => {
     let n = activePool(id === 'selected' ? o.list : poolFor(id)).length;
     return `<option value="${id}" ${id === o.choice ? 'selected' : ''} ${n ? '' : 'disabled'}>${t}（${fmt(n)} 词）</option>`;
   })
   .join('')}</select></label>
 <label class="settingline"><b>朗读内容</b><select id="readParts"><option value="zh">英文和中文</option><option value="all">英文、中文和例句</option><option value="en">只听英文</option><option value="ex" ${o.withSentence ? 'selected' : ''}>英文和例句</option></select></label>
 <label class="settingline"><b>每组词数</b><select id="listenCount">${[5, 10, 20, 30, 50, 100].map((n) => '<option ' + (n === 20 ? 'selected' : '') + ' value="' + n + '">' + n + ' 词</option>').join('')}</select></label>
 <label class="settingline"><b>播放顺序</b><select id="listenOrder"><option value="source">列表顺序</option><option value="random">随机播放</option></select></label>
 <p class="hint">缺少例句时自动跳过。熟悉免学词不参与播放。请保持应用开启。选整本词书时，优先播放未学词。</p>
 ${btn('listenNow', '', I('Play', 17) + '开始播放', 'primary fill')}`;
}
function listenStart(o) {
  const from = $('#listenFrom').value,
    count = +$('#listenCount').value,
    parts = $('#readParts').value;
  let seq = activePool(from === 'selected' ? o.list : poolFor(from));
  if (!seq.length) {
    toast('当前范围没有可以播放的词。');
    return;
  }
  if ($('#listenOrder').value === 'random') seq = shuffled(seq);
  else if (from === 'book') seq = seq.filter((k) => !card(k)).concat(seq.filter((k) => card(k)));
  streamState = {
    seq: seq.slice(0, count),
    at: 0,
    part: 0,
    parts,
    paused: false,
    loop: false,
    completed: false,
    speed: prefs().speed,
    hide: false,
    source: from,
  };
  go('listen');
  playFragment();
}
function listenPage() {
  let s = streamState,
    k = s.seq[s.at],
    ex = pickListeningExample(k),
    isExample = ex && ['ex', 'all'].includes(s.parts),
    playing = !s.paused;
  return `<div class="sessionhead apart">${btn('exitlisten', '', I('ChevronLeft', 19) + '退出', 'leave')}<h3>随身听</h3>${btn('listenConfig', '', I('SlidersHorizontal', 16) + '设置', 'textlink')}</div>
 <section class="paper soundtrack">
 <div class="listenscene"><div class="listenoverlay"><span>${s.completed ? '本组播放完毕' : s.paused ? '已暂停' : s.part === 0 ? '正在读词' : s.part === 1 ? '正在读释义' : '正在读例句'}</span><div class="soundwave ${playing ? 'active' : ''}">${'<i></i>'.repeat(15)}</div></div></div>
 <div class="trackbody"><div class="apart"><span class="tag">${s.at + 1} / ${s.seq.length}</span><div class="row">${iconBtn('maskListen', '', s.hide ? 'Eye' : 'EyeOff', s.hide ? '显示释义' : '隐藏释义')}${starBtn(k)}</div></div>
 <div class="listenword"><h1 class="bigword">${esc(W(k))}</h1><div class="phon">${esc(IPA(k))}</div>${soundStatus()}</div>
 ${btn('maskListen', '', s.hide ? '点击显示释义' : esc(brief(k)), 'listenmean ' + (s.part === 1 ? 'green' : ''))}
 ${isExample ? `<div class="listensentence ${s.part === 2 ? 'green' : ''}">${highlight(ex, k)}</div>` : ''}
 ${bar(s.at + (s.completed ? 1 : 0), s.seq.length)}
 <div class="transport">${btn('listenSpeed', '', s.speed + '×', 'linkspeed', '切换语速')}${iconBtn('track', '-1', 'SkipBack', '上一个', '', 24)}${btn('playpause', '', I(s.completed ? 'RotateCcw' : s.paused ? 'Play' : 'Pause', 28), 'playpause', s.completed ? '重新播放' : s.paused ? '继续播放' : '暂停')}${iconBtn('track', '1', 'SkipForward', '下一个', '', 24)}${iconBtn('listenLoop', '', s.loop ? 'Repeat' : 'ArrowRightToLine', s.loop ? '当前整组循环，切换为顺序播放' : '当前顺序播放，切换为整组循环', s.loop ? 'green' : '', 21)}</div></div>
 </section>
 <div class="apart trackfoot">${btn('viewtrack', k, '查看单词详情' + I('ChevronRight', 16), 'textlink')}${btn('tracklist', '', I('ListMusic', 17) + '播放列表', 'textlink')}</div>
 <div class="keyhints">${keyHint('Space', '播放 / 暂停')}${keyHint('← →', '切换单词')}${keyHint('S', '收藏')}</div>`;
}
function stopParts() {
  ++playToken;
  clearTimeout(listeningTimer);
  clearTimeout(limitTimer);
  stopSpeech();
}
function haltStream() {
  stopParts();
  if (streamState) streamState.paused = true;
}
function playFragment() {
  const s = streamState;
  if (!s || view !== 'listen' || s.paused) return;
  const k = s.seq[s.at],
    ex = pickListeningExample(k),
    hasZh = ['zh', 'all'].includes(s.parts),
    hasEx = ['ex', 'all'].includes(s.parts) && !!ex;
  if (s.part === 1 && !hasZh) s.part++;
  if (s.part === 2 && !hasEx) s.part++;
  if (s.part > 2) {
    if (s.at === s.seq.length - 1 && !s.loop) {
      s.completed = true;
      s.paused = true;
      s.part = 0;
      render();
      return;
    }
    s.at = (s.at + 1) % s.seq.length;
    s.part = 0;
    // Fetch the new word and its example after moving the cursor.
    return playFragment();
  }
  const text = s.part === 0 ? W(k) : s.part === 1 ? shortMeaning(k) : ex[0];
  let id = ++playToken,
    lang = s.part === 1 ? 'zh' : 'en';
  render();
  limitTimer = setTimeout(() => partEnded(id, false), 45000);
  speak(text, false, {
    zh: lang === 'zh',
    rate: s.speed,
    ex: s.part === 2 ? ex : null,
    onend: (ok) => partEnded(id, ok),
  });
}
function partEnded(id, ok) {
  const s = streamState;
  if (!s || s.paused || view !== 'listen' || id !== playToken) return;
  clearTimeout(limitTimer);
  if (!ok && s.part !== 1) {
    haltStream();
    render();
    toast('英语朗读未启动，请使用 Windows 桌面版并确认英语语音可用。');
    return;
  }
  if (!ok && s.part === 1) {
    s.parts = s.parts === 'zh' ? 'en' : 'ex';
    toast('未找到中文语音，继续播放英文。');
  }
  let interval = s.part === 0 ? 550 : 850;
  listeningTimer = setTimeout(() => {
    if (playToken === id && s === streamState && !s.paused) {
      s.part++;
      playFragment();
    }
  }, interval);
}
function changeTrack(n) {
  let s = streamState;
  stopParts();
  s.at = (n + s.seq.length) % s.seq.length;
  s.part = 0;
  s.paused = false;
  s.completed = false;
  playFragment();
}
function playToggle() {
  let s = streamState;
  if (s.completed) {
    changeTrack(0);
    return;
  }
  if (s.paused) {
    s.paused = false;
    playFragment();
  } else {
    haltStream();
    render();
  }
}
function tracks() {
  return `<div class="rows">${streamState.seq.map((k, i) => btn('jumptrack', i, `<small>${pad(i + 1)}</small><b>${esc(W(k))}</b><span class="ellipsis">${esc(shortMeaning(k))}</span>`, 'trackrow ' + (i === streamState.at ? 'green' : ''))).join('')}</div>`;
}
