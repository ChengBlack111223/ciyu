// A single passage drill returns to the same text, typography, translations,
// word-form choice and scroll position. Nothing here is learner audio.
let passageReturn = null;
const fromPassage = (source) => /^(air|passage):/.test(source || '');
const originalSentence = (r, word) => {
  if (!word) return;
  const { a } = r,
    text = word.sentence;
  const i = r.air ? r.paragraphs.indexOf(text) : -1;
  return [
    text,
    i >= 0 ? a.radio.cn[i] : translations.get(text) || '',
    '',
    '',
    '',
    '',
    word.surface,
    { kind: 'read', title: a.title, id: a.id, rev: a.rev || 0 },
  ];
};
function rememberPassage(r, source, k, cue) {
  passageReturn = { r, source, k, cue, y: window.scrollY };
}
function backToPassage(source) {
  const state = passageReturn;
  if (!state || state.source !== source) {
    backToAir(source);
    return;
  }
  const r = (reader = state.r);
  passageReturn = null;
  go('reader');
  if (r.finger >= 0 && r.words[r.finger]) {
    // Rerendering can shift the panel, especially on phones. Keep the selected
    // token within the free part of the screen.
    window.scrollTo(0, state.y);
    paintPoints(r);
  } else window.scrollTo(0, state.y);
}
function practiceLine(source, k) {
  return passageReturn?.source === source && passageReturn.k === k
    ? passageReturn.cue
    : source?.startsWith('air:')
      ? airCue(source, k)
      : null;
}
function drillFromPoint(r) {
  const word = selectedReadingTerm(r);
  if (!word || !available(word.k) || !word.sentence) return;
  endReadingSound();
  const source = 'passage:' + r.a.id + ':' + r.finger;
  rememberPassage(r, source, word.k, originalSentence(r, word));
  launchGame(5, [word.k], 1, source, true);
}
function playPickedLine(r, el) {
  const word = selectedReadingTerm(r);
  if (!word?.sentence) return;
  const halt = el.classList.contains('audioActive');
  endReadingSound();
  if (halt) return;
  // Preserve the location of the selected line while hearing one excerpt.
  const ex = originalSentence(r, word);
  speak(ex[0], false, {
    el,
    ex,
    sentence: true,
    reading: !r.air,
    original: true,
    rate: r.air ? prefs().radioSpeed : prefs().speed,
  });
}
function formLabel(k, surface) {
  const raw = readingSpelling(surface),
    base = data(k);
  if (!base || raw === k) return '';
  const types = { i: '现在分词', p: '过去式', d: '过去分词', 3: '第三人称单数', r: '比较级', t: '最高级', s: '复数' };
  if (raw === 'lives') return k === 'life' ? '复数 · /laɪvz/' : '第三人称单数 · /lɪvz/';
  if (k === 'be' && ['am', 'is', 'are'].includes(raw)) return '现在时';
  if (k === 'be' && ['was', 'were'].includes(raw)) return '过去式';
  if (k === 'have' && raw === 'has') return '第三人称单数';
  if (raw === k + "'s") return '所有格或缩写';
  const labels = new Set();
  for (const pair of base[4].split('/')) {
    const [kind, spelling] = pair.split(':');
    if (types[kind] && spelling && spelling.toLowerCase() === raw) labels.add(types[kind]);
  }
  return [...labels].join(' / ');
}
function wordFormControls(word, alt, k, original) {
  const surface = word.surface,
    different = normalize(surface) !== k;
  const jump =
    alt && known(alt) && alt !== k
      ? btn(
          'readerForm',
          alt,
          (alt === original ? '查原文词形' : '查原形 ' + esc(W(alt))) + I('ArrowLeftRight', 13),
          'textlink alternateForm',
          '切换到 ' + W(alt),
        )
      : '';
  const phrase = word.from !== undefined;
  if (!jump && (!different || phrase)) return '';
  const label = formLabel(k, surface);
  const sound =
    different && !phrase
      ? btn(
          'hearSurface',
          '',
          I('Volume2', 14) + '<span lang="en">' + esc(surface) + '</span>',
          'textlink originalSound',
          '听原文词形 ' + surface,
        )
      : '';
  return '<div class="surfaceLine">' + sound + (label ? '<small>' + label + '</small>' : '') + jump + '</div>';
}
function contextPracticeButtons(r, w) {
  const n = engTokens(w.sentence).length;
  const shadow = available(w.k) && n >= 2 && (r.air || (n <= 58 && w.sentence.length < 510));
  return (
    '<div class="pointPractice">' +
    btn(
      'hearOriginal',
      '',
      I('AudioLines', 15) + (r.air ? '听原声' : '听原句'),
      'textlink',
      '重听选词所在句，再点一次停止',
    ) +
    (shadow
      ? btn('speakOriginal', '', I('Mic', 15) + '跟读本句', 'textlink', '用原句做一次口语练习，结束后回到这里')
      : '') +
    '</div>'
  );
}
