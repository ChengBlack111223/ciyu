// Hear a real reading first. Pick its context and compare both original clips.
// Never infer an answer from a spelling-to-speech fallback or a different accent.
const earMode = ['多音词听辨', '听同一拼写的不同读音，选择与这次录音相符的例句'];
function earEligible(k) {
  if (k === 'protest') return false; // The verb can also have noun-like initial stress.
  const a = rootDB.voices[k];
  if (
    !Array.isArray(a) ||
    a.length !== 2 ||
    !a[0]?.src ||
    !a[1]?.src ||
    a[0].accent !== a[1].accent ||
    a[0].url === a[1].url
  )
    return false;
  const left = voiceBySense(k, 0),
    right = voiceBySense(k, 1);
  return !!(left && right && left.ipa !== right.ipa && left.row[2] !== right.row[2]);
}
const earPool = (keys) => activePool(keys).filter(earEligible);
function beginEar(g, k) {
  const order = shuffled([0, 1]);
  const target = g.variantRetry?.get(k) ?? shuffled([0, 1])[0];
  g.ear = { order, target, selected: null };
}
function earReplay(slow = false) {
  const g = game;
  if (view !== 'game' || g?.mode !== 7 || !g.ear) return;
  const k = g.items[g.at],
    a = voiceBySense(k, g.ear.target);
  if (!a) return;
  speak(W(k), slow, {
    el: $('.earMain'),
    senseClip: a.clip,
    onend: (ok) => {
      if (!ok) toast('录音未能播放。请重听或检查设备的声音设置。');
    },
  });
}
function earSelect(value) {
  const g = game;
  if (g?.mode !== 7 || g.resolved || ![0, 1].includes(+value)) return;
  g.ear.selected = g.ear.order[+value];
  stopSpeech();
  answer(g.ear.selected === g.ear.target ? g.items[g.at] : '');
}
function earPage(k, g) {
  const { target, order, selected } = g.ear,
    correct = order.indexOf(target);
  const choice = order
    .map((idx, i) => {
      const v = voiceBySense(k, idx),
        a = v.clip;
      const badge = `<span class="letter">${'AB'[i]}</span>`;
      const sentence = `<span class="earSentence"><b lang="en">${esc(v.row[3])}</b><span>${esc(v.row[2])}</span></span>`;
      if (!g.resolved) return btn('earSelect', i, badge + sentence, 'choice earChoice');
      const right = target === idx,
        wrong = !right && selected === idx;
      const listen = btn(
        'listenVariant',
        k,
        I('Volume2', 18) + '<span lang="en">/' + esc(v.ipa) + '/</span>',
        'subtle compact earCompare',
        '听' + 'AB'[i] + '的单词原声',
        'data-index="' + idx + '"',
      );
      const line = btn(
        'soundSense',
        k,
        I('AudioLines', 16) + '读例句',
        'textlink',
        '合成朗读例句',
        'data-index="' + idx + '"',
      );
      return `<div class="earReview ${right ? 'correct' : wrong ? 'incorrect' : ''}">
    <div class="earRow">${badge}${sentence}${right ? I('Check', 20) : wrong ? I('X', 18) : ''}</div>
    <p>${esc(v.row[4])}</p>
    <div class="earAudio">${listen}${line}${ipaVariant(k, idx)}</div>
    <small class="senseCredit">${voiceCredit(a)}</small>
  </div>`;
    })
    .join('');
  const top = `<div class="apart"><span class="tag">第 ${g.at + 1} 题</span>${starBtn(k)}</div>`;
  const question = btn('earReplay', '', I('Volume2', 24), 'earMain', '重听本题原声');
  const verdict = g.ok ? '答对了' : selected === null ? '听听这两种读音' : '再听一次';
  return `<section class="paper sessioncard gamecard earGame ${g.resolved ? 'earResult' : ''}">
  ${top}<div class="earTop">${question}<h1 lang="en">${esc(k)}</h1>${btn('earReplay', 'slow', I('Turtle', 18) + '慢速', 'textlink')}</div>
  <div class="earStatus">${soundStatus()}</div>
  ${g.resolved ? `<div class="apart earVerdict"><b class="${g.ok ? 'green' : 'red'}" role="status">${verdict} · 录音对应 ${'AB'[correct]}</b>${btn('detail', k, '查看详情', 'link')}</div>` : '<h2>哪一句里的单词和录音读法相同？</h2>'}
  ${g.resolved ? `<div class="earHint">${I('Ear', 17)}<span>${esc(earTip(k))}</span></div>` : ''}
  <div class="earCards">${choice}</div>
  ${g.resolved ? btn('next', '', g.at + 1 === g.items.length ? '查看结果' : '下一题' + I('ArrowRight', 18), 'primary fill') : btn('skip', '', '暂时听不出来', 'textlink')}
 </section><div class="keyhints">${g.resolved ? keyHint('Enter', '下一题') : keyHint('1 / 2', '选择例句')}${keyHint('R', '重听本题')}</div>`;
}

// Point out the acoustic cue in the supplied pair. These are observations
// about the recordings, not absolute stress rules for other accents or uses.
const contrastNotes = {
  read: '现在时的元音和 green 一样。过去式和过去分词听起来与 red 相同。',
  lead: '表示“带领”时和 need 押韵。金属“铅”的读音和 led 相同。',
  live: '居住的 live 和 give 押韵。说现场演出时，元音变成 /aɪ/。',
  lives: '表示居住时听短元音 /ɪ/。表示多条生命时听 /aɪ/。两者都以 /vz/ 收尾。',
  wind: '“风”和 pinned 押韵。表示缠绕时和 find 押韵。',
  tear: '眼泪的 tear 和 near 押韵，撕开时和 air 押韵。',
  minute: '表示时间时重读前面。表示极小时重读后面，开头是 /maɪ/。',
  use: '动词 use 以 /z/ 收尾。名词 use 以 /s/ 收尾。',
  close: '关上时词尾是 /z/。表示很近时词尾是 /s/。',
  bass: '低音和 base 同音。表示鲈鱼时，中间的元音与 cat 相同。',
  bow: '蝴蝶结和 go 押韵。鞠躬和 now 押韵。',
  row: '表示一排时和 go 押韵。表示争吵时和 now 押韵。',
  abuse: '名词末尾是清辅音 /s/。动词末尾是浊辅音 /z/。',
  polish: '表示擦亮时注意第一个元音。表示波兰的 Polish 首字母大写，第一个元音是 /oʊ/。',
  house: '房子的词尾类似 mouse。表示容纳时，词尾改读 /z/。',
  excuse: '说 Excuse me 时听 /z/。说 an excuse 时听 /s/。',
  wound: '伤口和 moon 的元音相同。表示缠绕过时和 sound 押韵。',
  dove: '鸽子和 love 押韵。跳水的过去式 dove 和 drove 押韵。',
  sow: '播种和 go 押韵。母猪和 now 押韵。',
  sewer: '下水道的开头与 Sue 同音。缝纫的人以 sew 的读音开头。',
  invalid: '表示无效时重读第二个音节。旧用法中表示病人的名词重读开头。',
  advocate: '提倡时最后一个音节以 /eɪt/ 收尾。倡导者的词尾弱读。',
  resume: '继续的读音有两个音节。简历 résumé 多一个音节，结尾是 /eɪ/。',
  does: '助动词 does 和 buzz 押韵。母鹿的复数 does 和 goes 押韵。',
  blessed: '这组录音里，形容词有两个音节。动词的过去式只有一个音节，以 /st/ 结尾。',
  content: '表示内容时重读前面。表示满意时重读后面。',
  present: '名词和形容词重读开头。表示展示的动词重读后面。',
  frequent: '形容词重读开头。表示常去某地时，动词重读后面。',
  perfect: '表示完美时重读开头。表示使完善时重读后面。',
  associate: '动词以 /eɪt/ 结尾。表示同事或伙伴的名词以弱读的 /ət/ 结尾。',
};
function earTip(k) {
  if (contrastNotes[k]) return contrastNotes[k];
  const a = [voiceBySense(k, 0), voiceBySense(k, 1)];
  const pos = a.map((v) => v.row[2].split(' · ')[0]);
  if (a.some((v) => v.ipa.endsWith('eɪt'))) {
    const loud = a[0].ipa.endsWith('eɪt') ? 0 : 1;
    return '注意词尾。' + pos[loud] + '读 /eɪt/，' + pos[1 - loud] + '的结尾弱读。';
  }
  const first = a.findIndex((v) => v.ipa.startsWith('ˈ'));
  if (first >= 0 && !a[1 - first].ipa.startsWith('ˈ'))
    return '这组录音里，' + pos[first] + '重读开头，' + pos[1 - first] + '的重音在后面。注意重音符号 ˈ 后的音节。';
  return '慢速对照两个读音，注意重读音节和元音的变化。';
}
