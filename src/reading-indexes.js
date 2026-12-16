// A user-initiated search passes only topic words to public indexes.
const seekTopics = new Map([
  ['医疗', 'health care'],
  ['医疗健康', 'health care'],
  ['健康', 'health'],
  ['医学', 'medicine'],
  ['AI', 'artificial intelligence'],
  ['ai', 'artificial intelligence'],
  ['人工智能', 'artificial intelligence'],
  ['人工智能在课堂中的应用', 'AI in education'],
  ['科技', 'technology'],
  ['体育', 'sports'],
  ['文化', 'culture'],
  ['运动', 'sports'],
  ['足球', 'soccer'],
  ['篮球', 'basketball'],
  ['艺术', 'art'],
  ['教育', 'education'],
  ['历史', 'history'],
  ['文学', 'literature'],
  ['宇宙', 'universe'],
  ['航天', 'space'],
  ['太空', 'space'],
  ['气候', 'climate'],
  ['自然', 'nature'],
  ['环境', 'environment'],
  ['经济', 'economy'],
  ['金融', 'finance'],
  ['旅行', 'travel'],
  ['美食', 'food'],
  ['科学', 'science'],
  ['音乐', 'music'],
  ['电影', 'cinema'],
  ['心理学', 'psychology'],
  ['动物', 'animals'],
  ['机器人', 'robotics'],
]);
const readingSites = {
  health: [
    'kffhealthnews.org',
    /\b(medic\w*|health\w*|care|drugs?|patients?|vaccine\w*|cancer|brain|sleep|exercise|diet|surgery|diseases?|psycholog\w*)\b/i,
  ],
  tech: [
    'techcrunch.com',
    /\b(ai|intelligence|computer\w*|robot\w*|tech\w*|machine|digital|online|software|games?|video|phones?|cloud|startups?|business|trade|economic\w*|finance|internet|energy|companies|money)\b/i,
  ],
  sport: [
    'www.sportico.com',
    /\b(sports?|nba|football|soccer|sporting|running|basketball|badminton|swimming|rugby|olympi\w*|athlet\w*|world cup|tennis|cycling|baseball|volleyball|fifa)\b/i,
  ],
  culture: [
    'www.thisiscolossal.com',
    /\b(arts?|artist\w*|paint\w*|museum\w*|cultur\w*|music\w*|architecture|design|films?|cinema|photograph\w*|sculpt\w*|fashion|book\w*)\b/i,
  ],
  history: [
    'www.historyhit.com',
    /\b(history|histor\w*|cultur\w*|literature|tradition\w*|discover\w*|city|cities|travel\w*|societ\w*|language\w*|world|ancient|war\w*)\b/i,
  ],
  space: [
    'www.nasa.gov',
    /\b(space\w*|solar|planet\w*|astrophysic\w*|universe|astrono\w*|orbit\w*|mars|stars?|rockets?|climate|galax\w*|moon|satellite\w*|ocean\w*)\b/i,
  ],
  edu: [
    'www.the74million.org',
    /\b(schools?|educat\w*|teach\w*|student\w*|children|kid\w*|classroom\w*|reading|college|learning|campus)\b/i,
  ],
  science: [
    'www.popsci.com',
    /\b(science|scienti\w*|animals?|food|earth|plant\w*|natur\w*|environment\w*|research|climate|wild\w*|species|energy|transport\w*|ecolog\w*)\b/i,
  ],
};
function bandFor(value) {
  const key = String(value || '')
    .trim()
    .replace(/\s|英语|大学|参考|难度/g, '')
    .toUpperCase();
  return (
    { CET4: '四级', 'CET-4': '四级', CET6: '六级', 'CET-6': '六级', IELTS: '雅思', TOEFL: '托福' }[key] ||
    examBands.find((x) => x === key)
  );
}
function localBand(text) {
  const words = engTokens(text),
    n = words.length || 1,
    sentences = Math.max(1, sentenceChunks(text).length);
  const easy = (readingBasics ??= new Set(['zk', 'ox'].flatMap((id) => book(id).words)));
  const uncommon = words.filter((w) => !easy.has(wordLookup(w))).length;
  const long = words.filter((w) => w.length >= 8).length;
  const level = Math.min(38, n / sentences) * 1.12 + (uncommon / n) * 54 + (long / n) * 40 + 4;
  return {
    grade: examBands[[31, 39, 48, 55, 59, 64, 73, Infinity].findIndex((max) => level <= max)],
    reason:
      '节选平均每句 ' +
      Math.round(n / sentences) +
      ' 词，约 ' +
      Math.round((100 * uncommon) / n) +
      '% 的词超出基础词表。',
  };
}
function seekStory({ title, text, url, section, published = 0, grade, reason, graded = false }) {
  if (!verifiedURL(url) || typeof text !== 'string' || typeof title !== 'string') return null;
  const heading = title.replace(/\s+/g, ' ').trim();
  text = text
    .trim()
    .replace(/\r/g, '')
    .replace(/\n{2,}/g, '\n')
    .replace(/[ \t]+/g, ' ');
  if (
    !heading ||
    !/[a-z]/i.test(heading) ||
    !(text.match(/[A-Za-z]/g)?.length > text.length * 0.57) ||
    /(?:https?:\/\/|www\.|\bsubscribe to our\b|[㐀-鿿]{3})/i.test(text)
  )
    return null;
  if (!graded) ({ grade, reason } = localBand(text));
  return webReadingBody({
    title: heading.length > 165 ? heading.slice(0, 160) + '…' : heading,
    text,
    url,
    section,
    grade,
    reason,
    graded,
    published: Number.isSafeInteger(published) && published > 0 && published <= Date.now() + 86400000 ? published : 0,
  });
}
const seekJSON = async (url, signal) => JSON.parse(await directText(url, {}, signal, 1450000, 8500));
async function siteReadings(host, keyword, signal) {
  const params = new URLSearchParams({
    search: keyword,
    per_page: '4',
    _fields: 'title,excerpt,content,link,date_gmt',
  });
  const rows = await seekJSON('https://' + host + '/wp-json/wp/v2/posts?' + params, signal);
  return rows
    .slice(0, 4)
    .map((r) => {
      if (!verifiedURL(r.link) || new URL(r.link).hostname.replace(/^www\./, '') !== host.replace(/^www\./, ''))
        return null;
      const title = rssText(r.title?.rendered || '');
      const body = rssLead(r.content?.rendered || '') || rssLead(r.excerpt?.rendered || '');
      return seekStory({
        title,
        text: body,
        url: r.link,
        section: '原文节选',
        published: Date.parse(r.date_gmt + 'Z'),
      });
    })
    .filter(Boolean);
}
function seekPassage(input) {
  const lines = [];
  let count = 0;
  for (const s of sentenceChunks(input.slice(0, 8500).replace(/\s+/g, ' '))) {
    if (!s || s.length > 680 || !/[.!?]["’”)]?$/.test(s) || /https?:|www\.|©|[<>{}]|\bSubscribe to\b/i.test(s))
      continue;
    const n = engTokens(s).length;
    if (n + count > 178) break;
    lines.push(s);
    count += n;
    if (count >= 145) break;
  }
  return lines.join(' ');
}
async function wikiReadings(host, q, signal) {
  const news = host === 'en.wikinews.org';
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    origin: '*',
    generator: 'search',
    gsrnamespace: '0',
    gsrsearch: q,
    gsrlimit: '5',
    prop: 'info|extracts',
    exintro: '1',
    explaintext: '1',
    exlimit: '5',
  });
  if (news) params.set('gsrsort', 'create_timestamp_desc');
  const data = await seekJSON('https://' + host + '/w/api.php?' + params, signal);
  return (data.query?.pages || [])
    .sort((a, b) => a.index - b.index)
    .map((p) => {
      if (
        !Number.isSafeInteger(p.pageid) ||
        p.pageid <= 0 ||
        typeof p.extract !== 'string' ||
        /may (?:also )?refer to:|disambiguation/i.test(p.extract)
      )
        return null;
      let raw = p.extract,
        stamp = 0;
      if (news) {
        const lead = raw.match(/^\s*\w+,\s+(\w+ \d{1,2}, \d{4})/);
        if (lead) {
          stamp = Date.parse(lead[1]);
          raw = raw.slice(lead[0].length);
        }
      }
      return seekStory({
        title: p.title,
        text: seekPassage(cleanExcerpt(raw)),
        url:
          'https://' +
          host +
          '/w/index.php?' +
          (Number.isSafeInteger(p.lastrevid) ? 'oldid=' + p.lastrevid : 'curid=' + p.pageid),
        section: news ? '新闻节选' : '百科节选',
        published: stamp,
      });
    })
    .filter(Boolean);
}
async function academicReadings(keyword, signal) {
  const query = new URLSearchParams({
    search: keyword,
    filter: 'has_abstract:true,is_oa:true,language:en',
    per_page: '4',
    select: 'title,abstract_inverted_index,primary_location,publication_date,doi',
  });
  const data = await seekJSON('https://api.openalex.org/works?' + query, signal);
  return (data.results || [])
    .slice(0, 4)
    .map((row) => {
      const words = [];
      for (const [w, positions] of Object.entries(row.abstract_inverted_index || {})) {
        if (!Array.isArray(positions)) continue;
        for (const n of positions) if (Number.isInteger(n) && n >= 0 && n < 400) words[n] = w;
      }
      return seekStory({
        title: row.title,
        text: seekPassage(words.join(' ')),
        url: verifiedURL(row.primary_location?.landing_page_url) || row.doi,
        section: '论文摘要',
        published: Date.parse(row.publication_date),
      });
    })
    .filter(Boolean);
}
async function seekEnglish(topic, signal) {
  const value = seekTopics.get(topic.toLowerCase());
  if (value) return value;
  if (!/[\p{Script=Han}]/u.test(topic)) return topic;
  const paper = world.articles.find((a) => a.zh === topic);
  if (paper) return paper.title;
  try {
    const query = new URLSearchParams({ client: 'gtx', sl: 'zh-CN', tl: 'en', dt: 't', q: topic });
    const items = await seekJSON('https://translate.googleapis.com/translate_a/single?' + query, signal);
    const phrase = items[0]
      .map((x) => x[0])
      .join(' ')
      .trim();
    if (/[a-z]/i.test(phrase) && phrase.length <= 120) return phrase;
  } catch {}
  if (signal.aborted) throw Error('cancel');
  return await chineseSubject(topic, signal).catch(() => '');
}
// Relevance comes before variety: a second strong hit from the same domain
// should beat an unrelated page that happens to come from another site.
const topicFamilies = [
  [
    /^(?:health care|healthcare|medical|medicine|health)$/,
    /\b(?:doctor\w*|medic\w*|health\w*|nurse\w*|surger\w*|hospital\w*|diseas\w*|vaccine\w*|treatment\w*|drug\w*|care|clinic\w*|patient\w*)\b/i,
    'kffhealthnews.org',
  ],
  [
    /^(?:culture|arts?)$/,
    /\b(?:cultur\w*|tradition\w*|histor\w*|civilization\w*|religio\w*|heritage|arts?|artist\w*|music\w*|museums?|sculpture\w*|book\w*|literat\w*|festivals?)\b/i,
    'thisiscolossal.com',
  ],
  [
    /^sports?$/,
    /\b(?:sport\w*|soccer|olympi\w*|basketball|baseball|athlet\w*|football|cricket|champion\w*|players?|teams?|league\w*|medals?|tennis|nba|fifa|nfl)\b/i,
    'sportico.com',
  ],
  [
    /^(?:artificial intelligence|ai)$/,
    /\b(?:ai|chatgpt|openai|artificial intelligence|machine learning|neural networks?|generative|anthropic|large language models?|deep learning|chatbots?|gemini)\b/i,
    'techcrunch.com',
  ],
];
function combineReadings(groups, keyword) {
  const topic = keyword.toLowerCase().trim(),
    family = topicFamilies.find(([r]) => r.test(topic));
  const tokenize = (s) =>
    s
      .toLowerCase()
      .replace(/\bartificial intelligence\b/g, 'ai')
      .replace(/\bhealth care\b/g, 'healthcare')
      .replace(/\b(?:school\w*|educat\w*|classroom\w*|teachers?|students?|teaching|colleges?)\b/g, 'education')
      .replace(/\b(?:ocean\w*|sea|marine)\b/g, 'marine')
      .match(/[a-z0-9]+/g) || [];
  const stems = (s) => tokenize(s).map((w) => (w.length > 5 ? w.replace(/(?:ies|ing|ed|es|s)$/, '') : w));
  const keys = uniq(
    stems(topic).filter(
      (w) =>
        w.length >= 2 &&
        !minerStop.has(w) &&
        !['use', 'role', 'using', 'application', 'impact', 'recent', 'new', 'latest'].includes(w),
    ),
  );
  const seen = new Set(),
    hits = [];
  for (const group of groups) {
    let j = 0;
    for (const a of group.value || []) {
      const title = normalTitle(a.title)
        .replace(/[^a-z0-9]+/gi, '')
        .toLowerCase();
      if (seen.has(title) || seen.has(a.url)) continue;
      const body = a.title + ' ' + a.text,
        terms = new Set(stems(body)),
        head = new Set(stems(a.title));
      const portion = (set) => (keys.length ? keys.filter((k) => set.has(k)).length / keys.length : 0);
      const match = portion(terms),
        inTitle = portion(head);
      const specific = family && family[1].test(body);
      const priority = family && family[2] === webHost(a);
      if (topic) {
        if (
          /\b(?:promo code|limited.time|sponsored|discount|sweepstakes|[0-9]% off|coupon|deals?|buy now|tax software|free in-person audit|save on)\b/i.test(
            a.title,
          )
        )
          continue;
        if (family && !specific && !priority) continue;
        if (!family && keys.length && match < (keys.length > 2 ? 0.49 : 0.5)) continue;
        if (
          a.section === '百科节选' &&
          /^list of |\((?:album|film|song|band|novel|company|disambiguation|television series)\)/i.test(a.title)
        )
          continue;
        if (topic === 'culture' && /\b(?:tissue|cell|bacterial|microbial) culture\b/i.test(a.title)) continue;
        if (topic === 'sports' && /^(?:fox|nbc|cbs|sky|tnt) sports( |$)/i.test(a.title)) continue;
      }
      const age = a.published ? newsAge(a.published) : 500;
      const score =
        match * (keys.length >= 2 && !family ? 15 : 7) +
        inTitle * 4 +
        (specific ? 2 : 0) +
        (priority ? 4 : 0) +
        Math.max(0, 4 - age / 30) +
        (a.section === '原文节选' ? 3 : a.section === '新闻节选' ? 1 : a.section === '论文摘要' ? -1 : 0) -
        Math.min(1.5, age / 2600) -
        j * 0.45;
      seen.add(title);
      seen.add(a.url);
      hits.push({ a, score, match });
      j++;
    }
  }
  if (!family && keys.length > 1 && hits.filter((h) => h.match >= 0.8).length >= 3) {
    for (let i = hits.length - 1; i >= 0; i--) if (hits[i].match < 0.8) hits.splice(i, 1);
  }
  const ordered = [],
    counts = new Map();
  const domain = (a) => webHost(a).replace(/^(?:en|simple)\.wikipedia\.org$/, 'wikipedia');
  const cost = (x) => x.score - (counts.get(domain(x.a)) || 0) * 2.75;
  while (hits.length && ordered.length < 10) {
    const { a } = hits.sort((a, b) => cost(b) - cost(a)).shift();
    const k = domain(a);
    ordered.push(a);
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  return ordered;
}
async function publicReadings(keyword, signal) {
  const sites = Object.values(readingSites).filter(([, r]) => r.test(keyword));
  if (sites.length < 2 && !sites.includes(readingSites.science)) sites.push(readingSites.science);
  if (sites.length < 2) sites.push(readingSites.history);
  const jobs = [
    ...sites.slice(0, 3).map(([host]) => siteReadings(host, keyword, signal)),
    wikiReadings('en.wikinews.org', keyword, signal),
    wikiReadings('en.wikipedia.org', keyword, signal),
    wikiReadings('simple.wikipedia.org', keyword, signal),
    academicReadings(keyword, signal),
  ];
  const groups = await Promise.allSettled(jobs);
  if (signal.aborted) throw Error('cancel');
  if (groups.every((x) => x.status === 'rejected')) throw Error('network');
  return combineReadings(groups, keyword);
}
