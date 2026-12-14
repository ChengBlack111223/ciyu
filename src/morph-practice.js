// Only ask for letter-for-letter composition. Forms with spelling changes
// are still useful in explanations, never as a concatenation question.
const pieceText = (raw) => raw.replaceAll('-', '').toLowerCase();
function composable(k) {
  const units = rootDB.guides[k];
  return (
    k.length <= 18 &&
    units?.length >= 2 &&
    units.length <= 5 &&
    units.every(
      ([u, s]) =>
        /^-?[a-z]+-?$/.test(u) && s.length <= 13 && pieceText(u).length <= 12 && !/联想|争议|音译|占位/.test(s),
    ) &&
    units.map(([u]) => pieceText(u)).join('') === k
  );
}
const pieceMode = ['词素拼词', '看释义和构词提示，依次选出词根、词基或词缀'];
const quizInfo = (i) => (i === 7 ? earMode : i === 6 ? pieceMode : modes[i]);
const piecePool = (words) => activePool(words).filter(composable);
function makePieces(k) {
  const units = rootDB.guides[k],
    right = units.map(([u]) => u);
  const types = new Set(right.map(familyType));
  const candidates = [...morphemes().values()].filter(
    (m) =>
      types.has(m.type) &&
      /^-?[a-z]+-?$/.test(m.u) &&
      m.terms.some(available) &&
      !k.includes(pieceText(m.u)) &&
      !pieceText(m.u).includes(k) &&
      !card(pieceText(m.u))?.retired,
  );
  const bank = [...right];
  // Include at least one plausible alternative in each represented category.
  for (const u of shuffled(right)) {
    const n = pieceText(u).length;
    const fit = candidates.filter(
      (m) => familyType(u) === m.type && !bank.includes(m.u) && pieceText(m.u).length <= 10,
    );
    const near = fit.filter((m) => Math.abs(pieceText(m.u).length - n) <= 2);
    const next = shuffled(near.length ? near : fit)[0];
    if (next) bank.push(next.u);
    if (bank.length - right.length === 3) break;
  }
  return { units, bank: shuffled(bank), picked: [] };
}
function pieceAction(a, v) {
  const g = game;
  if (view !== 'game' || g?.mode !== 6 || g.resolved) return;
  const { bank, picked, units } = g.piece,
    i = +v;
  if (a === 'piecePick') {
    if (picked.length >= units.length || !bank[i] || picked.includes(i)) return;
    picked.push(i);
  } else if (a === 'pieceDrop') {
    if (!picked.length) return;
    picked.splice(v === '' ? picked.length - 1 : i, 1);
  } else if (a === 'pieceClear') picked.length = 0;
  else if (a === 'pieceSubmit') {
    if (picked.length < units.length) {
      toast('还差 ' + (units.length - picked.length) + ' 个词素。');
      return;
    }
    return answer(picked.map((n) => pieceText(bank[n])).join(''));
  } else return;
  render();
}
function pieceBuilder(k, g) {
  const { units, bank, picked } = g.piece,
    full = picked.length === units.length;
  const title = shortMeaning(k)
    .replace(/（[^（）]*[a-z][^（）]*）/gi, '')
    .replace(new RegExp(k, 'ig'), '____');
  const composed = picked.map((n) => pieceText(bank[n])).join('');
  const clarify = g.answer && !g.ok ? `<p>你拼成了 <s lang="en">${esc(g.answer)}</s></p>` : '';
  const tip = k.length + ' 个字母';
  const filled = units
    .map(([form, meaning], i) => {
      const u = bank[picked[i]],
        current = !g.resolved && i === picked.length;
      const view = `<strong lang="en">${u ? esc(u) : '…'}</strong><small>${esc(meaning)}</small>`;
      return u && !g.resolved
        ? btn('pieceDrop', i, view, 'partSlot picked', '移回 ' + u)
        : `<div class="partSlot ${current ? 'nextSlot' : g.resolved ? (g.ok || u === form ? 'inPlace' : 'misplaced') : ''}">${view}</div>`;
    })
    .join('<span class="partJoin" aria-hidden="true">+</span>');
  const choices = bank
    .map((u, i) =>
      btn(
        'piecePick',
        i,
        `<kbd>${i + 1}</kbd><b lang="en">${esc(u)}</b>`,
        'pieceKey ' + (picked.includes(i) ? 'spent' : ''),
        '选取 ' + u,
        full || picked.includes(i) ? 'disabled' : '',
      ),
    )
    .join('');
  const next = btn(
    'next',
    '',
    g.at + 1 === g.items.length ? '查看结果' : '下一题' + I('ArrowRight', 18),
    'primary fill',
  );
  return `<section class="paper sessioncard gamecard building">
 <div class="apart"><span class="tag">第 ${g.at + 1} 题</span>
 <div class="row">${btn('speak', k, I('Volume2', 17) + '听发音', 'textlink')}${starBtn(k)}</div></div>
 <div class="composeHeader"><h1>${esc(title || brief(k))}</h1><p class="secondary">${tip} · ${units.length} 个词素</p></div>
 <div class="partSlots">${filled}</div>
 ${
   g.resolved
     ? `<div class="feedback ${g.ok ? 'correct' : 'incorrect'}" role="status">
 <div><b>${g.ok ? '拼对了' : '再记一次'} · <span lang="en">${esc(W(k))}</span></b> ${speakBtn(k)}${clarify}</div>${btn('detail', k, '查看详情', 'link')}</div>
 ${morphology(k)}${next}`
     : `<div class="partStatus apart"><span lang="en" aria-live="polite">${esc(composed) || '依次选择下方词素'}</span>
 <div class="row">${btn('pieceDrop', '', I('Undo2', 16) + '撤销', 'textlink', '撤销上一步', picked.length ? '' : 'disabled')}${btn('pieceClear', '', '清空', 'textlink', '清空已选词素', picked.length ? '' : 'disabled')}</div></div>
 <div class="pieceKeys">${choices}</div>
 <div class="apart">${btn('skip', '', '暂时想不起来', 'textlink')}${btn('pieceSubmit', '', '检查拼词', 'primary', '', full ? '' : 'disabled')}</div>`
 }
 </section>
 <div class="keyhints">${g.resolved ? keyHint('Enter', '下一题') : keyHint('1 – ' + bank.length, '选择词素') + keyHint('Backspace', '撤销') + keyHint('R', '听发音') + keyHint('Enter', '检查拼词')}</div>`;
}
