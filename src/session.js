const grades = [
  ['遗忘', 'RotateCcw', 'red'],
  ['模糊', 'Cloud', 'amber'],
  ['认识', 'Check', 'green'],
  ['熟悉', 'BadgeCheck', 'bluegrade'],
];
function begin(type) {
  const { due, regular, extraNew, additions, relearn } = tasks(),
    pool = newPool();
  const fresh = extraNew.concat(pool.slice(0, regular));
  let queue =
    type === 'relearn'
      ? relearn
      : type === 'extra'
        ? extraNew.concat(pool)
        : type === 'clips'
          ? additions
          : type === 'new'
            ? fresh
            : type === 'due'
              ? due
              : uniq([...relearn, ...due, ...additions, ...fresh]);
  queue = queue.slice(0, prefs().batch);
  if (!queue.length) {
    if (type === 'due' || type === 'relearn') {
      pop('scheduleInfo');
      return;
    }
    if (pool.length)
      confirmDo('新词目标已完成', '再学一组 ' + Math.min(prefs().batch, pool.length) + ' 个新词？', '继续加学', () =>
        begin('extra'),
      );
    else toast('当前词书已学完，可以换一本词书。');
    return;
  }
  study = { type, queue, size: queue.length, at: 0, history: [], flip: false, seconds: 0 };
  go('study');
  readSoon(queue[0]);
}
function toolbar(title, n, total, secondsNow, extra = '') {
  return `<div class="sessionhead apart">${btn('leave', '', I('ChevronLeft', 20) + '退出', 'leave')}<div class="sessionprogress"><div class="apart"><b>${esc(title)}</b><span>${n} / ${total}</span></div>${bar(n, total)}</div><div class="row">${extra}<span class="timer">${I('Timer', 16)}<span id="clock">${mmss(secondsNow)}</span></span></div></div>`;
}
const keyHint = (k, t) => `<span><kbd>${k}</kbd>${t}</span>`;
function studyPage() {
  let s = study,
    k = s.queue[s.at],
    old = card(k),
    show = s.flip,
    name = old?.relearn ? '今日重学' : pendingClip(k) ? '阅读生词' : old ? '复习' : '新词';
  return (
    toolbar(
      s.type === 'relearn' ? '今日重学' : '今日学习',
      s.size - (s.queue.length - s.at),
      s.size,
      s.seconds + seconds,
      iconBtn(
        'autospeech',
        '',
        prefs().auto ? 'Volume2' : 'VolumeX',
        prefs().auto ? '关闭自动发音' : '打开自动发音',
        prefs().auto ? 'green' : '',
      ),
    ) +
    `<section class="paper sessioncard ${show ? 'revealed' : ''}"><div class="apart cardtools"><div class="row"><span class="tag">${name}</span><span class="small secondary">${old?.relearn ? '连续认识 ' + old.hits + ' / 2' : pendingClip(k) ? esc(st.clips[k].title || '今日加学') : old ? '已学 ' + old.count + ' 次' : esc(book().title)}</span></div><div class="row">
 ${btn('undo', '', I('Undo2', 17) + '撤销', 'textlink', '撤销上一次评分', s.at ? '' : 'disabled')}${iconBtn('note', k, 'PencilLine', '写笔记')}${starBtn(k)}</div></div>
 <div class="question ${show ? '' : 'animate'}">
 <h1 class="bigword ${W(k).length>17?'expressionLong':''}">${esc(W(k))}</h1>
 ${pronunciation(k)}</div>
 ${
   show
     ? `<div class="answer animate">${definitions(k)}<div class="apart expandline">${btn('detail', k, '词形与详情' + I('ChevronRight', 15), 'textlink')}${canQuery(k) ? btn('online', k, I('Globe2', 15) + '在线词典', 'textlink') : ''}</div></div>
 ${old?.relearn ? `<div class="retryline">${I('Repeat2', 16)}还需连续认识 ${2 - old.hits} 次。遗忘或模糊会重新计数。</div>` : ''}
 <div class="ratings">${grades.map(([label, icon, color], g) => btn('rate', g, `<span>${I(icon, 17)}${label}</span><small>${delayText(schedule(old, g, Date.now(), prefs().target))}</small>`, 'rate ' + color)).join('')}</div>`
     : `<div class="recall">先在脑海里想一想它的意思</div>${btn('flip', '', '查看释义' + '<kbd>Space</kbd>', 'primary revealbtn')}`
 }</section>
 <div class="keyhints">${show ? keyHint('1 – 4', '评分') : keyHint('Space', '显示释义')}${keyHint('R', '重听')}${keyHint('S', '收藏')}${keyHint('Z', '撤销')}</div>`
  );
}
function flip() {
  if (!study || study.flip) return;
  study.flip = true;
  render();
}
function rate(g) {
  let s = study;
  if (!s?.flip || !grades[g]) return;
  let k = s.queue[s.at],
    old = card(k),
    d = localDay(),
    time = Date.now();
  let h = {
    k,
    g,
    old,
    clip: st.clips[k] ? { ...st.clips[k] } : null,
    previousError: st.errors[k] ? { ...st.errors[k] } : null,
    d,
    stat: st.days[d] ? structuredClone(st.days[d]) : null,
    seconds,
  };
  s.history.push(h);
  st.cards[k] = schedule(old, g, time, prefs().target);
  stopSpeech();
  if (g === 3) delete st.errors[k];
  else if (g !== 1) markError(k, g === 0);
  else if (st.errors[k]) st.errors[k].right = 0;
  if (st.cards[k].relearn) {
    // One short pass between failures and a little more room before confirmation.
    const gap = g === 0 ? 2 : g === 1 ? 3 : 4;
    h.insertAt = Math.min(s.queue.length, s.at + gap + 1);
    s.queue.splice(h.insertAt, 0, k);
  }
  s.seconds += seconds;
  if (pendingClip(k)) {
    if (!old) dayEdit().bonus = (dayEdit().bonus || 0) + 1;
    st.clips[k].done = true;
  }
  record(k, old ? 'r' : 'n', g >= 2);
  save();
  s.at++;
  s.flip = false;
  if (s.at >= s.queue.length) {
    finishStudy();
    return;
  }
  render(true);
  readSoon(s.queue[s.at]);
}
function undo() {
  let s = study,
    h = s?.history.pop();
  if (!h) return;
  let { k, old, d, stat, previousError } = h;
  stopSpeech();
  if (h.insertAt != null) s.queue.splice(h.insertAt, 1);
  if (h.clip) st.clips[k] = h.clip;
  if (old) st.cards[k] = old;
  else delete st.cards[k];
  if (previousError) st.errors[k] = previousError;
  else delete st.errors[k];
  if (stat) st.days[d] = stat;
  else delete st.days[d];
  seconds += h.seconds;
  s.seconds -= h.seconds;
  s.at--;
  s.flip = true;
  save();
  render(true);
  toast('已撤销上一次评分。');
}
function undoResult() {
  if (view !== 'result' || !report?.session) return;
  const session = report.session,
    last = session.history.at(-1);
  if (!last) return;
  const revert = () => {
    if (view !== 'result' || report.session !== session) return;
    if (checkedIn(st.days[last.d]) && !checkedIn(last.stat) && last.d !== localDay()) {
      toast('这次评分属于已签到的往日，无法撤销。');
      return;
    }
    study = session;
    view = 'study';
    undo();
  };
  // Ratings from an extra session already contain today's check-in in their
  // snapshot. Only undoing the qualifying rating rolls the check-in back.
  if (last.d === localDay() && checkedIn(st.days[last.d]) && !checkedIn(last.stat))
    confirmDo('撤销评分并取消今日签到？', '重新完成今天的任务后，可以再次签到。', '撤销并取消签到', revert, true);
  else revert();
}
function finishStudy() {
  report = {
    mode: -1,
    attempts: study.history.length,
    items: Array.from(new Map(study.history.map((h) => [h.k, { k: h.k, ok: h.g >= 2, g: h.g }])).values()),
    sec: study.seconds,
    session: study,
  };
  go('result');
}
function leave() {
  if (view === 'study') {
    go('home');
    return;
  }
  if (view === 'game') {
    if (fromPassage(game?.source)) {
      const source = game.source;
      if (mic?.url || mic?.recording)
        confirmDo('结束这一句跟读？', '本次录音不会保留。', '回到原文', () => backToPassage(source));
      else backToPassage(source);
    } else confirmDo('结束这组练习？', '已提交的答案和错词会保留。', '结束练习', () => go('lab'));
    return;
  }
  go('home');
}
function resultPage() {
  let r = report,
    studyDone = r.mode < 0,
    n = r.items.length,
    right = r.items.filter((i) => i.ok).length,
    bad = n - right,
    status = checkStatus(),
    sameDay = studyDone && r.session.history.at(-1)?.d === status.plan.day,
    more = status.plan.total > 0;
  lastDue = status.plan.nextDue;
  const progress = !sameDay
    ? ''
    : status.signed
      ? '今日已签到。'
      : status.ready
        ? '今天的背词任务已完成。'
        : !more && status.plan.later
          ? '今天稍后还有复习。'
          : '今天还差 ' + fmt(status.left) + ' 词就能签到。';
  const studyAction = more
    ? btn('begin', 'all', '继续下一组' + I('ArrowRight', 17), 'primary')
    : sameDay && status.ready
      ? btn('checkIn', status.plan.day, I('CalendarCheck', 18) + '立即签到', 'primary')
      : btn('nav', 'stats', '查看统计', 'primary');
  return `<section class="paper results animate">${art(4, 'mascot')}<h1>${studyDone ? '这一组学完了！' : r.mode === 5 ? '跟读完成！' : right === n ? '全部答对了！' : '练习完成！'}</h1>
 <p class="secondary">${studyDone ? '完成 ' + r.attempts + ' 次回想，复习安排已保存。' + progress : r.mode === 5 ? '自评通过 ' + right + ' 词，' + bad + ' 词待练。录音已清除。' : '本轮正确率 ' + pct(right, n) + '%，' + (bad ? '错词已自动收录。' : '继续保持。')}</p>
 <div class="numbers">${stat(studyDone ? '本组词数' : '答题', n)}${studyDone ? stat('认识', r.items.filter((i) => i.g === 2).length) + stat('熟悉免学', r.items.filter((i) => i.g === 3).length) : stat(r.mode === 5 ? '自评通过' : '答对', right) + stat('需巩固', bad)}${stat('用时', mmss(r.sec))}</div>
 ${prize()}<div class="resactions">${fromPassage(r.source) ? btn('radioBack', r.source, '回到原文', 'outline') : btn('nav', 'home', '返回首页', 'outline')}${bad ? btn('retry', '', studyDone ? '巩固难词' : '重练错词', 'subtle') : ''}
 ${studyDone ? studyAction : btn('again', '', '再来一组', 'primary')}</div>
 ${sameDay && canCreate(status)?creativeButton(status,"resultCreate"):""}
 <div class="apart spaced"><h3>本组单词</h3>${studyDone ? btn('undoLast', '', I('Undo2', 16) + '撤销末次评分', 'textlink') : ''}</div>
 <div class="resultlist">${r.items.map(({ k, ok, g }) => `<div class="row"><span class="${ok ? 'green' : 'red'}">${I(ok ? 'Check' : 'CircleAlert', 17)}</span>${btn('detail', k, esc(W(k)), 'resword')}<span class="ellipsis secondary">${esc(brief(k))}</span>${studyDone ? '<small>' + (g === 3 ? '熟悉 · 永久免学' : grades[g][0] + ' · ' + cardStatus(card(k))) + '</small>' : ''}${starBtn(k)}</div>`).join('')}</div></section>`;
}
function practiceContext(o) {
  return practiceSource === 'selected' ? o.source : practiceSource;
}
function useWholeLine(o) {
  return o?.fullLine ?? prefs().sentencePractice;
}
function practiceChecked(o, k) {
  return k === 'sentencePractice' ? useWholeLine(o) : prefs()[k];
}
function openPractice(mode, list = null, source = '', fullLine) {
  practiceMode = mode;
  practiceSource = list
    ? 'selected'
    : mode === 7
      ? 'sounds'
      : mode === 6
        ? piecePool(book().words).length
          ? 'book'
          : 'pieces'
        : activePool(dayStats().newKeys).length
          ? 'today'
          : activePool(dayStats().reviewKeys).length ? 'reviewed' : 'book';
  pop('practice', '', { list, source, fullLine });
}
function practiceSetup(o) {
  let selections = [
    ...(o.list ? [['selected', '当前列表']] : []),
    ['book', '当前词书 · ' + esc(book().title)],
    ...(practiceMode === 6 ? [['pieces', '全部内置词书']] : []),
    ...(practiceMode === 7 ? [['sounds', '同口音原声词组']] : []),
    ['today', '今日新学'],
    ['reviewed','今日复习'],
    ['clips', '阅读生词'],
    ['pins', '首选例句'],
    ['learned', '全部已学'],
    ['starred', '我的收藏'],
    ['errors', '错词本'],
    ['due', '待复习'],
  ];
  let n = eligible(
    practiceMode,
    practiceSource === 'selected' ? o.list : poolFor(practiceSource),
    practiceContext(o),
  ).length;
  return `${practiceMode >= 6 ? '' : `<div class="practicebar">${modes.map(([title], i) => btn('switchmode', i, art(modeArt(i)) + title, practiceMode === i ? 'chosen mode' + i : 'mode' + i)).join('')}</div>`}
 <p class="copy">${quizInfo(practiceMode)[1]}。${practiceMode === 7 ? '同一题的两种读音取自同一口音的真人录音。作答后可查看音标并逐个重听。' : practiceMode === 6 ? '仅选用能直接拼合的词。点击已选词素可以移回，答错的词会记入错词本。' : practiceMode === 5 ? '先听示范，再录音对比。可以在本机识别用词，发音由自己评估。录音不会上传或写入存档。' : practiceMode === 3 ? '每轮最多 5 对，首次配错会记入错词本。' : practiceMode === 4 ? '只使用含有适合挖空例句的词，答题后可以朗读原句。' : '答错会加入错词本，结束后可以重练。'}</p>
 ${practiceMode === 1 ? btn('earSwitch', 7, I('AudioLines', 17) + '试试多音词听辨' + I('ChevronRight', 15), 'textlink') : practiceMode === 7 && o.earBack ? btn('earSwitch', 1, I('ChevronLeft', 15) + '回到听音辨词', 'textlink') : ''}
 ${practiceMode === 5 ? `<div class="oralSettings">${[['sentencePractice', '跟读整句', '优先练首选、阅读和真人例句，缺少短句时读单词'], ['blindPractice', '先听后看', '先遮住文字和释义，录完揭晓'], ['echoCompare', '录完自动对比', '按顺序播放示范音和你的录音'], ...(canTranscribe() ? [['echoCheck', '录完自动识别', '在本机核对读出的英文，标出与示范不同的词']] : [])].map(([a, label, note]) => `<div class="settingline"><div><b>${label}</b><small class="hint">${note}</small></div>${btn(a, '', '<i></i>', 'toggle' + (practiceChecked(o, a) ? ' checked' : ''), label, 'role="switch" aria-label="' + label + '" aria-checked="' + practiceChecked(o, a) + '"')}</div>`).join('')}</div>` : ''}
 <label class="field spaced">词汇范围<select id="practiceFrom">${selections.map(([id, label]) => `<option value="${id}" ${practiceSource === id ? 'selected' : ''}>${label}（${fmt((practiceMode === 7 ? earPool : practiceMode === 6 ? piecePool : activePool)(id === 'selected' ? o.list : poolFor(id)).length)} 词）</option>`).join('')}</select></label>
 <div class="settingline"><b>练习数量</b>${tabs('practiceCount', practiceCount, [
   [5, '5'],
   [10, '10'],
   [20, '20'],
   [30, '30'],
 ])}</div>
 <p class="hint">${n ? (practiceMode === 3 && n === 1 ? '配对至少需要两个单词，请切换范围。' : '本轮从范围内随机选取 ' + Math.min(n, practiceCount) + ' 词。') : '这个范围暂无可练习的词，请切换词汇范围。'}</p>
 ${btn('play', '', '开始练习' + I('ArrowRight', 17), 'primary fill', '', n && (practiceMode !== 3 || n > 1) ? '' : 'disabled')}`;
}
function launchGame(
  mode,
  pool,
  count = practiceCount,
  source = '',
  line = prefs().sentencePractice,
  variantRetry = null,
) {
  if (!pool?.length) {
    toast('没有可以练习的词。');
    return;
  }
  let items = shuffled(eligible(mode, uniq(pool), source)).slice(0, count);
  if (!items.length) {
    toast(
      mode === 7
        ? '没有可对比的读音，请换一个范围。'
        : mode === 6
          ? '没有能直接拼合的词，请换一个范围。'
          : mode === 4
            ? '没有合适的例句，请换一个范围。'
            : '此范围已全部免学，请换一个范围。',
    );
    return;
  }
  if (mode === 3 && items.length === 1) {
    toast('配对至少需要两个不同的词。');
    return;
  }
  game = {
    mode,
    pool,
    count,
    items,
    source,
    line,
    variantRetry,
    at: 0,
    result: [],
    seconds: 0,
    choices: [],
    resolved: false,
  };
  prepare();
  go('game');
  if ([1, 5, 7].includes(mode)) readSoon(items[0], true);
}
const shortMeaning = (k) =>
  preferredSense(k)?.row?.[2].split(' · ').at(-1).split('，')[0] ||
  mean(k)
    .split('\n')[0]
    .replace(/^[a-z]+\.\s*/i, '')
    .split(/[，,；;]/)
    .slice(0, 3)
    .join('，')
    .trim()
    .slice(0, 34);
function prepare() {
  // A just-added word must not be exposed by a still-visible toast during a blind test.
  clearTimeout(toastTimer);
  $('#toast').textContent = '';
  $('#toast').classList.remove('show');
  let g = game,
    k = g.items[g.at];
  g.resolved = false;
  g.unmasked = false;
  if (g.mode === 5) {
    const explicitLine = fromPassage(g.source) && practiceLine(g.source, k);
    const hasFixedLine = !!(g.line && (explicitLine || g.source === 'clips' || st.exPins[k] || st.clips[k]?.text));
    g.voice = g.source?.startsWith('variant:')
      ? voiceBySense(k, Number(g.source.slice(8)))
      : hasFixedLine
        ? null
        : preferredSense(k);
    g.cue = explicitLine || (g.voice ? contrastExample(k, g.voice) : shadowCue(k));
    g.lineVoice = !g.voice && g.line ? exSense(k, g.cue) : null;
    g.fullLine = !!g.cue && g.line;
  }
  g.answer = '';
  g.hint = 0;
  if (g.mode === 6) {
    g.piece = makePieces(k);
    return;
  }
  if (g.mode === 7) {
    beginEar(g, k);
    return;
  }
  if (g.mode === 3) {
    let left = g.items.length - g.at,
      n = left === 6 ? 3 : Math.min(5, left),
      set = g.items.slice(g.at, g.at + n);
    g.match = {
      l: shuffled(set),
      r: shuffled(set),
      selected: null,
      matched: new Set(),
      wrong: new Set(),
      flash: null,
      locked: false,
    };
  } else if (g.mode !== 2 && g.mode !== 5) {
    let options = [k],
      defs = new Set([shortMeaning(k)]),
      used = new Set([g.mode === 4 ? clozeChoice(k) : k]);
    for (let v of distractors(g, k)) {
      if (v === k || defs.has(shortMeaning(v)) || (g.mode === 1 && IPA(v) === IPA(k))) continue;
      if (g.mode === 4) {
        let opt = clozeChoice(v);
        if (used.has(opt)) continue;
        used.add(opt);
      }
      options.push(v);
      defs.add(shortMeaning(v));
      if (options.length === 4) break;
    }
    g.choices = shuffled(options);
  }
}
function gamePage() {
  let g = game,
    k = g.items[g.at],
    mode = g.mode,
    done = g.result.length;
  let head = toolbar(quizInfo(mode)[0], done, g.items.length, g.seconds + seconds);
  if (mode === 3) return head + matchPage();
  if (mode === 5) return head + oralPage(k, g);
  if (mode === 6) return head + pieceBuilder(k, g);
  if (mode === 7) return head + earPage(k, g);
  let q =
    mode === 4
      ? clozeQuestion(k, g)
      : mode === 0
        ? `<h1 class="bigword ${W(k).length>17?'expressionLong':''}">${esc(W(k))}</h1>${pronunciation(k)}`
        : mode === 1
          ? `${btn('speak', k, I('Volume2', 35), 'listen', '重听单词')}<p class="secondary">选择你听到的单词</p>${btn('slow', k, I('Turtle', 18) + '慢速播放', 'textlink')}`
          : `<h1 class="spellmean">${esc(brief(k))}</h1>${btn('speak', k, I('Volume2', 18) + '听发音', 'link')}`;
  let choices = g.choices
    .map((v, i) =>
      btn(
        'answer',
        i,
        `<span class="letter">${'ABCD'[i]}</span><span>${mode === 4 ? clozeChoice(v) : esc(mode === 1 ? W(v) : shortMeaning(v))}</span>${g.resolved && v === k ? I('Check', 17) : ''}`,
        'choice' + (g.resolved ? (v === k ? ' correct' : v === g.answer ? ' incorrect' : '') : ''),
        '',
        g.resolved ? 'aria-disabled="true"' : '',
      ),
    )
    .join('');
  let spell = `<label class="spellfield"><input id="spelling" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" aria-label="英文拼写" placeholder="${k.includes(' ')?'输入完整词组，保留空格':'输入英文单词'}" value="${esc(g.answer)}" ${g.resolved ? 'disabled' : ''}></label>
 ${!g.resolved ? `<div class="apart"><span class="secondary">${k.length} 个字符</span>${btn('hint', '', I('Lightbulb', 16) + '提示首字母', 'textlink')}</div><div id="hintbox">${g.hint ? esc(k[0].toUpperCase() + '…') : ''}</div>` : ''}`;
  return (
    head +
    `<section class="paper sessioncard gamecard"><div class="apart"><span class="tag">第 ${g.at + 1} 题</span>${starBtn(k)}</div><div class="question animate">${q}</div>${mode === 2 ? spell : '<div class="choices">' + choices + '</div>'}
 ${
   g.resolved
     ? `<div class="feedback ${g.ok ? 'correct' : 'incorrect'}"><div><b>${g.ok ? '回答正确' : '再记一次'} · ${esc(W(k))}</b> ${speakBtn(k)}<p>${esc(brief(k))}</p></div>${btn('detail', k, '查看详情', 'link')}</div>
 ${btn('next', '', g.at + 1 === g.items.length ? '查看结果' : '下一题' + I('ArrowRight', 18), 'primary fill')}`
     : `<div class="apart spaced">${btn('skip', '', '暂时想不起来', 'textlink')}${mode === 2 ? btn('submit', '', '检查拼写', 'primary') : ''}</div>`
 }</section><div class="keyhints">${g.resolved ? keyHint('Enter', '下一题') : mode === 2 ? keyHint('Enter', '检查拼写') : keyHint('1 – 4', '选择答案') + (mode === 4 ? '' : keyHint('R', '重听'))}</div>`
  );
}
function recordGame(k, ok) {
  let g = game;
  g.result.push(g.mode === 7 ? { k, ok, variant: g.ear.target } : { k, ok });
  if (g.mode !== 3 || ok) markError(k, !ok);
  g.seconds += seconds;
  record(k, 'q', ok);
  if (g.mode === 5) {
    const d = dayEdit();
    d.spoken = (d.spoken || 0) + 1;
    if (ok) d.spokenOk = (d.spokenOk || 0) + 1;
  }
  save();
}
function answer(value) {
  let g = game;
  if (!g || g.resolved || g.mode === 3) return;
  let k = g.items[g.at];
  if (g.mode === 7) stopSpeech();
  g.answer = value;
  g.resolved = true;
  g.ok = normalize(value) === normalize(k);
  recordGame(k, g.ok);
  render();
  if (![1, 4, 7].includes(g.mode)) readSoon(k);
}
function nextQuestion() {
  let g = game;
  if (!g || !g.resolved) return;
  stopSpeech();
  if (g.mode === 5) disposeMic();
  g.at = g.result.length;
  if (g.at === g.items.length) {
    report = {
      mode: g.mode,
      items: g.result,
      sec: g.seconds,
      pool: g.pool,
      count: g.count,
      source: g.source,
      line: g.line,
    };
    go('result');
    return;
  }
  prepare();
  render(true);
  if ([1, 5, 7].includes(g.mode)) readSoon(g.items[g.at], true);
}
function matchPage() {
  let m = game.match;
  let col = (side) =>
    `<div class="matchcol">${m[side].map((k) => btn('pair', k, esc(side === 'l' ? W(k) : shortMeaning(k)), 'pair' + (m.matched.has(k) ? ' paired' : m.selected?.k === k && m.selected.side === side ? ' chosen' : m.flash?.[side] === k ? ' incorrect' : ''), '', `data-side="${side}" ${m.matched.has(k) ? 'disabled' : ''}`)).join('')}</div>`;
  return `<section class="paper sessioncard matchcard"><div class="apart"><h2>找出对应的中英文</h2><span class="tag">${m.matched.size} / ${m.l.length} 对</span></div><div class="matchcols">${col('l')}${col('r')}</div><p class="hint" role="status">${m.flash ? '配对不正确，再试一次。' : game.resolved ? '本轮配对完成！' : '先选一个单词，再选对应的释义。'}</p>
 ${game.resolved ? btn('next', '', game.result.length === game.items.length ? '查看结果' : '下一轮', 'primary fill') : ''}</section>`;
}
function pair(side, k) {
  let g = game,
    m = g?.match;
  if (!m || m.locked || m.matched.has(k)) return;
  if (!m.selected || m.selected.side === side) {
    m.selected = m.selected?.k === k ? null : { side, k };
    render();
    return;
  }
  let l = side === 'l' ? k : m.selected.k,
    r = side === 'r' ? k : m.selected.k;
  m.selected = null;
  if (l === r || shortMeaning(l) === shortMeaning(r)) {
    if (l !== r) {
      let x = m.r.indexOf(l),
        y = m.r.indexOf(r);
      [m.r[x], m.r[y]] = [m.r[y], m.r[x]];
    }
    m.matched.add(l);
    recordGame(l, !m.wrong.has(l));
    readSoon(l);
    if (m.matched.size === m.l.length) g.resolved = true;
  } else {
    m.flash = { l, r };
    m.locked = true;
    if (!m.wrong.has(l)) {
      m.wrong.add(l);
      markError(l, true);
      save();
    }
    setTimeout(() => {
      if (game?.match === m) {
        m.flash = null;
        m.locked = false;
        render();
      }
    }, 500);
  }
  render();
}

function clozeFrom(k, ex) {
  if (!ex?.[0] || ex[0].length > 240) return;
  const parts = usageParts(ex, k, data(k));
  if (parts.length !== 3 || parts[0].length + parts[2].length < 8) return;
  return { parts, solution: parts[1], cn: ex[1] || translations.get(ex[0]) || '', ex };
}
function clozeInfo(k, source = game?.source || '') {
  const chosen = clozeFrom(k, extractedSentence(k));
  if (source === 'clips' && chosen) return chosen;
  const pin = clozeFrom(k, pinnedExample(k));
  if (pin || chosen) return pin || chosen;
  const local = clozeFrom(k, courseSense(k)?.examples[0]) || clozeFrom(k, contrastExample(k)) || clozeFrom(k, data(k)?.[5]);
  if (local) return local;
  for (const ex of usageExamples[k] || []) {
    const more = clozeFrom(k, ex);
    if (more) return more;
  }
}
function originalBlanks(words) {
  return words.filter((k) => available(k) && clozeFrom(k, extractedSentence(k)));
}
function eligible(mode, pool, source = '') {
  pool = activePool(pool);
  if (mode === 6) return pool.filter(composable);
  if (mode === 7) return pool.filter(earEligible);
  if (mode !== 4) return pool;
  return pool.filter((k) => clozeInfo(k, source));
}
function clozeQuestion(k, g) {
  let info = clozeInfo(k);
  return `<div class="clozetitle">${info.ex[7]?.kind === 'read' ? (g.resolved ? '阅读摘句 · ' + esc(info.ex[7].title) : '阅读摘句 · 回想原文') : '选择符合语境的单词'}</div>
 <div class="sentence" lang="en">${esc(info.parts[0])}<span class="blank">${g.resolved ? esc(info.solution) : '  ?  '}</span>${esc(info.parts[2])}</div>
 ${g.resolved ? `<div class="row playoriginal">${btn('example', k, I('Volume2', 16) + '朗读原句', 'link')}${info.cn ? `<span class="secondary">${esc(info.cn)}</span>` : `<span>${btn('clozeTranslate', k, I('Languages', 15) + '在线翻译', 'textlink')}</span>`}</div>` : info.cn ? `<button type="button" class="textlink" ${act('clue', k)}>${I('Lightbulb', 16)}显示译文</button>` : ''}`;
}
function clozeChoice(k) {
  let w = clozeInfo(k)?.solution || W(k);
  return esc(w.toLowerCase());
}

function distractors(g, k) {
  const phrases = k.includes(' ')
    ? shuffled(Object.keys(DB).filter((v) => v.includes(' ') && v.length < 42 && v.split(' ').length <= 6)).slice(
        0,
        160,
      )
    : [];
  const sample = uniq(shuffled(g.pool.slice(0, 220)).concat(shuffled(book().words.slice(0, 230)), feature, phrases));
  const pos = (w) =>
    mean(w)
      .match(/^[a-z]+\./i)?.[0]
      .replace(/^v[ti]\./, 'v.') || '';
  const score = (v, t) => {
    let similarW = 0;
    if (g.mode === 1) {
      if (v.charAt(0) === k.charAt(0)) similarW += 2;
      if (v.slice(-2) === k.slice(-2)) similarW += 1.4;
      if (Math.abs(k.length - v.length) <= 1) similarW += 1;
    } else {
      if (pos(v) && pos(v) === pos(k)) similarW += 3;
      if (g.mode === 4) {
        const opt = clozeInfo(v)?.solution || v;
        if (t.includes(' ') && opt.includes(' '))
          similarW += 8 + (t.split(' ').length === opt.split(' ').length ? 2 : 0);
        if (opt.match(/(ing|ed|es|s|ly)$/)?.[1] === t.match(/(ing|ed|es|s|ly)$/)?.[1]) similarW += 3;
        if (Math.abs(opt.length - t.length) <= 2) similarW += 0.6;
      }
    }
    return similarW + Math.random() * 2;
  };
  const target = g.mode === 4 ? clozeInfo(k).solution : k;
  return activePool(sample)
    .map((v) => [v, score(v, target)])
    .sort((a, b) => b[1] - a[1])
    .map((o) => o[0]);
}
