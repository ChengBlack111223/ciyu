// Use independent Node processes to release the packed data between suites.
// Browser tests use fresh sandboxed profiles with fake or generated speech only.
const cp = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const suites = [
  'engine',
  'review-year',
  'contents',
  'usage',
  'courses',
  'library',
  'reading-words',
  'broadcast',
  'natural',
  'app',
  'upgrade',
  'checkin',
  'daily',
  'studio',
  'migration',
  'speech',
];
const started = Date.now(),
  failures = [];
const env = { ...process.env };
delete env.SUITE;

async function run(id) {
  const testFile = id + '.test.cjs',
    when = Date.now();
  console.log('\n▶', testFile);
  if (!fs.existsSync(path.join(__dirname, testFile))) throw Error('Missing suite: ' + testFile);
  const result = await new Promise((done, reject) => {
    const child = cp.spawn(process.execPath, id === 'usage' ? ['--regexp-interpret-all', testFile] : [testFile], {
      cwd: __dirname,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 900000,
      env,
    });
    child.stdout.pipe(process.stdout, { end: false });
    child.stderr.pipe(process.stderr, { end: false });
    child.on('error', reject);
    child.once('close', (code, signal) => done({ code, signal }));
  });
  if (result.code !== 0) {
    console.error('FAILED', id, result.signal || result.code);
    failures.push(id);
  } else console.log('OK ·', id, ((Date.now() - when) / 1000).toFixed(1) + 's');
}
(async () => {
  for (const id of suites) await run(id);
  console.log(
    '\n' +
      (suites.length - failures.length) +
      ' / ' +
      suites.length +
      ' suites passed. ' +
      ((Date.now() - started) / 1000).toFixed(1) +
      's',
  );
  if (failures.length) {
    console.error('Failed suites: ' + failures.join(', '));
    process.exitCode = 1;
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
