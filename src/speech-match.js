// Transcript alignment is independent of the local recognizer. This compares
// words, never pronunciation quality. It deliberately doesn't guess homophones.
const oralExpansions = {
  "won't": 'will not',
  "can't": 'can not',
  cannot: 'can not',
  "shan't": 'shall not',
  "let's": 'let us',
  "i'm": 'i am',
  "it's": 'it is',
  "he's": 'he is',
  "she's": 'she is',
  "that's": 'that is',
  "where's": 'where is',
  "what's": 'what is',
  "there's": 'there is',
  "who's": 'who is',
  "here's": 'here is',
  "how's": 'how is',
  "i'd": 'i would',
  "we'd": 'we would',
  "you'd": 'you would',
  "they'd": 'they would',
  colour: 'color',
  colours: 'colors',
  centre: 'center',
  favourite: 'favorite',
  favourites: 'favorites',
  flavour: 'flavor',
  travelling: 'traveling',
  travelled: 'traveled',
  neighbour: 'neighbor',
  neighbours: 'neighbors',
  programme: 'program',
  dialogue: 'dialog',
  theatre: 'theater',
  organise: 'organize',
  organisation: 'organization',
  behaviour: 'behavior',
  practise: 'practice',
  grey: 'gray',
  analyse: 'analyze',
  recognise: 'recognize',
  catalogue: 'catalog',
};
const spokenLow =
  'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
    ' ',
  );
const spokenTens = '- - twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
function spokenNumber(n) {
  if (n < 20) return spokenLow[n];
  if (n < 100) return spokenTens[Math.floor(n / 10)] + (n % 10 ? ' ' + spokenLow[n % 10] : '');
  return spokenLow[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' ' + spokenNumber(n % 100) : '');
}
function speechTokens(t) {
  const words =
    String(t)
      .replace(/\b(0|[1-9]\d{0,2})\b/g, (_s, n) => spokenNumber(+n))
      .toLowerCase()
      .replaceAll('’', "'")
      .match(/[a-z]+(?:'[a-z]+)*/g) || [];
  return words.flatMap((v) =>
    (Object.hasOwn(oralExpansions, v)
      ? oralExpansions[v]
      : v.replace(/n't$/, ' not').replace(/'ll$/, ' will').replace(/'ve$/, ' have').replace(/'re$/, ' are')
    ).split(' '),
  );
}
function compareSpeech(ideal, result) {
  const clean = (text) => text.replace(/’/g, "'").toLowerCase();
  const target = speechTokens(ideal),
    heard = speechTokens(result?.text || '');
  const words = (result?.words || []).slice(0, 96);
  const raw = clean(result?.text || '');
  const uncertain = words.filter((w) => w.conf < 0.54);
  if (
    !target.length ||
    !heard.length ||
    target.length > 90 ||
    heard.length > 96 ||
    !words.length ||
    /\b(fuck\w*|cunt|nigg\w*|porn|shit\w*|bitch\w*|dick|asshole|bastard|pussy|whore|slut|cock|sex)\b/.test(raw) ||
    (uncertain.length && words.length < 3) ||
    uncertain.length > words.length / 2 ||
    words.reduce((s, w) => s + w.conf, 0) / words.length < 0.57
  )
    return { unclear: true };
  const edits = compareTokens(target, heard);
  const normalized =
    clean(ideal)
      .replace(/[^a-z' ]/g, '')
      .trim() !== target.join(' ') || raw !== heard.join(' ');
  return { ...edits, uncertain: !!uncertain.length, raw, normalized };
}
function compareTokens(target, heard) {
  const n = target.length,
    m = heard.length;
  const d = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i && j ? 0 : i + j)));
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++)
      d[i][j] =
        target[i - 1] === heard[j - 1] ? d[i - 1][j - 1] : Math.min(d[i - 1][j - 1], d[i - 1][j], d[i][j - 1]) + 1;
  const differences = new Set(),
    extra = new Set();
  let i = n,
    j = m;
  while (i || j) {
    if (i && j && target[i - 1] === heard[j - 1]) {
      --i;
      --j;
    } else if (i && j && d[i][j] === d[i - 1][j - 1] + 1) {
      differences.add(--i);
      extra.add(--j);
    } else if (i && d[i][j] === d[i - 1][j] + 1) differences.add(--i);
    else extra.add(--j);
  }
  return { match: !d[n][m], heard, target, differences, extra };
}
if (typeof module !== 'undefined' && module.exports) module.exports = { compareSpeech, speechTokens, compareTokens };
