// Two-tap ranges work with a mouse, keyboard, and a touch screen. Indices refer
// to original words in one sentence, before lemma lookup. Never cross a period.
const selectedReadingTerm = (r) => r.range || r.words[r.finger];
function phraseBetween(r, start, end) {
  const from = Math.min(start, end),
    to = Math.max(start, end);
  const a = r.words[from],
    b = r.words[to];
  if (!a || !b || from === to || to - from >= 8 || a.group !== b.group) return null;
  if (a.expression?.from===from && a.expression.to===to) return a.expression;
  const surface = a.sentence.slice(a.start, b.end);
  const k = readingSpelling(surface).replace(/[‐‑]/g, '-');
  if (!wordValid(k) || /[.](?![a-z]\.)/.test(k) || /[,;!?/]/.test(surface)) return null;
  return { from, to, surface, k, sentence: a.sentence };
}
function phraseSuggestion(r) {
  if (r.range || r.anchored || r.finger < 0) return null;
  const found = r.words[r.finger]?.expression;
  if (found && available(found.k)) return found;
  for (let width = 6; width >= 2; width--) {
    for (let i = r.finger - width + 1; i <= r.finger; i++) {
      let pair = phraseBetween(r, i, i + width - 1);
      if (pair && available(pair.k)) return pair;
    }
  }
  return null;
}
const isPointSelected = (r, ix) => (r.range ? ix >= r.range.from && ix <= r.range.to : r.finger === ix);
function phraseRibbon(r) {
  if (r.range)
    return `<div class="rangeTools"><small>已选词组 · ${r.range.to - r.range.from + 1} 词</small>${btn('phraseBack', '', I('Undo2', 14) + '只查单词', 'textlink')}</div>`;
  if (r.anchored)
    return `<div class="rangeTools rangeActive"><b>再点同一句中的另一个词</b>${btn('phraseBack', '', '取消', 'textlink')}<small>选取连续的 2 至 8 个词，保留原句。</small></div>`;
  const hint = phraseSuggestion(r);
  return `<div class="rangeTools">${btn('phraseStart', '', I('TextSelect', 15) + '选词组', 'textlink')}${hint ? btn('phrasePick', hint.from + ',' + hint.to, I('Link2', 14) + esc(hint.surface), 'rangeHint', '查询词组 ' + hint.surface + (hint.k===normalize(hint.surface)?'':' · '+hint.k)) : ''}</div>`;
}
function markPhrase(r, range) {
  if (!range) return;
  r.range = range;
  r.anchored = false;
  paintPoints(r);
}
function paintPoints(r) {
  endReadingSound();
  const all = $$('.wordToken');
  for (let i = 0; i < all.length; i++) all[i].classList.toggle('chosen', isPointSelected(r, i));
  const body = $('.readText');
  if (body) body.classList.toggle('picking', r.anchored);
  $('#wordLookup').innerHTML = lookupPanel(r);
  const spot = all[r.finger];
  if (matchMedia('(max-width:850px)').matches && spot) {
    const bottom = $('.lookupCard')?.getBoundingClientRect().top || innerHeight;
    const rect = spot.getBoundingClientRect();
    const top = r.air ? Math.min(200, $('.airDock').getBoundingClientRect().bottom) + 4 : 75;
    if (rect.bottom > bottom - 10 || rect.top < top) {
      const y = (Math.max(top + 30, bottom) + top - 14) * 0.5;
      window.scrollBy({ top: rect.top - y, behavior: 'instant' });
    }
  }
}
function pointAction(index) {
  const r = reader;
  if (!r || !r.words[index]) return;
  if (r.anchored && r.finger !== index) {
    const range = phraseBetween(r, r.finger, index);
    if (!range) {
      toast('请在同一句里连续选择 2 至 8 个词，避开逗号和分号。');
      return;
    }
    markPhrase(r, range);
    return;
  }
  r.range = null;
  r.anchored = false;
  r.finger = index;
  paintPoints(r);
}
function phraseAction(action, value) {
  const r = reader;
  if (view !== 'reader' || !r || r.finger < 0) return;
  if (action === 'phrasePick') {
    const [first, last] = value.split(',').map(Number);
    markPhrase(r, phraseBetween(r, first, last));
    return;
  }
  r.range = null;
  r.anchored = action === 'phraseStart';
  paintPoints(r);
}
// Underlining every occurrence of a saved phrase is independent of the active
// cursor. Use each article's saved phrase list only, not the full user notebook.
function phraseSpans(r, t) {
  let spans = [],
    plain = readingSpelling(t, false);
  for (let k of r.phraseKeys || []) {
    let pos = 0;
    while ((pos = plain.indexOf(k, pos)) !== -1) {
      if ((pos === 0 || !/[a-z]/.test(plain[pos - 1])) && !/[a-z]/.test(plain[pos + k.length] || ''))
        spans.push([pos, pos + k.length]);
      pos += k.length;
    }
  }
  return spans;
}
