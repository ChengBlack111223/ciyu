// Optional. Requires a Windows x64 build and the voice workers produced by node build.cjs.
// Regenerate the four lossless audio files used in the quick-start guide.
const fs = require('node:fs'),
  path = require('node:path'),
  cp = require('node:child_process'),
  vm = require('node:vm'),
  zlib = require('node:zlib');
if (process.platform !== 'win32') throw Error('Generate voice samples under Windows.');
const cache = fs.mkdtempSync(path.join(__dirname, 'voice-demo-'));
const natural = path.join(__dirname, 'natural'),
  preview = path.join(__dirname, 'preview');
const framework = path.join(process.env.WINDIR, 'Microsoft.NET/Framework64/v4.0.30319');
const sample = 'We spent the morning exploring the old town.';
const names = ['af_heart', 'am_michael', 'bf_emma', 'bm_george'];
const track = [];
for (const [i, accent] of ['us', 'uk'].entries()) {
  let response;
  const worker = { postMessage: (s) => (response = s) };
  const script = zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'voice-' + accent + '.gz'))).toString('utf8');
  vm.runInNewContext(script, { self: worker, btoa: (s) => Buffer.from(s, 'latin1').toString('base64') });
  worker.onmessage({ data: { id: 1, text: sample } });
  if (!response?.encoded) throw Error('No phones for demo');
  for (const name of names.slice(i * 2, i * 2 + 2)) track.push(name + ' ' + response.encoded);
}
function run(file, args) {
  const p = cp.spawnSync(file, args, {
    cwd: cache,
    windowsHide: true,
    encoding: 'utf8',
    stdio: 'pipe',
    timeout: 230000,
  });
  if (p.status !== 0)
    throw Error(p.error?.message || p.stdout + p.stderr || 'Voice generation finished with an error.');
}
try {
  fs.writeFileSync(path.join(cache, 'script.txt'), track.join('\n'));
  const args = [
    '/nologo',
    '/target:winexe',
    '/codepage:65001',
    '/optimize+',
    '/platform:x64',
    '/out:Render.exe',
    '/r:' + path.join(framework, 'netstandard.dll'),
  ];
  for (const name of Object.keys(require('./natural/manifest.json'))) {
    if (!name.endsWith('.dll') || name.startsWith('onnxruntime')) continue;
    fs.copyFileSync(path.join(natural, name), path.join(cache, name));
    args.push('/r:' + name);
  }
  run(path.join(framework, 'csc.exe'), [
    ...args,
    path.join(__dirname, 'NaturalVoice.cs'),
    path.join(__dirname, 'guide-voices.cs'),
  ]);
  run(path.join(cache, 'Render.exe'), [natural]);
  fs.mkdirSync(preview, { recursive: true });
  for (const name of names) {
    const f = name + '.wav',
      pcm = fs.readFileSync(path.join(cache, f));
    if (pcm.toString('ascii', 0, 4) !== 'RIFF' || pcm.length < 48000 || pcm.length > 480000)
      throw Error('Demo WAV ' + name);
    fs.writeFileSync(path.join(preview, f), pcm);
    console.log(name, ((pcm.length - 44) / 48000).toFixed(2) + 's');
  }
  fs.writeFileSync(path.join(preview, 'line.txt'), sample + '\n');
} finally {
  const log = path.join(cache, 'preview-log.txt');
  if (fs.existsSync(log)) console.log(fs.readFileSync(log, 'utf8'));
  // Only files in the freshly created directory are temporary.
  if (
    path.dirname(cache) === path.resolve(__dirname) &&
    /^voice-demo-[A-Za-z0-9]+$/.test(path.basename(cache)) &&
    !fs.lstatSync(cache).isSymbolicLink()
  ) {
    for (const entry of fs.readdirSync(cache, { withFileTypes: true }))
      if (entry.isFile()) fs.unlinkSync(path.join(cache, entry.name));
    fs.rmdirSync(cache);
  }
}
