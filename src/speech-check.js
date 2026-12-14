// On-device transcript comparison. The only data passed to the WASM worker is
// the model and an audio buffer. The transcript stays on the current mic object.
let localASR = null,
  speechRequestId = 0;
const canTranscribe = () => !!(window.Worker && window.OfflineAudioContext && crypto.subtle && window.WebAssembly);
function closeRecognizer(state = localASR) {
  if (!state) return;
  if (localASR === state) localASR = null;
  clearTimeout(state.idle);
  state.worker?.terminate();
  if (state.url) URL.revokeObjectURL(state.url);
  for (const { fail } of [...state.requests.values()]) fail(Error('Local speech stopped'));
  state.requests.clear();
}
function scheduleRecognizerStop(state = localASR) {
  if (!state || state !== localASR) return;
  clearTimeout(state.idle);
  state.idle = setTimeout(() => closeRecognizer(state), 100000);
}
async function getSpeechBytes(name, expected = SPEECH_ASSETS[name]) {
  let bytes,
    el = document.getElementById('speech-' + name);
  if (el) {
    const input = el.textContent;
    if (Uint8Array.fromBase64) bytes = Uint8Array.fromBase64(input);
    else {
      bytes = new Uint8Array(Math.floor((input.length * 3) / 4));
      let used = 0;
      for (let i = 0; i < input.length; i += 262144) {
        let part = atob(input.slice(i, i + 262144));
        for (let j = 0; j < part.length; j++) bytes[used++] = part.charCodeAt(j);
      }
      bytes = bytes.slice(0, used);
    }
  } else if (desk && location.origin === 'https://ciyu.local') {
    const file = /^radio-\d{5,10}$/.test(name)
      ? name + '.mp3'
      : name === 'voice-us' || name === 'voice-uk'
        ? name + '.gz'
        : name === 'worker'
          ? 'speech-worker.gz'
          : 'english-v015.tar.gz';
    const res = await fetch('https://ciyu.local/' + file, { credentials: 'omit', redirect: 'error' });
    if (!res.ok) throw Error('Model unavailable');
    bytes = new Uint8Array(await res.arrayBuffer());
  } else throw Error('No speech model');
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (Array.from(hash, (v) => v.toString(16).padStart(2, '0')).join('') !== expected)
    throw Error('Unexpected resource');
  return bytes;
}
function askRecognizer(state, data, transfer) {
  if (!state.worker || localASR !== state) return Promise.reject(Error('Stale audio'));
  return new Promise((resolve, reject) => {
    const id = ++speechRequestId;
    const t = setTimeout(() => closeRecognizer(state), 48000);
    const done = (fn, x) => {
      clearTimeout(t);
      state.requests.delete(id);
      fn(x);
    };
    state.requests.set(id, { pass: (r) => done(resolve, r), fail: (err) => done(reject, err) });
    try {
      state.worker.postMessage({ id, ...data }, [transfer]);
    } catch (e) {
      done(reject, e);
    }
  });
}
async function initializeRecognizer(state) {
  const workerData = await getSpeechBytes('worker');
  const body = await new Response(
    new Blob([workerData]).stream().pipeThrough(new DecompressionStream('gzip')),
  ).arrayBuffer();
  if (localASR !== state) throw Error('Cancelled');
  state.url = URL.createObjectURL(new Blob([body], { type: 'text/javascript' }));
  state.worker = new Worker(state.url, { name: 'Ciyu · English' });
  state.worker.onmessage = (e) => {
    const r = e.data,
      entry = state.requests.get(r.id);
    if (entry) r.error ? entry.fail(Error(r.error)) : entry.pass(r);
  };
  state.worker.onerror = () => closeRecognizer(state);
  const model = await getSpeechBytes('model');
  await askRecognizer(state, { model }, model.buffer);
}
async function checkRecording(m) {
  if (!m?.url || m.analyzing || mic !== m || !canTranscribe()) return;
  if (m.silent) {
    m.evaluation = { unclear: true };
    updateCheck(m);
    return;
  }
  const ideal = game.fullLine && game.cue ? game.cue[0] : W(game.items[game.at]);
  m.analyzing = true;
  m.failed = false;
  updateCheck(m);
  let session;
  try {
    const raw = await m.blob.arrayBuffer();
    const context = new OfflineAudioContext(1, 1, 16000);
    const buffer = await context.decodeAudioData(raw);
    if (m !== mic) return;
    const floats = buffer.getChannelData(0),
      len = Math.min(floats.length, 16000 * 37);
    let peak = 0,
      sum = 0;
    for (let n = 0; n < len; n++) {
      const v = floats[n];
      peak = Math.max(peak, Math.abs(v));
      sum += v * v;
    }
    if (!len || peak < 0.009 || sum / len < 0.000002) {
      m.evaluation = { unclear: true };
      return;
    }
    if (!localASR) {
      localASR = { requests: new Map() };
      localASR.ready = initializeRecognizer(localASR);
    }
    session = localASR;
    clearTimeout(session.idle);
    await session.ready;
    if (m !== mic || localASR !== session) return;
    const pcm = new Float32Array(len + 12000);
    const scale = Math.min(1.0 / peak, 4) * 30000;
    for (let n = 0; n < len; n++) pcm[n + 3500] = floats[n] * scale;
    const result = await askRecognizer(session, { audio: pcm }, pcm.buffer);
    if (m === mic) m.evaluation = compareSpeech(ideal, result);
  } catch {
    if (session) closeRecognizer(session);
    if (m === mic) m.failed = true;
  } finally {
    m.analyzing = false;
    scheduleRecognizerStop(session);
    updateCheck(m);
  }
}
function updateCheck(m) {
  if (mic !== m || view !== 'game' || game.mode !== 5) return;
  const panel = $('#speechFeedback');
  if (panel) panel.innerHTML = transcriptHTML(m);
}
function transcriptHTML(m) {
  if (!canTranscribe()) return '';
  if (m.analyzing) return `<div class="recognizeWait">${I('LoaderCircle', 17, 'spin')} 正在本机识别…</div>`;
  if (!m.evaluation)
    return `<div class="recognizeStart">${btn('oralCheck', '', I('ScanText', 17) + (m.failed ? '重新识别' : '识别我读的英文'), 'textlink')}<small>${m.failed ? '本机识别暂不可用，可以回听自评。' : '仅在本机核对用词，录音不上传'}</small></div>`;
  const r = m.evaluation;
  if (r.unclear)
    return `<div class="saidBack unclear"><b>没听清</b><span>试着靠近麦克风，在安静的地方再读一次。</span></div>`;
  const line = (arr, diff, ideal = false) =>
    arr
      .map((w, i) =>
        !diff.has(i)
          ? esc(w)
          : ideal
            ? btn('oralCheckWord', w, esc(w) + I('Volume2', 13), 'checkWord', '听这个词')
            : `<mark>${esc(w)}</mark>`,
      )
      .join(' ');
  const note = r.match ? '与示范用词一致' : '有些词听起来不一样';
  return `<section class="saidBack ${r.match ? 'same' : 'different'}"><div class="asrTitle">${I(r.match ? 'CheckCircle2' : 'AudioLines', 16)}<b>${note}</b></div>
 <div class="transcriptLine"><small>本机听到</small><span lang="en">${r.match ? esc(r.raw) : line(r.heard, r.extra)}</span></div>
 ${!r.match ? `<div class="transcriptLine"><small>示范用词</small><span lang="en">${line(r.target, r.differences, true)}</span></div>` : ''}
 <small>${r.normalized ? '已统一部分缩写、数字和拼写。' : ''}${r.uncertain ? '个别词没听清。' : ''}识别可能有误，重音和音色请回放自评。</small></section>`;
}
window.addEventListener('pagehide', () => closeRecognizer());
