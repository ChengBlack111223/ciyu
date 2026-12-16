// The cue stays compact on a flashcard; the dictionary exposes the whole family.
const moreSentences = new Map(),
  translations = new Map();
const heteronyms = (k) => rootDB.pronouns[k] || [];
const external = (href, label) =>
  `<a class="ext" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)}${I('ExternalLink', 13)}</a>`;
function voiceBySense(k, index) {
  const row = heteronyms(k)?.[index],
    recorded = rootDB.voices[k]?.[index];
  if (!row || !senseAllowed(k, index)) return null;
  const clip = recorded || (prefs().audio !== 'device' ? dictionarySense(k, index, prefs().accent) : null);
  if (!clip || (!clip.src && prefs().audio === 'device')) return null;
  const accent = clip.accent === '英' ? 'uk' : 'us';
  return { index, clip: { ...clip, key: k, sense: index }, row, accent, ipa: row[accent === 'us' ? 0 : 1] };
}
const preferredSense = (k) => {
  const index = st?.senses?.[k];
  return index === undefined ? pinSense(k) || clipSense(k) || null : voiceBySense(k, index);
};
function nextSense(k, index) {
  const len = heteronyms(k).length;
  for (let i = 1; i < len; i++) {
    const voice = voiceBySense(k, (index + i) % len);
    if (voice) return voice;
  }
  return null;
}
function contrastExample(k, voice = preferredSense(k)) {
  if (!voice) return null;
  return [voice.row[3], voice.row[4], '', '', '', '', W(k), { kind: 'sense', key: k, sense: voice.index }];
}
function chooseVoice(k, index) {
  if (!voiceBySense(k, index) || !known(k)) return;
  stopSpeech();
  const selected = st.senses[k] === index;
  if (selected) delete st.senses[k];
  else st.senses[k] = index;
  const top = $('#inside').scrollTop;
  save();
  paintPop();
  if (view !== 'game' && view !== 'listen') redraw();
  $('#inside').scrollTop = top;
  $('#pop [data-act=pinVoice][data-index="' + index + '"]')?.focus({ preventScroll: true });
  toast(selected ? '已恢复默认读音。' : '已设为常练，学习和听读练习会使用这个读音。');
}
const voiceCredit = (a) =>
  external(a.source, a.artist) +
  ' · ' +
  (a.online ? '在线收听' : a.licenseUrl ? external(a.licenseUrl, a.license) : esc(a.license));
function extraPronunciation(k) {
  const hetero = heteronyms(k);
  const links = /^[a-z][a-z'-]*$/.test(k)
    ? `<div class="sourceLinks">${ipaEntry(k)}${prefs().audio !== 'device' && /^[a-z]+$/.test(k) ? ['us', 'uk'].map((acc) => btn('directAudio', k, I('Volume2', 15) + '牛津' + (acc === 'us' ? '美音' : '英音'), 'textlink', '优先播放牛津词音，缺失时切换到其他词典。', `data-accent="${acc}"`)).join('') : ''}${external('https://dictionary.cambridge.org/pronunciation/english/' + encodeURIComponent(k), '剑桥发音页')}${external('https://www.oxfordlearnersdictionaries.com/definition/english/' + encodeURIComponent(k), '牛津词典')}</div>`
    : '';
  if (hetero.length < 2) return links;
  const shown = hetero
    .map(([us, uk, s, t, translation], i) => {
      const a = voiceBySense(k, i)?.clip,
        chosen = st.senses[k] === i;
      const controls = a
        ? `<div class="senseListen">${btn('listenVariant', k, I('AudioLines', 16) + a.accent + '式原声' + (k === 'read' && i === 1 ? ' · red 同音' : ''), 'subtle compact', '听这个词义的真人读音', `data-index="${i}"`)}${available(k) && !['study', 'game', 'listen'].includes(view) ? btn('drillVariant', k, I('Mic', 14) + '跟读此音', 'textlink', '使用这一条读音跟读', `data-index="${i}"`) : ''}
    ${btn('pinVoice', k, I(chosen ? 'Check' : 'Pin', 14) + (chosen ? '已设常练' : '设为常练'), 'textlink sensePref', chosen ? '取消常练，恢复默认读音' : '学习和听读时使用这个读音', `data-index="${i}" aria-pressed="${chosen}"`)}</div>`
        : '';
      return `<div class="senseRow${chosen ? ' picked' : ''}"><div class="apart"><b>${esc(s)}</b><span class="phon">/${esc(a ? (a.accent === '英' ? uk : us) : prefs().accent === 'us' ? us : uk)}/</span></div>
  ${controls}${btn('soundSense', k, I('Volume2', 15) + '<span lang="en">' + esc(t) + '</span>', 'textlink senseSample', '在例句中听', `data-index="${i}"`)}
  <div class="senseTranslation">${esc(translation)}</div>
  ${a ? `<small class="senseCredit">${voiceCredit(a)}</small>` : ''}</div>`;
    })
    .join('');
  return (
    links +
    `<section class="readAs"><h4>按语境辨音</h4>${shown}<small>${hetero.some((_, i) => voiceBySense(k, i)) ? '音标按录音口音显示，支持把某个读音设为常练，再点一次取消。' : ''}例句为合成朗读。</small></section>`
  );
}
function wordOrigins(k) {
  const row = rootDB.origins[k];
  if (!row) return '';
  const [passage, langs] = row,
    reference = translations.get(passage);
  const label = langs.length ? langs.join('、') : passage.includes(' + ') ? '构词' : '来源';
  return `<details class="wordOrigins"><summary>词源线索<span>${esc(label)}</span></summary>
 <p lang="en">${esc(passage)}</p>
 <div class="originZh">${reference ? '参考译文 · ' + esc(reference) : btn('translateOrigin', k, I('Languages', 15) + '在线翻译', 'textlink')}</div>
 <small>仅节选一种来源或词义。${external('https://en.wiktionary.org/wiki/' + encodeURIComponent(k) + '#English', 'Wiktionary 贡献者')} · ${external('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0')}</small></details>`;
}
function morphology(k, full = false) {
  const units = rootDB.guides[k] || [],
    hint = rootDB.notes[k],
    assoc = (rootDB.related[k] || []).filter(available).slice(0, 5);
  const stem = units
    .map(([raw, meaning]) => {
      const kind = raw.endsWith('-') ? 'prefix' : raw.startsWith('-') ? 'suffix' : 'base',
        label = { prefix: '前缀', base: units.length === 1 ? '词基' : '词根 / 词基', suffix: '后缀' }[kind];
      return interactivePart(k, raw, meaning, label, full);
    })
    .join('<span class="plus">+</span>');
  const parts = units.length > 1 ? `<div class="morphRow">${stem}</div>` : '';
  if (!full && !parts && !hint && !assoc.length)
    return rootDB.origins[k] ? `<section class="morphBox compactMorph justOrigin">${wordOrigins(k)}</section>` : '';
  if (!full)
    return `<section class="morphBox compactMorph"><div class="glance"><b>${I('Sprout', 17)}${parts ? '拆词记忆' : hint ? '记忆提示' : '关联词'}</b>${
      parts ||
      (!hint
        ? `<div class="relatedShort">${assoc
            .slice(0, 3)
            .map((w) => btn('detail', w, relativeLabel(w), 'textlink'))
            .join('')}</div>`
        : '')
    }</div>${hint ? `<p>${esc(hint)}</p>` : ''}</section>`;
  return `<section class="morphBox fullMorph"><div class="apart"><h4>${art(14)}词根词缀与助记</h4><div class="familyLinks">${btn('familyHome', '', '词素索引', 'textlink')}${canQuery(k) ? external('https://en.wiktionary.org/wiki/' + encodeURIComponent(k) + '#English', '查词源') : ''}</div></div>${parts}
 ${hint ? `<p>${esc(hint)}</p>` : parts ? '<small>以常见词素或词基展示，组合时拼写与含义可能变化。</small>' : rootDB.origins[k] ? '' : '<p>这个词暂未收录可靠的拆分。可以结合例句和词形整体记忆。</p>'}
 ${rootDB.wikiParts?.includes(k) ? '<small>词素取自 Wiktionary 贡献者 · CC BY-SA 4.0，中文释义经整理。</small>' : ''}
 ${assoc.length ? `<div class="relatives"><small>关联词</small>${assoc.map((w) => btn('detail', w, relativeLabel(w), 'wordPill', brief(w))).join('')}</div>` : ''}${wordOrigins(k)}</section>`;
}
function extractedSentence(k) {
  let clip = st.clips[k];
  if (!clip?.text) return null;
  const ex = [
    clip.text,
    '',
    '',
    '',
    '',
    '',
    clip.surface || '',
    { kind: 'read', title: clip.title, id: clip.id, rev: clip.rev },
  ];
  ex[1] = airExcerpt(ex)?.cn || '';
  return ex;
}
function examplesFor(k) {
  const r = data(k),
    main = r?.[5],
    topical = courseSense(k)?.examples || [],
    more = usageExamples[k] || [],
    memo = extractedSentence(k);
  const recorded = more.find((e) => e[1] && linkedRecording(e));
  const match = contrastExample(k);
  const variants = heteronyms(k).map((row, index) => contrastExample(k, { row, index }));
  const list = [
    memo,
    ...topical,
    match,
    main,
    recorded,
    ...voicedSentences(k),
    ...more,
    ...variants,
    savedExcerpt(k),
    ...(moreSentences.get(k) || []),
  ].filter((e) => e?.[0]);
  const set = new Set();
  return list.filter((e) => {
    let key = normalize(e[0]);
    if (set.has(key)) return false;
    set.add(key);
    return true;
  });
}
const pickListeningExample = (k) => {
  const list = examplesFor(k);
  return (
    pinnedExample(k, list) ||
    list.find((e) => e[7]?.kind === 'read' && !e[7]?.offer) ||
    courseSense(k)?.examples[0] ||
    (rootDB.specialized?.[k] && data(k)?.[5]) ||
    contrastExample(k) ||
    list.find((e) => linkedRecording(e) && e[1]) ||
    list.find(airExcerpt) ||
    list.find(linkedRecording) ||
    list[0]
  );
};
const wiktLink = (ex) =>
  'https://' +
  (ex[4] === 'simple' ? 'simple' : 'en') +
  '.wiktionary.org/wiki/' +
  encodeURIComponent(ex[5]) +
  '#English';
function exampleSource(ex, k) {
  const rec = linkedRecording(ex),
    meta = ex?.[7];
  let text = '';
  if (meta?.kind==='read' && meta.id?.startsWith('ai-')) text='AI 创作 · '+esc(meta.title)+' · 阅读摘句';
  else if(meta?.kind==='read' && meta.id?.startsWith('web-'))text='智能搜文 · '+(articleURL(meta)?external(articleURL(meta),meta.title):esc(meta.title))+' · 阅读摘句';
  else if(meta?.kind==='read' && meta.id?.startsWith('news-'))text='时事新闻 · '+(articleURL(meta)?external(articleURL(meta),meta.title):esc(meta.title))+' · 阅读摘句';
  else if (meta?.kind === 'read' && meta.id?.startsWith('voa-'))
    text = external(articleURL(meta), meta.title) + ' · VOA Learning English · 主持人原声选段';
  else if (meta?.kind === 'read')
    text =
      external(articleURL(meta), meta.title) +
      ' · Wikipedia 贡献者 · ' +
      external('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0') +
      ' · 阅读摘句';
  else if (meta?.kind === 'web') text = external(meta.url, meta.name) + ' · ' + external(meta.licUrl, meta.lic);
  else if (ex?.[3] === 'KB') text = external('https://github.com/KyleBing/english-vocabulary','KyleBing · 英语词汇') + ' · BSD 3-Clause · ' + (['专八','专四','SAT','GMAT'][ex[4]] || '考试词汇') + '例句';
  else if (ex?.[3] === 'WordNet') text = external('https://wordnet.princeton.edu/license-and-commercial-use','Princeton WordNet 3.0') + ' · ' + esc(ex[4]) + ' · 大小写和标点经整理';
  else if (ex?.[3] === 'Course') text = '词屿 · 词书配套例句，AI 辅助编写';
  else if (ex?.[3] === 'SimpleWiki') text = external('https://simple.wikipedia.org/wiki/?curid='+encodeURIComponent(ex[4]),ex[5]) + ' · Simple English Wikipedia 贡献者 · Wikimedia 2023-11-01 · ' + external('https://creativecommons.org/licenses/by-sa/3.0/', 'CC BY-SA 3.0');
  else if (ex?.[3] === 'Wikipedia')
    text =
      external(articleURL({ id: ex[4] }), ex[5]) +
      ' · Wikipedia 贡献者 · Wikimedia 2023-11-01 节选 · ' +
      external('https://creativecommons.org/licenses/by-sa/3.0/', 'CC BY-SA 3.0');
  else if (ex?.[3] === 'Wiktionary')
    text =
      external(wiktLink(ex), (ex[4] === 'simple' ? 'Simple English Wiktionary' : 'English Wiktionary') + ' 贡献者') +
      ' · 经 Wiktextract 提取 · ' +
      external('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0');
  else if (ex?.[2]) text = esc(credit(ex)) + (ex[1] && !ex[4] ? ' · 中文由词屿补译' : '');
  else text = st.extra[k]?.[5] === ex ? '自建词书例句' : '词屿编写';
  if (ex?.[7]?.assisted) text += ' · 中文由 AI 辅助翻译';
  if (rec)
    text +=
      '　录音 ' +
      external('https://tatoeba.org/en/sentences/show/' + ex[2], 'Tatoeba #' + rec[0]) +
      ' · ' +
      (rec[1] === 'CK' ? external('https://www.manythings.org/tatoeba/', 'Charles Kelly (CK)') : esc(rec[1])) +
      ' · ' +
      external(
        'https://creativecommons.org/licenses/' +
          (rec[2] === 'CC BY-NC-ND 3.0' ? 'by-nc-nd/3.0/' : rec[2] === 'CC BY-SA 4.0' ? 'by-sa/4.0/' : 'by/4.0/'),
        rec[2],
      );
  return text;
}
const exButton = (actName, k, n, html, cls, t = '') => btn(actName, k, html, cls, t, `data-index="${n}"`);
function sentenceCard(k, index = 0, detail = false) {
  const all = examplesFor(k),
    ex = all[index];
  if (!ex) return '';
  const original = linkedRecording(ex),
    read = ex[7]?.kind === 'read',
    air = airExcerpt(ex);
  const badge = air
    ? ex[7]?.offer
      ? 'VOA 原声例句'
      : 'VOA 原声摘句'
    : read
      ? '阅读摘句'
      : ex[7]?.kind === 'sense'
        ? st.senses[k] === ex[7].sense
          ? '常练读音'
          : '辨音例句'
        : original
          ? prefs().audio === 'device' || !prefs().humanFirst
            ? '有原声'
            : '真人原声'
          : ex[1]
            ? '双语例句'
            : '英文例句';
  const translated = translations.get(ex[0]);
  return `<article class="usageItem">
 <div class="exTitle"><span class="tag ${original || air ? 'liveTag' : ''}">${original || air ? I('AudioLines', 13) : ''}${badge}</span>
 ${detail ? `<div class="pinAlign">${pinControl(k, ex, index)}<small>${index + 1} / ${all.length}</small></div>` : `<div class="exActions">${all.length > 1 ? exButton('siblingEx', k, (index + 1) % all.length, I('RefreshCw', 13) + '换一句', 'textlink') : ''}${btn('allEx', k, (all.length > 1 ? '全部 ' + all.length + ' 句' : '更多例句') + I('ChevronRight', 14), 'textlink')}</div>`}
 </div>
 <div class="exEnglish"><span lang="en">${highlight(ex, k)}</span>${exButton('playEx', k, index, I('Volume2', 18), 'iconbtn speak', '朗读例句')}</div>
 <div class="translation">${ex[1] ? esc(ex[1]) : translated ? '参考译文 · ' + esc(translated) : exButton('translateEx', k, index, I('Languages', 14) + '在线翻译', 'textlink')}</div>
 ${detail ? `<div class="exFooter"><details class="source"><summary>出处与许可</summary>${exampleSource(ex, k)}</details>${airSourceButton(air)}${(original || air) && prefs().audio !== 'device' ? exButton(prefs().humanFirst ? 'synthEx' : 'humanEx', k, index, I('Headphones', 14) + (prefs().humanFirst ? '听合成版' : '听真人版'), 'textlink') : ''}</div>` : air ? `<small class="exby">VOA Learning English · ${esc(air.a.title)}</small>` : original ? `<small class="exby">Tatoeba · ${esc(original[1])} · ${esc(original[2])}</small>` : ''}
 </article>`;
}
// When usage and the visible example point to the very same sentence,
// keep one player, its source and any separate usage guidance.
function sampleContents(k, index, full) {
  const item = sentenceCard(k, index);
  if (!full) return item;
  const ex = examplesFor(k)[index], note = wordUsage(k);
  if (!note.ex || !ex || note.ex[0] !== ex[0]) return usePanel(k, note) + item;
  const tip = note.zh && note.zh !== ex[1] && note.zh !== brief(k) ? '<p>'+esc(note.zh)+'</p>' : '';
  const heading = note.kind === '词书语境' ? '用法 · 词书语境' : '用法 · 语境';
  return `<section class="usePanel jointExample"><h4>${I('NotebookPen',16)}${heading}</h4>${tip}${item}<details class="source"><summary>出处与许可</summary>${exampleSource(ex,k)}</details></section>`;
}
function sampleBox(k, full) {
  const all = examplesFor(k);
  if (!all.length)
    return `${full ? usePanel(k) : ''}<div class="noExamples">${btn('allEx', k, I('Globe2', 16) + '在线寻找例句', 'textlink')}</div>`;
  let index = 0;
  const pin = pinnedExample(k, all);
  if (pin) index = all.indexOf(pin);
  else if (!st.clips[k]?.text && !preferredSense(k) && !courseSense(k) && !rootDB.specialized?.[k] && all.length > 1 && !st.extra[k]) {
    let recorded = all.findIndex((e) => linkedRecording(e) && e[1]);
    if (recorded < 0) recorded = all.findIndex(airExcerpt);
    if (recorded < 0 && !all[0][1]) recorded = all.findIndex(linkedRecording);
    if (
      recorded >= 0 &&
      prefs().audio !== 'device' &&
      prefs().humanFirst &&
      !['significant', 'tide', 'ambiguous', 'elaborate'].includes(k)
    )
      index = recorded;
  }
  return `<div class="sampleBox${full?' fullSample':''}">${sampleContents(k, index, full)}</div>`;
}
function sentenceList(k) {
  const list = examplesFor(k);
  return `<div class="exListHead"><b>${esc(W(k))}</b>${speakBtn(k, 'round')}${soundStatus()}</div><p class="pinNote">每个词可选一句。背词、跟读和随身听时优先使用，保存在「单词本 · 首选例句」。</p><div class="exStack" id="moreExamples">${list.map((_, i) => sentenceCard(k, i, true)).join('') || '<p class="hint">本地暂时没有适用的例句，可以联网查找。</p>'}</div>
 <div id="moreWeb">${canQuery(k) ? btn('findExamples', k, I('Search', 16) + '联网找更多例句', 'subtle fill') : ''}</div>`;
}
async function translateOnline(text) {
  if (translations.has(text)) return translations.get(text);
  if (!text || text.length > 1200) throw Error('句子过长');
  const url =
    'https://translate.googleapis.com/translate_a/single?' +
    new URLSearchParams({ client: 'gtx', sl: 'en', tl: 'zh-CN', dt: 't', q: text });
  const result = await getJSON(url, new AbortController().signal);
  const cn = result?.[0]
    ?.map((r) => (typeof r[0] === 'string' ? r[0] : ''))
    .join('')
    .trim();
  if (!cn || cn === text || cn.length > 1800) throw Error('暂无翻译');
  if (translations.size >= 400) translations.delete(translations.keys().next().value);
  translations.set(text, cn);
  return cn;
}
async function translateLine(s, el) {
  let parent = el.parentElement;
  el.disabled = true;
  el.textContent = '正在翻译…';
  try {
    const cn = await translateOnline(s);
    if (el.isConnected) parent.textContent = '参考译文 · ' + cn;
  } catch {
    if (el.isConnected) {
      el.disabled = false;
      el.textContent = '翻译暂不可用，点此重试';
    }
  }
}
// Remove markup and decode simple entities strictly as text; never insert remote HTML.
function usageText(v) {
  return String(v || '')
    .replace(/<[^>]*>/g, '')
    .replaceAll('&amp;', '&')
    .replaceAll('&nbsp;', ' ')
    .replace(/&#39;|&apos;/g, "'")
    .replaceAll('&quot;', '"')
    .replace(/\s+/g, ' ')
    .trim();
}
async function loadExamples(k, el) {
  if (!canQuery(k)) return;
  const abort = new AbortController();
  el.disabled = true;
  el.textContent = '正在查询英语词典…';
  let got = false,
    all = [];
  const term = encodeURIComponent(k);
  for (const [kind, u] of [
    ['free', 'https://api.dictionaryapi.dev/api/v2/entries/en/' + term],
    ['wiki', 'https://en.wiktionary.org/api/rest_v1/page/definition/' + term],
  ]) {
    if (!el.isConnected) return;
    try {
      const response = await getJSON(u, abort.signal);
      got = true;
      const wiki = kind === 'wiki';
      const defs = wiki
        ? response.en?.flatMap((d) => d.definitions || [])
        : response.flatMap((d) => d.meanings || []).flatMap((m) => m.definitions || []);
      const meta = {
        kind: 'web',
        name: wiki ? 'Wiktionary 贡献者' : 'Free Dictionary API',
        url: 'https://en.wiktionary.org/wiki/' + term + '#English',
        lic: wiki ? 'CC BY-SA 4.0' : response?.[0]?.license?.name || '词条许可',
        licUrl: wiki
          ? 'https://creativecommons.org/licenses/by-sa/4.0/'
          : safeUrl(response?.[0]?.license?.url || '')
            ? response[0].license.url
            : 'https://dictionaryapi.dev/',
      };
      for (let d of defs || [])
        for (let text of wiki ? d.examples || [] : [d.example]) {
          if (typeof text !== 'string') continue;
          const e = usageText(text);
          if (
            !e ||
            e.length < 12 ||
            e.length > 260 ||
            !/[a-z]/i.test(e) ||
            /[<>{}]|https?:|fuck|porn|bitch|naked|sexual|\bkill|\bguns?\b|bomb|weapon|suicide/i.test(e) ||
            !normalize(e).includes(k.slice(0, Math.max(3, k.length - 2)))
          )
            continue;
          all.push([e, '', '', '', '', '', '', meta]);
        }
    } catch {}
  }
  if (!el.isConnected) return;
  const used = new Set(examplesFor(k).map((e) => normalize(e[0])));
  all = all
    .filter((e) => {
      if (used.has(normalize(e[0]))) return false;
      used.add(normalize(e[0]));
      return true;
    })
    .slice(0, 6);
  if (all.length) {
    moreSentences.set(k, (moreSentences.get(k) || []).concat(all));
    const list = examplesFor(k),
      first = list.length - all.length;
    if (!first) $('#moreExamples').innerHTML = '';
    $('#moreExamples').insertAdjacentHTML('beforeend', all.map((_, i) => sentenceCard(k, first + i, true)).join(''));
    $$('#moreExamples .pinAlign>small').forEach((n, i) => (n.textContent = i + 1 + ' / ' + list.length));
    el.textContent = '已补充 ' + all.length + ' 句在线例句';
    $$('#moreExamples .usageItem')[first]?.scrollIntoView({ block: 'nearest' });
  } else {
    el.textContent = got ? '暂时没有更多例句' : '暂时无法联网，点此重试';
    el.disabled = got;
  }
}
function saveClip(k, article = null, sentence = '', surface = '', start, deferSave = false) {
  if (!available(k) || pendingClip(k)) return;
  const before = st.clips[k]?.id;
  keepDiscovery(article);
  st.clips[k] = {
    at: Date.now(),
    id: article?.id || '',
    rev: article?.rev || 0,
    title: article?.title?.slice(0, 180) || '今日加学',
    text: sentence.slice(0, 700),
    surface: surface.slice(0, 100),
    start,
    done: false,
  };
  if (before && before !== article?.id) forgetUnusedReading(before);
  if(!deferSave)save();
}
