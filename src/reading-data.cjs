// Offline fallback and readability corpus. The live app also fetches today's actual pages.
const fs = require('node:fs'),
  { setTimeout: sleep } = require('node:timers/promises');
const { normalTitle, wikiEndpoint, readPage, engTokens } = require('./articles.js');
const topics = fs
  .readFileSync('topics.txt', 'utf8')
  .trim()
  .split(/\r?\n\r?\n/)
  .map((x) => x.trim().split(/\r?\n/));
const pool = topics.flatMap(([theme, ...rows], cat) =>
  rows.map((row) => {
    let [t, zh] = row.split('|');
    return [t, zh, cat];
  }),
);
const done = new Set(
  fs.existsSync('reading-jobs.json') && fs.existsSync('articles-progress.json')
    ? JSON.parse(fs.readFileSync('reading-jobs.json', 'utf8'))
    : [],
);
const articleIndex = done.size
  ? JSON.parse(fs.readFileSync('articles-progress.json', 'utf8'))
  : { topics: topics.map((x) => x[0]), articles: [] };
async function collect(lang, items) {
  const uri = wikiEndpoint(lang, { titles: items.map((i) => i[0]).join('|'), maxlag: '5' });
  let payload;
  for (let tries = 0; tries < 3; tries++) {
    try {
      await sleep(13500 * (1 + tries));
      const res = await fetch(uri, {
        signal: AbortSignal.timeout(25000),
        headers: { 'User-Agent': 'CiyuLearning/2.0 (personal learning reader; Windows)' },
      });
      if (res.status === 429) await sleep(Math.max(120, Number(res.headers.get('retry-after')) || 120) * 1000);
      if (!res.ok) throw Error('HTTP ' + res.status);
      payload = (await res.json()).query;
      if (!payload?.pages) throw Error('no query response');
      break;
    } catch (e) {
      console.log(lang, items[0][0], e.message);
      if (tries === 2) throw e;
    }
  }
  const titles = new Map(items.map(([t, zh, cat]) => [normalTitle(t), [zh, cat]]));
  for (let { from, to } of [...(payload.normalized || []), ...(payload.redirects || [])])
    if (titles.has(normalTitle(from))) titles.set(normalTitle(to), titles.get(normalTitle(from)));
  for (let p of payload.pages) {
    const info = titles.get(normalTitle(p.title));
    if (!info) continue;
    const [zh, theme] = info;
    const article = readPage(p, lang, theme, zh);
    if (article && !articleIndex.articles.some((a) => a.id === article.id)) articleIndex.articles.push(article);
  }
}
(async () => {
  for (let lang of ['simple', 'en']) {
    for (let j = 0; j < pool.length; j += 18) {
      if (done.has(lang + j)) continue;
      await collect(lang, pool.slice(j, j + 18));
      done.add(lang + j);
      console.log(lang, j, articleIndex.articles.length);
      fs.writeFileSync('articles-progress.json', JSON.stringify(articleIndex));
      fs.writeFileSync('reading-jobs.json', JSON.stringify([...done]));
    }
  }
  const counts = articleIndex.topics.map((t, i) => [
    t,
    ...['simple', 'en'].map(
      (lang) => articleIndex.articles.filter((a) => a.theme === i && a.id.startsWith(lang + '-')).length,
    ),
  ]);
  console.log(counts);
  if (counts.some((c) => Math.min(...c.slice(1)) < 5)) throw Error('Incomplete downloads, keep the previous snapshot');
  fs.writeFileSync('articles.json', JSON.stringify(articleIndex));
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
