// One player for study, examples, dictation, the reader, speaking and playlists.
// Generation ids prevent late media callbacks from reading the previous word.
let soundId = 0,
  mediaElement = null,
  pendingSystem = null,
  networkTimeout = 0,
  wordTimer = 0;
const slowHosts = new Map();
// At most one unplayed word. Only prepare the next item of an active,
// auto-voiced lesson. No requests for dictionary lookups or future days.
let nextStudySound=null;
function dropStudySound(){
  const item=nextStudySound;
  nextStudySound=null;
  if(item) {
    item.player.onerror=null;
    item.player.removeAttribute('src');
    item.player.load();
  }
}
function warmStudySound(k) {
  if(!k||!navigator.onLine||!prefs().auto||prefs().audio!=='youdao'||preferredSense(k)||!/^[a-z]+$/.test(W(k))||
    (slowHosts.get('dict.youdao.com')||0)>Date.now()||navigator.connection?.saveData)return;
  const url=wordSounds(W(k),prefs().accent,'youdao')[0]?.[0];
  if(!url||nextStudySound?.url===url)return;
  dropStudySound();
  const player=new Audio();
  nextStudySound={url,player};
  player.preload='auto';
  player.onerror=()=>{if(nextStudySound?.player===player)nextStudySound=null;};
  player.src=url;
}
function readySound(url){
  if(!nextStudySound||nextStudySound.url!==url||nextStudySound.player.error)return null;
  const player=nextStudySound.player;
  nextStudySound=null;
  player.onerror=null;
  return player;
}
// Bound consecutive network waits. An explicitly selected source has more
// time than autoplay. Never try a different sense to get a faster response.
function soundWait(url, opts) {
  if (!url.startsWith('https:')) return 10000;
  const host = new URL(url).hostname;
  if (opts.senseClip) return 6200;
  if (host === 'audio.tatoeba.org') return opts.human ? 7200 : 3400;
  if (host === 'translate.googleapis.com') return 3600;
  if (host === 'www.oxfordlearnersdictionaries.com') return opts.provider ? 5500 : 2350;
  return opts.provider ? 2800 : host === 'dict.youdao.com' ? 1950 : 1350;
}
const soundStatus = () => '<span class="audioSource" aria-live="polite" data-audio-source></span>';
function soundLabel(label) {
  const scope = dialog.open ? dialog : root;
  for (const node of $$('[data-audio-source]', scope)) node.textContent = label;
}
function releaseMedia() {
  clearTimeout(networkTimeout);
  if (mediaElement) {
    let a = mediaElement;
    mediaElement = null;
    a.onerror = a.onplaying = a.onended = null;
    a.pause();
    a.removeAttribute('src');
    a.load();
  }
}
function stopSpeech(keepVoice = '') {
  ++soundId;
  airPause();
  cancelVoice(keepVoice);
  clearTimeout(voiceTimer);
  clearTimeout(wordTimer);
  releaseMedia();
  if (onlineAudio) onlineAudio.pause();
  if (mic?.player) {
    const p = mic.player;
    mic.player = null;
    p.pause();
    p.removeAttribute('src');
    p.load();
  }
  if (desk) {
    desk.postMessage('quiet');
    desk.postMessage('partStop');
  }
  pendingSystem = null;
  if (window.speechSynthesis) speechSynthesis.cancel();
  for (let node of $$('.audioActive')) node.classList.remove('audioActive');
  soundLabel('');
}
function nativeEnd(id, ok) {
  if (!pendingSystem || pendingSystem.id !== id || id !== soundId) return;
  let { finish } = pendingSystem;
  pendingSystem = null;
  finish(ok);
}
function localVoice(text, rate, lang, id, finish, localOnly = false) {
  if (id !== soundId) return;
  clearTimeout(wordTimer);
  const system = window.speechSynthesis,
    chinese = lang === 'zh-CN';
  const list =
    system?.getVoices().filter((v) => v.lang.startsWith(chinese ? 'zh' : 'en') && (v.localService || !localOnly)) || [];
  const matches = list.filter((v) => v.lang.replace('_', '-').toLowerCase() === lang.toLowerCase());
  const voice =
    matches.find((v) => /natural|neural/i.test(v.name)) ||
    matches.find((v) => v.localService) ||
    matches[0] ||
    list.find((v) => v.localService) ||
    list[0];
  const viaDesktop = () => {
    soundLabel('Windows · 设备合成');
    pendingSystem = { id, finish };
    desk.postMessage('part ' + id + ' ' + lang + ' ' + rate + ' ' + text.slice(0, 1150));
  };
  if (desk && (!voice || (voice.localService && (!matches.length || lang !== 'en-GB')))) {
    viaDesktop();
    return;
  }
  if (!system || (!voice && localOnly)) {
    finish(false);
    return;
  }
  const u = new SpeechSynthesisUtterance(text);
  if (voice) u.voice = voice;
  u.rate = rate;
  u.lang = lang;
  spoken = u;
  u.onend = () => {
    if (id === soundId) finish(true);
  };
  u.onerror = () => {
    if (id !== soundId) return;
    if (desk) viaDesktop();
    else if (voice && !voice.localService && !localOnly) localVoice(text, rate, lang, id, finish, true);
    else finish(false);
  };
  soundLabel(voice && !voice.localService ? '系统在线合成' : '设备合成');
  try {
    system.speak(u);
  } catch {
    u.onerror();
  }
}
function wordSounds(text, accent, primary) {
  const word = normalize(text);
  if (!/^[a-z]+(?:[-' ][a-z]+){0,5}$/.test(word)) return [];
  const us = accent === 'us',
    mark = us ? '美' : '英',
    code = us ? 'us' : 'gb';
  const google = [
    `https://ssl.gstatic.com/dictionary/static/sounds/20200429/${word}--_${code}_1.mp3`,
    `Google 词典 · ${mark}`,
  ];
  const youdao = [`https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(word)}&type=${us ? 2 : 1}`, `有道词典 · ${mark}`];
  if (!/^[a-z]+$/.test(word)) return [youdao];
  const ref = dictionarySense(word, 0, accent),
    preferred = !us && word === 'go' ? 4 : !us && word === 'be' ? 7 : 1;
  const oxford = [ref?.url || oxfordMP3(word, accent, preferred), `牛津词典 · ${mark}`];
  if (primary === 'oxford') return [oxford, google, youdao];
  if (primary === 'youdao') return [youdao, google, oxford];
  return [google, youdao];
}
function soundUnits(t) {
  if (t.length <= 184) return [t];
  let out = [];
  for (let sentence of sentenceChunks(t)) {
    let s = sentence;
    while (s.length > 184) {
      const cut = Math.max(s.lastIndexOf(', ', 182) + 1, s.lastIndexOf('; ', 182) + 1);
      const pos = cut > 75 ? cut : s.lastIndexOf(' ', 182);
      const n = pos > 0 ? pos : 182;
      out.push(s.slice(0, n));
      s = s.slice(n).trim();
    }
    if (s) out.push(s);
  }
  return out;
}
const linkedRecording = (ex) => (ex?.[2] && Object.hasOwn(usageRecordings, ex[2]) ? usageRecordings[ex[2]] : null);
function speechChoices(text, opts) {
  const clip = opts.senseClip;
  const remote = prefs().audio !== 'device' && navigator.onLine !== false && !opts.zh;
  if (clip) {
    const url = clip.src || (remote ? clip.url : '');
    const candidates = url ? [[url, '分义原声 · ' + clip.accent + '式 · ' + clip.artist]] : [];
    const local = selectedSpeaker({ ...opts, senseClip: null, accent: clip.accent === '英' ? 'uk' : 'us' });
    if (local && clip.key && Number.isInteger(clip.sense)) candidates.push([null, local.label + ' · 指定义项', local]);
    return candidates;
  }
  if (opts.zh) return [];
  const accent = opts.accent || prefs().accent,
    english = accent === 'us' ? 'en-US' : 'en-GB';
  const word = !opts.sentence && !opts.ex;
  let options = remote && word ? wordSounds(text, accent, opts.provider || prefs().audio) : [];
  let a = linkedRecording(opts.ex);
  if (remote && a && !opts.synth && (prefs().humanFirst || opts.human))
    options.push([`https://audio.tatoeba.org/sentences/eng/${opts.ex[2]}.mp3`, 'Tatoeba 原声 · ' + a[1]]);
  const local = selectedSpeaker(opts);
  if (local) options.push([null, local.label, local]);
  if (remote && text.length <= 190)
    options.push([
      'https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx&tl=' +
        english +
        '&q=' +
        encodeURIComponent(text),
      'Google · 在线合成',
    ]);
  return options.filter(([u]) => !u || opts.provider || (slowHosts.get(new URL(u).hostname) || 0) < Date.now());
}
function playOneSound(text, opts, rate, id, finish, onstart) {
  if (id !== soundId) return;
  let lang = opts.zh ? 'zh-CN' : (opts.accent || prefs().accent) === 'uk' ? 'en-GB' : 'en-US';
  const sources = speechChoices(text, opts);
  // In slow networks, warm only the on-device fallback for the current
  // utterance. Reuse its result if needed without sending any extra query.
  const backup = sources.find((row) => row[2])?.[2];
  const autoPrepare =
    backup && !opts.provider && !opts.senseClip && sources[0]?.[0]?.startsWith('https:') && text.length <= 180;
  let warming = 0;
  async function advance() {
    if (soundId !== id) return;
    releaseMedia();
    if (!sources.length) {
      clearTimeout(warming);
      // Never replace a requested sense with a default, potentially wrong pronunciation.
      if (opts.senseClip) {
        finish(false);
        return;
      }
      localVoice(text, rate, lang, id, finish, prefs().audio === 'device' || !navigator.onLine);
      return;
    }
    let [url, label, speaker] = sources.shift();
    if (speaker) {
      clearTimeout(warming);
      clearTimeout(wordTimer);
      wordTimer = setTimeout(() => {
        if (id === soundId) soundLabel('正在准备自然语音…');
      }, 230);
      try {
        url = await renderVoice(speaker, text, opts.hint);
      } catch {
        url = '';
      }
      if (soundId !== id) return;
      if (!url) {
        advance();
        return;
      }
    } else if (url.startsWith('https:')) {
      clearTimeout(wordTimer);
      wordTimer = setTimeout(() => {
        if (id === soundId) soundLabel('正在载入' + label.split(' · ')[0] + '…');
      }, 230);
      if (autoPrepare && !warming) {
        warming = setTimeout(() => {
          if (id === soundId) renderVoice(backup, text, opts.hint).catch(() => {});
        }, 1050);
      }
    }
    const ready=readySound(url);
    const player = ready||new Audio();
    mediaElement = player;
    const valid = () => id === soundId && mediaElement === player;
    player.preload = 'auto';
    let started = false;
    const fail = (timedOut) => {
      if (!valid()) return;
      if (timedOut && url.startsWith('https:')) slowHosts.set(new URL(url).hostname, Date.now() + (url.startsWith('https://dict.youdao.com/') ? 8000 : 45000));
      if (started) {
        releaseMedia();
        finish(false);
      } else advance();
    };
    player.onplaying = () => {
      if (!valid()) return;
      clearTimeout(warming);
      if (!started) {
        onstart?.();
        if(view==='study' && study && text===W(study.queue[study.at]) && url.startsWith('https://dict.youdao.com/'))warmStudySound(study.queue[study.at+1]);
      }
      started = true;
      clearTimeout(networkTimeout);
      clearTimeout(wordTimer);
      soundLabel(label);
      player.playbackRate = rate;
      networkTimeout = setTimeout(
        () => fail(true),
        Math.max(14000, ((Number.isFinite(player.duration) ? player.duration : 40) / rate + 8) * 1000),
      );
    };
    player.onended = () => {
      if (valid()) {
        releaseMedia();
        finish(true);
      }
    };
    player.onerror = () => fail(false);
    if(!ready)player.src = url;
    player.defaultPlaybackRate = player.playbackRate = rate;
    networkTimeout = setTimeout(() => fail(true), soundWait(url, opts));
    player.play().catch(() => fail(false));
  }
  advance();
}
function readingUnits(t) {
  const s = sentenceChunks(t);
  return s.length ? s.flatMap(soundUnits) : soundUnits(t);
}
function speak(text, slow = false, opts = {}) {
  if (!text) return;
  if (typeof mic !== 'undefined' && mic?.recording) {
    toast('请先结束录音。');
    return;
  }
  const rate = opts.rate || (slow ? 0.7 : prefs().speed);
  let phrase = String(text).trim();
  if (!opts.hint && opts.ex?.[7]?.kind === 'sense')
    opts = { ...opts, hint: { key: opts.ex[7].key, sense: opts.ex[7].sense } };
  if (!opts.zh && !opts.sentence && !opts.ex && !opts.senseClip && !opts.provider && !opts.accent) {
    const key = normalize(phrase),
      favorite = preferredSense(key);
    if (favorite) opts = { ...opts, senseClip: favorite.clip };
    else if (heteronyms(key).length > 1) {
      // Default IPA and the first definition use sense zero. A disambiguated
      // recording is safer than a word-only URL when the accents agree.
      const variant = voiceBySense(key, 0);
      if (variant?.clip.src && variant.accent === prefs().accent && ['oxford', 'device'].includes(prefs().audio))
        opts = { ...opts, senseClip: variant.clip };
      else opts = { ...opts, hint: { key, sense: 0 } };
    }
  }
  if (!opts.zh && !opts.sentence && !opts.ex && !opts.senseClip) {
    // A few abbreviations must be expanded for speech, especially with device voices.
    const alt = {
      Dr: 'doctor',
      Mr: 'mister',
      Mrs: 'missus',
      mm: (opts.accent || prefs().accent) === 'uk' ? 'millimetre' : 'millimeter',
      'CD-ROM': 'C D ROM',
      km: 'kilometre',
      cm: 'centimetre',
      kg: 'kilogram',
      mi: 'mile',
      lb: 'pound',
      mph: 'miles per hour',
      St: 'Saint',
      'U.S.': 'U S',
      'U.K.': 'U K',
      'U.S.A.': 'U S A',
    };
    if (Object.hasOwn(alt, phrase)) phrase = alt[phrase];
    else if (
      /^(?:OHP|VCD|CD|DVD|TV|PhD|AI|USA|UK|EU|UN|ISS|IUCN|IOC|ITTF|ISU|GPS|DNA|RNA|CEO|JWST|BC|BCE|CE|AU)$/.test(phrase)
    )
      phrase = phrase.toUpperCase().split('').join(' ');
  }
  if (opts.senseClip?.key) opts = { ...opts, hint: { key: opts.senseClip.key, sense: opts.senseClip.sense } };
  const speaker = selectedSpeaker(opts);
  const chunks = opts.reading && speaker ? readingUnits(phrase) : soundUnits(phrase);
  stopSpeech(speaker && opts.reading ? voiceKey(speaker, chunks[0], opts.hint) : '');
  const id = soundId;
  const action = opts.el;
  if (action) action.classList.add('audioActive');
  const end = (ok) => {
    if (id !== soundId) return;
    clearTimeout(wordTimer);
    if (action) action.classList.remove('audioActive');
    if (!ok) {
      soundLabel('朗读不可用');
      if (!opts.onend) toast('朗读未成功，请检查网络或设备英语语音。');
    }
    opts.onend?.(ok);
  };
  function playNext() {
    if (id !== soundId) return;
    if (!chunks.length) {
      end(true);
      return;
    }
    const part = chunks.shift();
    clearTimeout(wordTimer);
    wordTimer = setTimeout(() => {
      if (id === soundId) soundLabel('正在载入声音…');
    }, 310);
    playOneSound(
      part,
      opts,
      rate,
      id,
      (ok) => {
        clearTimeout(wordTimer);
        if (!ok) end(false);
        else playNext();
      },
      () => {
        if (id !== soundId || !speaker || !opts.reading) return;
        const next = chunks[0] || (opts.next ? readingUnits(opts.next)[0] : '');
        if (next && selectedSpeaker(opts)) renderVoice(speaker, next).catch(() => {});
      },
    );
  }
  const excerpt = !opts.synth && opts.ex && airExcerpt(opts.ex);
  if (excerpt && (prefs().humanFirst || opts.human || opts.original || prefs().audio === 'device')) {
    const { a, index } = excerpt;
    airPlay({
      a,
      pos: a.radio.times[index][0],
      stop: index,
      rate,
      done: (ok) => {
        if (id !== soundId) return;
        if (ok) end(true);
        else playNext();
      },
    });
  } else playNext();
}
function speakExample(ex, el, synth = false, human = false) {
  if (ex?.[0]) speak(ex[0], false, { ex, el, sentence: true, synth, human });
}
