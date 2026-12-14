// Supplement the Commons recordings with direct, user-initiated dictionary
// lookups for missing senses. Values identify the audio on a definition page.
// No dictionary audio or HTML from this service is redistributed.
const dictionarySenses = {
  address: [
    ['1_rr', '3', 1],
    ['2_rr', '3', 2],
  ],
  decrease: [
    ['4_rr', '4', 1],
    ['3_rr', '3', 2],
  ],
  insult: [
    ['2', '2', 1],
    ['1', '1', 2],
  ],
  separate: [
    ['1', '3', 1],
    ['2', '2', 2],
  ],
  record: [
    ['1', '3', 1],
    ['2', '4', 2],
  ],
  live: [['1', '1', 1]],
};
function oxfordMP3(k, accent, suffix) {
  const us = accent === 'us',
    name = k + '__' + (us ? 'us' : 'gb') + '_' + suffix;
  return (
    'https://www.oxfordlearnersdictionaries.com/media/english/' +
    (us ? 'us' : 'uk') +
    '_pron/' +
    name[0] +
    '/' +
    name.slice(0, 3) +
    '/' +
    name.slice(0, 5) +
    '/' +
    name +
    '.mp3'
  );
}
function dictionarySense(k, i, accent) {
  const entry = own(dictionarySenses, k) && dictionarySenses[k][i];
  if (!entry) return;
  const us = accent === 'us';
  return {
    artist: '牛津学习词典',
    accent: us ? '美' : '英',
    url: oxfordMP3(k, accent, entry[us ? 0 : 1]),
    online: true,
    source: 'https://www.oxfordlearnersdictionaries.com/definition/english/' + k + '_' + entry[2],
  };
}
function senseAllowed(k, i) {
  return (
    !!rootDB.pronouns[k]?.[i] && (!!rootDB.voices[k]?.[i] || !!(own(dictionarySenses, k) && dictionarySenses[k][i]))
  );
}
let articleSoundRules, radioExamples;
// An inflected form does not necessarily have the same pronunciation as its
// lemma. Only choose a variant for the original spelling, with a visible label.
function inferredSense(k, text, surface = '', start) {
  if (!text || !own(rootDB.pronouns, k) || rootDB.pronouns[k].length < 2 || (surface && normalize(surface) !== k))
    return;
  const tokens = [...text.matchAll(wordPattern())];
  const at = tokens.findIndex((m) => (start === undefined || m.index === start) && normalize(m[0]) === k);
  if (at < 0) return;
  articleSoundRules ??= englishReader({}).whichSense;
  const index = articleSoundRules(
    k,
    tokens.map((m) => m[0]),
    at,
  );
  if (!Number.isInteger(index)) return;
  const voice = voiceBySense(k, index);
  if (voice) return { ...voice, inferred: true };
}
function pinSense(k) {
  const pin = st?.exPins?.[k];
  if (!pin?.text || !own(rootDB.pronouns, k)) return;
  const index = rootDB.pronouns[k].findIndex((row) => row[3] === pin.text);
  if (index >= 0) {
    const fixed = voiceBySense(k, index);
    return fixed ? { ...fixed, inferred: true, pin: true } : null;
  }
  if (pin.type === 'read') return inferredSense(k, pin.text, pin.surface);
}
function clipSense(k) {
  const c = st?.clips[k];
  if (!c?.text) return;
  return inferredSense(k, c.text, c.surface, c.start);
}
function pointSense(w) {
  return w ? inferredSense(w.k, w.sentence, w.surface, w.start) : null;
}
function exSense(k, ex) {
  if (ex?.[7]?.kind === 'sense') return voiceBySense(k, ex[7].sense);
  return ex?.[7]?.kind === 'read' ? inferredSense(k, ex[0], ex[6]) : null;
}
function contextAudioTag(voice) {
  if (!voice) return '';
  return `<div class="contextReading">${I('AudioLines', 15)}<span>${voice.pin ? '首选例句' : voice.inferred ? '语境参考' : '常练读音'} · ${esc(voice.row[2])}</span></div>`;
}
// Link first-party radio sentences into the general dictionary as extra
// bilingual examples. Personal excerpts and pinned examples always win.
function voicedSentences(k) {
  if (!world?.broadcast?.length) return [];
  if (!radioExamples) {
    radioExamples = new Map();
    for (const a of world.broadcast)
      for (const [i, line] of a.text.split('\n').entries()) {
        const words = engTokens(line);
        if (
          words.length < 3 ||
          words.length > 24 ||
          line.length > 160 ||
          !/[.?!][”"]?$/.test(line) ||
          /\/[^/]+\//.test(line)
        )
          continue;
        let used = new Set();
        for (const [i, w] of words.entries()) {
          const key = contextLemma(w, words, i);
          if (!known(key) || used.has(key) || key.length < 3) continue;
          used.add(key);
          const sample = [
            line,
            a.radio.cn[i],
            '',
            '',
            '',
            '',
            w,
            { kind: 'read', title: a.title, id: a.id, rev: a.rev, offer: true },
          ];
          const fit = Math.abs(words.length - 9) + (w.toLowerCase() === key ? 0 : 3) + (line.includes('“') ? 2 : 0);
          if (!radioExamples.has(key)) radioExamples.set(key, []);
          radioExamples.get(key).push({ sample, fit });
        }
      }
    for (const [key, rows] of radioExamples) {
      const sorted = rows.sort((a, b) => a.fit - b.fit),
        items = [];
      const seen = new Set();
      for (const { sample } of sorted) {
        const id = sample[7].id;
        if (items.length < 2 || !seen.has(id)) {
          items.push(sample);
          seen.add(id);
        }
        if (items.length >= 3) break;
      }
      radioExamples.set(key, items);
    }
  }
  return radioExamples.get(k) || [];
}
function airSourceButton(air) {
  if (!air || ['game', 'study', 'listen', 'result'].includes(view)) return '';
  return btn(
    'radioContext',
    air.a.id + ':' + air.index,
    I('ListMusic', 14) + '听上下文',
    'textlink',
    '跳到原节目这一句',
  );
}
function jumpToAir(text) {
  if (['game', 'study', 'listen', 'result'].includes(view)) return;
  const [id, n] = text.split(':'),
    a = findAir(id);
  if (!a || !Number.isInteger(+n) || !a.radio.times[n]) return;
  openArticle(id);
  const r = reader;
  r.air.mode = 'both';
  airRepaintText(r);
  startAir(r, a.radio.times[n][0]);
}
