// Broad-IPA listening guide for Chinese speakers. Models below are whole word
// recordings. No audio synthesis of isolated IPA codepoints, no acoustic scoring.
const soundMap = {
  iː: ['高前元音', '嘴角微微向两边展开，舌面前部抬高。和 /ɪ/ 相比，舌位更高，声音也更集中。', 'sheep', 'ship'],
  i: ['词尾元音', '舌面前部抬起，嘴唇轻轻展开。出现在 happy 这类词的结尾时轻读，避免拖长。', 'happy', 'city'],
  ɪ: ['短元音', '舌面前部抬起，稍微放松，嘴角不用绷紧。试着对比 ship 和 sheep 的音色。', 'ship', 'sheep'],
  e: ['前元音', '舌头靠前，嘴唇自然展开。对比 /æ/，这个音的下巴抬得更高一些。', 'bed', 'bad'],
  ɛ: ['前元音', '口腔张开到中等程度，舌头靠前。听听 bed 和 bad 的开口大小。', 'bed', 'bad'],
  æ: ['前元音', '舌头靠前，下巴比读 /e/ 时放得更低。让嘴自然张开，在一个音里完成。', 'bad', 'bed'],
  ɑː: ['低元音', '下巴放低，舌身偏后，嘴唇放松。听示范中的元音，再接后面的辅音。', 'father', 'mother'],
  ɑ: ['低元音', '下巴放低，舌头稍稍靠后，嘴唇放松，保持一个稳定的元音。', 'father', 'mother'],
  ɒ: ['短元音', '嘴唇略圆，舌身向后、向下。英式英语中常见于 hot 和 lot。', 'hot', 'hut'],
  ɔː: ['后元音', '嘴唇圆拢，舌身略向后抬。口音不同，这个音可能更接近 /ɑː/。', 'law', 'low'],
  ɔ: ['后元音', '嘴唇圆拢，舌身偏后，保持音色稳定。', 'law', 'low'],
  ʊ: ['短元音', '嘴唇轻圆，舌头后部略抬，肌肉放松。听 full 和 fool 的音色差异。', 'full', 'fool'],
  uː: ['高元音', '双唇收圆，舌面抬起。比 /ʊ/ 更集中，注意 full 和 fool 的区别。', 'fool', 'full'],
  u: ['高元音', '嘴唇收圆，舌面抬高。非重读位置要自然轻快。', 'blue', 'two'],
  ʌ: ['短元音', '嘴唇放松，舌头处于较低的中央位置。和 /æ/ 相比，舌头稍稍靠后。', 'cup', 'cap'],
  ə: ['弱元音', '下巴、舌头和嘴唇都放松，把这个音读短读轻。听 about 开头和 banana 中间的强弱对比。', 'about', 'banana'],
  ɜː: ['中元音', '舌身在口腔中部，嘴唇放松。英式英语中，词尾或辅音前的 r 通常不另发音。', 'bird', 'word'],
  ɝː: ['重读卷舌元音', '舌身或舌尖向后收，舌尖不要碰到上颚，让元音里持续带有 r 的音色。', 'bird', 'word'],
  ɝ: ['卷舌元音', '舌头向后收，舌尖不触碰上颚，让元音自然带出 r 的音色。', 'bird', 'word'],
  ɚ: ['弱读卷舌元音', '元音读得轻而短，同时保留轻微的 r 音色。听 teacher 的结尾。', 'teacher', 'mother'],
  aɪ: ['双元音', '从张口的低元音滑向 /ɪ/，开口逐渐变小。整个过程只占一个音节。', 'time', 'team'],
  aʊ: ['双元音', '张口起音，随后嘴唇逐渐收圆，舌面抬高。两部分平滑地连起来。', 'now', 'no'],
  eɪ: ['双元音', '舌头在前部起音，再向 /ɪ/ 滑动。嘴角略展开，开口逐渐变小。', 'late', 'let'],
  ɔɪ: ['双元音', '嘴唇圆拢起音，滑向 /ɪ/ 时嘴角渐渐展开，舌头从后向前移动。', 'boy', 'buy'],
  oʊ: ['双元音', '嘴唇先略圆，再向 /ʊ/ 收紧，小幅滑动。常见于美式英语中的 go。', 'go', 'now'],
  əʊ: ['双元音', '从放松的中央位置起音，再把嘴唇收圆滑向 /ʊ/。听英式英语中的 go。', 'go', 'now'],
  ɪə: ['双元音', '从 /ɪ/ 滑向中央位置，嘴唇放松，听 near 的元音变化。', 'near', 'hair'],
  eə: ['双元音', '开口适中，舌位先靠前，再放松滑向中央。部分口音会把它读成一个长元音。', 'hair', 'here'],
  ʊə: ['双元音', '嘴唇先轻轻收圆，再放松滑向中央。实际读法可能因地区而异。', 'tour', 'poor'],
  p: ['清塞音', '合上双唇短暂挡住气流，再松开。读词尾时轻轻收住，避免多带一个元音。', 'pat', 'bat'],
  b: ['浊塞音', '双唇短暂闭合，松开时送气比 /p/ 少。留意 bat 和 pat 开头的不同。', 'bat', 'pat'],
  t: ['清塞音', '舌尖抵住上齿后面的齿龈，再放开。留意词尾收音，避免加上“特”的元音。', 'ten', 'den'],
  d: ['浊塞音', '舌尖轻抵上齿后面的齿龈，短暂挡气后放开。与 /t/ 对比，送气更弱。', 'den', 'ten'],
  k: ['清塞音', '舌面后部抬向软腭，先挡气，再迅速松开。词尾不要拖出额外的元音。', 'coat', 'goat'],
  g: ['浊塞音', '舌面后部短暂贴近软腭，再松开。留意它和 /k/ 的送气差别。', 'goat', 'coat'],
  f: ['清擦音', '上齿轻触下唇，保持细小缝隙让气流通过，声带不振动。', 'fan', 'van'],
  v: ['浊擦音', '上齿轻触下唇，让气流通过窄缝，同时带出声带振动。和 /w/ 的圆唇动作区分开。', 'van', 'fan'],
  θ: ['清齿擦音', '舌尖轻触上门牙边缘或微微伸到齿间，让气流从缝隙持续通过，声带不振动。', 'think', 'sink'],
  ð: ['浊齿擦音', '舌尖轻贴上门牙边缘，保持细小缝隙，带着声带振动送气。', 'they', 'day'],
  s: ['清擦音', '舌尖靠近上齿龈，中间留一条窄缝。气流连续，声带不振动。', 'sip', 'zip'],
  z: ['浊擦音', '保持 /s/ 的舌位，让声带同时振动。注意英语单词末尾也会出现这个音。', 'zip', 'sip'],
  ʃ: ['清擦音', '舌面前部靠近齿龈后方，嘴唇稍圆，气流连续送出。', 'ship', 'sip'],
  ʒ: ['浊擦音', '舌面前部靠近齿龈后方，嘴唇稍圆，带着声带振动送气。留意 vision 中间的声音。', 'vision', 'measure'],
  tʃ: ['清塞擦音', '舌头在齿龈稍后先挡住气流，再摩擦放开，两个动作紧紧相连。', 'cheap', 'jeep'],
  dʒ: ['浊塞擦音', '舌头先挡气，接着带着振动摩擦放开，一气呵成。', 'jeep', 'cheap'],
  m: ['双唇鼻音', '双唇合上，气流从鼻腔通过。收尾时保持双唇闭合。', 'sum', 'sun'],
  n: ['齿龈鼻音', '舌尖贴住上齿后面的齿龈，气流从鼻腔通过。对比 sing 的结尾。', 'sin', 'sing'],
  ŋ: ['软腭鼻音', '舌尖放松，舌面后部抬向软腭，气流从鼻腔通过。sing 结尾无需另加 /g/。', 'sing', 'sin'],
  h: ['清喉擦音', '声门打开，轻轻呼气，嘴型提前准备好下一个元音。', 'heat', 'eat'],
  l: ['边音', '舌尖轻贴上齿龈，气流从舌头两侧通过。词尾的 /l/ 常伴随舌后部抬高。', 'light', 'right'],
  r: ['近音', '舌身收紧向后，舌尖与上颚留一点距离。听 right 和 light 的开头。', 'right', 'light'],
  w: ['圆唇近音', '双唇先收圆，再迅速过渡到后面的元音。上齿和下唇之间留有距离。', 'west', 'vest'],
  j: ['硬腭近音', '舌面前部向硬腭抬起，随即滑向下一个元音。和 yes 开头的声音一样。', 'yes', 'yellow'],
};
const symbolKeys = Object.keys(soundMap).sort((a, b) => b.length - a.length);
function soundParts(raw, accent) {
  let s = (raw || '').replaceAll('ɡ', 'g').replaceAll('ɹ', 'r'),
    parts = [];
  while (s.length) {
    const symbol =
      symbolKeys.find((t) => s.startsWith(t) && !(accent === 'us' && ['ɪə', 'eə', 'ʊə'].includes(t))) || s[0];
    parts.push(symbol);
    s = s.slice(symbol.length);
  }
  return parts;
}
const ipaInfo = (k, accent = prefs().accent) => data(k)?.[accent === 'us' ? 1 : 2] || '';
const ipaEntry = (k, txt = '发音要点') =>
  ipaInfo(k) ? btn('phoneticGuide', k, I('AudioLines', 16) + txt, 'textlink ipaLink') : '';
const ipaVariant = (k, i) =>
  btn(
    'phoneticGuide',
    k,
    I('AudioLines', 16) + '发音要点',
    'textlink ipaLink',
    '查看此读音的发音要点',
    `data-variant="${i}"`,
  );
function ipaPage(o) {
  let k = o.value,
    accent = o.accent,
    us = accent === 'us',
    s = o.voice?.ipa || ipaInfo(k, accent);
  let tokens = soundParts(s, accent);
  if (!soundMap[tokens[o.part]]) {
    const difficult = tokens.findIndex((x) =>
      ['θ', 'ð', 'v', 'ʒ', 'ŋ', 'ɝː', 'ɜː', 'æ', 'ɪ', 'ʊ', 'r', 'l', 'w'].includes(x),
    );
    o.part = difficult >= 0 ? difficult : tokens.findIndex((x) => Object.hasOwn(soundMap, x));
  }
  const piece = tokens[o.part],
    info = soundMap[piece];
  const sample = (k, slow, label = '') =>
    btn(
      slow ? 'phoneticSlow' : 'phoneticHear',
      k,
      I(slow ? 'Turtle' : 'Volume2', 17) + (label || esc(W(k))),
      slow ? 'textlink' : 'subtle compact',
    );
  const pair = info ? info.slice(2).filter((a) => a !== k && available(a)) : [];
  const tip = info
    ? `<div class="articulation"><div class="ipaPiece"><b>/${esc(piece)}/</b>${esc(info[0])}</div><p>${esc(info[1])}</p>
 ${pair.length ? `<div class="anchorSounds"><small>对照听</small>${pair.map((w) => sample(w, false)).join('')}</div>` : ''}</div>`
    : '';
  const reference = !o.voice && rootDB.ipaCredits[k] & (us ? 1 : 2);
  return `<div class="pronCoach"><div class="apart"><b lang="en">${esc(W(k))}</b>${o.voice ? `<span class="hint">${esc(o.voice.row[2])} · ${esc(o.voice.clip.accent)}式</span>` : ''}<div class="tabs" ${o.voice ? 'hidden' : ''}>${[
    ['us', '美音'],
    ['uk', '英音'],
  ]
    .filter(([id]) => ipaInfo(k, id))
    .map(([id, label]) =>
      btn(
        'phoneticSwitch',
        id,
        label,
        accent === id ? 'selected' : '',
        '切换到' + label,
        'aria-pressed="' + (accent === id) + '"',
      ),
    )
    .join('')}</div></div>
 <div class="coachHear">${sample(k, false, '听单词')}${sample(k, true, '慢速')}${soundStatus()}</div>
 <p class="hint">点音标看发音方法。ˈ 后是重读音节，ˌ 后是次重读音节。</p>
 <div class="phonemeStrip" aria-label="${esc(s)}">${tokens.map((x, i) => (soundMap[x] ? btn('phoneticPart', i, esc(x), o.part === i ? 'selected' : '', soundMap[x][0], 'aria-pressed="' + (o.part === i) + '"') : `<span>${esc(x)}</span>`)).join('')}</div>
 ${tip}
 <p class="hint">单独读词和句中连读可能不同。${reference ? external('https://en.wiktionary.org/wiki/' + encodeURIComponent(k) + '#English', '音标参考 Wiktionary 贡献者') + ' · ' + external('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0') + ' · 转写经整理。' : ''}${external('https://dictionary.cambridge.org/help/phonetics.html', '剑桥音标表')}</p></div>`;
}
function ipaAction(a, v, el) {
  if (a === 'phoneticGuide') {
    const voice = el.dataset.variant !== undefined ? voiceBySense(v, +el.dataset.variant) : preferredSense(v);
    stopSpeech();
    pop('pronGuide', v, { accent: voice?.accent || prefs().accent, voice, part: -1 });
    return;
  }
  const o = currentPop();
  if (o?.type !== 'pronGuide') return;
  if (a === 'phoneticHear' || a === 'phoneticSlow') {
    speak(W(v), a === 'phoneticSlow', {
      el,
      accent: o.accent,
      ...(o.voice && o.value === v ? { senseClip: o.voice.clip } : {}),
    });
    return;
  }
  if (a === 'phoneticSwitch') {
    o.accent = v;
    o.part = -1;
  }
  if (a === 'phoneticPart') o.part = Number(v);
  stopSpeech();
  const y = $('#inside').scrollTop;
  paintPop();
  $('#inside').scrollTop = y;
  $('#pop [data-act="' + a + '"][data-v="' + v + '"]')?.focus({ preventScroll: true });
}
