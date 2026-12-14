const currentPop = () => overlay.at(-1);
function pop(type, value = '', opts = {}) {
  if (view === 'reader' && (reader?.playing >= 0 || reader?.air)) endReadingSound();
  if (view === 'game' && game?.mode === 5) {
    stopSpeech();
    if (mic?.recording || mic?.asking) {
      disposeMic();
      paintOral();
    }
  }
  if (!dialog.open) {
    dialog.showModal();
    document.body.classList.add('locked');
    dialog.append($('#toast'));
  } else if (currentPop()) {
    currentPop().scroll = $('#inside').scrollTop;
    currentPop().restoreEl = document.activeElement;
  }
  overlay.push({ type, value, ...opts });
  paintPop();
}
function popBack() {
  stopSpeech();
  remoteStop();
  endDiscovery(currentPop());
  overlay.pop();
  if (overlay.length) paintPop(true);
  else closeAll();
}
function closeAll() {
  if (dialog.open) {
    document.body.append($('#toast'));
    dialog.close();
    document.body.classList.remove('locked');
    $('#inside').innerHTML = '';
  }
  for (const o of overlay) endDiscovery(o);
  overlay = [];
  remoteStop();
}
function paintPop(back = false) {
  let o = currentPop();
  if (!o) return;
  let v = o.value,
    keys,
    t = '',
    body = '',
    size = '',
    focus = '';
  switch (o.type) {
    case 'pronGuide':
      t = '发音要点';
      body = ipaPage(o);
      size = 'wide';
      break;
    case 'families':
      t = '词根词缀';
      body = catalogPage(o);
      size = 'wide';
      break;
    case 'family':
      t = '一起记单词';
      body = familyDetail(o);
      size = 'wide';
      break;
    case 'dictation':
      t = '原声听写';
      body = dictationView(o);
      size = 'wide';
      focus = '#heardText';
      break;
    case 'discovery':
      t = '联网找文章';
      body = discoverPanel(o);
      size = 'wide';
      focus = '#webKeyword';
      break;
    case 'readingCenter':
      t = '文章库';
      body = readingCenterPage(o);
      size = 'wide';
      break;
    case 'allEx':
      t = '情境例句';
      body = sentenceList(v);
      size = 'wide';
      break;
    case 'detail':
      t = '单词详情';
      body = details(v);
      size = 'wide';
      break;
    case 'note':
      t = '记忆笔记';
      body = `<div class="notehead">${esc(W(v))}</div><p class="secondary">${esc(brief(v))}</p><textarea id="noteval" maxlength="1600" placeholder="写下联想、搭配，或自己造一个句子…" aria-label="记忆笔记">${esc(st.notes[v])}</textarea>${btn('savenote', v, '保存笔记', 'primary fill')}`;
      focus = '#noteval';
      break;
    case 'search':
      t = '查单词';
      focus = '#q';
      size = 'wide';
      body =
        findField('q', '输入英文单词、短语或中文', o.q || '') +
        '<div id="searchresults">' +
        searchBlock(o.q || '') +
        '</div>';
      break;
    case 'guide':
      t = '使用指南';
      body = guide();
      size = 'wide';
      break;
    case 'settings':
      t = '设置';
      body = settings();
      break;
    case 'plan':
      t = '学习计划';
      body = planForm();
      break;
    case 'postcard':
      t = '海岛明信片';
      body = postcard(+v);
      size = 'wide';
      break;
    case 'profile':
      t = '我的小岛';
      body = profile();
      break;
    case 'date': {
      t = shortDate(dayDate(v)) + ' · 星期' + '日一二三四五六'[dayDate(v).getDay()];
      let d = dayStats(v),
        due =
          v === localDay()
            ? tasks().due
            : Object.keys(st.cards).filter(
                (k) => !card(k).retired && !pendingClip(k) && localDay(card(k).due) === v && v > localDay(),
              );
      body = `${v <= localDay() ? summary(d) : ''}${d.keys.length ? '<h3 class="spaced">当天学过</h3>' + wordRows(d.keys) : v <= localDay() && !d.readings?.length ? '<p class="hint">这一天还没有学习记录。</p>' : ''}${readingRows(d, v)}
  ${due.length ? `<div class="apart spaced"><h3>计划复习 · ${due.length} 词</h3>${v === localDay() && tasks().due.length ? btn('begin', 'due', '开始复习', 'link') : ''}</div>${wordRows(due)}` : v > localDay() ? '<p class="hint">这一天暂时没有安排复习。</p>' : ''}`;
      break;
    }
    case 'scheduleInfo':
      t = '复习安排';
      body = scheduleInfo();
      break;
    case 'online':
      t = '在线词典';
      size = 'wide';
      body = `<h2 class="onlinehead">${esc(v)}${speakBtn(v, 'round')}</h2><div id="onlineBody"><div class="waiting">正在查询词典…</div></div>`;
      break;
    case 'listenSetup':
      t = '播放设置';
      body = listeningForm(o);
      break;
    case 'tracklist':
      t = '播放列表';
      body = tracks();
      break;
    case 'practice':
      t = quizInfo(practiceMode)[0];
      body = practiceSetup(o);
      break;
    case 'read':
      t = '阅读摘词';
      size = 'xwide';
      body = readingForm();
      break;
    case 'editor':
      t = editor.id ? '编辑词书' : '自建词书';
      body = editorForm();
      size = 'wide';
      break;
    case 'confirm':
      t = o.title;
      body =
        '<p class="copy">' +
        esc(o.message) +
        '</p><div class="row confirm">' +
        btn('back', '', '取消', 'outline') +
        btn('confirm', '', esc(o.yes || '确定'), o.danger ? 'danger' : 'primary') +
        '</div>';
      break;
    case 'credits':
      t = '关于词屿';
      body = `<div class="about"><img width="54" src="${IMG.logo}" alt=""><div><h2>词屿</h2><span>2.0 · ${desk ? 'Windows 桌面版' : '便携网页版'} · ${fmt(searchKeys.length)} 词</span></div></div><p class="copy">词书由开放词典标签和主题词表整理。多义词的例句可能只涉及其中一个含义，重要用法请对照在线词典。词书、录音和例句的来源见下方。</p><pre class="licenses">${esc(NOTICES)}</pre>`;
      size = 'wide';
      break;
  }
  dialog.className = size;
  $('#inside').innerHTML =
    `<div class="pophead apart"><div class="row">${overlay.length > 1 ? iconBtn('back', '', 'ArrowLeft', '返回') : ''}<h2 id="dlgtitle">${esc(t)}</h2></div>${iconBtn('close', '', 'X', '关闭', '', 21)}</div><div class="popbody">${body}</div>`;
  $('#inside').scrollTop = back ? o.scroll || 0 : 0;
  let target = focus ? $(focus) : $('[data-act=close]', dialog);
  if (target) {
    target.focus({ preventScroll: true });
    if (focus && back) target.setSelectionRange?.(target.value.length, target.value.length);
  }
  if (o.type === 'online') onlineLookup(v);
  if (o.type === 'editor' && editor.text) testEntries();
}
const confirmDo = (title, message, yes, cb, danger = false) => pop('confirm', '', { title, message, yes, cb, danger });
function wordRows(keys) {
  return (
    '<div class="rows">' +
    keys
      .slice(0, 200)
      .map((k) => wordRow(k))
      .join('') +
    '</div>' +
    (keys.length > 200 ? '<div class="hint">仅预览前 200 个单词。</div>' : '')
  );
}
function searchBlock(q) {
  if (!normalize(q)) {
    let recent = st.recent.filter(known);
    return `${recent.length ? `<div class="apart spaced"><h3>最近查询</h3>${btn('clearRecent', '', '清空', 'textlink')}</div>${chips(recent)}` : ''}<h3 class="spaced">推荐查词</h3>${chips(uniq([featureWord(), 'island', 'approach', 'perspective', 'focus', 'journey', 'harbor']))}<p class="hint">本机词典收录 ${fmt(searchKeys.length)} 个词条，支持用中文搜索释义。</p>`;
  }
  let k = normalize(q),
    m = matchWords(k, searchKeys, 40);
  if (formsIndex[k]) m = uniq([formsIndex[k], ...m]);
  return `<div class="apart spaced"><span class="secondary">${m.length ? '本地词典' : '没有匹配的本地词条'}</span>${canQuery(k) ? btn('online', k, I('Globe2', 16) + '联网查词', 'link') : ''}</div>${m.length ? wordRows(m) : '<p class="hint">试试英文原形，也可以在自建词书时补充释义。</p>'}`;
}
const chips = (keys) => `<div class="chips">${keys.map((k) => btn('detail', k, esc(W(k)))).join('')}</div>`;
const credit = (ex) =>
  !ex[4]
    ? `Tatoeba · ${ex[3]} (#${ex[2]}, https://tatoeba.org/en/sentences/show/${ex[2]}) · CC BY 2.0 FR https://creativecommons.org/licenses/by/2.0/fr/`
    : `Tatoeba · ${ex[3]} (#${ex[2]}, https://tatoeba.org/en/sentences/show/${ex[2]}) / ${ex[5]} (#${ex[4]}, https://tatoeba.org/en/sentences/show/${ex[4]}) · 中文经简体转换 · CC BY 2.0 FR https://creativecommons.org/licenses/by/2.0/fr/`;
function formatDef(s) {
  let m = s.match(/^([a-z]{1,6}\.)\s*(.*)$/i);
  return m ? `<span class="pos">${esc(m[1])}</span>${esc(m[2])}` : esc(s);
}
function pronunciation(k) {
  const r = data(k),
    txt =
      preferredSense(k)?.clip?.accent ||
      (r[1] && r[2] ? (prefs().accent === 'uk' ? '英' : '美') : r[1] ? '美' : r[2] ? '英' : '');
  return `<div class="pronline">${txt ? '<span class="tiny">' + txt + '</span>' : ''}<span class="phon">${esc(IPA(k))}</span>${speakBtn(k, 'round', 18)}${iconBtn('slow', k, 'Turtle', '慢速朗读', 'slow', 19)}${soundStatus()}</div>`;
}
function definitions(k, full = false) {
  const r = data(k),
    ex = r[5];
  let forms = map0(),
    labels = {
      s: '复数',
      i: '现在分词',
      3: '第三人称单数',
      p: '过去式',
      d: '过去分词',
      t: '最高级',
      r: '比较级',
      0: '原形',
    };
  for (let part of r[4].split('/')) {
    let [code, w] = part.split(':');
    if (labels[code] && w && w !== k) (forms[w] ??= []).push(labels[code]);
  }
  return `${contextAudioTag(preferredSense(k))}<div class="meanings">${mean(k)
    .split('\n')
    .map((v) => '<div>' + formatDef(v) + '</div>')
    .join('')}</div>
 ${sampleBox(k, full)}
 ${morphology(k, full)}
 ${r[6] ? `<div class="phrase"><span>搭配</span>${esc(r[6])}</div>` : ''}
 ${!ex && r[7] ? '<div class="gloss">' + esc(r[7]) + '</div>' : ''}
 ${st.notes[k] ? btn('note', k, I('PencilLine', 16) + esc(st.notes[k]), 'mynote') : ''}
 ${
   full
     ? `${
         Object.keys(forms).length
           ? '<div class="forms">' +
             Object.keys(forms)
               .map((f) => '<span><small>' + esc(forms[f].join(' / ')) + '</small>' + esc(f) + '</span>')
               .join('') +
             '</div>'
           : ''
       }
 ${examplesFor(k).length ? btn('allEx', k, '全部例句与出处' + I('ChevronRight', 14), 'textlink allExLink') : ''}`
     : ''
 }`;
}
function details(k) {
  let c = card(k);
  return `<div class="apart"><h2 class="detailword">${esc(W(k))}</h2><div class="row">${iconBtn('note', k, 'PencilLine', '写笔记')}${starBtn(k)}</div></div>
 ${pronunciation(k)}${extraPronunciation(k)}<div class="tags">${(bookIndex[k] || [])
   .slice(0, 7)
   .map((id) => '<span class="tag">' + esc(book(id).code) + '</span>')
   .join('')}</div>
 ${definitions(k, true)}
 ${
   c?.retired
     ? `<section class="memory"><div class="apart"><b>熟悉 · 永久免学</b>${btn('restoreWord', k, '恢复学习', 'link')}</div><p class="hint">已从学习、复习、练习和随身听中移除。</p></section>`
     : c
       ? `<section class="memory"><div class="apart"><b>${mastered(c) ? '已掌握' : c.step < 0 ? '重新学习' : '复习阶段 ' + (c.step + 1)}</b>${btn('scheduleInfo', '', '间隔说明' + I('ChevronRight', 15), 'link')}</div>
 <div class="row mini">已学 ${c.count} 次 · 忘记 ${c.lapses} 次 · ${c.relearn ? cardStatus(c) : pendingClip(k) ? '已加入今日学习' : c.due <= Date.now() ? '待复习' : '下次复习 ' + when(c.due)}</div><div class="retained"><small>模型估计保持率</small>${bar(retention(c), 1)}<b>${pct(retention(c), 1)}%</b></div></section>`
       : ''
 }
 <div class="detailactions">${btn('note', k, I('PencilLine', 16) + (st.notes[k] ? '修改笔记' : '写笔记'), 'outline')}${canQuery(k) ? btn('online', k, I('Globe2', 16) + '在线词典', 'subtle') : ''}${!c && view !== 'study' && view !== 'game' ? (pendingClip(k) ? btn('removeClip', k, '取消今日加学', 'outline') : btn('addPlan', k, '加入今日学习', 'primary')) : ''}</div>`;
}
function profile() {
  return `<div class="avatarselect">${[4, 5, 0, 1, 2, 3].map((i) => btn('chooseAvatar', i, art(i), prefs().avatar === i ? 'selected' : '', '头像 ' + (i + 1))).join('')}</div><label class="field">昵称<input maxlength="12" id="nickname" value="${esc(prefs().name)}"></label>
 <div class="numbers">${stat('连续学习', streak(), ' 天')}${stat('已学', Object.keys(st.cards).length, ' 词')}${stat('收藏', poolFor('starred').length, ' 词')}</div>${btn('saveProfile', '', '保存资料', 'primary fill')}${album(true)}`;
}
function settings() {
  return `<div class="settingline"><b>外观</b>${tabs('theme', prefs().theme, [
    ['light', '浅色'],
    ['dark', '深色'],
    ['auto', '跟随系统'],
  ])}</div>
 <div class="settingline"><b>学习时自动读词</b>${btn('auto', '', `<i></i>`, 'toggle' + (prefs().auto ? ' checked' : ''), '自动读词', 'role="switch" aria-checked="' + prefs().auto + '"')}</div>
 <div class="settingline"><b>首选发音</b>${tabs('accent', prefs().accent, [
   ['us', '美式'],
   ['uk', '英式'],
 ])}</div>
 <div class="settingline"><b>朗读语速</b><div class="row">${btn('testvoice', '', I('Volume2', 16) + '试听', 'link')}<select aria-label="朗读语速" id="speed">${[0.7, 0.85, 1, 1.15, 1.3].map((n) => '<option ' + (n === prefs().speed ? 'selected' : '') + ' value="' + n + '">' + n + ' ×</option>').join('')}</select></div></div>
 <label class="settingline"><b>发音来源</b><select id="audioSource" aria-label="发音来源">${[
   ['oxford', '牛津词典优先'],
   ['online', 'Google 词典优先'],
   ['youdao', '有道词典优先'],
   ['device', '仅设备语音'],
 ]
   .map(([k, t]) => `<option value="${k}" ${prefs().audio === k ? 'selected' : ''}>${t}</option>`)
   .join('')}</select></label>
 ${narratorControls()}
 ${prefs().audio !== 'device' ? `<div class="settingline"><b>例句优先播真人录音</b>${btn('humanFirst', '', '<i></i>', 'toggle' + (prefs().humanFirst ? ' checked' : ''), '例句优先播真人录音', 'role="switch" aria-checked="' + prefs().humanFirst + '"')}</div>` : ''}
 <div class="voiceNote">${soundStatus()}
 <p class="hint">${prefs().audio === 'device' ? '仅用本机声音和内置原声，不发送朗读请求。' : prefs().humanFirst ? '有真人录音时先播原声，包括 Tatoeba 例句和 VOA 摘句。' : '例句默认使用合成声音，可在例句列表选听真人版。'}${desk ? '切换首选发音可选英美声线，适用于合成例句和文章。' : ''}</p>
 <details class="source"><summary>声音来源与隐私</summary>
 <p>单词默认先查牛津词典，缺音时尝试 Google 词典和有道。多音词的分义录音按旁注标明口音。${desk ? 'Heart、Michael、Emma 和 George 由本机合成，首次生成需稍等。' : ''}合成失败时会按设置尝试其他声音。选用网络音源时，会发送所读的单词或句子，包括自建内容。选择「仅设备语音」可关闭朗读联网请求。</p></details></div>
 <div class="settingline"><b>每日阅读联网更新</b>${btn('articles', '', '<i></i>', 'toggle' + (prefs().articles ? ' checked' : ''), '联网更新每日阅读', 'role="switch" aria-checked="' + prefs().articles + '"')}</div>
 ${btn('plan', '', I('SlidersHorizontal', 18) + '学习计划<span>' + prefs().goal + ' 词 / 天</span>' + I('ChevronRight', 16), 'settingline')}
 ${btn('scheduleInfo', '', I('History', 18) + '复习安排<span></span>' + I('ChevronRight', 16), 'settingline')}
 <h3 class="spaced">数据管理</h3><p class="hint">进度保存在${desk ? '本机的词屿数据目录' : '当前浏览器中'}。更换设备、浏览器或版本前，请先导出备份。在线查词只提交正在查询的词。</p>
 <div class="row backbuttons">${btn('backup', '', I('Download', 17) + '导出备份', 'outline')}${btn('restore', '', I('Upload', 17) + '恢复备份', 'outline')}<input hidden type="file" id="backupfile" accept=".json"></div>
 ${btn('guide', '', I('BookOpen', 17) + '使用指南与快捷键<span></span>' + I('ChevronRight', 16), 'settingline')}
 ${btn('credits', '', I('Info', 17) + '关于词屿与数据来源<span>2.0</span>' + I('ChevronRight', 16), 'settingline')}`;
}
function planForm() {
  return `<div class="currentline">${cover(book(), true)}<div><h3>${esc(book().title)}</h3><span class="hint">剩余 ${fmt(book().words.length - countBook(book()))} 词</span></div>${btn('nav', 'books', '切换词书', 'link')}</div>
 <div class="apart spaced"><h3>每日新词</h3><div class="row"><input id="goal" type="number" min="0" max="200" value="${prefs().goal}" aria-label="每日新词数量">词</div></div>
 ${tabs('goal', prefs().goal, [
   [0, '只复习'],
   [10, '10'],
   [20, '20'],
   [30, '30'],
   [50, '50'],
   [100, '100'],
 ])}
 <p class="hint" id="goalhint">${estimate(prefs().goal)}</p>
 <label class="settingline"><b>每组词数</b><select id="batch">${[5, 10, 20, 30, 50].map((n) => '<option ' + (prefs().batch === n ? 'selected' : '') + ' value="' + n + '">' + n + ' 词</option>').join('')}</select></label>
 <label class="settingline"><b>新词顺序</b><select id="order">${[
   ['smart', '词书推荐'],
   ['az', '字母顺序'],
   ['random', '随机顺序'],
 ]
   .map(([k, l]) => '<option ' + (prefs().order === k ? 'selected' : '') + ' value="' + k + '">' + l + '</option>')
   .join('')}</select></label>
 <label class="settingline"><b>复习强度</b><select id="target">${[
   [80, '轻松 · 80%'],
   [85, '标准 · 85%'],
   [90, '强化 · 90%'],
 ]
   .map(([n, l]) => '<option ' + (prefs().target === n ? 'selected' : '') + ' value="' + n + '">' + l + '</option>')
   .join('')}</select></label>
 <p class="hint">百分比为模型的目标保持率。目标越高，复习越频繁，从下次评分起生效。所有词书共享每日新词额度，到期复习优先。</p>
 ${btn('savePlan', '', '保存计划', 'primary fill')}`;
}
function estimate(goal) {
  const n = book().words.length - countBook(book());
  return goal > 0 && goal <= 200
    ? '按当前进度，约 ' + Math.ceil(n / goal) + ' 天学完剩余新词。'
    : '可输入 0 至 200 的整数。设为 0 时只安排复习。';
}
function scheduleInfo() {
  const due = tasks().due.length;
  return `<div class="apart"><h3>当前到期 ${due} 词</h3>${due ? btn('begin', 'due', '开始复习', 'link') : ''}</div>
 ${forecast()}<h3 class="spaced">遗忘曲线与间隔复习</h3>
 <p class="copy">点「遗忘」或「模糊」后，这个词会在本组反复出现，直到连续点两次「认识」。中途再选「遗忘」或「模糊」会重新计数。退出后仍保留重学进度。点「熟悉」会永久免学，可到单词本恢复。</p>
 <div id="curveBox">${curvePreview()}</div><div class="steps">${STAGES.slice(0, 7)
   .map((n) => '<span>' + n + ' 天</span>')
   .join('')}</div>
 <p class="copy">上方是标准强度下连续选择「认识」的间隔。天数按本地日历计算。漏学的词会留在队列中，系统优先安排较容易遗忘的词，换书也不丢失进度。</p>
 <details class="source"><summary>了解计算方式</summary>模型以 R(t) = exp(−t/S) 估算记忆保持率，t 是距离上次评分的时间，S 是记忆稳定性。系统根据阶段、难度和迟复习后能否记起估计 S，并按目标保持率求得间隔。天数与参数是软件的经验设定，不能精确测量个人记忆。掌握的词仍会定期出现。</details>`;
}

function editList(id = '', words = [], title = '') {
  let b = id ? book(id) : null;
  editor = {
    id,
    title: b?.title || title,
    text: b
      ? b.words
          .map((k) => {
            let e = st.extra[k];
            return e ? [k, e[3].replace(/\n/g, '；'), e[5]?.[0] || '', e[5]?.[1] || ''].join('\t') : k;
          })
          .join('\n')
      : words.join('\n'),
  };
  pop('editor');
}
function editorForm() {
  return `<label class="field">词书名称<input id="bookName" maxlength="32" placeholder="例如，每周阅读生词" value="${esc(editor.title)}"></label>
 <div class="apart spaced"><b>单词列表</b>${btn('importcsv', '', I('FileUp', 16) + '导入 CSV / TXT', 'link')}<input type="file" hidden id="wordfile" accept=".csv,.txt,.tsv"></div>
 <p class="hint">每行一个英文单词，自动匹配本地释义。也可按「单词、释义、英文例句、例句翻译」的顺序，用制表符、英文逗号或竖线分隔。后两列可省略。</p>
 <textarea id="entries" spellcheck="false" placeholder="journey&#10;explore&#10;take a break|休息一下" aria-label="单词列表">${esc(editor.text)}</textarea>
 <div class="apart"><span class="hint">自填释义将用于同名词条，保留已有学习记录。</span>${btn('template', '', '下载模板', 'link')}</div>
 <div id="parsemsg"></div><div class="row editorActions">${editor.id ? btn('deletebook', editor.id, '删除词书', 'textlink red') : ''}${btn('savebook', '', editor.id ? '保存词书' : '创建并选用', 'primary')}</div>`;
}
function testEntries() {
  editor.text = $('#entries').value;
  editor.title = $('#bookName').value.trim();
  let msg = $('#parsemsg');
  try {
    let r = parseList(editor.text, known);
    msg.innerHTML = `<p class="hint">可导入 ${r.items.length} 词${r.dupes ? '，重复 ' + r.dupes + ' 词已合并' : ''}。${r.issues.length ? '<span class="red">有 ' + r.issues.length + ' 行需要补充释义或修正格式，如 ' + esc(r.issues.slice(0, 4).join('、')) + '。</span>' : ''}</p>`;
    return r;
  } catch (e) {
    msg.innerHTML = '<p class="hint red">' + esc(e.message) + '</p>';
    return null;
  }
}
function saveBook() {
  let r = testEntries();
  if (!editor.title) {
    toast('请填写词书名称。');
    $('#bookName').focus();
    return;
  }
  if (!r || r.issues.length || !r.items.length) {
    toast('请检查词表，未收录的词需要填写释义。');
    return;
  }
  if (r.items.length > 10000 || (!editor.id && st.custom.length >= 500)) {
    toast('每本最多 10,000 词，最多 500 本自建词书。');
    return;
  }
  let overrides = r.items.filter(
    ([k, d, e]) => known(k) && ((d && d !== mean(k).replace(/\n/g, '；')) || (e && e !== data(k)[5]?.[0])),
  );
  const finish = () => {
    let b = makeBook(
      editor.title,
      r.items.map((a) => a[0]),
      editor.id || undefined,
    );
    for (let [k, d, en, cn] of r.items)
      if (d || en) {
        let prev = data(k),
          s = prev?.slice() || [k, '', '', '', '', null, '', ''];
        if (d) s[3] = d;
        if (en) s[5] = [en, cn];
        st.extra[k] = s;
      }
    if (editor.id) st.custom = st.custom.map((z) => (z.id === b.id ? b : z));
    else {
      st.custom.unshift(b);
      prefs().book = b.id;
    }
    indexWords();
    save();
    closeAll();
    go('books');
    bookFilter = '自建词书';
    render();
    toast(editor.id ? '已更新词书' : '新词书已选用。');
  };
  if (overrides.length)
    confirmDo(
      '更新已有词条',
      '有 ' + overrides.length + ' 个词条已有释义或例句。更新后，其他词书里也会显示你填写的内容。',
      '继续保存',
      finish,
    );
  else finish();
}
function readingForm() {
  return `<p class="copy">粘贴一段英文，点选想学的词。文章只在本机分析，词形会尽量还原为原形。</p>
 <textarea id="article" spellcheck="false" maxlength="24000" aria-label="英文文章" placeholder="将英文文章粘贴到这里…">${esc(reading)}</textarea>
 <div class="apart">${btn('sample', '', '试用示例文章', 'link')}${btn('extract', '', I('ScanText', 17) + '提取单词', 'subtle compact')}</div>
 <div id="candidates">${picked.length ? readingWords() : ''}</div>
 <div id="pickedFooter">${readerFooter()}</div>`;
}
function extract() {
  reading = $('#article').value.trim();
  let words =
    reading
      .toLowerCase()
      .replace(/[’]/g, "'")
      .match(/[a-z]+(?:[-'][a-z]+)*/g) || [];
  let stop = new Set(
    'a i at to am be is are was were do does have as my for it in on the so if you this we they will and an but he she by or of that me his her its our had can their with from there has us them were when what who out then been about how not him your into did than these here just up'.split(
      ' ',
    ),
  );
  picked = uniq(words.map(resolveWord))
    .filter((k) => k && !stop.has(k))
    .slice(0, 400)
    .map((k) => ({ k, on: !card(k) }));
  $('#candidates').innerHTML = picked.length
    ? readingWords()
    : '<p class="hint">没有找到可收录的词。可以试试其他英文段落。</p>';
  $('#pickedFooter').innerHTML = readerFooter();
}
function readingWords() {
  return `<div class="apart spaced"><b>已提取 ${picked.length} 词</b><div class="row">${btn('pickall', 'new', '只选未学', 'link')}${btn('pickall', 'all', '全选', 'link')}${btn('pickall', 'none', '清空', 'textlink')}</div></div>
 <div class="readerwords">${picked.map(({ k, on }) => `<div class="row"><label><input type="checkbox" data-pick="${esc(k)}" ${on ? 'checked' : ''}><b>${esc(W(k))}</b>${card(k) ? '<span class="tag">已学</span>' : ''}<span class="ellipsis secondary">${esc(brief(k))}</span></label>${speakBtn(k)}${iconBtn('detail', k, 'ChevronRight', '查看释义')}</div>`).join('')}</div><p class="hint">仅列出前 400 个可识别词，已略去部分常见虚词。</p>`;
}
function readerFooter() {
  let n = picked.filter((x) => x.on).length;
  return picked.length
    ? `<div class="apart spaced"><span>已选 ${n} 词</span><div class="row actions">${btn('collect', '', '批量收藏', 'outline compact')}${btn('createPicked', '', '生成词书', 'primary compact')}</div></div>`
    : '';
}
async function readFile(f, backup) {
  if (!f) return;
  try {
    if (f.size > (backup ? 24 : 4) * 1024 * 1024) throw Error('文件过大，请检查后再试。');
    let text = await f.text();
    if (backup) {
      let obj = checkData(JSON.parse(text.replace(/^\uFEFF/, '')));
      confirmDo(
        '恢复学习备份',
        '备份中有 ' +
          Object.keys(obj.cards).length +
          ' 个已学单词、' +
          obj.custom.length +
          ' 本自建词书。恢复会替换当前学习进度、笔记和设置。',
        '恢复备份',
        () => {
          obj.stamp = st.stamp;
          st = obj;
          articleLookup = null;
          recommendations = null;
          dailyFeeds.clear();
          try {
            localStorage.removeItem('Ciyu.articles.v2');
            localStorage.removeItem(offeredKey);
          } catch {}
          indexWords();
          save();
          theme();
          wordOffset = 0;
          go('home');
          toast('备份已恢复。');
        },
        true,
      );
    } else {
      if (text.includes('\uFFFD')) text = new TextDecoder('gb18030').decode(await f.arrayBuffer());
      $('#entries').value = text;
      testEntries();
    }
  } catch (e) {
    toast(backup ? '备份无效或无法读取，已保留原进度。' : '无法读取词表，请使用 CSV 或 TXT。');
  }
}

function curvePreview(level = prefs().target) {
  let start = dayDate(localDay()).getTime(),
    next = start,
    c = null,
    events = [],
    days = 0;
  for (let i = 0; i < 4; i++) {
    c = schedule(c, 2, next, level);
    events.push({ n: days, card: c });
    days += c.days;
    next = c.due;
  }
  let width = 364,
    height = 114,
    baseX = 37,
    baseY = 15,
    point = (x, y) => (baseX + (width * x) / days).toFixed(2) + ',' + (baseY + height * (1 - y)).toFixed(2);
  function segment(x, len, stability) {
    return Array.from({ length: 40 }, (_, i) =>
      point(x + (len * i) / 39, Math.exp(-((len * i) / 39) / stability)),
    ).join(' ');
  }
  let lines = events.map(({ n, card }) => segment(n, card.days, card.stability)).join(' ');
  const nodes = events.map((r) => r.n).concat(days);
  return `<div class="apart"><b>复习间隔模拟</b>${tabs('simulate', level, [
    [80, '80%'],
    [85, '85%'],
    [90, '90%'],
  ])}</div>
 <div class="curvekey"><span></span>按时复习<i></i>只学一次</div>
 <svg role="img" class="curve" viewBox="0 0 428 162" aria-label="连续认识时的遗忘曲线示意图">
 ${[0, 0.5, 1].map((v) => `<line x1="37" x2="401" y1="${baseY + height * (1 - v)}" y2="${baseY + height * (1 - v)}" stroke="var(--line)"/><text x="29" y="${baseY + 4 + height * (1 - v)}" text-anchor="end">${v * 100}%</text>`).join('')}
 <polyline points="${segment(0, days, events[0].card.stability)}" stroke="#e8a241" stroke-width="2.4" fill="none" stroke-dasharray="5 4"/>
 <polyline points="${lines}" stroke="var(--green)" stroke-width="2.6" stroke-linejoin="round" fill="none"/>
 ${nodes.map((x, i) => `<circle cx="${baseX + (width * x) / days}" cy="${baseY + (i === 4 ? height * (1 - level / 100) : 0)}" r="4" fill="var(--green)"/><text x="${baseX + (width * x) / days}" y="150" text-anchor="middle">${x}${i === 4 ? ' 天' : ''}</text>`).join('')}</svg>
 <p class="hint">假设每次都选「认识」，前四次复习在第 ${nodes.slice(1).join('、')} 天。切换目标保持率可预览变化，不会修改学习计划。</p>`;
}

function guide() {
  const sections = [
    [
      '怎么开始第一组学习？',
      '在首页点「切换词书」选择一本词书，点「调整计划」设置每天的新词数和分组大小。没有把握时先选 10 个新词一组。点击「开始学习」后，会先复习到期词，再学新词。每评一个词就保存一次。',
    ],
    [
      '怎样评价记忆？',
      '先回想，再看释义。「遗忘」和「模糊」的词会在本组重现，需连续两次选「认识」。直接选「认识」按天复习。「熟悉」让单词永久免学，点错可撤销，也可在单词本恢复。',
    ],
    [
      '点过遗忘的词还要练几次？',
      '同一词需要连续选两次「认识」。中途再选「模糊」或「遗忘」，计数会重新开始。剩一个词时会立即再练。退出、切换词书或跨日后，未完成的词仍排在待复习里。首页点「只练这些词」可接着重学，不会掺入新词。按 Z 可以撤销误选。',
    ],
    [
      '怎么把文章里的生词加入今天？',
      '首页按词书难度每天推荐一至三篇，默认是两篇英文百科节选和一篇 VOA 往期节目。难度参考句长和用词。打开「文章库」可调难度、收藏文章，在搜索框输入中文或英文，点「联网找文」可搜索库外的主题。看到「同主题」时可以切换简明英语版和标准英语版，两篇来源各自记录已读和生词。点正文单词查释义，也可以点「选词组」，再点同句里的另一个词，选 2 至 8 个连续单词。确认释义后点「加入今日学习」。加学词会带上原句，新词另计，不占词书计划的名额。当天也可以把学过的词提前加入复习。',
    ],
    [
      '怎么练原声精听和听写？',
      '在首页或「文章库」打开「VOA 原声精听」。点下方的倍速键调整速度，「单句」可以循环当前句。每句都能查看译文、听写或跟读。听写会对照原文标出漏词和拼写差异。离开后会保留播放进度。在「文章库」的「推荐偏好」可以选择每天一到三篇。每天一篇时推荐英文百科，选两篇或三篇时可搭配一篇精听。',
    ],
    [
      '如何练口语？',
      '打开「口语跟读」，先听示范，再跟着读。可以切到「练整句」，优先复述首选例句、阅读原句或有原声的短句。点录音后授权麦克风，单词可录 8 秒，整句通常可录 20 秒，较长的原声句子会多留一些时间。「先听后看」会在录完后揭晓文字。点「识别我读的英文」，可以在本机核对听到的词。点不同的示范词可重听。可打开「录完自动对比」和「录完自动识别」。识别会受口音和环境影响，同音词、数字和缩写也可能有偏差。对比自己的录音和示范，按实际情况自评。可以只跟读不录音，或在「词汇范围」只选阅读生词。',
    ],
    [
      '例句和拆词怎样使用？',
      '翻卡后点「换一句」切换语境，点「全部」可听更多例句、查看出处。每个单词可选一句「设为首选」。在「单词本」进入「首选例句」可以搜索句子、跟读整句或随身听。「真人原声」来自对应句子的贡献者，其他句子由语音引擎合成。单词详情可核听英美发音，部分多音词可按词义试听。可从查词页点「跟读此音」对比两种读音，核对重音和元音。同形词的语音转写无法区分读法，需听录音判断。「发音要点」可以点音标看发音方法，再听对照词。详情里的「词源线索」可以展开看出处与参考译文。在「练习室」打开「词根词缀」查找带有同一词素的词，也能点卡片上的带下划线词素查看整组。拆词和关联词用于记忆，词素的拼写、含义可能随组合发生变化。',
    ],
    [
      '如何分辨同一个单词的不同读音？',
      '打开「练习室」里的「多音词听辨」，或从「听音辨词」切换过去。听单词，选择读法相同的例句。两条录音口音相同，读法不同。答完可以分别重听、对照音标和中文释义。重练错词时会再次播放刚才听错的那个读音。想专门练一个发音，可以打开详情点「跟读此音」或「设为常练」。',
    ],
    [
      '如何练习构词和拼写？',
      '打开「练习室」里的「词素拼词」，从词书、阅读生词、收藏或错词本中选题。依次点击词素，拼出释义对应的单词。点已选词素可移回。数字键选取，退格撤销，R 听读音，回车检查。也可以在「词根词缀」里打开一个词族，再选「拼词」。只练能按给出的词形直接拼合的词。需要变形的词可以先看讲解，再做拼写练习。',
    ],
    [
      '如何切换英语声音？',
      '在「设置」里切换英美发音和词典音源。普通词默认先试牛津词典，找不到可用录音时换用其他音源。多音词的分义读音和真人例句有各自的口音，请查看播放旁的实际来源。' +
        (desk
          ? '桌面版还能为英美合成语音分别选择声线。首次合成需要一点时间。'
          : '网页版的合成效果受网络、浏览器和设备已安装的声音影响。'),
    ],
    [
      '换词书或漏学几天会怎样？',
      '所有词书共用同一份学习记录。同一个单词学一次就会在相关词书中标为已学。每日新词数也跨书累计。漏掉的复习会保留，重新打开后优先安排。想先清完复习，可把每日新词调为 0。',
    ],
    [
      '收藏和错词有什么区别？',
      '星标用于收藏。学习时选择「遗忘」或练习答错会进入错词本，连续答对或记得两次即可移出。练习不改复习日期，随身听也不替你评分。',
    ],
    [
      '怎样制作自己的词书？',
      '在「词书馆」点「自建词书」，粘贴英文单词，每行一个。词典没有的词可以按 take a break|休息一下 填写。也可导入 CSV、TSV 或 TXT。阅读摘词会从文章中提取可识别的词，让你勾选后建书。',
    ],
    [
      '在哪里查看曲线和邮票？',
      '打开「学习统计」，点「复习原理」预览不同强度的间隔。统计页下方是海岛集邮册，点亮的邮票可以保存为纪念明信片。点击右上角头像更改昵称和头像。',
    ],
    [
      '哪些功能会联网？录音会上传吗？',
      '开启每日联网更新时，首页会尝试获取维基百科的文章。选择在线发音时，网络音源会收到朗读的单词或句子。可在设置改为「仅设备语音」。点「联网找文」会把关键词发给维基百科。在线查词、补充例句和翻译会把查询内容发给对应服务。录音仅供本题回听和本机识别，离开即清除，不上传。',
    ],
    [
      '如何迁移和找回数据？',
      '两个版本各自保存进度。请在设置中导出 JSON 备份，再到新设备或另一版本恢复。恢复前请另存当前进度。' +
        (desk
          ? '桌面版在 %LOCALAPPDATA%\\Ciyu 下保存 progress.json，Backups 文件夹保留最近 7 个有跨日写入的历史副本。'
          : '网页数据存放在当前浏览器，清除浏览器数据、移动文件、更换浏览器或无痕浏览可能影响记录。'),
    ],
  ];
  return (
    sections
      .map(
        ([h, t], i) =>
          `<details class="faq" ${i === 0 ? 'open' : ''}><summary>${h}</summary><p class="copy">${t}</p></details>`,
      )
      .join('') +
    `<h3 class="spaced">快捷键</h3><div class="shortcuthelp">${[
      ['/', '查词'],
      ['Space', '显示释义 / 暂停随身听'],
      ['1 – 4', '按顺序评分或选择答案'],
      ['S', '收藏当前词'],
      ['R', '重复朗读'],
      ['Z', '撤销上一次评分'],
      ['Enter', '提交拼写 / 下一题'],
      ['Esc', '返回或退出'],
    ]
      .map(([a, b]) => keyHint(a, b))
      .join('')}</div>`
  );
}
