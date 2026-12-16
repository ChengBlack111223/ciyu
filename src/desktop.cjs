const fs = require('fs'),
  path = require('path'),
  cp = require('child_process');
const check = process.argv.includes('--test'),
  csc = process.env.WINDIR + '/Microsoft.NET/Framework64/v4.0.30319/csc.exe';
const speechDir = process.env.WINDIR + '/Microsoft.NET/assembly/GAC_MSIL/System.Speech';
const speech = speechDir + '/' + fs.readdirSync(speechDir)[0] + '/System.Speech.dll';
let args = [
  '/nologo',
  '/codepage:65001',
  '/target:winexe',
  '/platform:x64',
  '/optimize+',
  '/win32icon:logo.ico',
  '/win32manifest:app.manifest',
  '/out:' + (check ? 'CiyuCheck' : 'Ciyu') + '.exe',
  '/r:System.Windows.Forms.dll',
  '/r:System.Drawing.dll',
  '/r:System.Web.Extensions.dll',
  '/r:System.Net.Http.dll',
  '/r:System.Security.dll',
  '/r:' + speech,
  '/r:Microsoft.Web.WebView2.Core.dll',
  '/r:Microsoft.Web.WebView2.WinForms.dll',
  '/resource:desktop.html,web',
  '/resource:english-v015.tar.gz,speechModel',
  '/resource:speech-worker.gz,speechWorker',
  '/resource:Notices.txt,notices',
  '/resource:Microsoft.Web.WebView2.Core.dll,Microsoft.Web.WebView2.Core.dll',
  '/resource:Microsoft.Web.WebView2.WinForms.dll,Microsoft.Web.WebView2.WinForms.dll',
  '/resource:WebView2Loader.dll,WebView2Loader.dll',
];
const voiceFiles = require('./natural/manifest.json');
require('./voice-pack.cjs').checkAssets();
args.push('/r:' + process.env.WINDIR + '/Microsoft.NET/Framework64/v4.0.30319/netstandard.dll');
for (const name of Object.keys(voiceFiles)) {
  if (!/\.(?:dll|onnx|bin)$/.test(name)) continue;
  args.push('/resource:natural/' + name + ',' + name);
  if (name.endsWith('.dll') && !name.startsWith('onnxruntime')) args.push('/r:natural/' + name);
}
for (const file of ['voice-us.gz', 'voice-uk.gz']) args.push('/resource:' + file + ',' + file);
for (const { file, name } of require('./broadcast-pack.cjs')().sounds)
  args.push('/resource:' + file + ',' + name + '.mp3');
if (check) args.push('/define:CHECK');
args.push('Ciyu.cs', 'NaturalVoice.cs','OnlineServices.cs');
let r = cp.spawnSync(csc, args, { encoding: 'utf8', windowsHide: true, stdio: 'pipe' });
console.log(r.stdout, r.stderr, r.error?.message || '');
if (r.status !== 0) process.exit(r.status || 1);
console.log('Windows application ready.');
