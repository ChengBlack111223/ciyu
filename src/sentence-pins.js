// A pin belongs to the word, so changing books never discards it. Static
// examples resolve against the corpus. Preserve a live excerpt if its article
// changes, or an online dictionary example if that request is no longer cached.
function makePin(ex) {
  const pin = { text: ex[0], at: Date.now(), type: 'local' },
    meta = ex[7];
  if (meta?.kind === 'read') {
    Object.assign(pin, { type: 'read', title: meta.title, id: meta.id, rev: meta.rev || 0, surface: ex[6] || '' });
  } else if (meta?.kind === 'web') {
    const wiki = meta.name === 'Wiktionary 贡献者';
    Object.assign(pin, {
      type: wiki ? 'wiki' : 'free',
      license: String(meta.lic || '词条许可').slice(0, 80),
      url: validPinLicense(meta.licUrl) ? meta.licUrl : 'https://dictionaryapi.dev/',
    });
  }
  return pin;
}
function validPinLicense(url) {
  return (
    typeof url === 'string' &&
    /^https:\/\/(?:creativecommons\.org\/(?:licenses|publicdomain)\/[a-z0-9./-]+|dictionaryapi\.dev\/)$/i.test(url)
  );
}
function validPin(pin) {
  const text = (v, len) => typeof v === 'string' && v.length <= len;
  const n = (v) => Number.isSafeInteger(v) && v >= 0;
  if (!pin || !text(pin.text, 700) || !pin.text.trim() || !n(pin.at)) return false;
  if (pin.type === 'local') return true;
  if (pin.type === 'read')
    return /^(en|simple|voa|news|ai|web)-[0-9]{1,12}$/.test(pin.id) && n(pin.rev) && text(pin.title, 180) && text(pin.surface, 100);
  return ['wiki', 'free'].includes(pin.type) && text(pin.license, 80) && validPinLicense(pin.url);
}
function savedExcerpt(k) {
  const pin = st.exPins[k];
  if (!pin || pin.type === 'local') return;
  const meta =
    pin.type === 'read'
      ? { kind: 'read', title: pin.title, id: pin.id, rev: pin.rev }
      : {
          kind: 'web',
          url: 'https://en.wiktionary.org/wiki/' + encodeURIComponent(k) + '#English',
          name: pin.type === 'wiki' ? 'Wiktionary 贡献者' : 'Free Dictionary API',
          lic: pin.license,
          licUrl: pin.url,
        };
  const ex = [pin.text, '', '', '', '', '', pin.surface || '', meta];
  ex[1] = airExcerpt(ex)?.cn || '';
  return ex;
}
function pinnedExample(k, list) {
  const pin = st.exPins[k];
  if (!pin) return;
  return (list || examplesFor(k)).find((ex) => ex[0] === pin.text);
}
function pinControl(k, ex, index) {
  if (!ex?.[0] || ex[0].length > 700) return '';
  const selected = st.exPins[k]?.text === ex[0];
  return btn(
    'pinEx',
    k,
    I(selected ? 'BookmarkCheck' : 'Bookmark', 14) + (selected ? '已设首选' : '设为首选'),
    'textlink pinEx' + (selected ? ' isPinned' : ''),
    selected ? '取消首选' : '优先用于背词、跟读和随身听',
    `data-index="${index}" aria-pressed="${selected}"`,
  );
}
function togglePin(k, index) {
  if (currentPop()?.type !== 'allEx' || currentPop().value !== k) return;
  const ex = examplesFor(k)[index];
  if (!ex) return;
  const pin = makePin(ex);
  if (!validPin(pin)) {
    toast('这条例句暂时不能设为首选。');
    return;
  }
  const was = st.exPins[k]?.text === ex[0];
  if (was) delete st.exPins[k];
  else st.exPins[k] = pin;
  save();
  const y = $('#inside').scrollTop;
  stopSpeech();
  paintPop();
  $('#inside').scrollTop = y;
  if (view === 'notes') redraw();
  else if (view === 'study' && study.queue[study.at] === k && $('.sampleBox')) $('.sampleBox').outerHTML = sampleBox(k);
  toast(was ? '已取消首选。' : '已存到「单词本 · 首选例句」。');
}
function pinListRow(k, hide = listing.hide) {
  const list = examplesFor(k),
    ex = pinnedExample(k, list);
  const index = list.indexOf(ex);
  const played = ex && (linkedRecording(ex) || airExcerpt(ex));
  return `<article class="pinRow">
 <div class="pinHead">${btn('detail', k, `<b lang="en">${esc(W(k))}</b>`, 'wordkey')}${speakBtn(k, '', 17)}
 <span class="ellipsis">${hide ? '' : esc(brief(k))}</span>${btn('allEx', k, '换一句' + I('ChevronRight', 14), 'textlink')}</div>
 ${
   ex
     ? `<div class="exEnglish"><span lang="en">${highlight(ex, k)}</span>${exButton('playEx', k, index, I('Volume2', 18), 'iconbtn speak', '朗读例句')}</div>
 <div class="translation">${hide ? btn('revealPin', k, I('Eye', 14) + '查看释义', 'textlink') : esc(ex[1] || translations.get(ex[0]) || '') || exButton('translateEx', k, index, I('Languages', 14) + '在线翻译', 'textlink')}</div>
 <div class="exFooter"><details class="source"><summary>出处与许可</summary>${exampleSource(ex, k)}</details>${played ? '<span class="pinVoice">' + I('AudioLines', 13) + '真人原声</span>' : ''}</div>`
     : '<p class="hint">原例句已更新，请重新选择。</p>'
 }</article>`;
}
