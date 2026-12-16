// Original instructional excerpts. Only first-party speech is included.
// Times are relative to the clipped MP3, in milliseconds. A sentence is
// always matched by both source id and exact text to avoid stale pin audio.
let onAir = null;
const airCache = new Map();
const airTime = (t) => Math.floor(t / 60000) + ':' + String(Math.floor(t / 1000) % 60).padStart(2, '0');
const findAir = (id) => (id?.startsWith('voa-') ? world.broadcast?.find((a) => a.id === id) : undefined);
function readCreditLine(meta) {
  if(meta.id?.startsWith('ai-'))return 'AI 创作 · '+meta.title;
  if(meta.id?.startsWith('web-'))return '智能搜文 · '+meta.title+' · '+articleURL(meta);
  if(meta.id?.startsWith('news-'))return '时事新闻 · '+meta.title+' · '+articleURL(meta);
  return (
    (findAir(meta.id) ? 'VOA Learning English · 原声选段 · ' : 'Wikipedia 贡献者 · CC BY-SA 4.0 · ') +
    meta.title +
    ' · ' +
    articleURL(meta)
  );
}
function airExcerpt(ex) {
  if (ex?.[7]?.kind !== 'read') return;
  const a = findAir(ex[7].id);
  if (!a) return;
  const index = a.text.split('\n').indexOf(ex[0]);
  if (index >= 0) return { a, index, cn: a.radio.cn[index] };
}
function airState(a) {
  const saved = st.radioProgress[a.id];
  return {
    pos: clamp(saved?.pos || 0, 0, a.radio.duration),
    answer: saved?.answer ?? -1,
    written: new Set((saved?.written || []).filter((i) => canDictate(a.text.split('\n')[i]))),
    playing: false,
    mode: 'en',
    shown: new Set(),
    loop: false,
    mark: -1,
    word: -1,
    pending: false,
  };
}
function airLineAt(r, pos = r.air.pos) {
  const times = r.a.radio.times;
  return Math.max(
    0,
    times.findLastIndex((line) => line[0] <= pos),
  );
}
function keepAir(r) {
  const p = r.air,
    old = st.radioProgress[r.a.id],
    pos = Math.round(p.pos);
  if (old?.pos === pos && old.answer === p.answer && (old.written?.length || 0) === p.written.size) return;
  st.radioProgress[r.a.id] = { pos, answer: p.answer, written: [...p.written].sort((a, b) => a - b) };
  save();
}
async function airURL(a) {
  const key = a.id;
  if (airCache.has(key)) return airCache.get(key);
  const bytes = await getSpeechBytes('radio-' + key.slice(4), a.radio.sha256);
  if (airCache.has(key)) return airCache.get(key);
  if (airCache.size >= 4) {
    const oldest = airCache.keys().next().value;
    URL.revokeObjectURL(airCache.get(oldest));
    airCache.delete(oldest);
  }
  const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/mpeg' }));
  airCache.set(key, url);
  return url;
}
function airPause() {
  const job = onAir;
  if (!job) return;
  onAir = null;
  clearTimeout(job.limit);
  clearTimeout(job.load);
  cancelAnimationFrame(job.frame);
  const audio = job.audio;
  if (audio) {
    audio.onplaying =
      audio.onended =
      audio.ontimeupdate =
      audio.onloadedmetadata =
      audio.onerror =
      audio.onseeked =
        null;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }
  const r = job.r;
  if (!r) return;
  r.air.playing = r.air.pending = false;
  keepAir(r);
  paintAir(r, true);
}
function airFinish(job, ok) {
  if (onAir !== job || job.id !== soundId) return;
  const { r, a, stop, done } = job;
  if (r && ok) {
    if (r.air.loop) {
      const row = stop >= 0 ? stop : airLineAt(r);
      job.stop = row;
      r.air.pos = a.radio.times[row][0];
      job.audio.currentTime = r.air.pos / 1000;
      if (job.audio.paused) job.audio.play().catch(() => airFinish(job, false));
      return;
    }
    r.air.pos = stop < 0 ? a.radio.duration : a.radio.times[stop][1] - 1;
  }
  airPause();
  if (!ok && r) toast('这段录音未能播放，可以重试或打开节目原文。');
  if (r) soundLabel('');
  done?.(ok);
}
function airTick(job) {
  if (job !== onAir || job.id !== soundId || !job.started) return;
  const { r, a, audio, stop } = job;
  const pos = audio.currentTime * 1000;
  if (audio.seeking) return;
  if (stop >= 0 && pos >= a.radio.times[stop][1] - 10) {
    airFinish(job, true);
    return;
  }
  if (r) {
    r.air.pos = clamp(pos, 0, a.radio.duration);
    paintAir(r, false, true);
  }
  if (stop >= 0) {
    clearTimeout(job.limit);
    // The timer also handles a background tab where animation frames stop.
    job.limit = setTimeout(() => airTick(job), Math.max(14, (a.radio.times[stop][1] - pos) / audio.playbackRate));
  }
}
async function airPlay({ a, r, pos, stop = -1, rate = 1, done }) {
  const job = (onAir = { id: soundId, started: false, a, r, pos, stop, done });
  if (r) {
    r.air.pending = true;
    r.air.pos = pos;
    paintAir(r, true, true);
  }
  job.load = setTimeout(() => airFinish(job, false), 9000);
  try {
    const url = await airURL(a);
    if (onAir !== job || job.id !== soundId) return;
    const audio = (job.audio = new Audio());
    const step = () => {
      if (onAir !== job) return;
      airTick(job);
      if (onAir === job) job.frame = requestAnimationFrame(step);
    };
    audio.preload = 'auto';
    audio.preservesPitch = true;
    audio.onloadedmetadata = () => {
      if (onAir !== job) return;
      audio.defaultPlaybackRate = audio.playbackRate = r ? prefs().radioSpeed : rate;
      if (job.pos > 0) audio.currentTime = job.pos / 1000;
      audio.play().catch(() => airFinish(job, false));
    };
    audio.onplaying = () => {
      if (onAir !== job || job.started) return;
      job.started = true;
      clearTimeout(job.load);
      soundLabel('VOA · 节目原声');
      if (r) {
        r.air.pending = false;
        r.air.playing = true;
        paintAir(r, true, true);
      }
      step();
    };
    audio.onseeked = audio.ontimeupdate = () => airTick(job);
    audio.onended = () => airFinish(job, true);
    audio.onerror = () => airFinish(job, false);
    audio.src = url;
    audio.load();
  } catch {
    airFinish(job, false);
  }
}
function startAir(r, pos, stop = -1) {
  stopSpeech();
  const start = pos >= r.a.radio.duration - 80 ? 0 : clamp(pos, 0, r.a.radio.duration - 1);
  if (r.air.loop && stop < 0) stop = airLineAt(r, start);
  airPlay({ a: r.a, r, pos: start, stop, rate: prefs().radioSpeed });
}
function airSeek(value) {
  const r = reader;
  if (!r?.air || view !== 'reader') return;
  const pos = (r.air.pos = clamp(value, 0, r.a.radio.duration));
  if (onAir?.r === r) {
    onAir.pos = pos;
    onAir.stop = r.air.loop ? airLineAt(r, pos) : -1;
    if (onAir.audio?.readyState >= 1) onAir.audio.currentTime = pos / 1000;
  } else if (onAir) stopSpeech();
  paintAir(r, true, false);
}
function airButton(r) {
  const p = r.air;
  return iconBtn(
    'radioToggle',
    '',
    p.pending ? 'LoaderCircle' : p.playing ? 'Pause' : p.pos >= r.a.radio.duration ? 'RotateCcw' : 'Play',
    p.pending ? '取消载入' : p.playing ? '暂停' : p.pos >= r.a.radio.duration ? '重新播放' : '播放原声',
    'airStart' + (p.pending ? ' loadingAir' : ''),
    21,
  );
}
function airDock(r) {
  const { duration, times } = r.a.radio,
    p = r.air;
  return `<div class="airDock" aria-label="原声播放器">
 <div class="airPanel">
 <div class="airTransport">${iconBtn('radioStep', '-1', 'SkipBack', '上一句 ←', '', 18)}${airButton(r)}${iconBtn('radioStep', '1', 'SkipForward', '下一句 →', '', 18)}</div>
 <div class="airPosition"><div><span><b>${I('AudioLines', 15)} VOA</b><span class="airNow">第 ${airLineAt(r) + 1} / ${times.length} 句</span></span><time><em>${airTime(p.pos)}</em> / ${airTime(duration)}</time></div>
 <input id="airSeek" type="range" min="0" max="${duration}" step="1" value="${Math.round(p.pos)}" aria-label="播放进度" style="--passed:${(100 * p.pos) / duration}%"></div>
 <div class="airSettings">${btn('radioSpeed', '', prefs().radioSpeed + '×', 'airRate', '切换播放速度')}${btn('radioLoop', '', I('Repeat1', 18) + '<span>单句</span>', 'airLoop', '单句循环', 'aria-pressed="' + p.loop + '"')}</div>
 </div></div>
 <div class="airHeading"><b>逐句精听</b><div role="group" aria-label="字幕设置">${[
   ['en', '英文'],
   ['both', '双语'],
   ['hidden', '盲听'],
 ]
   .map(([id, label]) => btn('radioText', id, label, 'airMode', '', 'aria-pressed="' + (p.mode === id) + '"'))
   .join('')}</div></div>`;
}
function airQuestion(r) {
  const q = r.a.radio.quiz,
    answer = r.air.answer,
    settled = answer >= 0;
  const order = [0, 1, 2].map((n, i) => (n + hashNumber(r.a.id + 'quiz')) % 3);
  if (hashNumber('quiz' + r.a.id) % 2) order.reverse();
  return `<section class="airQuestion" aria-label="听后小测"><h3>${I('MessageCircleQuestion', 18)}听后小测</h3><div class="airPrompt">${esc(q[0])}</div>
 <div class="airOptions">${order
   .map((val, i) =>
     btn(
       'radioAnswer',
       val,
       '<span>' +
         String.fromCharCode(i + 65) +
         '</span>' +
         esc(q[1 + val]) +
         (settled && val === 0 ? I('CircleCheck', 17) : answer === val ? I('CircleX', 17) : ''),
       'airOption' + (settled && val === 0 ? ' right' : answer === val ? ' wrong' : ''),
       '',
       settled ? 'disabled' : '',
     ),
   )
   .join('')}</div>
 <div class="airResponse" role="status">${settled ? `<p><b>${answer === 0 ? '答对了。' : '再听听第 ' + (q[4] + 1) + ' 句。'}</b>${esc(q[5])}</p><div class="apart">${btn('radioEvidence', q[4], I('Headphones', 15) + '回听第 ' + (q[4] + 1) + ' 句', 'link')}${btn('radioAnswer', '-1', '再做一次', 'textlink')}</div>` : ''}</div></section>`;
}
function airTranscript(r) {
  const a = r.a,
    c = a.radio,
    p = r.air,
    active = airLineAt(r);
  p.mark = p.word = -1;
  return (
    airDock(r) +
    `<div class="readText airText${r.lit ? ' isMarked' : ''}${r.anchored ? ' picking' : ''}">${r.paragraphs
      .map((s, i) => {
        const hidden = p.mode === 'hidden' && !p.shown.has(i);
        const range = c.times[i],
          on = active === i;
        return `<div class="para airRow${on ? ' airCurrent' : ''}${on && p.playing ? ' hearing' : ''}" data-para="${i}">
    <div class="airLineTools">${btn('radioLine', i, I(on && p.playing ? 'Pause' : 'Play', 12) + '<span>' + airTime(range[0]) + '</span>', 'cueTime', '播放第 ' + (i + 1) + ' 句')}
    <span class="cueNumber">${String(i + 1).padStart(2, '0')}</span>
    <div>${btn('radioReveal', i, I('Languages', 15) + (hidden ? '显示' : p.mode === 'both' || r.gloss[i] ? '收起' : '译文'), 'textlink', '切换第 ' + (i + 1) + ' 句的译文')}${airWriteButton(r, i)}${btn('radioShadow', i, I('Mic', 14) + '跟读', 'textlink', '跟读第 ' + (i + 1) + ' 句')}</div>
    </div>
    <p lang="en" ${hidden ? 'hidden' : ''}>${linkedParagraph(s, r)}</p>
    <div class="airBlind" ${hidden ? '' : 'hidden'}>${btn('radioReveal', i, I('AudioLines', 18) + '先听一句，再点这里核对', 'textlink')}</div>
    <div class="airChinese" ${!hidden && (p.mode === 'both' ? r.gloss[i] !== false : r.gloss[i]) ? '' : 'hidden'}>${esc(c.cn[i])}</div>
    </div>`;
      })
      .join('')}</div>` +
    airQuestion(r) +
    `<div class="sourceArticle">文字与录音选自 ${external(c.url, 'VOA Learning English · ' + c.story)}（${c.date}）。${esc(c.by)} 选取自原节目 ${airTime(c.start * 1000)} 起的片段，保留原声。断句、中文译文与听后练习由词屿整理。${external('https://learningenglish.voanews.com/p/6861.html', '来源与使用说明')}</div>`
  );
}

function paintAir(r, force = false, follow = false) {
  if (view !== 'reader' || reader !== r || !r?.air) return;
  const seek = $('#airSeek');
  if (!seek) return;
  const { duration, times } = r.a.radio,
    p = r.air,
    start = p.pos,
    n = airLineAt(r),
    row = times[n];
  const second = airTime(start);
  if (force || Math.abs(seek.valueAsNumber - start) > 40) {
    seek.value = String(Math.round(start));
    seek.style.setProperty('--passed', (100 * start) / duration + '%');
  }
  if (force || p.shownTime !== second) {
    $('.airPosition time em').textContent = second;
    seek.setAttribute('aria-valuetext', second + ' / ' + airTime(duration));
    p.shownTime = second;
  }
  const moved = p.mark !== n;
  if (force || moved) {
    if (force) $('.airStart').outerHTML = airButton(r);
    $('.airNow').textContent = '第 ' + (n + 1) + ' / ' + times.length + ' 句';
    $('.airLoop').setAttribute('aria-pressed', p.loop);
    $('.airRate').textContent = prefs().radioSpeed + '×';
    for (let el of $$('.airRow')) {
      const index = Number(el.dataset.para),
        here = index === n;
      el.classList.toggle('airCurrent', here);
      el.classList.toggle('hearing', here && p.playing);
      const note = $('.cueTime', el);
      note.innerHTML = I(here && p.playing ? 'Pause' : 'Play', 12) + '<span>' + airTime(times[index][0]) + '</span>';
      note.setAttribute('aria-label', (here && p.playing ? '暂停第 ' : '播放第 ') + (index + 1) + ' 句');
    }
    p.mark = n;
    p.word = -1;
    p.line = $('.airRow[data-para="' + n + '"]');
    p.tokens = $$('.wordToken', p.line);
    if (follow && p.line) {
      const box = p.line.getBoundingClientRect(),
        ceiling = $('.airDock').getBoundingClientRect().bottom;
      if ((box.top < Math.min(200, ceiling) + 4 || box.bottom > innerHeight - 26) && !$('.lookupCard:focus-within'))
        p.line.scrollIntoView({
          block: 'center',
          behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth',
        });
    }
  }
  const activeWord = p.playing && start < row[1] ? row.findLastIndex((t, i) => i >= 2 && t <= start) - 2 : -1;
  if (force || moved || activeWord !== p.word) {
    $('.wordToken.spokenWord')?.classList.remove('spokenWord');
    if (activeWord >= 0) p.tokens?.[activeWord]?.classList.add('spokenWord');
    p.word = activeWord;
  }
}
function airRepaintText(r) {
  const p = r.air;
  for (const el of $$('.airMode')) el.setAttribute('aria-pressed', el.dataset.v === p.mode);
  for (const el of $$('.airRow')) {
    const n = Number(el.dataset.para),
      hidden = p.mode === 'hidden' && !p.shown.has(n);
    const zh = !hidden && (p.mode === 'both' ? r.gloss[n] !== false : r.gloss[n]);
    $('p', el).hidden = hidden;
    $('.airBlind', el).hidden = !hidden;
    $('.airChinese', el).hidden = !zh;
    $('[data-act=radioReveal]', el).innerHTML =
      I('Languages', 15) + (hidden ? '显示' : p.mode === 'hidden' ? '隐藏' : zh ? '收起' : '译文');
  }
}
function airCue(source, k) {
  const [, id, i] = String(source).split(':'),
    a = findAir(id);
  if (!a || !Number.isInteger(+i) || !a.radio.times[i]) return;
  const text = a.text.split('\n')[i],
    surface = engTokens(text).find((w, j, tokens) => contextLemma(w, tokens, j) === k) || '';
  return [text, a.radio.cn[i], '', '', '', '', surface, { kind: 'read', title: a.title, id: a.id, rev: a.rev }];
}
function airPractice(r, n) {
  const text = r.paragraphs[n],
    selected = selectedReadingTerm(r);
  const rows = r.words.filter((w) => w.sentence === text && available(w.k));
  const rank = (k) =>
    (st.clips[k]?.id === r.a.id ? 30 : 0) +
    (r.targets.has(k) ? 10 : 0) +
    (easyReadingWords.has(k) ? -10 : 0) +
    Math.min(k.length, 8);
  const key =
    selected?.sentence === text && available(selected.k)
      ? selected.k
      : rows.sort((a, b) => rank(b.k) - rank(a.k))[0]?.k;
  if (!key) return toast('这句话里没有可跟读的词。可以播放原声，跟着自己练习。');
  stopSpeech();
  r.air.pos = r.a.radio.times[n][0];
  keepAir(r);
  const source = 'air:' + r.a.id + ':' + n;
  rememberPassage(r, source, key, airCue(source, key));
  launchGame(5, [key], 1, source, true);
}
function backToAir(source) {
  const [, id, n] = source.split(':');
  if (!findAir(id)) {
    go('home');
    return;
  }
  openArticle(id);
  requestAnimationFrame(() => {
    if (reader?.a.id === id && view === 'reader')
      $('.airRow[data-para="' + Number(n) + '"]')?.scrollIntoView({ block: 'center' });
  });
}
function radioAction(action, value, el) {
  if (action === 'radioContext') {
    jumpToAir(value);
    return;
  }
  if (action === 'radioList') {
    openReadingCenter('radio');
    return;
  }
  if (action === 'radioBack') {
    backToPassage(value);
    return;
  }
  const r = reader;
  if (!r?.air || view !== 'reader') return;
  const p = r.air,
    { times, quiz } = r.a.radio,
    n = Number(value),
    i = airLineAt(r);
  switch (action) {
    case 'radioToggle':
      if (p.playing || p.pending) {
        stopSpeech();
        break;
      }
      if (r.finger >= 0 && matchMedia('(max-width:850px)').matches) readingAction('dismissWord');
      startAir(r, p.pos);
      break;
    case 'radioStep': {
      const next = clamp(i + n, 0, times.length - 1);
      startAir(r, times[next][0]);
      break;
    }
    case 'radioLine':
    case 'radioEvidence':
      if (!times[n]) return;
      if ((p.playing || p.pending) && n === i) {
        stopSpeech();
        break;
      }
      startAir(r, times[n][0], n);
      break;
    case 'radioSpeed': {
      const options = [0.7, 0.85, 1, 1.15, 1.3];
      const rate = (prefs().radioSpeed = options[(options.indexOf(prefs().radioSpeed) + 1) % options.length]);
      if (onAir?.r === r && onAir.audio) onAir.audio.playbackRate = rate;
      save();
      paintAir(r, true);
      break;
    }
    case 'radioLoop': {
      p.loop = !p.loop;
      if (onAir?.r === r) onAir.stop = p.loop ? i : -1;
      paintAir(r, true);
      toast(p.loop ? '循环播放当前句。' : '恢复顺序播放。');
      break;
    }
    case 'radioText':
      p.mode = value;
      r.gloss = map0();
      p.shown.clear();
      if (r.finger >= 0 && value === 'hidden') readingAction('dismissWord');
      airRepaintText(r);
      break;
    case 'radioReveal':
      if (p.mode === 'hidden') {
        if (p.shown.has(n)) p.shown.delete(n);
        else p.shown.add(n);
        r.gloss[n] = p.shown.has(n);
      } else r.gloss[n] = p.mode === 'both' ? r.gloss[n] === false : !r.gloss[n];
      airRepaintText(r);
      break;
    case 'radioAnswer': {
      if (![-1, 0, 1, 2].includes(n) || (p.answer !== -1 && n !== -1)) return;
      p.answer = n;
      keepAir(r);
      $('.airQuestion').outerHTML = airQuestion(r);
      $('.airResponse')?.scrollIntoView({ block: 'nearest' });
      break;
    }
    case 'radioShadow':
      if (times[n]) airPractice(r, n);
      break;
    case 'radioWrite':
      if (times[n]) dictateStart(r, n);
      break;
  }
}
