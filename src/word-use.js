// Keep sourced collocations distinct from grammar cues derived from a word's forms.
// A cue never invents a particular preposition for a verb.
// Supplemental entries are short references, never full study cards. A user's
// own definition always wins. Any online lookup remains an explicit action.
const supplementalGloss = (k) => (!known(k) && rootDB.synonymGlosses?.[k]) || '';
function relatedGloss(k) {
  const plain = brief(k)
    .replace(/<[^<>]{1,12}>/g, '')
    .replace(/(?:^|；)\s*(?:[a-z. &]+\.|\[[^\]]+\])\s*/gi, '')
    .replace(/[（(][^()（）]*[）)]/g, '');
  const zh =
    plain
      .split(/[，,、;；\n]/)
      .find((s) => /[\u3400-\u9fff]/.test(s))
      ?.trim() || '';
  return zh.length > 17 ? zh.slice(0, 16) + '…' : zh;
}
function relativeLabel(k) {
  return '<span lang="en">' + esc(W(k)) + '</span><span class="relativeZh">' + esc(relatedGloss(k)) + '</span>';
}
function useTip(k, ex) {
  const row = data(k);
  const term = W(k);
  const pos = row[3].trim();
  const forms = Object.fromEntries(
    row[4]
      .split('/')
      .map((pair) => pair.split(':'))
      .filter(([code, val]) => code && val),
  );
  const hit = ex && usageParts(ex, k, row)[1];
  const surface = hit?.toLowerCase();
  if (surface && surface !== k) {
    if (surface === forms.s) return '这里的 ' + hit + ' 是 ' + term + ' 的复数形式，用来指多个同类事物。';
    if (surface === forms.i) return '这里的 ' + hit + ' 是 ' + term + ' 的 -ing 形式，可以留意它在句中和哪些词连用。';
    if (surface === forms['3']) return '这里用第三人称单数 ' + hit + '，对应的动词原形为 ' + term + '。';
    if (surface === forms.p && surface === forms.d) return term + ' 的过去式和过去分词都写作 ' + hit + '。';
    if (surface === forms.p) return '这里的 ' + hit + ' 是 ' + term + ' 的过去式。';
    if (surface === forms.d) return '这里的 ' + hit + ' 是 ' + term + ' 的过去分词。';
    if (surface === forms.r || surface === forms.t)
      return '这里的 ' + hit + ' 是 ' + term + ' 的' + (surface === forms.r ? '比较级' : '最高级') + '。';
  }
  if (ex && hit) {
    const [left, , right] = usageParts(ex, k, row);
    const prep = right.match(/^\s+(of|for|from|in|with|at|on|about|by|into|against|through|over|under|as|between)\b/i);
    if (prep) return '留意这里的搭配 “' + hit + ' ' + prep[1] + '”，把后面的介词和这个词连起来记。';
    if (/^adj\./i.test(pos)) {
      const next = right.match(/^\s+([a-z-]+)\b/i)?.[1];
      if (next && /^n\./.test(mean(next.toLowerCase())))
        return '这里用 ' + hit + ' 修饰后面的名词 ' + next + '，可以把这两个词一起记。';
      if (/\b(is|are|am|was|were|be|been|being|looks?|seems?|feel|felt)\s+$/i.test(left))
        return '这里的 ' + hit + ' 放在系动词后，说明主语的性质或状态。';
    }
    if (/^n\./.test(pos) && /\b(an?)\s+$/i.test(left))
      return '这里用 “' + left.match(/\b(an?)\s+$/i)[1] + ' ' + hit + '” 指一个具体的人或事物。';
    if (/^(vt|vi|v)\./.test(pos) && /\b(can|could|should|would|will|may|might|must)\s+$/i.test(left))
      return '情态动词后接动词原形，这里直接用 ' + hit + '。';
  }
  if (/\s/.test(term))
    return (
      '把 “' +
      term +
      '” 作为一个整体来理解。' +
      (pos && !pos.startsWith('[') ? '这里可以记作“' + pos.split(/\n|，|；/)[0].slice(0, 36) + '”。' : '')
    );
  if (/^(?:abbr|abbrev)\./i.test(pos))
    return term + ' 是缩写。正式写作中，首次使用时可先写出全称，再把 ' + term + ' 放在括号内。';
  if (/^(int|interj)\./.test(pos)) return term + ' 是感叹词，可以单独成句，或用逗号与后面的内容分开。';
  if (/地名|[英美法德意]国.{0,18}[市郡州镇县岛]|\[.*?地名.*?\]/.test(pos))
    return '表示地点时，用 in ' + term + ' 表示在当地，用 to ' + term + ' 指去往那里。';
  if (/人名|姓氏/.test(pos)) return '作为人名时，' + term + ' 的首字母要大写。表示所属关系时可用 ' + term + '’s。';
  if (/^adv\./.test(pos))
    return (
      term +
      ' 作副词，可用来修饰动作、性质或整句话。' +
      (ex ? '留意它在句中修饰的是哪一部分。' : '使用时把它放在要强调的成分附近。')
    );
  if (/^adj\./.test(pos))
    return (
      term +
      ' 作形容词，描述人或事物的性质。' +
      (forms.r && forms.t ? '比较级用 ' + forms.r + '，最高级用 ' + forms.t + '。' : '常见的位置是名词前或系动词后。')
    );
  if (/^vt\./.test(pos))
    return (
      term + ' 作及物动词时，后面可直接接动作涉及的人或事物。' + (forms.p ? '描述过去的动作可用 ' + forms.p + '。' : '')
    );
  if (/^vi\./.test(pos))
    return term + ' 作不及物动词时可以独立作谓语，后面不直接接宾语。' + (forms.p ? '过去式为 ' + forms.p + '。' : '');
  if (/^(v|vbl)\./.test(pos))
    return (
      term +
      ' 作动词。' +
      (forms['3']
        ? '一般现在时中，主语是第三人称单数时用 ' + forms['3'] + '。'
        : '在 can、should 等情态动词后用动词原形。')
    );
  if (/^prep\./.test(pos)) return term + ' 作介词，后面可以接名词或代词。人称代词在这里通常用宾格。';
  if (/^conj\./.test(pos)) return term + ' 作连词时，把前后的词、短语或分句连接起来。';
  if (forms['0'] && forms['0'] !== k) {
    const type = { s: '复数', p: '过去式', d: '过去分词', i: '-ing 形式', 3: '第三人称单数', r: '比较级', t: '最高级' }[
      forms['1']
    ];
    if (type) return term + ' 是 ' + forms['0'] + ' 的' + type + '。了解原形的用法，再根据语境选择相应词形。';
  }
  if (/^n\./.test(pos) && forms.s && forms.s !== k)
    return term + ' 作可数名词时，表示多个通常用 ' + forms.s + '，作主语时谓语动词也用复数。';
  if (/^n\./.test(pos)) return term + ' 作名词，可在句中充当主语或宾语。特指上下文已提到的对象时，常在前面加 the。';
  if (/^pron\./.test(pos)) return term + ' 是代词，在句中可代替已经提到的人或事物。留意它所指的对象。';
  if (/^(pl\.|\[复\])/.test(pos))
    return term + ' 是复数形式。用它指多个对象作主语时，通常与 are、were 等复数形式连用。';
  if (/^(pref|comb)\./.test(pos)) return term + ' 是构词成分，通常和词根或另一个成分连用。';
  if (/单复同/.test(pos)) return term + ' 单复数同形。具体数量可以从上下文、限定词或谓语形式判断。';
  if (!st.extra[k] && /^[A-Z][a-z]+/.test(term)) return '作专名时，' + term + ' 即便出现在句中也保留大写的首字母。';
  if (!st.extra[k] && k.length >= 5 && k.endsWith('ly') && /地|般|方式/.test(pos))
    return term + ' 在这里作副词，用来说明动作的方式或程度。';
  if (!st.extra[k] && /的[。；，,）\n]|的$/.test(pos) && !/目的|的[确士]/.test(pos))
    return (
      '表示“' +
      pos
        .split(/[；，,\n]/)
        .find((t) => /的/.test(t))
        .replace(/\[[^\]]+\]/g, '')
        .slice(0, 28)
        .trim() +
      '”时，' +
      term +
      ' 可作修饰语，通常放在所描述的名词前。'
    );
  return '';
}
function specializedUse(k) {
  const w = W(k),
    def = mean(k);
  const pattern = (en, zh) => ({ kind: '用法示例', en, zh });
  if (k.endsWith('ness') || k.endsWith('ity'))
    return pattern('a sign of ' + w, '表示某种特征的迹象。把 ' + w + ' 放在介词 of 后，指出具体特征。');
  if (/(?:ation|ization|isation|ment)$/.test(k))
    return pattern('the process of ' + w, '谈论某个过程时，用 of 引出相应的名词。');
  if (/^(reallocate|reclassify|recirculate|resize|elute|recuse|carjack|masculinize)$/.test(k))
    return pattern('how to ' + w, '表达“如何做”时，用 how to 加动词原形，后面再接具体内容。');
  if (/^[A-Z\d]{2,}$/.test(w) || w.length <= 3)
    return pattern('What does ' + w + ' stand for?', '询问缩略写法的含义。stand for 在这里表示“代表”。');
  if (/^\[(医|化|机|计|电|建|经|法|地质|动)\]/.test(def)) {
    const field = {
      医: '医学',
      化: '化学',
      机: '机械',
      计: '计算机',
      电: '电学',
      建: '建筑',
      经: '经济',
      法: '法律',
      地质: '地质',
      动: '动物学',
    }[def.match(/^\[([^\]]+)\]/)[1]];
    return pattern(
      'a reference to ' + w,
      '在' + field + '语境中，表示一处对 ' + w + ' 的提及。这里的 to 是介词，用来引出文中涉及的术语。',
    );
  }
  if (/(^non|[a-z](?:ical|ous|ful|less|able|ive|istic|able|al|oid|ary)$)/.test(k))
    return pattern(
      'the term “' + w + '”',
      '直接讨论表达本身时，用 the term 加引号内的原词。词义为“' + def.split(/[；，,\n]/)[0].slice(0, 28) + '”。',
    );
  return pattern(
    'a definition of “' + w + '”',
    '给“' +
      w +
      '”下定义时，用 a definition of 后接需要解释的词。中文可记作“' +
      def.split(/[；，,\n]/)[0].slice(0, 28) +
      '”。',
  );
}
function wordUsage(k) {
  const row = data(k);
  const specialist = typeof courseSense==='function' && courseSense(k);
  if (specialist && !specialist.use) {
    const ex = specialist.examples[0];
    return {kind:'词书语境', en:ex[0], zh:ex[1], ex};
  }
  const note = !st.extra[k] && (specialist?.use || rootDB.usageNotes[k]);
  if (note) return { kind: '用法', en: note[0], zh: note[1] };
  if (row[6]) {
    const split = row[6].search(/[\u3400-\u9fff]/);
    if (split > 0) return { kind: '常用词组', en: row[6].slice(0, split).trim(), zh: row[6].slice(split) };
    return { kind: '用法', en: W(k), zh: row[6] };
  }
  const coll = !st.extra[k] && rootDB.collocations[k];
  if (coll) return { kind: '词组', en: coll[0], zh: coll[1], dictionary: true };
  const choices = [rootDB.contexts[k], ...(usageExamples[k] || []).slice(0, 6), row[5]].filter((ex) => ex?.[0]);
  // Pick a different sentence from the usual lead whenever possible.
  const ex =
    choices.find((ex) => ex[1] && !linkedRecording(ex) && usageParts(ex, k, row).length > 1) ||
    choices.find((ex) => usageParts(ex, k, row).length > 1);
  const tip = useTip(k, ex);
  if (ex) return { kind: '语境用法', en: ex[0], zh: tip || ex[1] || brief(k), ex };
  if (tip) return { kind: '用法', en: W(k), zh: tip };
  if (!st.extra[k]) return specializedUse(k);
  return {
    kind: '释义问法',
    en: 'What does “' + W(k) + '” mean here?',
    zh: '询问 ' + W(k) + ' 在上下文中的意思。可用 “It means …” 回答。',
  };
}
function usePanel(k, u = wordUsage(k)) {
  const listen = u.en !== W(k) && !/\b(?:sb|sth)\./i.test(u.en);
  const text = u.ex ? highlight(u.ex, k) : esc(u.en);
  return `<section class="usePanel"><div class="apart"><h4>${I('NotebookPen', 16)}用法${u.kind === '用法' ? '' : ' · ' + u.kind.replace('语境用法', '语境').replace('用法示例', '示例')}</h4>${u.dictionary ? '<small>ECDICT</small>' : ''}</div>
  ${listen || u.en !== W(k) ? '<div class="useExample"><strong lang="en">' + text + '</strong>' + (listen ? iconBtn('useAudio', k, 'Volume2', '朗读用法', 'speak', 17) : '') + '</div>' : ''}
  <p>${esc(u.zh)}</p>
  ${u.ex?.[1] && u.zh !== u.ex[1] ? '<div class="useZh">' + esc(u.ex[1]) + '</div>' : ''}
  ${u.ex ? '<details class="source"><summary>出处与许可</summary>' + exampleSource(u.ex, k) + '</details>' : ''}
  </section>`;
}
