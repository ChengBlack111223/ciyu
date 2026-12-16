// A recording is private and ephemeral: only a Blob URL for the current question.
// There is no cloud upload, server transcript, or invented pronunciation score.
let mic = null;
function shadowCue(k) {
  const short = examplesFor(k).filter((ex) => {
    const words = engTokens(ex[0]).length;
    return words >= 2 && (airExcerpt(ex) || (words <= 27 && ex[0].length <= 182));
  });
  // A study clip is the learner's own choice. For other words prioritize a
  // recording with a translation, then a recording, then a bilingual sentence.
  const clip = short.find((ex) => ex[7]?.kind === 'read' && !ex[7].offer);
  if (clip && game?.source === 'clips') return clip;
  return (
    pinnedExample(k, short) ||
    clip ||
    short.find((ex)=>ex===courseSense(k)?.examples[0] || (rootDB.specialized?.[k] && ex===data(k)[5])) ||
    short.find((ex) => linkedRecording(ex) && ex[1]) ||
    short.find(airExcerpt) ||
    short.find(linkedRecording) ||
    short.find((ex) => ex[1]) ||
    short[0]
  );
}
function oralSample(k, slow = false, opts = {}) {
  if (mic?.asking || mic?.recording) return;
  const ex = game?.fullLine ? game.cue : null;
  if (ex)
    speak(ex[0], slow, {
      ...opts,
      ex,
      sentence: true,
      original: fromPassage(game.source),
      hint: game.voice ? { key: k, sense: game.voice.index } : undefined,
    });
  else if (game?.voice || game?.lineVoice)
    speak(W(k), slow, { ...opts, senseClip: (game.voice || game.lineVoice).clip });
  else speak(W(k), slow, opts);
}
function oralLimit() {
  if (!game?.fullLine) return 8;
  const source = airExcerpt(game.cue);
  if (!source) return clamp(Math.ceil(engTokens(game.cue[0]).length / 1.6 + 2), 20, 36);
  const [a, b] = source.a.radio.times[source.index];
  // Allow the listener ~1.5x the presenter plus a breath before speaking.
  return clamp(Math.ceil((b - a) * 0.0015 + 3), 20, 36);
}
function oralSwitcher(g) {
  if (!g.cue || g.resolved || mic?.recording || mic?.asking || mic?.url) return '';
  return btn(
    'oralSwap',
    '',
    I('ArrowLeftRight', 14) + (g.fullLine ? '练单词' : '练整句'),
    'textlink',
    '切换本题跟读内容',
  );
}
const oralPossible = () => !!(window.isSecureContext && navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
function disposeMic() {
  const m = mic;
  mic = null;
  if (!m) return;
  clearTimeout(m.timer);
  cancelAnimationFrame(m.frame);
  if (m.player) {
    m.player.pause();
    m.player.removeAttribute('src');
    m.player.load();
  }
  if (m.recorder && m.recorder.state !== 'inactive') {
    m.recorder.ondataavailable = m.recorder.onstop = m.recorder.onerror = null;
    try {
      m.recorder.stop();
    } catch {}
  }
  releaseTracks(m);
  if (m.url) URL.revokeObjectURL(m.url);
  m.blob = null;
  m.evaluation = null;
  if (m.analyzing) closeRecognizer();
}
function releaseTracks(m) {
  m.stream?.getTracks().forEach((t) => t.stop());
  m.stream = null;
  if (m.context) {
    m.context.close().catch(() => {});
    m.context = null;
  }
  cancelAnimationFrame(m.frame);
  clearTimeout(m.timer);
  if (desk) desk.postMessage('micClosed');
}
function oralMeter(m) {
  try {
    let ctx = (m.context = new AudioContext()),
      node = ctx.createAnalyser(),
      sample = new Uint8Array(512);
    node.fftSize = 512;
    ctx.createMediaStreamSource(m.stream).connect(node);
    ctx.resume().catch(() => {});
    m.samples = [];
    m.peak = 0;
    let last = 0;
    const draw = (now) => {
      if (!m.recording || mic !== m) return;
      if (now - last >= 50) {
        node.getByteTimeDomainData(sample);
        let total = 0;
        for (let x of sample) total += ((x - 128) / 128) ** 2;
        let power = Math.sqrt(total / sample.length);
        m.peak = Math.max(m.peak, power);
        m.samples.push(power);
        const bars = $$('.micGraph i'),
          start = m.samples.length - bars.length;
        bars.forEach((bar, i) => {
          bar.style.height = 4 + Math.min(47, Math.sqrt(m.samples[i + start] || 0) * 99) + 'px';
        });
        const seconds = $('#micDuration');
        if (seconds)
          seconds.textContent =
            (Math.max(0, performance.now() - m.start) / 1000).toFixed(1) + ' / ' + oralLimit() + ' 秒';
        last = now;
      }
      m.frame = requestAnimationFrame(draw);
    };
    m.frame = requestAnimationFrame(draw);
  } catch {}
}
function micFailure(m, error) {
  if (mic !== m) return;
  disposeMic();
  const reason = error?.name || '';
  const message =
    reason === 'NotAllowedError' || reason === 'SecurityError'
      ? '没有麦克风权限。请在系统或浏览器里允许麦克风，或直接听读自评。'
      : reason === 'NotFoundError'
        ? '没有找到麦克风。可以连接麦克风后重试，或直接听读自评。'
        : reason === 'NotReadableError'
          ? '麦克风被占用，请关闭占用它的程序后重试。'
          : '这台设备无法完成录音，可以先听读自评。';
  mic = { error: message };
  paintOral();
}
async function startRecording() {
  if (
    view !== 'game' ||
    game?.mode !== 5 ||
    game.resolved ||
    mic?.asking ||
    mic?.recording ||
    !oralPossible() ||
    document.hidden
  )
    return;
  stopSpeech();
  disposeMic();
  const m = (mic = { asking: true });
  paintOral();
  try {
    if (desk) desk.postMessage('micRequest');
    let stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: false,
    });
    if (mic !== m || view !== 'game' || document.hidden || dialog.open) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    m.stream = stream;
    let chunks = [];
    const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((t) =>
      MediaRecorder.isTypeSupported?.(t),
    );
    const rec = (m.recorder = new MediaRecorder(stream, type ? { mimeType: type } : {}));
    rec.ondataavailable = (e) => {
      if (mic === m && e.data.size > 0) chunks.push(e.data);
    };
    rec.onerror = (e) => micFailure(m, e.error);
    rec.onstop = () => {
      if (mic !== m) return;
      m.recording = false;
      m.finishing = false;
      m.duration ??= (performance.now() - m.start) / 1000;
      releaseTracks(m);
      const blob = new Blob(chunks, { type: rec.mimeType || chunks[0]?.type || 'audio/webm' });
      if (!blob.size || m.duration < 0.2) {
        m.error = '录音太短，请再试一次。';
        paintOral();
        return;
      }
      m.blob = blob;
      m.url = URL.createObjectURL(blob);
      m.silent = !!m.samples?.length && m.peak < 0.004;
      game.unmasked = true;
      paintOral();
      if (prefs().echoCheck && !document.hidden && !dialog.open) checkRecording(m);
      if (prefs().echoCompare && !document.hidden && !dialog.open)
        oralAction('oralCompare', '', $('[data-act=oralCompare]'));
    };
    rec.start();
    m.start = performance.now();
    m.recording = true;
    m.asking = false;
    paintOral();
    m.timer = setTimeout(() => {
      if (m === mic) finishRecording();
    }, oralLimit() * 1000);
    oralMeter(m);
  } catch (e) {
    micFailure(m, e);
  }
}
function finishRecording() {
  const m = mic;
  if (!m?.recording || m.finishing) return;
  m.duration = (performance.now() - m.start) / 1000;
  m.finishing = true;
  try {
    m.recorder.stop();
  } catch (e) {
    micFailure(m, e);
    return;
  }
  releaseTracks(m);
}
function selfReplay(m) {
  if (!m || mic !== m || !m.url) return;
  stopSpeech();
  const p = (m.player = new Audio(m.url));
  const end = () => {
    if (m === mic && p === m.player) {
      soundLabel('');
      m.player = null;
    }
  };
  p.onended = end;
  soundLabel('正在播放你的录音');
  p.play().catch(() => {
    if (m === mic && p === m.player) {
      end();
      toast('回放失败，可以重新录制。');
    }
  });
}
const micBars = (m) => {
  let samples = m?.samples || [];
  return `<div class="micGraph" aria-hidden="true">${Array.from({ length: 42 }, (_, i) => {
    const value = samples[Math.round(((samples.length - 1) * i) / 41)] || 0;
    return `<i style="height:${4 + Math.min(47, Math.sqrt(value) * 99)}px"></i>`;
  }).join('')}</div>`;
};
function oralPanel() {
  const m = mic || {},
    g = game;
  if (g.resolved)
    return `<div class="oralStatus ${g.ok ? 'green' : 'amber'}">${I(g.ok ? 'CheckCircle2' : 'Repeat2', 19)}${g.ok ? '已记为自评通过' : '已收进错词本，可再跟读'}</div>${btn('next', '', g.at + 1 === g.items.length ? '查看结果' : '下一个词' + I('ArrowRight', 16), 'primary fill')}`;
  if (m.asking) return `<p class="copy">正在等待麦克风权限…</p>${btn('oralCancel', '', '取消录音', 'outline compact')}`;
  if (m.recording)
    return `<div class="capturing">${micBars(m)}<div class="micClock"><i></i> 正在录音　<span id="micDuration">0.0 / ${oralLimit()} 秒</span></div>
 ${btn('oralEnd', '', I('Square', 17) + '结束录音', 'primary recordEnd')}</div>`;
  if (m.url)
    return (
      `<div class="oralReview">${micBars(m)}<small>已录 ${m.duration.toFixed(1)} 秒${m.silent ? ' · 音量偏低，建议靠近麦克风重录' : ''}</small>
 <div class="myAudio">${btn('oralReplay', '', I('Play', 16) + '听自己', 'outline compact')}${btn('oralCompare', '', I('AudioLines', 18) + '原音对比', 'subtle compact')}${btn('oralStart', '', I('RotateCcw', 15) + '重录', 'textlink')}</div><div id="speechFeedback" aria-live="polite">${transcriptHTML(m)}</div></div>` +
      oralRatings()
    );
  const note = oralPossible()
    ? '仅点击录音时使用麦克风，每次最多 ' + oralLimit() + ' 秒。录音不上传，离开本题即清除。'
    : '当前环境不支持录音，可以直接跟读并自评。';
  return `<div class="oralIntro">${oralPossible() ? btn('oralStart', '', I('Mic', 21) + (m.error ? '重新录音' : '开始录音'), 'primary recordBtn') : ''}
 <p class="hint">${esc(m.error || note)}</p>
 ${!m.direct && oralPossible() ? btn('oralDirect', '', '不录音，直接跟读自评' + I('ChevronRight', 15), 'textlink') : oralRatings()}</div>`;
}
function oralRatings() {
  return `<div class="selfRatings"><span class="hint">听听重音和尾音，给自己的跟读打个标记。</span>
 <div>${btn('oralJudge', '0', I('Repeat2', 16) + '还需练习', 'outline')}${btn('oralJudge', '1', I('Check', 17) + '跟读达标', 'primary')}</div></div>`;
}
function paintOral() {
  const el = $('#oralPanel');
  if (el && game?.mode === 5) {
    el.innerHTML = oralPanel();
    const toggle = $('.oralSwitch');
    if (toggle) toggle.innerHTML = oralSwitcher(game);
    const identity = $('.oralIdentity');
    if (identity) identity.innerHTML = oralIdentity(game.items[game.at], game);
    for (let node of $$('.oralPrompt button,.oralCard [data-act=detail]'))
      node.disabled = !!(mic?.asking || mic?.recording);
  }
}
function oralIdentity(k, g) {
  if (prefs().blindPractice && !g.unmasked && !g.resolved)
    return `<div class="earOnly"><span>听一听，试着复述</span>${btn('oralReveal', '', I('Eye', 15) + (g.fullLine ? '显示原句' : '显示单词'), 'textlink')}</div>`;
  if (g.voice) {
    const { clip, row, index, ipa } = g.voice,
      other = nextSense(k, index);
    const next =
      other && !g.resolved && !mic?.url && !mic?.direct && !mic?.asking && !mic?.recording
        ? btn('oralVariant', other.index, I('ArrowLeftRight', 14) + '换个读音', 'textlink')
        : '';
    const form = `<span class="phon">/${esc(ipa)}/ ${ipaVariant(k, index)}</span>`;
    return `${g.fullLine ? `<div class="oralLine" lang="en">${highlight(g.cue, k)}</div><div class="oralKey">${esc(W(k))} ${form}</div>` : `<h1 lang="en" class="bigword">${esc(W(k))}</h1>${form}`}
    <div class="oralSense voiceMeaning">${esc(row[2])} ${next}</div>
    ${g.fullLine ? `<div class="oralSense">${esc(row[4])}</div>` : ''}
    <div class="variantBy">${g.fullLine ? '词屿例句 · 合成朗读' : esc(clip.accent) + '式原声 · ' + voiceCredit(clip)}</div>
    <small class="hint">这些读音拼写相同，请听示范并对比重音和元音。</small>`;
  }
  if (g.fullLine && g.cue) {
    const ex = g.cue,
      ref = exampleSource(ex, k),
      context = g.lineVoice;
    return `<div class="oralLine" lang="en">${highlight(ex, k)}</div><p class="oralKey">${esc(W(k))} <span class="phon">${context ? '/' + esc(context.ipa) + '/' : esc(IPA(k))}</span>${context ? ipaVariant(k, context.index) : ipaEntry(k)}</p>
    <div class="oralSense">${esc(ex[1] || translations.get(ex[0]) || brief(k))}</div>${ref ? '<details class="source oralAttribution"><summary>原句与录音出处</summary>' + ref + '</details>' : ''}`;
  }
  const context = g.lineVoice;
  return `<h1 lang="en" class="bigword">${esc(W(k))}</h1><div class="phon">${context ? '/' + esc(context.ipa) + '/' + ipaVariant(k, context.index) : esc(IPA(k)) + ipaEntry(k)}</div><div class="oralSense">${esc(context?.row[2] || brief(k))}</div>`;
}
function oralPage(k, g) {
  return `<section class="paper sessioncard oralCard${g.fullLine ? ' widePhrase' : ''}">
 <div class="apart oralHeader"><span class="tag">${g.fullLine ? (airExcerpt(g.cue) ? 'VOA 原声跟读' : g.cue[7]?.kind === 'read' ? '跟读阅读摘句' : '跟读整句') : g.voice ? '分义跟读' : '听发音，再跟读'}</span><div class="row"><span class="oralSwitch">${oralSwitcher(g)}</span>${btn('detail', k, '查看详情', 'textlink')}${starBtn(k)}</div></div>
 <div class="oralPrompt">${art(17)}<div class="oralIdentity">${oralIdentity(k, g)}</div>
 <div class="myAudio">${btn('oralListen', 'normal', I('Volume2', 17) + '听示范', 'subtle compact')}${btn('oralListen', 'slow', I('Turtle', 17) + '慢速', 'textlink')}</div>
 ${soundStatus()}</div>
 <div id="oralPanel">${oralPanel()}</div></section>
 <div class="keyhints">${g.resolved ? keyHint('Enter', '下一题') : keyHint('R', '重听') + keyHint('Space', '录音 / 停止')}</div>`;
}
function oralAction(a, v, el) {
  if (view !== 'game' || game?.mode !== 5) return;
  const m = mic,
    g = game,
    k = g.items[g.at];
  switch (a) {
    case 'oralVariant': {
      if (!g.voice || g.resolved || m?.asking || m?.recording || m?.url || m?.direct) return;
      const alt = voiceBySense(k, Number(v));
      if (!alt) return;
      stopSpeech();
      disposeMic();
      g.source = 'variant:' + alt.index;
      g.voice = alt;
      g.cue = contrastExample(k, alt);
      g.fullLine = false;
      g.unmasked = true;
      render();
      oralSample(k);
      break;
    }
    case 'oralSwap':
      if (!g.cue || g.resolved || m?.asking || m?.recording || m?.url) return;
      stopSpeech();
      disposeMic();
      g.fullLine = !g.fullLine;
      g.unmasked = false;
      render();
      oralSample(k);
      break;
    case 'oralStart':
      startRecording();
      break;
    case 'oralCancel':
      disposeMic();
      paintOral();
      break;
    case 'oralEnd':
      finishRecording();
      break;
    case 'oralReveal':
      g.unmasked = true;
      paintOral();
      break;
    case 'oralDirect':
      g.unmasked = true;
      mic = { ...m, direct: true };
      paintOral();
      break;
    case 'oralReplay':
      selfReplay(m);
      break;
    case 'oralCheck':
      checkRecording(m);
      break;
    case 'oralCheckWord':
      if (m?.url)
        speak(v, false, {
          el,
          ...((g.voice || g.lineVoice) && normalize(v) === k ? { senseClip: (g.voice || g.lineVoice).clip } : {}),
        });
      break;
    case 'oralCompare':
      if (!m?.url) return;
      oralSample(k, false, {
        el,
        onend: (ok) => {
          if (!ok) toast('示范音暂不可用，先回放你的录音。');
          if (m === mic) selfReplay(m);
        },
      });
      break;
    case 'oralListen':
      if (!m?.asking && !m?.recording) oralSample(k, v === 'slow', { el });
      break;
    case 'oralJudge':
      if (g.resolved || m?.asking || m?.recording) return;
      stopSpeech();
      disposeMic();
      g.resolved = true;
      g.ok = v === '1';
      recordGame(k, g.ok);
      render();
      break;
  }
}
document.addEventListener('visibilitychange', () => {
  if (view === 'game' && game?.mode === 5 && document.hidden) {
    stopSpeech();
    if (mic?.asking || mic?.recording) {
      disposeMic();
      paintOral();
    }
  }
});
window.addEventListener('pagehide', disposeMic);
