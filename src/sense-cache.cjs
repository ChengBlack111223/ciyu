// Materialize a small, curated set of CC BY-SA and public-domain pronunciation
// recordings from Commons. Keep the files unchanged, together with file attributions.
const fs = require('node:fs'),
  crypto = require('node:crypto');
const index = require('./sense-audio.json'),
  file = 'sense-recordings.json';
const store = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : Object.create(null);
const permitted = new Set(['CC BY-SA 4.0', 'CC BY-SA 3.0', 'Public domain']);
const wait = (n) => new Promise((r) => setTimeout(r, n));
// Optional arguments set initial delay, seconds between files, and number of passes.
const gap = Math.max(10, Number(process.argv[3]) || 70) * 1000;
const passes = Math.max(1, Math.min(4, Number(process.argv[4]) || 1));
const sounds = Object.values(index).flat().filter(Boolean);
async function get(a) {
  if (store[a.url]) return;
  if (
    !permitted.has(a.license) ||
    !a.artist ||
    !a.source?.startsWith('https://commons.wikimedia.org/wiki/File:') ||
    !a.url?.startsWith('https://upload.wikimedia.org/wikipedia/commons/')
  )
    throw Error('missing rights metadata');
  const resp = await fetch(a.url, {
    signal: AbortSignal.timeout(26000),
    headers: {
      'User-Agent': 'CiyuPractice/2.0 (personal English learning; selected recordings from Wikimedia Commons)',
    },
  });
  if (resp.status === 429) {
    const when = resp.headers.get('retry-after'),
      limit = Number(when) || Math.ceil((Date.parse(when) - Date.now()) / 1000) || 240;
    await resp.body?.cancel();
    console.warn('Service requested a pause. Retry-After:', when, 'Pausing for', Math.max(180, limit + 10), 's');
    await wait(Math.max(180, limit + 10) * 1000);
    throw Error('rate-limited');
  }
  if (!resp.ok) throw Error('HTTP ' + resp.status);
  const bytes = Buffer.from(await resp.arrayBuffer());
  const mime = { OggS: 'audio/ogg', RIFF: 'audio/wav' }[bytes.subarray(0, 4).toString()];
  if (!mime || bytes.length < 800 || bytes.length > 1400000) throw Error('unexpected format');
  store[a.url] = {
    mime,
    sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
    data: bytes.toString('base64'),
  };
  fs.writeFileSync(file, JSON.stringify(store));
  console.log(Object.keys(store).length, sounds.length, bytes.length, a.url.split('/').at(-1));
}
(async () => {
  if (+process.argv[2] > 0) await wait(Number(process.argv[2]) * 1000);
  for (let run = 0; run < passes; run++) {
    const missing = sounds.filter((s) => !store[s.url]);
    if (!missing.length) break;
    if (run) await wait(6000);
    for (const a of missing) {
      try {
        await get(a);
      } catch (e) {
        console.log('Unavailable', e.cause?.code || e.name, e.message, a.url);
      }
      if (Object.keys(store).length < sounds.length) await wait(gap);
    }
  }
  const result = Object.fromEntries(sounds.map((a) => [a.url, store[a.url]]).filter(([, v]) => !!v));
  const n = Object.keys(result).length;
  console.log('recordings', n, 'of', sounds.length);
  if (n === sounds.length) fs.writeFileSync(file, JSON.stringify(result));
  else process.exitCode = 1;
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
