// Optional refresh of Wikimedia Commons file links. Each recording keeps its original source and licence.
// Index order matches the two readings in phonetics.txt. Alternative spellings such as
// red /red/ for the past tense of read use the actual homophone from Wiktionary.
const fs = require('fs');
const byName = {
  read: ['read', 'red'],
  lives: ['lives-verb', 'lives-noun'],
  record: ['record-noun', 'record-verb'],
  present: ['present-adjective', 'present-verb1'],
  lead: ['lead-guide+', 'lead-metal+'],
  live: ['live-verb', 'live-adj'],
  wind: ['wind-air', 'wind-turn'],
  tear: ['tear-noun', 'tear-verb'],
  minute: ['minute-noun', 'minute-adjective'],
  desert: ['desert-noun', 'desert-verb'],
  object: ['object-noun', 'object-verb'],
  use: ['use', 'use-noun'],
  close: ['close-verb', 'close-adj'],
  content: ['@content (noun)', '@content (verb)'],
  produce: ['produce-verb', 'produce-noun'],
  project: ['@project (noun)', '@project (verb)'],
  conduct: ['@conduct (verb)', '!En-ca-conduct.ogg'],
  contract: ['contract-noun', 'contract-verb2'],
  increase: ['increase-verb', 'increase-noun'],
  permit: ['permit-verb', 'permit-noun'],
  refuse: ['refuse', '@refuse (noun)'],
  perfect: ['perfect-adj', 'perfect-verb'],
  graduate: ['@graduate (noun)', '@graduate (verb)'],
  separate: [null, 'separate-verb'],
  elaborate: ['elaborate', '@elaborate (verb)'],
  estimate: ['estimate-noun', 'estimate-verb'],
  export: ['@export (noun)', '@export (verb)'],
  import: ['@import (noun)', '@import (verb)'],
  transport: ['transport-noun', 'transport-verb'],
  contrast: ['contrast', '@contrast (verb)'],
  bass: ['bass-low', 'bass'],
  bow: ['bow-1', 'bow-2'],
  row: ['row', 'row-fight'],
};
Object.assign(byName, {
  abuse: ['abuse-noun', 'abuse-verb'],
  addict: ['@addict (noun)', '@addict (verb)'],
  pervert: ['@pervert (verb)', '@pervert (noun)'],
  polish: ['polish', 'Polish proper'],
  house: ['house-noun', 'house-verb'],
  excuse: ['excuse-verb', 'excuse-noun'],
  wound: ['wound-injury', 'wound-turned'],
  dove: ['dove-noun', 'dove-verb'],
  sow: ['sow-verb', 'sow-noun'],
  sewer: ['sewer', 'sewer-2'],
  entrance: ['@entrance', 'entrance-verb'],
  invalid: ['invalid-adj', 'invalid-noun'],
  advocate: ['advocate-verb', 'advocate-noun'],
  attribute: ['attribute-noun', 'attribute-verb'],
  contest: ['contest', '@contest (verb)'],
  discount: ['discount', '@discount (verb)'],
  digest: ['digest-verb', 'digest-noun'],
  impact: ['@impact (noun)', '@impact (verb)'],
  insult: ['insult', null],
  progress: ['progress-noun', 'progress-verb'],
  survey: ['@survey (noun)', '@survey (verb)'],
  reject: ['@reject (verb)', '@reject (noun)'],
  protest: ['protest-noun', 'protest-verb'],
  suspect: ['suspect-verb', 'suspect-noun-adj'],
  rebel: ['rebel', 'rebel-verb'],
  conflict: ['conflict-noun', 'conflict-verb'],
  convert: ['convert-verb', 'convert-noun'],
  subject: ['subject-noun', 'subject-verb'],
  frequent: ['frequent-adj', 'frequent-verb'],
  compound: ['@compound (noun)', 'compound'],
  alternate: ['alternate-noun-adj', 'alternate-verb'],
  abstract: ['@abstract (noun)', '@abstract (verb)'],
  compact: ['@compact (adjective)', '@compact (noun)', '@compact (verb)'],
  compress: ['compress-verb', 'compress-noun'],
  console: ['console-noun', 'console-verb'],
  defect: ['defect', '@defect (verb)'],
  extract: ['@extract (verb)', '@extract (noun)'],
  resume: ['resume', 'resume-document'],
  escort: ['escort', '@escort (verb)'],
  absent: ['absent', '@absent (verb)'],
  associate: ['associate', 'associate-2'],
  combine: ['@combine (verb)', '@combine (noun)'],
  intimate: ['intimate-noun-adj', 'intimate-verb'],
  incense: ['incense-noun', 'incense-verb'],
  does: ['does-todo', 'does-deer'],
  deliberate: ['deliberate-adj', 'deliberate-verb'],
  certificate: ['@certificate', '@certificate2'],
  appropriate: ['appropriate-adj', 'appropriate-verb'],
  coordinate: ['coordinate', 'coordinate-noun'],
  convict: ['convict-verb', 'convict-noun'],
  refund: ['refund-noun', 'refund-verb'],
  transplant: ['@transplant (verb)', '@transplant (noun)'],
  transfer: ['@transfer (verb)', 'transfer'],
  learned: ['learned', '@learned (adj)'],
  blessed: ['@blessed (adj)', '@blessed (verb)'],
});
const fname = (n) =>
  !n
    ? null
    : n.startsWith('!')
      ? n.slice(1)
      : n.startsWith('@')
        ? 'LL-Q1860 (eng)-Vealhurl-' + n.slice(1) + '.wav'
        : 'En-us-' + n.replace('+', '') + (n.endsWith('+') ? '.oga' : '.ogg');
const jobs = Object.values(byName).flat().filter(Boolean).map(fname);
const found = new Map();
(async () => {
  for (let pos = 0; pos < jobs.length; pos += 12) {
    const titles = jobs
      .slice(pos, pos + 12)
      .map((n) => 'File:' + n)
      .join('|');
    const u =
      'https://commons.wikimedia.org/w/api.php?' +
      new URLSearchParams({
        action: 'query',
        format: 'json',
        formatversion: '2',
        origin: '*',
        prop: 'imageinfo',
        iiprop: 'url|user|extmetadata',
        iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl',
        titles,
      });
    let r = await fetch(u, {
      signal: AbortSignal.timeout(30000),
      headers: { 'User-Agent': 'CiyuPractice/2.0 (personal language learning; Wikimedia links)' },
    });
    if (!r.ok) throw Error('Wikimedia ' + r.status);
    const pages = (await r.json()).query.pages;
    for (const { title, imageinfo } of pages) {
      const info = imageinfo?.[0],
        m = info?.extmetadata || {},
        id = title.slice(5);
      if (!info || !m.LicenseShortName) {
        console.warn('No metadata', id);
        continue;
      }
      const { url, descriptionurl } = info;
      const artist =
        (m.Artist?.value || '')
          .replace(/<[^>]+>/g, '')
          .replace(/\s+/g, ' ')
          .trim()
          .replace(/^Speaker: (.+) Recorder: \1$/, '$1')
          .replace(
            /^No machine-readable author provided\. (.+) assumed \(based on copyright claims\)\.$/,
            '$1（推定）',
          ) || info.user;
      if (
        !url?.startsWith('https://upload.wikimedia.org/') ||
        !artist ||
        !descriptionurl?.startsWith('https://commons.wikimedia.org/')
      )
        throw Error(id);
      const accent = id.startsWith('En-us-') ? '美' : id.startsWith('En-ca-') ? '加' : '英';
      found.set(id, {
        url: url.split('?')[0],
        artist,
        accent,
        source: descriptionurl,
        license: m.LicenseShortName.value,
        licenseUrl: m.LicenseUrl?.value?.replace('http:', 'https:') || '',
      });
    }
    await new Promise((r) => setTimeout(r, 600));
  }
  console.log('Verified metadata', found.size, 'of', jobs.length);
  if (found.size < jobs.length) throw Error('Received too few Commons descriptions');
  const mapped = Object.fromEntries(
    Object.entries(byName).map(([k, entries]) => [k, entries.map((e) => found.get(fname(e)) || null)]),
  );
  fs.writeFileSync('sense-audio.json', JSON.stringify(mapped));
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
