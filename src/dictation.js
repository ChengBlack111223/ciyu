// The typed attempt is kept only in this dialog. Save a line number when
// the learner matches it, never the attempt, score, or microphone recording.
function canDictate(text) {
  return !!text && !/\/[^/]+\//.test(text) && speechTokens(text).length >= 2;
}
function dictateTokens(text) {
  // A presenter may spell out a word using the names of its letters.
  const expanded = String(text).replace(/\b[a-z](?:[- ]+[a-z]){2,}\b/gi, (w) => w.replace(/[- ]+/g, ''));
  return speechTokens(expanded);
}
function dictateStart(r, n) {
  stopSpeech();
  const order = r.paragraphs.flatMap((s, i) => (canDictate(s) ? [i] : []));
  if (!order.includes(n)) return;
  r.air.pos = r.a.radio.times[n][0];
  keepAir(r);
  paintAir(r, true);
  pop('dictation', r.a.id, { index: n, order, attempt: '', hint: false, outcome: null });
  dictatePlay();
}
function dictatePlay(slow = false) {
  const r = reader,
    o = currentPop();
  if (!r?.air || o?.type !== 'dictation' || o.value !== r.a.id) return;
  const t = r.a.radio.times[o.index];
  const el = $('#pop [data-act=dictateListen][data-v="' + (slow ? 'slow' : 'normal') + '"]');
  stopSpeech();
  el?.classList.add('audioActive');
  airPlay({
    a: r.a,
    pos: t[0],
    stop: o.index,
    rate: slow ? 0.7 : 1,
    done: (ok) => {
      el?.classList.remove('audioActive');
      if (!ok) toast('这句没有播放成功，请再试一次。');
    },
  });
}
function dictationView(o) {
  const r = reader,
    n = o.index,
    a = r.a,
    q = r.paragraphs[n],
    feedback = o.outcome;
  const selected = o.order.indexOf(n),
    correct = r.air.written.size,
    done = r.air.written.has(n);
  const words = dictateTokens(q);
  const label = '第 ' + (n + 1) + ' 句';
  const review = feedback && dictateReview(o, q, a.radio.cn[n]);
  return `<section class="dictate">
  <div class="dictateLead">${art(a.art)}
   <div><small>VOA Learning English · ${airTime(a.radio.times[n][0])} 起</small><b lang="en">${esc(a.title)}</b>
   <span>${label}${done ? ' · 已听写正确' : ''}　${correct} / ${o.order.length} 句完成</span></div>
  </div>
  <div class="dictatePlayer">${btn('dictateListen', 'normal', I('AudioLines', 17) + '再听一次', 'subtle compact')}${btn('dictateListen', 'slow', I('Turtle', 17) + '慢速', 'textlink')}${btn('dictateHint', '', I('Lightbulb', 16) + (o.hint ? '收起提示' : '看提示'), 'textlink', '', 'aria-pressed="' + o.hint + '"')}</div>
  <p class="dictateHint" ${o.hint ? '' : 'hidden'}>${esc(a.radio.cn[n])}<br><span lang="en">${esc(words.map((w) => w[0] + '·'.repeat(Math.max(0, w.length - 1))).join('  '))}</span></p>
  <label for="heardText" class="dictateLabel">写下你听到的句子</label>
  <textarea id="heardText" lang="en" rows="3" maxlength="490" placeholder="Type what you hear…" autocomplete="off" spellcheck="false" autocapitalize="off" autocorrect="off" aria-label="英文听写">${esc(o.attempt)}</textarea>
  <small>不区分大小写和句末标点，兼容常用缩写与数字。输入内容只在这次练习中使用。</small>
  <div class="dictateCheck">${btn('dictateReset', '', feedback ? '遮住重写' : '清空重写', 'textlink')}${btn('dictateReveal', '', '看答案', 'outline compact')}${btn('dictateSubmit', '', '核对' + I('CornerDownLeft', 15), 'primary compact')}</div>
  <div class="dictateResult" aria-live="polite">${review || ''}</div>
  <div class="dictateNav">${btn('dictateStep', '-1', I('ChevronLeft', 16) + '上一句', 'textlink', '上一句', selected === 0 ? 'disabled' : '')}
  ${btn('dictateReturn', '', I('BookOpen', 15) + '回原文摘词', 'link')}
  ${btn('dictateStep', '1', '下一句' + I('ChevronRight', 16), 'textlink', '下一句', selected >= o.order.length - 1 ? 'disabled' : '')}</div>
 </section>`;
}
function dictateReview(o, q, zh) {
  const t = o.outcome,
    passed = t.match;
  const line = (words, diff) => words.map((w, i) => (diff.has(i) ? '<mark>' + esc(w) + '</mark>' : esc(w))).join(' ');
  return `<div class="dictateFeedback${passed ? ' correct' : ''}">
 <b>${I(passed ? 'CircleCheck' : t.peek ? 'BookOpen' : 'Pencil', 17)}${passed ? '听写正确' : t.peek ? '听听原句，再试一次' : '对照标记，再听一遍'}</b>
 ${passed || t.peek ? '' : `<div class="writeCompare"><small>听写</small><span lang="en">${line(t.heard, t.extra)}</span><small>原句</small><span lang="en">${line(t.target, t.differences)}</span></div>`}
 <p lang="en">${esc(q)}</p><div>${esc(zh)}</div>
 ${btn('dictateShadow', '', I('Mic', 15) + '跟读这一句', 'link')}</div>`;
}
function dictateAction(act, v) {
  const o = currentPop(),
    r = reader;
  if (o?.type !== 'dictation' || !r?.air || o.value !== r.a.id || view !== 'reader') return;
  const n = o.index,
    input = $('#heardText');
  if (act === 'dictateListen') {
    dictatePlay(v === 'slow');
    input.focus({ preventScroll: true });
    return;
  }
  if (act === 'dictateHint') {
    o.hint = !o.hint;
    $('.dictateHint').hidden = !o.hint;
    const btn = $('[data-act=dictateHint]');
    btn.setAttribute('aria-pressed', o.hint);
    btn.innerHTML = I('Lightbulb', 16) + (o.hint ? '收起提示' : '看提示');
    input.focus({ preventScroll: true });
    return;
  }
  if (act === 'dictateSubmit' || act === 'dictateReveal') {
    o.attempt = input.value;
    const target = dictateTokens(r.paragraphs[n]),
      heard = dictateTokens(input.value);
    if (act === 'dictateSubmit' && (!heard.length || heard.length > 110 || /[\u3400-\u9fff]/.test(input.value))) {
      toast('请输入这一句的英文，或者点「看答案」。');
      input.focus();
      return;
    }
    const result = (o.outcome = act === 'dictateReveal' ? { peek: true } : compareTokens(target, heard));
    if (result.match) {
      r.air.written.add(n);
      keepAir(r);
      const entry = $('.airRow[data-para="' + n + '"] .airWrite');
      if (entry) entry.outerHTML = airWriteButton(r, n);
    }
    paintPop();
    const out = $('.dictateResult');
    out.scrollIntoView({ block: 'nearest' });
    if (result.match && o.order.at(-1) !== n) $('[data-act=dictateStep][data-v="1"]')?.focus({ preventScroll: true });
    return;
  }
  if (act === 'dictateShadow') {
    stopSpeech();
    closeAll();
    airPractice(r, n);
    return;
  }
  if (act === 'dictateReturn') {
    stopSpeech();
    closeAll();
    r.air.mode = 'en';
    airRepaintText(r);
    $('.airRow[data-para="' + n + '"]')?.scrollIntoView({ block: 'center' });
    return;
  }
  if (act === 'dictateStep' || act === 'dictateReset') {
    const next = act === 'dictateStep' ? o.order[o.order.indexOf(n) + Number(v)] : n;
    if (!Number.isInteger(next)) return;
    o.index = next;
    o.attempt = '';
    o.outcome = null;
    o.hint = false;
    r.air.pos = r.a.radio.times[next][0];
    keepAir(r);
    paintAir(r, true);
    paintPop();
    dictatePlay();
  }
}
function airWriteButton(r, i) {
  if (!canDictate(r.paragraphs[i])) return '';
  const done = r.air.written.has(i);
  return btn(
    'radioWrite',
    i,
    I(done ? 'CircleCheck' : 'PenLine', 14) + '听写',
    'textlink airWrite' + (done ? ' green' : ''),
    '听写第 ' + (i + 1) + ' 句' + (done ? '，已完成' : ''),
  );
}
