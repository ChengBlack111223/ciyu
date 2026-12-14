// Runs inside the Vosk module closure, on a dedicated worker. No user text or
// expected answer is sent to this recognizer. It only sees a short PCM buffer.
let engine, acoustic;
async function loadSpeech(bytes) {
  if (engine) throw Error('Already initialized');
  engine = await LoadVosk();
  engine.SetLogLevel(-1);
  const path = '/ciyu/english';
  engine.FS.mkdir('/ciyu');
  engine.FS.mkdir(path);
  for (const folder of ['am', 'conf', 'ivector', 'graph', 'graph/phones']) engine.FS.mkdir(path + '/' + folder);
  const u = URL.createObjectURL(new Blob([bytes], { type: 'application/gzip' }));
  try {
    await engine.downloadAndExtract(u, path);
  } finally {
    URL.revokeObjectURL(u);
  }
  acoustic = new engine.Model(path);
}
function detectEnglish(pcm) {
  if (!acoustic || !(pcm instanceof Float32Array) || pcm.length > 16000 * 38 || !pcm.length) throw Error('Bad audio');
  const recognizer = new engine.Recognizer(acoustic, 16000);
  let pointer;
  try {
    recognizer.SetWords(true);
    pointer = engine._malloc(pcm.byteLength);
    if (!pointer) throw Error('No audio buffer');
    engine.HEAPF32.set(pcm, pointer / 4);
    const messages = [];
    if (recognizer.AcceptWaveform(pointer, pcm.length)) messages.push(JSON.parse(recognizer.Result()));
    messages.push(JSON.parse(recognizer.FinalResult()));
    return {
      text: messages
        .map((m) => m.text || '')
        .join(' ')
        .trim(),
      words: messages
        .flatMap((m) => m.result || [])
        .map((w) => ({ word: w.word, conf: w.conf, start: w.start, end: w.end })),
    };
  } finally {
    if (pointer) {
      engine.HEAPF32.fill(0, pointer / 4, pointer / 4 + pcm.length);
      engine._free(pointer);
    }
    pcm.fill(0);
    recognizer.delete();
  }
}
self.onmessage = async (e) => {
  const { id, model, audio } = e.data;
  try {
    if (model) {
      await loadSpeech(model);
      self.postMessage({ id, ready: true });
    } else self.postMessage({ id, ...detectEnglish(audio) });
  } catch (err) {
    self.postMessage({ id, error: String(err?.message || err).slice(0, 200) });
  }
};
