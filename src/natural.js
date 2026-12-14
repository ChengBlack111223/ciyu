// Desktop synthesis uses one English front end and one native inference at a time.
// Only short-lived in-memory WAVs are reused. Reader lookahead is local only.
let narratorWorker = null,
  jobInVoice = null,
  voiceSerial = 0,
  voiceIdle = 0;
let voiceDisabledAt = 0,
  voiceCacheBytes = 0;
const voiceCache = new Map();
const voiceOptions = {
  us: { female: ['af_heart', 'Heart · 美式女声'], male: ['am_michael', 'Michael · 美式男声'] },
  uk: { female: ['bf_emma', 'Emma · 英式女声'], male: ['bm_george', 'George · 英式男声'] },
};
function selectedSpeaker(opts) {
  const voice = prefs().narrator;
  if (
    !desk ||
    opts.zh ||
    opts.senseClip ||
    !window.Worker ||
    !window.DecompressionStream ||
    Date.now() < voiceDisabledAt
  )
    return null;
  const accent = opts.accent || prefs().accent;
  const speaker = voiceOptions[accent]?.[voice];
  if (!speaker) return null;
  return { accent, name: speaker[0], label: '自然合成 · ' + speaker[1] };
}
function voiceKey(speaker, text, hint) {
  return [speaker.name, hint?.key || '', hint?.sense ?? '', text].join('\n');
}
function narratorControls() {
  if (!desk) return '';
  const accent = prefs().accent;
  const entries = [
    ...Object.entries(voiceOptions[accent]).map(([key, row]) => [key, row[1]]),
    ['online', prefs().audio === 'device' ? '系统语音' : '在线合成优先'],
  ];
  return `<div class="settingline voiceChoice"><b>例句声线</b><div class="row">${btn('hearNarrator', '', I('AudioLines', 16) + '试听', 'link', '试听例句声线')}<select id="narrator" aria-label="例句声线">${entries.map(([id, title]) => `<option value="${id}" ${prefs().narrator === id ? 'selected' : ''}>${title}</option>`).join('')}</select></div></div>`;
}
function closeVoiceWorker() {
  if (!narratorWorker) return;
  const item = narratorWorker;
  narratorWorker = null;
  clearTimeout(voiceIdle);
  item.worker?.terminate();
  if (item.url) URL.revokeObjectURL(item.url);
}
async function startVoiceWorker(s) {
  const raw = await getSpeechBytes('voice-' + s.accent);
  const bytes = await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  if (narratorWorker !== s) return;
  s.url = URL.createObjectURL(new Blob([bytes], { type: 'text/javascript' }));
  const worker = (s.worker = new Worker(s.url, { name: '词屿 · 英语发音' }));
  worker.onerror = () => {
    if (narratorWorker !== s) return;
    closeVoiceWorker();
    voiceDisabledAt = Date.now() + 60000;
    if (jobInVoice) resolveVoice(jobInVoice, '');
  };
  worker.onmessage = ({ data: r }) => {
    const job = jobInVoice;
    if (!job || job.id !== r.id || narratorWorker !== s) return;
    if (!r.encoded) {
      resolveVoice(job, '');
      return;
    }
    job.submitted = true;
    try {
      desk.postMessage('neural ' + job.id + ' ' + job.speaker.name + ' ' + r.encoded);
    } catch {
      resolveVoice(job, '');
    }
  };
}
function resolveVoice(job, url) {
  if (jobInVoice !== job) return;
  jobInVoice = null;
  clearTimeout(job.timer);
  clearTimeout(voiceIdle);
  voiceIdle = setTimeout(closeVoiceWorker, 90000);
  job.done(url);
}
function cancelVoice(keep = '') {
  const current = jobInVoice;
  if (!current || current.key === keep) return;
  if (current.submitted) desk.postMessage('cancelNeural');
  resolveVoice(current, '');
}
function acceptVoice(data) {
  const job = jobInVoice;
  if (!job || !data.startsWith('neural ' + job.id + ' ')) return;
  const encoded = data.slice(data.indexOf(' ', 7) + 1);
  if (encoded === 'error') {
    voiceDisabledAt = Date.now() + 45000;
    resolveVoice(job, '');
    return;
  }
  try {
    if (!encoded.startsWith('UklGR') || encoded.length > 3950000) throw Error();
    const bytes = Uint8Array.fromBase64
      ? Uint8Array.fromBase64(encoded)
      : Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
    voiceCache.set(job.key, { url, length: bytes.length });
    voiceCacheBytes += bytes.length;
    while (voiceCache.size > 22 || voiceCacheBytes > 8 * 1024 * 1024) {
      const [key, old] = voiceCache.entries().next().value;
      voiceCache.delete(key);
      voiceCacheBytes -= old.length;
      URL.revokeObjectURL(old.url);
    }
    resolveVoice(job, url);
  } catch {
    resolveVoice(job, '');
  }
}
function renderVoice(speaker, text, hint) {
  const key = voiceKey(speaker, text, hint),
    cache = voiceCache.get(key);
  if (cache) {
    voiceCache.delete(key);
    voiceCache.set(key, cache);
    return Promise.resolve(cache.url);
  }
  if (jobInVoice?.key === key) return jobInVoice.result;
  cancelVoice();
  const job = (jobInVoice = { speaker, id: ++voiceSerial, key });
  job.result = new Promise((r) => (job.done = r));
  job.timer = setTimeout(
    () => {
      if (jobInVoice === job) cancelVoice();
    },
    Math.min(30000, 7000 + text.length * 110),
  );
  clearTimeout(voiceIdle);
  if (narratorWorker && narratorWorker.accent !== speaker.accent) closeVoiceWorker();
  if (!narratorWorker) {
    const s = (narratorWorker = { accent: speaker.accent });
    s.ready = startVoiceWorker(s);
  }
  const w = narratorWorker;
  w.ready
    .then(() => {
      if (jobInVoice === job && w === narratorWorker) w.worker.postMessage({ id: job.id, text, hint });
    })
    .catch(() => {
      if (w === narratorWorker) {
        closeVoiceWorker();
        voiceDisabledAt = Date.now() + 60000;
      }
      if (jobInVoice === job) resolveVoice(job, '');
    });
  return job.result;
}
