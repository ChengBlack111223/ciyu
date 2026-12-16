// Shared between the snapshot builder and the in-app reader.
// Each article is plain text only. The immutable revision remains accessible.
const wordPattern = () => /(?:[A-Z]\.){2,}|[\p{Script=Latin}]+(?:['’][\p{Script=Latin}]+)*/gu;
const engTokens = (str) => str.match(wordPattern()) || [];
let splitEnglish;
const sentenceChunks = (text) => {
  const seq =
    typeof Intl.Segmenter === 'function'
      ? [...(splitEnglish ??= new Intl.Segmenter('en', { granularity: 'sentence' })).segment(text)]
          .map((s) => s.segment.trim())
          .filter(Boolean)
      : text.split(/(?<=[.!?])\s+(?=[A-Z])/).filter(Boolean);
  const groups = [];
  for (let s of seq) {
    const before = groups.at(-1) || '';
    const open = (before.match(/\(/g) || []).length > (before.match(/\)/g) || []).length;
    if (
      before &&
      before.length + s.length < 680 &&
      (open || /\b(?:e\.g|i\.e|Mr|Mrs|Ms|Dr|Prof|St|Fig|Inc|No|Jr|Sr|Mt)\.$/.test(before))
    )
      groups[groups.length - 1] += ' ' + s;
    else groups.push(s);
  }
  return groups;
};
// MediaWiki extracts can contain empty pronunciation templates or a hard
// newline in mid-sentence. Correct a few observed typographical errors and
// keep inline list fragments from turning into isolated flashcard sentences.
function cleanExcerpt(raw) {
  return raw
    .replaceAll('andArgentina', 'and Argentina')
    .replaceAll('cust٣komers', 'customers')
    .replaceAll('satisfyinبg', 'satisfying')
    .replace('government policy,- something new -', 'government policy, something new')
    .replace(/astronomical symbol\s+,/g, 'astronomical symbol ♆,')
    .replace(/[ \t]*\([^()\n]{0,140}(?:\([^()\n]{1,14}\)[^()\n]{0,55}){0,2}\)/g, (s) => {
      if (
        /[\u0250-\u02af\u02b0-\u02ffꜜ\u2060]|\(\s*(?:UK:|US:|or\s*;)|\(\s+(?:[A-Z]{2,}(?:-[a-z]+)?|[a-z]+-[A-Z]{2,})\)/.test(
          s,
        )
      )
        return '';
      return s.replace(/\(\s*[,;:]\s*(?=\S)/, '(');
    })
    .replace(/[ \t]*\(\s*[,;:]?\s*\)/g, '')
    .replace(/[ \t]+([,.;!?])/g, '$1')
    .replace(/([a-z0-9,])[ \t]*\r?\n[ \t]*(?=[a-z])/g, '$1 ');
}
const normalTitle = (t) => t.toLowerCase().replaceAll('_', ' ').replace(/\s+/g, ' ').trim();
function wikiEndpoint(lang, query) {
  if (!['simple', 'en'].includes(lang)) throw Error('来源无效');
  const params = new URLSearchParams({
    action: 'query',
    prop: 'info|extracts',
    exintro: '1',
    exlimit: '20',
    explaintext: '1',
    redirects: '1',
    formatversion: '2',
    format: 'json',
    origin: '*',
    ...query,
  });
  return 'https://' + lang + '.wikipedia.org/w/api.php?' + params;
}
function readPage(p, lang, theme, zh) {
  if (
    !/^(simple|en)$/.test(lang) ||
    !Number.isSafeInteger(p?.pageid) ||
    p.pageid < 1 ||
    p.ns !== 0 ||
    typeof p.extract !== 'string' ||
    !Number.isSafeInteger(p.lastrevid) ||
    p.lastrevid < 1 ||
    typeof p.title !== 'string' ||
    p.title.length > 150
  )
    return null;
  const raw = cleanExcerpt(p.extract.slice(0, 16000));
  if (
    !raw ||
    /may (?:also )?refer to:|disambiguation|can (?:also )?(?:mean|refer to):|https?:|<script|vandalism|fuck|pornograph|nazi|\bshit\b|suicide|genocid|rape\b|sexual|weapons?|ammunition|gunpowder/i.test(
      raw,
    )
  )
    return null;
  const limit = lang === 'simple' ? 220 : 340;
  let words = 0,
    parts = [],
    count = 0;
  outer: for (let paragraph of raw.split(/\r?\n/)) {
    let tmp = paragraph
      .replace(/\[([0-9, \-–]+|citation needed|source\?)\]/gi, '')
      .replace(/\s*\([^()]{0,125}(?:[ˈəɑɛʊθæʃ]|pronounced|pronunciation|ˌ|listen;|UK:|US:|IPA:)[^()]{0,125}\)/g, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/ \./g, '.')
      .trim();
    if (!tmp || tmp.length < 8 || /^[a-z]/.test(tmp) || /[a-z][\u0400-\u04ff\u0600-\u06ff\u200B\ufffd][a-z]/i.test(tmp))
      continue;
    let line = '',
      num = 0;
    for (const s of sentenceChunks(tmp)) {
      const w = engTokens(s).length;
      if (w < 1 || w > 100 || s.length > 685 || !/[.!?]["”')’\]]?$/.test(s)) continue;
      const next = words + w;
      if (next > limit && words > 60) {
        if (line) parts.push(line);
        break outer;
      }
      line += (line ? ' ' : '') + s;
      num += w;
      words = next;
      count++;
      if (num >= 46) {
        parts.push(line);
        line = '';
        num = 0;
      }
    }
    if (line) parts.push(line);
  }
  if (words < 43 || count < 3 || parts.length === 0) return null;
  const text = parts.join('\n');
  if (text.length > 4100 || text.length / words > 9.7 || text.match(/[{}=<>]/)) return null;
  return { id: lang + '-' + p.pageid, rev: p.lastrevid, title: p.title, zh, theme, text };
}
function articleURL(a) {
  if(a.id.startsWith('ai-'))return '';
  if(a.id.startsWith('news-') || a.id.startsWith('web-'))return a.url || (typeof st!=='undefined' && st.webArticles[a.id]?.url) || '';
  const [lang, id] = a.id.split('-');
  if (lang === 'voa') {
    const page = typeof world !== 'undefined' ? world?.broadcast?.find((x) => x.id === a.id) : null;
    return page?.radio.url || 'https://learningenglish.voanews.com/a/' + Number(id) + '.html';
  }
  return `https://${lang === 'simple' ? 'simple' : 'en'}.wikipedia.org/w/index.php?${a.rev && Number.isSafeInteger(a.rev) ? 'oldid=' + a.rev : 'curid=' + Number(id)}`;
}
if (typeof module !== 'undefined' && module.exports)
  module.exports = {
    engTokens,
    wordPattern,
    sentenceChunks,
    cleanExcerpt,
    wikiEndpoint,
    readPage,
    normalTitle,
    articleURL,
  };
