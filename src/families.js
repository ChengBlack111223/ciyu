// The same checked morpheme inventory powers flashcards and family practice.
// Group explicitly segmented units only. A spelling substring is not evidence.
let partIndex;
const familyType = (unit) => (unit.endsWith('-') ? 'prefix' : unit.startsWith('-') ? 'suffix' : 'base');
const typeNames = { prefix: '前缀', base: '词根 / 词基', suffix: '后缀' };
function partKey(u, meaning) {
  if (['in-', 'im-', 'a-', 'an-'].includes(u) && /^(?:不|非|无|没有)/.test(meaning)) return u + '@negative';
  if (u === '-er' && meaning.startsWith('比较级')) return u + '@comparison';
  if (u === '-en' && meaning.includes('过去分词')) return u + '@participle';
  if (u === '-en' && meaning.includes('制成')) return u + '@material';
  if (u === '-al' && meaning.startsWith('名词')) return u + '@noun';
  if (u === '-ly' && meaning.startsWith('形容词')) return u + '@adj';
  if (u === 'train' && meaning.includes('火车')) return u + '@rail';
  if (u === 'case' && meaning.includes('箱')) return u + '@box';
  if (u === 'bow' && meaning.includes('弧')) return u + '@arch';
  if (u === 'craft' && meaning.includes('交通工具')) return u + '@vehicle';
  if (u === 'fast' && meaning.includes('禁食')) return 'fast@food';
  if (u === 'fast' && meaning.includes('牢固')) return 'fast@fixed';
  if (u === 'ball' && meaning.includes('舞会')) return 'ball@dance';
  if (u === 'bell' && meaning.includes('美')) return 'bell@beauty';
  if (u === 'like' && meaning.includes('喜欢')) return 'like@enjoy';
  if (u === 'log' && meaning.includes('学科')) return 'log@study';
  if (u === 'anti-' && meaning.includes('在前')) return 'anti-@before';
  if (u === 'port' && meaning.includes('港口')) return 'port@harbor';
  if (u === 'path' && meaning.includes('路径')) return 'path@road';
  if (u === 'pot' && meaning.includes('壶')) return 'pot@vessel';
  if (u === 'pol' && meaning.includes('城市')) return 'pol@city';
  if (u === 'pol' && meaning.includes('售卖')) return 'pol@sell';
  return u;
}
function morphemes() {
  if (partIndex) return partIndex;
  const map = new Map(),
    inBooks = new Set(base.flatMap((b) => b.words));
  for (const k of inBooks) {
    const units = rootDB.guides[k];
    if (!units || units.length < 2) continue;
    for (const [u, m] of units) {
      const key = partKey(u, m);
      if (!map.has(key)) map.set(key, { key, u, type: familyType(u), terms: [], senses: new Map() });
      const item = map.get(key);
      if (!item.terms.includes(k)) item.terms.push(k);
      item.senses.set(m, 1 + (item.senses.get(m) || 0));
    }
  }
  const preferred = [
    'port',
    'spect',
    'dict',
    'vis',
    'form',
    'graph',
    'bio',
    'tele',
    'ject',
    'scrib',
    'struct',
    'log@study',
    'duce',
    'tract',
    'press',
    'pose',
    'rupt',
    'act',
    'un-',
    're-',
    'pre-',
    'dis-',
    'inter-',
    'ex-',
    'mis-',
    'trans-',
    'over-',
    'sub-',
    'super-',
    'non-',
    '-able',
    '-ful',
    '-less',
    '-tion',
    '-ly',
    '-ment',
    '-ness',
    '-er',
    '-ity',
    '-ive',
  ];
  for (const item of map.values()) {
    item.meaning = [...item.senses].sort((a, b) => b[1] - a[1])[0][0];
    const index = preferred.indexOf(item.key);
    item.order = index >= 0 ? index : 2000 - item.terms.length;
  }
  partIndex = map;
  return map;
}
function interactivePart(k, raw, meaning, label, full) {
  const group = morphemes().get(partKey(raw, meaning)),
    type = familyType(raw),
    name = typeNames[type];
  const contents = `<b>${esc(raw)}</b><small>${esc(meaning)}</small>${full ? '<i>' + label + '</i>' : ''}`;
  if (group?.terms.some((other) => other !== k && available(other))) {
    return btn(
      'familySee',
      group.key,
      contents,
      'partUnit ' + type + ' canExplore',
      '查看含有' + name + ' ' + raw + ' 的词',
      `data-origin="${esc(k)}"`,
    );
  }
  return `<span class="partUnit ${type}" title="${label}">${contents}</span>`;
}
const familyTerms = (g, o) =>
  g.terms.filter(
    (k) => available(k) && (o.pool === 'all' || (o.pool === 'book' ? bookIndex[k]?.includes(book().id) : !!card(k))),
  );
const familyBatch = 8;
function familyPageNav(o, n, per = familyBatch) {
  const pages = Math.ceil(n / per);
  if (pages < 2) return '';
  return `<div class="familyPages">${btn('familyPage', -1, I('ChevronLeft', 17), 'outline compact', '上一页', o.page > 0 ? '' : 'disabled')}<small>${o.page + 1} / ${pages}</small>${btn('familyPage', 1, I('ChevronRight', 17), 'outline compact', '下一页', o.page + 1 < pages ? '' : 'disabled')}</div>`;
}
function catalogMatches(o) {
  const q = normalize(o.q || '');
  return [...morphemes().values()]
    .filter(
      (g) =>
        g.terms.length >= 2 &&
        (!q
          ? g.type === o.category
          : g.u.includes(q) || [...g.senses.keys()].some((m) => m.includes(q)) || g.terms.some((k) => k === q)) &&
        g.terms.filter(available).length >= 2,
    )
    .sort((a, b) => Number(b.u === q) - Number(a.u === q) || a.order - b.order || a.u.localeCompare(b.u));
}
function catalogGrid(o) {
  const options = catalogMatches(o),
    limit = 12;
  if (!options.length) return '<p class="copy spaced">没找到匹配的词素。可以试试 port、-ful、看、运输。</p>';
  return `<div class="familyGrid">${options
    .slice(o.page * limit, (o.page + 1) * limit)
    .map((g) => {
      const words = g.terms.filter(available);
      return btn(
        'familySee',
        g.key,
        `<div class="apart"><b lang="en">${esc(g.u)}</b><small>${words.length} 词</small></div><span class="ellipsis">${esc(g.meaning)}</span><em class="ellipsis">${esc(words.slice(0, 2).join(' · '))}</em>`,
        'familyTile ' + g.type,
      );
    })
    .join('')}</div>${familyPageNav(o, options.length, limit)}`;
}
function catalogPage(o) {
  return `<div class="familyTools">${findField('familySearch', '搜索词根、词缀、中文或单词', o.q || '')}
 ${tabs('familyType', o.category, [
   ['base', '词根 / 词基'],
   ['prefix', '前缀'],
   ['suffix', '后缀'],
 ])}</div>
 ${!['study', 'game', 'listen'].includes(view) ? btn('mode', 6, I('Sprout', 17) + '试试词素拼词' + I('ArrowRight', 15), 'textlink pieceTry') : ''}
 <div id="familyGrid">${catalogGrid(o)}</div>
 <p class="hint">收录可成组记忆的词素。点击一组，比较它们的构词、释义和读音。搜索会同时查找三种类型。</p>`;
}
function familyDetail(o) {
  const g = morphemes().get(o.value);
  if (!g) return '<p class="copy">暂未收录这个词素。</p>';
  const words = familyTerms(g, o);
  const rank = (k) => (k === o.origin ? 0 : bookIndex[k]?.includes(book().id) ? 1 : card(k) ? 2 : 3);
  words.sort((a, b) => rank(a) - rank(b) || a.length - b.length);
  o.page = clamp(o.page, 0, Math.max(0, Math.ceil(words.length / familyBatch) - 1));
  const group = words.slice(o.page * familyBatch, (o.page + 1) * familyBatch);
  const originSense = o.origin && rootDB.guides[o.origin]?.find((u) => u[0] === g.u)?.[1];
  let safeToLeave = !['study', 'game', 'listen'].includes(view);
  return `<div class="familyTop ${g.type}">
 <div><small>${typeNames[g.type]}</small><h3 lang="en">${esc(g.u)}</h3></div>
 <div><b>${esc(originSense || g.meaning)}</b><p>${o.origin ? '从 ' + esc(W(o.origin)) + ' 看相关用法。' : '同形词素可能有不同含义。'}注意组合时的拼写变化。</p></div>
 </div><div class="familyControls apart">${tabs('familyScope', o.pool, [
   ['all', '全部'],
   ['book', '当前词书'],
   ['learned', '已学'],
 ])}<small>共 ${words.length} 词</small></div>
 <div class="familySound">${soundStatus()}</div>
 ${
   group.length
     ? `<div class="familyWrap">${group
         .map((k) => {
           const parts = rootDB.guides[k];
           return `<div class="familyRow">
    ${btn(
      'detail',
      k,
      `<b lang="en">${esc(W(k))}</b><small class="ellipsis">${esc(brief(k))}</small>
    <span class="partTrail">${parts.map(([u]) => (u === g.u ? '<strong>' + esc(u) + '</strong>' : esc(u))).join(' + ')}</span>`,
      'familyOpen',
    )}
    ${speakBtn(k, 'round', 17)}${starBtn(k)}
    </div>`;
         })
         .join('')}</div>${familyPageNav(o, words.length)}
 ${safeToLeave ? `<div class="familyButtons">${btn('familyListen', g.u, I('Headphones', 17) + '随身听', 'outline')}${(piecePool(words).length ? btn('familyBuild', g.u, I('Sprout', 17) + '拼词', 'outline', '用这组词练习词素拼词') : '') + btn('familyDrill', g.u, I('Play', 16) + '练习本组词', 'primary')}</div>` : '<p class="hint">在练习室的「词根词缀」里，可以按词组练习或连续听读。</p>'}`
     : '<p class="copy spaced">这个范围暂时没有相关单词。可以切回「全部」。</p>'
 }
 ${btn('familyHome', '', I('Sprout', 15) + '浏览词根词缀', 'textlink familyBack')}`;
}
function familyAction(a, v, el) {
  const o = currentPop();
  if (a === 'familyHome') {
    if (o?.type === 'family' && overlay.at(-2)?.type === 'families') return popBack();
    return pop('families', '', { page: 0, category: 'base', q: '' });
  }
  if (a === 'familySee') {
    if (!morphemes().has(v)) return;
    return pop('family', v, { page: 0, pool: 'all', origin: el.dataset.origin || '' });
  }
  if (!o || !['families', 'family'].includes(o.type)) return;
  stopSpeech();
  if (a === 'familyType') {
    o.page = 0;
    o.q = '';
    o.category = v;
  }
  if (a === 'familyScope') {
    o.pool = v;
    o.page = 0;
  }
  if (a === 'familyPage') o.page = Math.max(0, o.page + Number(v));
  if (['familyBuild', 'familyDrill', 'familyListen'].includes(a)) {
    const list = familyTerms(morphemes().get(o.value), o);
    if (!list.length) return;
    if (a === 'familyListen') listenSetup(list);
    else openPractice(a === 'familyBuild' ? 6 : 0, list);
    return;
  }
  paintPop();
}
